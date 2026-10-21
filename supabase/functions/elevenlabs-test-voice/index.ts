// Gera um áudio curto de teste com a voz clonada (ElevenLabs) e devolve
// o binário para tocar na tela de configuração do agente de WhatsApp.
// Requer usuário autenticado/aprovado. Nunca revela a chave.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { requireApprovedUser } from "../_shared/auth.ts";
import { synthesizeSpeech, hasElevenLabsKey } from "../_shared/elevenlabs-tts.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-service-role-key",
};

const TEST_TEXT = "Olá, aqui é a Dra. Sueli. Este é um teste da minha voz.";

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    await requireApprovedUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  try {
    const body = await req.json().catch(() => ({}));
    const voiceId = String(body?.voiceId || "").trim();

    if (!hasElevenLabsKey()) {
      return new Response(
        JSON.stringify({
          error:
            "Chave do ElevenLabs não configurada. Cadastre ELEVENLABS_VOICE_API_KEY nos segredos do projeto.",
        }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }
    if (!voiceId) {
      return new Response(
        JSON.stringify({ error: "Informe o ID da voz (ElevenLabs) antes de testar." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const tts = await synthesizeSpeech(TEST_TEXT, voiceId);
    if (!tts) {
      return new Response(
        JSON.stringify({
          error:
            "Não foi possível gerar o áudio. Confira a chave de API e o ID da voz no ElevenLabs.",
        }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Devolve o áudio em binário para tocar direto na tela.
    const bin = Uint8Array.from(atob(tts.base64), (c) => c.charCodeAt(0));
    return new Response(bin, {
      headers: {
        ...corsHeaders,
        "Content-Type": tts.mime,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    console.error("[elevenlabs-test-voice]", e);
    return new Response(JSON.stringify({ error: String((e as Error)?.message || e) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
