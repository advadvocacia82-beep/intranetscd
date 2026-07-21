import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

const IDLE_THRESHOLD_MS = 60_000; // 60s sem interação = ocioso
const TICK_MS = 15_000; // heartbeat a cada 15s
const STORAGE_KEY = "activity_session_id";

function moduleFromPath(path: string): string {
  const seg = path.split("/").filter(Boolean)[0] || "dashboard";
  const map: Record<string, string> = {
    "": "Dashboard",
    dashboard: "Dashboard",
    financeiro: "Financeiro",
    juridico: "Jurídico",
    advbox: "Jurídico",
    ia: "Inteligência Artificial",
    automacao: "Inteligência Artificial",
    rh: "RH",
    admin: "Administração",
    comunicacao: "Comunicação",
    comercial: "Comercial",
    crm: "CRM",
    documentos: "Documentos",
    whatsapp: "WhatsApp",
    utilidades: "Utilidades",
    projetos: "Projetos",
    okrs: "Projetos",
    portal: "Portal do Cliente",
    integracoes: "Integrações",
    configuracoes: "Configurações",
    perfil: "Perfil",
    seguranca: "Segurança",
    autenticador: "Autenticador",
    solicitacoes: "Solicitações",
    "publicacoes-dje": "Jurídico",
    "arquivos-escritorio": "Documentos",
    "corretor-portugues": "Inteligência Artificial",
    "gerador-qrcode": "Utilidades",
  };
  return map[seg] || seg.charAt(0).toUpperCase() + seg.slice(1);
}

function detectDevice(ua: string): string {
  if (/Mobi|Android|iPhone|iPad/i.test(ua)) return "Mobile";
  if (/Tablet/i.test(ua)) return "Tablet";
  return "Desktop";
}

export function useActivityTracker() {
  const { user } = useAuth();
  const location = useLocation();
  const sessionIdRef = useRef<string | null>(null);
  const lastInteractionRef = useRef<number>(Date.now());
  const activeSecondsRef = useRef<number>(0);
  const idleSecondsRef = useRef<number>(0);
  const lastPathRef = useRef<string>("");

  // Bootstrap session
  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    (async () => {
      const ua = navigator.userAgent;
      // Fetch approximate IP
      let ip: string | null = null;
      try {
        const r = await fetch("https://api.ipify.org?format=json");
        if (r.ok) ip = (await r.json()).ip ?? null;
      } catch { /* ignore */ }

      const { data, error } = await supabase
        .from("user_sessions")
        .insert({
          user_id: user.id,
          ip,
          user_agent: ua,
          device: detectDevice(ua),
        })
        .select("id")
        .single();
      if (cancelled || error || !data) return;
      sessionIdRef.current = data.id;
      sessionStorage.setItem(STORAGE_KEY, data.id);

      // login event
      await supabase.from("user_activity_events").insert({
        user_id: user.id,
        session_id: data.id,
        event_type: "login",
        module: "Autenticação",
        path: location.pathname,
        action: "login",
      });
    })();

    // Interaction listeners
    const bump = () => { lastInteractionRef.current = Date.now(); };
    const events = ["mousemove", "mousedown", "keydown", "scroll", "touchstart", "click"];
    events.forEach((e) => window.addEventListener(e, bump, { passive: true }));

    // Heartbeat
    const iv = window.setInterval(async () => {
      const sid = sessionIdRef.current;
      if (!sid) return;
      const now = Date.now();
      const idle = now - lastInteractionRef.current > IDLE_THRESHOLD_MS;
      if (idle) idleSecondsRef.current += TICK_MS / 1000;
      else activeSecondsRef.current += TICK_MS / 1000;

      await supabase
        .from("user_sessions")
        .update({
          last_seen_at: new Date().toISOString(),
          active_seconds: Math.round(activeSecondsRef.current),
          idle_seconds: Math.round(idleSecondsRef.current),
        })
        .eq("id", sid);
    }, TICK_MS);

    // Logout on unload
    const handleUnload = () => {
      const sid = sessionIdRef.current;
      if (!sid) return;
      try {
        const url = `${import.meta.env.VITE_SUPABASE_URL}/rest/v1/user_sessions?id=eq.${sid}`;
        const body = JSON.stringify({
          ended_at: new Date().toISOString(),
          active_seconds: Math.round(activeSecondsRef.current),
          idle_seconds: Math.round(idleSecondsRef.current),
        });
        navigator.sendBeacon(
          url,
          new Blob([body], { type: "application/json" }),
        );
      } catch { /* ignore */ }
    };
    window.addEventListener("beforeunload", handleUnload);

    return () => {
      cancelled = true;
      window.clearInterval(iv);
      events.forEach((e) => window.removeEventListener(e, bump));
      window.removeEventListener("beforeunload", handleUnload);
      const sid = sessionIdRef.current;
      if (sid) {
        supabase.from("user_sessions").update({
          ended_at: new Date().toISOString(),
          active_seconds: Math.round(activeSecondsRef.current),
          idle_seconds: Math.round(idleSecondsRef.current),
        }).eq("id", sid).then(() => {});
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  // Log page navigation
  useEffect(() => {
    if (!user || !sessionIdRef.current) return;
    if (lastPathRef.current === location.pathname) return;
    lastPathRef.current = location.pathname;
    supabase.from("user_activity_events").insert({
      user_id: user.id,
      session_id: sessionIdRef.current,
      event_type: "page_view",
      module: moduleFromPath(location.pathname),
      path: location.pathname,
      action: "navigate",
    }).then(() => {});
  }, [location.pathname, user?.id]);
}
