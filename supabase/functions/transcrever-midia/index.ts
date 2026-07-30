// Transcreve uma parte de áudio (WAV) enviada pelo cliente.
// Nada é armazenado: o áudio vive apenas em memória durante a requisição.
import { requireApprovedUser, corsHeaders } from "../_shared/auth.ts";

const MAX_BYTES = 25 * 1024 * 1024; // limite do provedor
const PRIMARY_MODEL = "openai/gpt-4o-transcribe";
const SECONDARY_MODEL = "openai/gpt-4o-mini-transcribe";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function waitFromHeader(resp: Response, fallback: number) {
  const ra = Number(resp.headers.get("retry-after"));
  return Number.isFinite(ra) && ra > 0 ? Math.min(ra * 1000, 20000) : fallback;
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
    const mk = () => new File([bytes], "parte.wav", { type: "audio/wav" });

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");

    let ultimoStatus = 0;
    let ultimaFonte = "";

    // Tentativa via Lovable AI Gateway (dois modelos, com backoff em 429)
    async function viaGateway(model: string) {
      if (!LOVABLE_API_KEY) return null;
      const esperas = [1500, 4000, 8000];
      for (let i = 0; i <= esperas.length; i++) {
        const fd = new FormData();
        fd.append("model", model);
        fd.append("file", mk(), "parte.wav");
        fd.append("language", "pt");
        const resp = await fetch("https://ai.gateway.lovable.dev/v1/audio/transcriptions", {
          method: "POST",
          headers: { Authorization: `Bearer ${LOVABLE_API_KEY}` },
          body: fd,
        });
        if (resp.ok) {
          const data = await resp.json();
          return { text: data?.text ?? "", modelo: model };
        }
        ultimoStatus = resp.status;
        ultimaFonte = "gateway";
        console.error("[transcrever-midia] gateway", model, resp.status, await resp.text());
        if (resp.status === 429 && i < esperas.length) {
          await sleep(waitFromHeader(resp, esperas[i]));
          continue;
        }
        return null;
      }
      return null;
    }

    // Tentativa via OpenAI Whisper direto (com backoff em 429)
    async function viaWhisper() {
      if (!OPENAI_API_KEY) return null;
      const esperas = [2000, 5000, 10000];
      for (let i = 0; i <= esperas.length; i++) {
        const fd = new FormData();
        fd.append("file", mk(), "parte.wav");
        fd.append("model", "whisper-1");
        fd.append("language", "pt");
        fd.append("response_format", "json");
        const resp = await fetch("https://api.openai.com/v1/audio/transcriptions", {
          method: "POST",
          headers: { Authorization: `Bearer ${OPENAI_API_KEY}` },
          body: fd,
        });
        if (resp.ok) {
          const data = await resp.json();
          return { text: data?.text ?? "", modelo: "whisper-1" };
        }
        ultimoStatus = resp.status;
        ultimaFonte = "openai";
        console.error("[transcrever-midia] whisper", resp.status, await resp.text());
        if (resp.status === 429 && i < esperas.length) {
          await sleep(waitFromHeader(resp, esperas[i]));
          continue;
        }
        return null;
      }
      return null;
    }

    const resultado =
      (await viaGateway(PRIMARY_MODEL)) ??
      (await viaWhisper()) ??
      (await viaGateway(SECONDARY_MODEL));

    if (resultado) return json(resultado);

    if (ultimoStatus === 402) {
      return json({ error: "Créditos de IA esgotados. Adicione créditos para continuar." }, 402);
    }
    if (ultimoStatus === 429) {
      const detalhe =
        ultimaFonte === "openai"
          ? "A chave OpenAI do escritório também está sem cota no momento."
          : "O serviço de IA está com muitas requisições agora.";
      return json({ error: `Limite de requisições atingido. ${detalhe} Tente novamente em alguns minutos.` }, 429);
    }
    return json({ error: `Falha na transcrição (${ultimoStatus || 500})` }, 500);
  } catch (e) {
    console.error("[transcrever-midia]", e);
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
});
