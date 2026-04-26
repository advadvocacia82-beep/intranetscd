import { useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./useAuth";
import { toast } from "sonner";

const PERMISSION_ASKED_KEY = "internal_msgs_notif_asked";

// Beep curto sintetizado (sem dependência de arquivo externo)
function playBeep() {
  try {
    const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.value = 880;
    g.gain.value = 0.0001;
    o.connect(g);
    g.connect(ctx.destination);
    const now = ctx.currentTime;
    g.gain.exponentialRampToValueAtTime(0.15, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
    o.start(now);
    o.stop(now + 0.27);
    setTimeout(() => ctx.close(), 400);
  } catch {
    // ignora
  }
}

/**
 * Pede permissão (uma vez) e dispara notificações nativas do navegador
 * para novas mensagens internas em tempo real.
 *
 * Funciona enquanto a aba está aberta (mesmo em background). Não requer VAPID/SW.
 */
export function useBrowserNotifications() {
  const { user } = useAuth();
  const senderCacheRef = useRef<Map<string, string>>(new Map());
  const convCacheRef = useRef<Map<string, { name: string | null; is_group: boolean }>>(new Map());

  // Pede permissão uma vez
  useEffect(() => {
    if (!user) return;
    if (!("Notification" in window)) return;
    if (Notification.permission !== "default") return;
    if (localStorage.getItem(PERMISSION_ASKED_KEY)) return;

    // Atrasa um pouco para não bombardear no carregamento
    const timer = setTimeout(() => {
      try {
        Notification.requestPermission().finally(() => {
          localStorage.setItem(PERMISSION_ASKED_KEY, "1");
        });
      } catch {
        localStorage.setItem(PERMISSION_ASKED_KEY, "1");
      }
    }, 3000);
    return () => clearTimeout(timer);
  }, [user]);

  // Realtime: escuta novas mensagens
  useEffect(() => {
    if (!user) return;

    const getSenderName = async (senderId: string): Promise<string> => {
      if (senderCacheRef.current.has(senderId)) {
        return senderCacheRef.current.get(senderId)!;
      }
      const { data } = await supabase
        .from("profiles")
        .select("full_name")
        .eq("user_id", senderId)
        .maybeSingle();
      const name = (data?.full_name as string) || "Alguém";
      senderCacheRef.current.set(senderId, name);
      return name;
    };

    const getConversation = async (conversationId: string) => {
      if (convCacheRef.current.has(conversationId)) {
        return convCacheRef.current.get(conversationId)!;
      }
      const { data } = await supabase
        .from("conversations" as any)
        .select("name, is_group")
        .eq("id", conversationId)
        .maybeSingle();
      const conv = {
        name: (data as any)?.name || null,
        is_group: !!(data as any)?.is_group,
      };
      convCacheRef.current.set(conversationId, conv);
      return conv;
    };

    const isParticipant = async (conversationId: string) => {
      const { data } = await supabase
        .from("conversation_participants" as any)
        .select("id")
        .eq("conversation_id", conversationId)
        .eq("user_id", user.id)
        .maybeSingle();
      return !!data;
    };

    const channel = supabase
      .channel(`browser-notify-${user.id}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages" },
        async (payload) => {
          const msg = payload.new as any;
          if (!msg || msg.sender_id === user.id) return;

          // Garante que sou participante da conversa
          const ok = await isParticipant(msg.conversation_id);
          if (!ok) return;

          // Não notifica se a conversa estiver aberta agora
          const isViewingThis =
            document.visibilityState === "visible" &&
            window.location.pathname.startsWith("/comunicacao/mensagens") &&
            (window as any).__activeConversationId === msg.conversation_id;
          if (isViewingThis) return;

          const [senderName, conv] = await Promise.all([
            getSenderName(msg.sender_id),
            getConversation(msg.conversation_id),
          ]);

          const title = conv.is_group
            ? `${conv.name || "Grupo"} • ${senderName}`
            : senderName;

          let body = String(msg.content || "");
          if (body.length > 140) body = body.slice(0, 140) + "…";
          if (body.includes("🎤 Mensagem de voz")) body = "🎤 Mensagem de voz";
          else if (body.includes("🖼️")) body = "🖼️ Imagem";
          else if (body.includes("📎")) body = "📎 Arquivo";

          // Notificação nativa
          if ("Notification" in window && Notification.permission === "granted") {
            try {
              const n = new Notification(title, {
                body,
                tag: `conv-${msg.conversation_id}`,
                renotify: true,
                icon: "/favicon.ico",
              });
              n.onclick = () => {
                window.focus();
                window.location.href = `/comunicacao/mensagens`;
                // armazena para a página abrir a conversa
                sessionStorage.setItem("open_conversation_after_nav", msg.conversation_id);
                n.close();
              };
            } catch {
              // browser bloqueou
            }
          }

          // Toast caso a aba esteja visível mas em outra página
          if (document.visibilityState === "visible") {
            toast(title, {
              description: body,
              action: {
                label: "Abrir",
                onClick: () => {
                  window.location.href = `/comunicacao/mensagens`;
                  sessionStorage.setItem("open_conversation_after_nav", msg.conversation_id);
                },
              },
            });
          }

          playBeep();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user]);
}
