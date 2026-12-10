// Client-side text extraction for chat attachments.
// PDF: unpdf (zero-config, Vite-friendly, sem worker externo)
// DOCX: mammoth
// TXT/MD: FileReader.readAsText

export async function extractPdfText(file: File): Promise<string> {
  const { extractText, getDocumentProxy } = await import("unpdf");
  const buf = new Uint8Array(await file.arrayBuffer());
  const pdf = await getDocumentProxy(buf);
  const { text } = await extractText(pdf, { mergePages: true });
  return (Array.isArray(text) ? text.join("\n\n") : text).trim();
}

export async function extractDocxText(file: File): Promise<string> {
  const mammoth = await import("mammoth/mammoth.browser");
  const buf = await file.arrayBuffer();
  const { value } = await (mammoth as any).extractRawText({ arrayBuffer: buf });
  return (value || "").trim();
}

export async function extractPlainText(file: File): Promise<string> {
  return await file.text();
}

export async function fileToDataUrl(file: File): Promise<string> {
  return await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}

export type Attachment =
  | { kind: "text"; name: string; mime: string; text: string; aviso?: string | null }
  | { kind: "image"; name: string; mime: string; dataUrl: string; file?: File; text?: string };

/** Texto puro: lido aqui mesmo, sem servidor. */
const TEXTO_LOCAL = /\.(txt|md|markdown|csv|tsv|json|xml|log|html?|srt|vtt)$/i;

export interface LeituraServidor {
  ok: boolean;
  texto?: string;
  tipo?: string;
  paginas?: number | null;
  ocr?: boolean;
  aviso?: string | null;
  motivo?: string;
  error?: string;
}

/**
 * Leitura pelo servidor (função ia-ler-anexo): o GPT extrai o conteúdo de
 * qualquer formato — PDF (inclusive escaneado), imagem/foto/manuscrito, Word
 * (.docx/.doc), planilhas, apresentações, LibreOffice, RTF, áudio e vídeo.
 */
