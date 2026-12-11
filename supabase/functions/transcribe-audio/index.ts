// Edge function: transcribe-audio
// Receives an audio blob and returns transcribed text using OpenAI Whisper.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import { requireApprovedUser } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }


  // Onda 2 — guardião de autenticação centralizado
  try {
    await requireApprovedUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );
    const { data: userData, error: userErr } = await supabase.auth.getUser();
    if (userErr || !userData?.user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");
    if (!OPENAI_API_KEY) {
      return new Response(
        JSON.stringify({ error: "OPENAI_API_KEY não configurada" }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const inFormData = await req.formData();
    const audio: any = inFormData.get("audio");
    if (!audio || !(audio instanceof File || audio instanceof Blob)) {
      return new Response(JSON.stringify({ error: "Campo 'audio' obrigatório" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // OpenAI espera um File com nome/extensão. Garantimos um nome válido.
    const filename =
      (audio as File).name && (audio as File).name.includes(".")
        ? (audio as File).name
        : "audio.webm";
    const file = new File([await (audio as Blob).arrayBuffer()], filename, {
      type: (audio as Blob).type || "audio/webm",
    });

    const apiForm = new FormData();
    apiForm.append("file", file);
    apiForm.append("model", "whisper-1");
    apiForm.append("language", "pt");
    apiForm.append("response_format", "json");

    const aiResp = await fetch(
      "https://api.openai.com/v1/audio/transcriptions",
      {
        method: "POST",
        headers: { Authorization: `Bearer ${OPENAI_API_KEY}` },
        body: apiForm,
      }
    );

    if (!aiResp.ok) {
      const t = await aiResp.text();
      console.error("Whisper error:", aiResp.status, t);
      return new Response(
        JSON.stringify({ error: `Erro Whisper (${aiResp.status})` }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const data = await aiResp.json();
    return new Response(JSON.stringify({ text: data.text ?? "" }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("transcribe-audio error", e);
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : String(e) }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});
