/**
 * Helper compartilhado de Text-to-Speech (ElevenLabs) para respostas de voz
 * no WhatsApp (voz clonada da Dra. Sueli).
 *
 * Regras:
 * - Chave: ELEVENLABS_VOICE_API_KEY; se ausente, cai para ELEVENLABS_API_KEY
 *   (a mesma já usada na transcrição). Nunca lança erro por falta de chave.
 * - Se faltar chave ou voice_id, ou se a API falhar, retorna null e registra
 *   o motivo no log — o chamador deve cair para a resposta em texto.
 * - Saída em MP3 (mp3_44100_128), aceito pela Z-API em /send-audio.
 */

import { encode as base64Encode } from "https://deno.land/std@0.168.0/encoding/base64.ts";

export interface TtsResult {
  /** Base64 puro (sem prefixo data:), pronto para montar data URI. */
  base64: string;
  /** Data URI completo (data:audio/mpeg;base64,...). */
  dataUri: string;
  mime: string;
}

function getApiKey(): string | null {
  return (
    Deno.env.get("ELEVENLABS_VOICE_API_KEY") ||
    Deno.env.get("ELEVENLABS_API_KEY") ||
    null
  );
}

/** true quando existe chave configurada (sem revelar o valor). */
export function hasElevenLabsKey(): boolean {
  return Boolean(getApiKey());
}

/**
 * Gera áudio a partir de texto. Retorna null (sem lançar) quando:
 * - falta chave de API ou voice_id;
 * - o texto está vazio;
 * - a API do ElevenLabs falha.
 */
export async function synthesizeSpeech(
  text: string,
  voiceId: string | null | undefined,
): Promise<TtsResult | null> {
  const apiKey = getApiKey();
  if (!apiKey) {
    console.warn("[elevenlabs-tts] sem chave (ELEVENLABS_VOICE_API_KEY/ELEVENLABS_API_KEY) — caindo para texto");
    return null;
  }
  if (!voiceId) {
    console.warn("[elevenlabs-tts] voice_id não configurado — caindo para texto");
    return null;
  }
  const cleanText = (text || "").trim();
  if (!cleanText) {
    console.warn("[elevenlabs-tts] texto vazio — caindo para texto");
    return null;
  }

  try {
    const res = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`,
      {
        method: "POST",
        headers: {
          "xi-api-key": apiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          text: cleanText,
          model_id: "eleven_multilingual_v2",
          voice_settings: {
            stability: 0.5,
            similarity_boost: 0.75,
            style: 0.3,
            use_speaker_boost: true,
            speed: 1.0,
          },
        }),
      },
    );

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      console.error(`[elevenlabs-tts] API falhou [${res.status}]: ${errBody.slice(0, 500)}`);
      return null;
    }

    const buf = new Uint8Array(await res.arrayBuffer());
    if (!buf.length) {
      console.error("[elevenlabs-tts] resposta sem áudio");
      return null;
    }
    const base64 = base64Encode(buf.buffer as ArrayBuffer);
    return {
      base64,
      dataUri: `data:audio/mpeg;base64,${base64}`,
      mime: "audio/mpeg",
    };
  } catch (e) {
    console.error("[elevenlabs-tts] exceção:", e);
    return null;
  }
}

/**
 * Voz Sueli: usa o código salvo em voice_reply_settings; se vazio, procura na
 * conta ElevenLabs uma voz com o nome configurado (padrão "Sueli") e salva.
 */
// deno-lint-ignore no-explicit-any
export async function resolveSueliVoiceId(admin: any): Promise<string | null> {
  try {
    const { data: cfg } = await admin.from("voice_reply_settings").select("voice_id, voice_name").eq("id", 1).maybeSingle();
    if (cfg?.voice_id) return cfg.voice_id;
    const key = getApiKey();
    if (!key) return null;
    const r = await fetch("https://api.elevenlabs.io/v1/voices", { headers: { "xi-api-key": key } });
    if (!r.ok) { console.error("[elevenlabs-tts] voices", r.status); return null; }
    const d = await r.json();
    const n = String(cfg?.voice_name || "Sueli").toLowerCase();
    // deno-lint-ignore no-explicit-any
    const v = (d.voices || []).find((x: any) => String(x.name || "").toLowerCase().includes(n));
    if (!v?.voice_id) { console.warn("[elevenlabs-tts] voz Sueli não encontrada"); return null; }
    await admin.from("voice_reply_settings").update({ voice_id: v.voice_id, updated_at: new Date().toISOString() }).eq("id", 1);
    return v.voice_id;
  } catch (e) {
    console.error("[elevenlabs-tts] resolveSueliVoiceId", e);
    return null;
  }
}
