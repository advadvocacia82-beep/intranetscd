import { useEffect, useRef, useState } from "react";
import { Loader2, Pause, Volume2 } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { gerarAudioVoz } from "@/lib/vozSueli";
import { toast } from "sonner";

export function useVozPortalAtiva() {
  return useQuery({
    queryKey: ["voice_reply_settings_portal"],
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data } = await (supabase as any)
        .from("voice_reply_settings").select("enabled, portal_enabled, voice_id").eq("id", 1).maybeSingle();
      return Boolean(data?.enabled && data?.portal_enabled && data?.voice_id);
    },
  });
}

/** Botão "Ouvir" para respostas do assistente no Portal do Cliente (voz Sueli). */
export function OuvirRespostaButton({ messageId }: { messageId: string }) {
  const { data: ativo } = useVozPortalAtiva();
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [playing, setPlaying] = useState(false);
  const ref = useRef<HTMLAudioElement | null>(null);
  useEffect(() => () => { ref.current?.pause(); if (url) URL.revokeObjectURL(url); }, [url]);
  if (!ativo) return null;

  const toggle = async () => {
    if (playing) { ref.current?.pause(); return; }
    try {
      let u = url;
      if (!u) { setLoading(true); u = await gerarAudioVoz({ action: "portal_message", messageId }); setUrl(u); }
      const a = ref.current ?? new Audio();
      ref.current = a;
      if (a.src !== u) a.src = u;
      a.onplay = () => setPlaying(true);
      a.onpause = a.onended = () => setPlaying(false);
      await a.play();
    } catch (e: any) {
      toast.error(e?.message || "Não foi possível tocar o áudio.");
    } finally { setLoading(false); }
  };

  return (
    <button type="button" onClick={toggle} disabled={loading}
      className="mt-1.5 inline-flex items-center gap-1.5 rounded-full border border-border bg-background/70 px-2.5 py-1 text-[11px] font-medium text-foreground hover:bg-accent transition-colors disabled:opacity-60"
      aria-label={playing ? "Pausar áudio" : "Ouvir resposta em áudio"}>
      {loading ? <Loader2 className="h-3 w-3 animate-spin" /> : playing ? <Pause className="h-3 w-3" /> : <Volume2 className="h-3 w-3" />}
      {loading ? "Gerando áudio…" : playing ? "Pausar" : "Ouvir"}
    </button>
  );
}
