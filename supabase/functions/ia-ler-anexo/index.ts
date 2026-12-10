/**
 * Leitura de anexos do chat dos Agentes de IA.
 *
 * O arquivo chega aqui (multipart, campo "file"), o GPT/OpenAI extrai o
 * conteúdo — texto do PDF, OCR de página escaneada/foto/manuscrito, Word,
 * planilha, apresentação, LibreOffice, áudio/vídeo (transcrição) — e devolve
 * o texto. O chat entrega esse texto ao agente (Claude ou outro) junto da
 * pergunta. O arquivo não é guardado.
 */
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { requireApprovedUser } from "../_shared/auth.ts";
import { extrairConteudo, tipoDeArquivo } from "../_shared/docai/extract.ts";
import { GatewayBlocked } from "../_shared/docai/ai.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const MAX_BYTES = 30 * 1024 * 1024;
const MAX_TEXTO = 400_000;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Use POST" }, 405);

  try {
    await requireApprovedUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  let nome = "arquivo";
  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!file || typeof file === "string") return json({ error: "Envie o arquivo no campo 'file'." }, 400);
    nome = (file as File).name || "arquivo";
    const mime = (file as File).type || "";
    if ((file as File).size > MAX_BYTES) {
      return json({ error: `Arquivo acima de ${MAX_BYTES / 1024 / 1024} MB.` }, 413);
    }
    const bytes = new Uint8Array(await (file as File).arrayBuffer());
    // Parte de um PDF maior dividido no navegador: numera as páginas como no original.
    const inicial = Math.max(1, Math.min(100000, Number(form.get("pagina_inicial")) || 1));
    const parteDeOutro = form.get("pagina_inicial") != null;

    const ext = await extrairConteudo(bytes, nome, mime);
    if (!ext.suportado || !ext.trechos.length) {
      return json({
        ok: false,
        nome,
        tipo: ext.fileType || tipoDeArquivo(nome, mime),
        motivo: ext.motivo || "Não foi possível extrair conteúdo deste arquivo.",
      });
    }

    let texto = ext.trechos
      .map((t) => {
        const rotulo = t.sheet
          ? ""
          : t.page != null && ((ext.pages ?? 0) > 1 || parteDeOutro)
          ? `--- Página ${t.page + inicial - 1} ---\n`
          : "";
        return rotulo + t.text;
      })
      .join("\n\n");
    let truncado = false;
    if (texto.length > MAX_TEXTO) {
      texto = texto.slice(0, MAX_TEXTO);
      truncado = true;
    }

    return json({
      ok: true,
      nome,
      tipo: ext.fileType,
      paginas: ext.pages,
      ocr: ext.ocrUsed,
      caracteres: texto.length,
      truncado,
      aviso: ext.motivo || (truncado ? `Documento muito longo: enviados os primeiros ${MAX_TEXTO.toLocaleString("pt-BR")} caracteres.` : null),
      texto,
    });
  } catch (e) {
    if (e instanceof GatewayBlocked) {
      return json({ error: `A leitura por IA está indisponível agora (${e.status}). Verifique os créditos/chave da OpenAI.` }, 503);
    }
    console.error("[ia-ler-anexo]", nome, e);
    return json({ error: `Falha ao ler ${nome}: ${(e as Error)?.message || e}` }, 500);
  }
});
