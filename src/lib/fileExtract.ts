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
export async function lerNoServidor(file: File): Promise<LeituraServidor> {
  const { supabase } = await import("@/integrations/supabase/client");
  const session = await supabase.auth.getSession();
  const token = session.data.session?.access_token;
  const fd = new FormData();
  fd.append("file", file, file.name);
  const resp = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/ia-ler-anexo`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: fd,
  });
  const data = (await resp.json().catch(() => ({}))) as LeituraServidor;
  if (!resp.ok) throw new Error(data.error || `Falha ao ler ${file.name} (${resp.status})`);
  return data;
}

export async function processFile(file: File): Promise<Attachment> {
  const name = file.name;
  const mime = file.type || "";

  if (mime.startsWith("image/")) {
    const dataUrl = await fileToDataUrl(file);
    // O GPT transcreve o texto da imagem (documento fotografado, print, manuscrito);
    // a imagem continua indo junto para modelos que enxergam imagem.
    let text: string | undefined;
    try {
      const r = await lerNoServidor(file);
      if (r.ok && r.texto) text = r.texto;
    } catch (e) {
      console.warn("[fileExtract] leitura da imagem falhou", e);
    }
    return { kind: "image", name, mime, dataUrl, file, text };
  }

  if (mime.startsWith("text/") || TEXTO_LOCAL.test(name)) {
    const text = await extractPlainText(file);
    return { kind: "text", name, mime: mime || "text/plain", text };
  }

  // Todo o resto vai para o servidor (PDF, Word, planilha, áudio, etc.).
  try {
    const r = await lerNoServidor(file);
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