export async function lerNoServidor(file: File, paginaInicial?: number): Promise<LeituraServidor> {
  const { supabase } = await import("@/integrations/supabase/client");
  const session = await supabase.auth.getSession();
  const token = session.data.session?.access_token;
  const fd = new FormData();
  fd.append("file", file, file.name);
  if (paginaInicial) fd.append("pagina_inicial", String(paginaInicial));
  const resp = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/ia-ler-anexo`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: fd,
  });
  const data = (await resp.json().catch(() => ({}))) as LeituraServidor;
  if (!resp.ok) throw new Error(data.error || `Falha ao ler ${file.name} (${resp.status})`);
  return data;
}

/** Tamanho máximo aceito por arquivo (arquivos grandes são divididos antes de ler). */
export const MAX_ANEXO_BYTES = 300 * 1024 * 1024;

type Progresso = (msg: string) => void;

const EXT_OFFICE = /\.(docx|xlsx|xlsm|pptx|odt|ods|odp)$/i;
const EXT_MIDIA = /\.(mp3|m4a|ogg|oga|opus|wav|webm|mp4|mpeg|mpga|aac|flac|mov)$/i;

/** Lê pelo servidor dividindo o arquivo quando ele é grande demais para uma chamada. */
async function lerGrandeNoServidor(file: File, onProgresso?: Progresso): Promise<LeituraServidor> {
  const g = await import("@/lib/anexoGrande");
  const mime = file.type || "";
  const ehPdf = mime === "application/pdf" || /\.pdf$/i.test(file.name);
  const ehMidia = mime.startsWith("audio/") || mime.startsWith("video/") || EXT_MIDIA.test(file.name);

  if (ehPdf) {
    const paginas = await g.contarPaginasPdf(file).catch(() => 0);
    if (file.size > g.LIMITE_ENVIO || paginas > g.PAGINAS_POR_PARTE) {
      onProgresso?.(`Dividindo ${file.name}…`);
      const partes = await g.dividirPdf(file);
      let feitas = 0;
      const lidas = await g.emParalelo(partes, 2, async (p) => {
        const r = await lerNoServidor(p.arquivo, p.paginaInicial).catch(
          (e): LeituraServidor => ({ ok: false, motivo: e?.message || String(e) }),
        );
        feitas++;
        onProgresso?.(`Lendo ${file.name}: parte ${feitas} de ${partes.length}…`);
        return r;
      });
      const textos = lidas.map((r) => (r.ok && r.texto ? r.texto : "")).filter(Boolean);
      const falhas = lidas.filter((r) => !r.ok || !r.texto).length;
      if (!textos.length) return { ok: false, motivo: lidas[0]?.motivo || "Não foi possível ler o PDF." };
      return {
        ok: true,
        tipo: "pdf",
        paginas,
        texto: textos.join("\n\n"),
        aviso: falhas ? `${falhas} de ${partes.length} partes sem texto legível.` : lidas.find((r) => r.aviso)?.aviso ?? null,
      };
    }
  }

  if (ehMidia && file.size > 24 * 1024 * 1024) {
    onProgresso?.(`Preparando o áudio de ${file.name}…`);
    const trechos = await g.fatiarAudio(file);
    let feitos = 0;
    const lidas = await g.emParalelo(trechos, 2, async (t) => {
      const r = await lerNoServidor(t).catch(
        (e): LeituraServidor => ({ ok: false, motivo: e?.message || String(e) }),
      );
      feitos++;
      onProgresso?.(`Transcrevendo ${file.name}: trecho ${feitos} de ${trechos.length}…`);
      return r;
    });
    const textos = lidas.map((r, i) => (r.ok && r.texto ? `[Trecho ${i + 1} — a partir de ${i * 10} min]\n${r.texto.replace(/^Transcrição do áudio\/vídeo:\n/, "")}` : "")).filter(Boolean);
    if (!textos.length) return { ok: false, motivo: lidas[0]?.motivo || "Nenhuma fala detectada." };
    return { ok: true, tipo: "midia", texto: `Transcrição do áudio/vídeo:\n${textos.join("\n\n")}`, aviso: null };
  }

  if (file.size > g.LIMITE_ENVIO) {
    if (mime.startsWith("image/")) {
      onProgresso?.(`Reduzindo ${file.name}…`);
      return lerNoServidor(await g.reduzirImagem(file));
    }
    if (EXT_OFFICE.test(file.name)) {
      onProgresso?.(`Preparando ${file.name}…`);
      const leve = await g.semMidiasEmbutidas(file);
      if (leve.size > g.LIMITE_ENVIO) throw new Error(`${file.name} continua grande demais mesmo sem as imagens. Salve em PDF e anexe.`);
      const r = await lerNoServidor(leve);
      return { ...r, aviso: r.aviso || "Imagens embutidas no arquivo não foram lidas (arquivo muito grande)." };
    }
    throw new Error(`${file.name} é grande demais para este formato. Salve em PDF e anexe.`);
  }

  onProgresso?.(`Lendo ${file.name}…`);
  return lerNoServidor(file);
}

export async function processFile(file: File, onProgresso?: Progresso): Promise<Attachment> {
  const name = file.name;
  const mime = file.type || "";
  if (file.size > MAX_ANEXO_BYTES) throw new Error(`máximo ${MAX_ANEXO_BYTES / 1024 / 1024} MB por arquivo`);

  if (mime.startsWith("image/")) {
    // Foto pesada: a cópia que vai para o modelo é reduzida (os modelos recusam imagens enormes).
    let paraModelo = file;
    if (file.size > 4 * 1024 * 1024) {
      try {
        const { reduzirImagem } = await import("@/lib/anexoGrande");
        paraModelo = await reduzirImagem(file, 2000);
      } catch { /* segue com a original */ }
    }
    const dataUrl = await fileToDataUrl(paraModelo);
    // O GPT transcreve o texto da imagem (documento fotografado, print, manuscrito);
    // a imagem continua indo junto para modelos que enxergam imagem.
    let text: string | undefined;
    try {
      const r = await lerGrandeNoServidor(file, onProgresso);
      if (r.ok && r.texto) text = r.texto;
    } catch (e) {
      console.warn("[fileExtract] leitura da imagem falhou", e);
    }
    return { kind: "image", name, mime: paraModelo.type || mime, dataUrl, file: paraModelo, text };
  }

  if (mime.startsWith("text/") || TEXTO_LOCAL.test(name)) {
    const text = await extractPlainText(file);
    return { kind: "text", name, mime: mime || "text/plain", text };
  }

  // Todo o resto vai para o servidor (PDF, Word, planilha, áudio, etc.).
  try {
    const r = await lerGrandeNoServidor(file, onProgresso);
    if (r.ok && r.texto) {
      return { kind: "text", name, mime: r.tipo || mime, text: r.texto, aviso: r.aviso ?? null };
    }
    if (!r.ok) throw new Error(r.motivo || `Não foi possível ler ${name}`);
  } catch (e) {
    // Sem servidor: PDF e DOCX ainda podem ser lidos aqui (sem OCR).
    if (mime === "application/pdf" || /\.pdf$/i.test(name)) {
      const text = await extractPdfText(file);
      if (text.trim()) return { kind: "text", name, mime: "application/pdf", text, aviso: "Lido sem OCR (servidor indisponível)." };
    } else if (/\.docx$/i.test(name) || mime.includes("wordprocessingml")) {
      const text = await extractDocxText(file);
      if (text.trim()) return { kind: "text", name, mime: "docx", text };
    }
    throw e;
  }
  throw new Error(`Não foi possível ler ${name}`);
}
