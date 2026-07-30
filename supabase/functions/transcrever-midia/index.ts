// Transcreve uma parte de áudio (WAV) enviada pelo cliente.
// Nada é armazenado: o áudio vive apenas em memória durante a requisição.
import { requireApprovedUser, corsHeaders } from "../_shared/auth.ts";

const MAX_BYTES = 25 * 1024 * 1024; // limite do provedor
const PRIMARY_MODEL = "openai/gpt-4o-transcribe";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    await requireApprovedUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  try {
    const form = await req.formData();
    const audio = form.get("audio");
    if (!(audio instanceof File || audio instanceof Blob)) {
      return json({ error: "Campo 'audio' obrigatório" }, 400);
    }
    if (audio.size === 0) return json({ error: "Áudio vazio" }, 400);
    if (audio.size > MAX_BYTES) {
      return json({ error: "Parte de áudio maior que 25 MB" }, 400);
    }

    const bytes = new Uint8Array(await (audio as Blob).arrayBuffer());
    const file = new File([bytes], "parte.wav", { type: "audio/wav" });

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");

    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

    // 1) Lovable AI Gateway (com retentativas em caso de limite de requisições)
    if (LOVABLE_API_KEY) {
      const delays = [2000, 5000, 10000, 20000];
      let lastStatus = 0;
      let lastErr = "";
      for (let attempt = 0; attempt <= delays.length; attempt++) {
        const fd = new FormData();
        fd.append("model", PRIMARY_MODEL);
        fd.append("file", file, "parte.wav");
        fd.append("language", "pt");
        const resp = await fetch("https://ai.gateway.lovable.dev/v1/audio/transcriptions", {
          method: "POST",
          headers: { Authorization: `Bearer ${LOVABLE_API_KEY}` },
          body: fd,
        });
        if (resp.ok) {
          const data = await resp.json();
          return json({ text: data?.text ?? "", modelo: PRIMARY_MODEL });
        }
        lastStatus = resp.status;
        lastErr = await resp.text();
        console.error("[transcrever-midia] gateway", resp.status, lastErr, "tentativa", attempt + 1);
        if (resp.status === 429 && attempt < delays.length && !OPENAI_API_KEY) {
          const retryAfter = Number(resp.headers.get("retry-after"));
          await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter * 1000, 20000) : delays[attempt]);
          continue;
        }
        break;
      }
      if (!OPENAI_API_KEY) {
        if (lastStatus === 429) {
          return json({ error: "Limite de requisições da IA atingido. Aguarde cerca de 1 minuto e tente novamente (arquivos longos consomem várias chamadas)." }, 429);
        }
        if (lastStatus === 402) return json({ error: "Créditos de IA esgotados. Adicione créditos para continuar." }, 402);
        return json({ error: `Falha na transcrição (${lastStatus})` }, 500);
      }
      // Com chave OpenAI, seguimos para o fallback abaixo (inclusive em 402/429)
    }


    // 2) Fallback: OpenAI Whisper direto
    if (!OPENAI_API_KEY) return json({ error: "Nenhuma chave de transcrição configurada" }, 500);
    const fd2 = new FormData();
    fd2.append("file", file, "parte.wav");
    fd2.append("model", "whisper-1");
    fd2.append("language", "pt");
    fd2.append("response_format", "json");
    const resp2 = await fetch("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${OPENAI_API_KEY}` },
      body: fd2,
    });
    if (!resp2.ok) {
      const t = await resp2.text();
      console.error("[transcrever-midia] whisper", resp2.status, t);
      return json({ error: `Falha na transcrição (${resp2.status})` }, 500);
    }
    const data2 = await resp2.json();
    return json({ text: data2?.text ?? "", modelo: "whisper-1" });
  } catch (e) {
    console.error("[transcrever-midia]", e);
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
});
