import { supabase } from "@/integrations/supabase/client";

export type VozModo = "texto" | "audio" | "ambos";
export interface VozConfig {
  enabled: boolean;
  voice_id: string | null;
  voice_name: string;
  whatsapp_mode: VozModo;
  portal_enabled: boolean;
}

/** Chama a função de voz e devolve uma URL de áudio local (blob). */
export async function gerarAudioVoz(body: Record<string, unknown>): Promise<string> {
  const { data: s } = await supabase.auth.getSession();
  const res = await fetch(`https://${import.meta.env.VITE_SUPABASE_PROJECT_ID}.supabase.co/functions/v1/voice-tts`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${s.session?.access_token ?? ""}`,
    },
    body: JSON.stringify(body),
  });
  const type = res.headers.get("content-type") || "";
  if (!res.ok || !type.startsWith("audio/")) {
    const j = await res.json().catch(() => ({}));
    throw new Error(j?.error || "Não foi possível gerar o áudio.");
  }
  return URL.createObjectURL(await res.blob());
}

export async function buscarVozPorNome(voiceName: string): Promise<string> {
  const { data, error } = await supabase.functions.invoke("voice-tts", { body: { action: "find_voice", voiceName } });
  if (error) {
    const t = await (error as any).context?.json?.().catch(() => null);
    throw new Error(t?.error || "Voz não encontrada.");
  }
  return (data as any).voiceId;
}
