// docai/extract.ts — leitura do CONTEÚDO real dos arquivos (texto, OCR, planilhas).
import { chat, GatewayBlocked } from "./ai.ts";

export interface TrechoBruto {
  page: number | null;
  sheet?: string | null;
  text: string;
}

export interface Extracao {
  trechos: TrechoBruto[];
  chars: number;
  pages: number | null;
  ocrUsed: boolean;
  fileType: string;
  suportado: boolean;
  motivo?: string;
}

const OCR_MODEL = "google/gemini-3.7-flash";
const MAX_OCR_BYTES = 18 * 1024 * 1024;
const MAX_PDF_PAGES = 150;

export function tipoDeArquivo(nome: string, mime: string): string {
  const ext = (nome.split(".").pop() || "").toLowerCase();
  if (mime === "application/pdf" || ext === "pdf") return "pdf";
  if (mime.includes("wordprocessingml") || ext === "docx") return "docx";
  if (ext === "doc" || mime === "application/msword") return "doc";
  if (mime.includes("spreadsheetml") || ["xlsx", "xlsm", "xls"].includes(ext)) return "xlsx";
  if (ext === "csv" || mime === "text/csv") return "csv";
  if (mime.startsWith("image/") || ["png", "jpg", "jpeg", "webp", "gif", "bmp", "tif", "tiff", "heic"].includes(ext)) return "image";
  if (mime === "application/vnd.google-apps.document") return "gdoc";
  if (mime === "application/vnd.google-apps.spreadsheet") return "gsheet";
  if (mime === "application/vnd.google-apps.presentation") return "gslides";
  if (mime.includes("presentationml") || ext === "pptx") return "pptx";
  if (mime === "application/rtf" || ext === "rtf") return "rtf";
  if (mime.startsWith("text/") || ["txt", "md", "json", "xml", "html", "htm", "log"].includes(ext)) return "text";
  if (mime.startsWith("audio/") || mime.startsWith("video/")) return "midia";
  return ext || "desconhecido";
}

function limpar(t: string): string {
  return t
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, " ")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function decodificar(bytes: Uint8Array): string {
  try {
    const t = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
    // heurística: muitos caracteres de substituição => tenta latin1
    const ruins = (t.match(/\uFFFD/g) || []).length;
    if (ruins > t.length * 0.02) {
      return new TextDecoder("iso-8859-1").decode(bytes);
    }
    return t;
  } catch {
    return "";
  }
}

function stripHtml(t: string): string {
  return t
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<\/(p|div|tr|li|h[1-6])>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function base64(bytes: Uint8Array): string {
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

// ─────────── OCR / visão ───────────

/** OCR de PDF inteiro via modelo multimodal (documento nativo). */
async function ocrPdf(bytes: Uint8Array, nome: string, mime: string): Promise<string> {
  if (bytes.length > MAX_OCR_BYTES) throw new Error("PDF grande demais para OCR");
  const texto = await chat({
    model: OCR_MODEL,
    messages: [{
      role: "user",
      content: [
        {
          type: "text",
          text:
            "Transcreva FIELMENTE todo o texto deste documento, página por página, sem resumir, sem comentar e sem inventar. " +
            "Marque cada página com uma linha exatamente no formato '=== PÁGINA n ==='. Preserve tabelas em texto tabulado.",
        },
        {
          type: "file",
          file: { filename: nome, file_data: `data:${mime || "application/pdf"};base64,${base64(bytes)}` },
        },
      ],
    }],
  });
  return texto;
}

/** OCR de imagem via modelo multimodal. */
async function ocrImagem(bytes: Uint8Array, mime: string): Promise<string> {
  if (bytes.length > MAX_OCR_BYTES) throw new Error("Imagem grande demais para OCR");
  return await chat({
    model: OCR_MODEL,
    messages: [{
      role: "user",
      content: [
        {
          type: "text",
          text:
            "Transcreva FIELMENTE todo o texto visível nesta imagem, sem resumir nem comentar. " +
            "Se houver campos de formulário, transcreva como 'Campo: valor'. Se não houver texto, descreva objetivamente o que a imagem mostra em até 3 linhas.",
        },
        { type: "image_url", image_url: { url: `data:${mime || "image/jpeg"};base64,${base64(bytes)}` } },
      ],
    }],
  });
}

function paginasDeOcr(texto: string): TrechoBruto[] {
  const partes = texto.split(/^\s*={2,}\s*P[ÁA]GINA\s+(\d+)\s*={2,}\s*$/gim);
  if (partes.length <= 1) return [{ page: null, text: limpar(texto) }];
  const out: TrechoBruto[] = [];
  for (let i = 1; i < partes.length; i += 2) {
    const page = Number(partes[i]);
    const corpo = limpar(partes[i + 1] || "");
    if (corpo) out.push({ page: Number.isFinite(page) ? page : null, text: corpo });
  }
  return out.length ? out : [{ page: null, text: limpar(texto) }];
}

// ─────────── extratores por tipo ───────────

async function extrairPdf(bytes: Uint8Array, nome: string, mime: string): Promise<Extracao> {
  let paginas: string[] = [];
  let totalPaginas: number | null = null;
  try {
    const { extractText, getDocumentProxy } = await import("https://esm.sh/unpdf@0.12.1");
    const pdf = await getDocumentProxy(bytes);
    totalPaginas = pdf.numPages ?? null;
    const res = await extractText(pdf, { mergePages: false });
    paginas = (Array.isArray(res.text) ? res.text : [String(res.text)]).slice(0, MAX_PDF_PAGES);
  } catch (e) {
    console.warn("[docai/extract] unpdf falhou:", (e as Error).message);
  }

  const chars = paginas.join("").replace(/\s/g, "").length;
  const limiar = Math.max(120, (paginas.length || 1) * 60);
  if (chars >= limiar) {
    const trechos = paginas
      .map((t, i) => ({ page: i + 1, text: limpar(t) }))
      .filter((t) => t.text.length > 0);
    return {
      trechos,
      chars: trechos.reduce((s, t) => s + t.text.length, 0),
      pages: totalPaginas ?? trechos.length,
      ocrUsed: false, fileType: "pdf", suportado: true,
    };
  }

  // PDF escaneado → OCR
  const texto = await ocrPdf(bytes, nome, mime);
  const trechos = paginasDeOcr(texto).filter((t) => t.text.length > 0);
  return {
    trechos,
    chars: trechos.reduce((s, t) => s + t.text.length, 0),
    pages: totalPaginas ?? trechos.length,
    ocrUsed: true, fileType: "pdf", suportado: true,
  };
}

async function extrairDocx(bytes: Uint8Array): Promise<Extracao> {
  // docx = zip de XML. Extração própria (sem mammoth, que falha no runtime Deno)
  // preservando parágrafos, quebras de linha e células de tabela.
  const { unzip } = await import("https://esm.sh/fflate@0.8.2");
  const arquivos: Record<string, Uint8Array> = await new Promise((resolve, reject) => {
    unzip(bytes, (err: any, data: any) => (err ? reject(err) : resolve(data)));
  });
  const alvos = Object.keys(arquivos).filter((n) =>
    n === "word/document.xml" || /^word\/(header|footer)\d*\.xml$/.test(n)
  ).sort((a, b) => (a === "word/document.xml" ? -1 : b === "word/document.xml" ? 1 : a.localeCompare(b)));

  const partes: string[] = [];
  for (const alvo of alvos) {
    const xml = decodificar(arquivos[alvo]);
    const texto = xml
      .replace(/<w:tab[^>]*\/>/g, "\t")
      .replace(/<w:br[^>]*\/>/g, "\n")
      .replace(/<\/w:tc>/g, " | ")
      .replace(/<\/w:p>/g, "\n")
      .replace(/<[^>]+>/g, "")
      .replace(/&lt;/g, "<").replace(/&gt;/g, ">")
      .replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d)));
    const limpo = limpar(texto);
    if (limpo) partes.push(limpo);
  }
  const total = limpar(partes.join("\n\n"));
  return {
    trechos: total ? [{ page: null, text: total }] : [],
    chars: total.length, pages: null, ocrUsed: false, fileType: "docx", suportado: true,
  };
}


async function extrairPlanilha(bytes: Uint8Array, tipo: string): Promise<Extracao> {
  const XLSX = await import("https://esm.sh/xlsx@0.18.5");
  const wb = (XLSX as any).read(bytes, { type: "array" });
  const trechos: TrechoBruto[] = [];
  for (const nome of wb.SheetNames as string[]) {
    const csv: string = (XLSX as any).utils.sheet_to_csv(wb.Sheets[nome], { blankrows: false });
    const texto = limpar(csv);
    if (texto) trechos.push({ page: null, sheet: nome, text: `Aba: ${nome}\n${texto}` });
  }
  return {
    trechos, chars: trechos.reduce((s, t) => s + t.text.length, 0),
    pages: null, ocrUsed: false, fileType: tipo, suportado: true,
  };
}

async function extrairPptx(bytes: Uint8Array): Promise<Extracao> {
  // pptx = zip de XML; extrai o texto dos slides sem dependência extra pesada
  const { unzip } = await import("https://esm.sh/fflate@0.8.2");
  const arquivos: Record<string, Uint8Array> = await new Promise((resolve, reject) => {
    unzip(bytes, (err: any, data: any) => (err ? reject(err) : resolve(data)));
  });
  const slides = Object.keys(arquivos)
    .filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
    .sort((a, b) => Number(a.match(/(\d+)/)![1]) - Number(b.match(/(\d+)/)![1]));
  const trechos: TrechoBruto[] = [];
  for (let i = 0; i < slides.length; i++) {
    const xml = decodificar(arquivos[slides[i]]);
    const texto = limpar((xml.match(/<a:t>([\s\S]*?)<\/a:t>/g) || [])
      .map((m) => m.replace(/<[^>]+>/g, ""))
      .join("\n"));
    if (texto) trechos.push({ page: i + 1, text: texto });
  }
  return {
    trechos, chars: trechos.reduce((s, t) => s + t.text.length, 0),
    pages: slides.length, ocrUsed: false, fileType: "pptx", suportado: true,
  };
}

/**
 * Extrai o conteúdo textual real de um arquivo.
 * Lança GatewayBlocked quando a IA (OCR) está bloqueada — o chamador deve pausar o motor.
 */
export async function extrairConteudo(
  bytes: Uint8Array,
  nome: string,
  mime: string,
): Promise<Extracao> {
  const tipo = tipoDeArquivo(nome, mime);
  const vazio = (motivo: string): Extracao => ({
    trechos: [], chars: 0, pages: null, ocrUsed: false, fileType: tipo, suportado: false, motivo,
  });

  if (!bytes.length) return vazio("Arquivo vazio");

  switch (tipo) {
    case "pdf":
      return await extrairPdf(bytes, nome, mime);
    case "docx":
      return await extrairDocx(bytes);
    case "xlsx":
    case "gsheet":
      if (tipo === "gsheet") break; // exportado como csv pelo Drive
      return await extrairPlanilha(bytes, tipo);
    case "pptx":
      return await extrairPptx(bytes);
    case "image": {
      const texto = limpar(await ocrImagem(bytes, mime));
      return {
        trechos: texto ? [{ page: 1, text: texto }] : [],
        chars: texto.length, pages: 1, ocrUsed: true, fileType: "image", suportado: true,
      };
    }
    case "doc":
    case "rtf": {
      // sem parser nativo: aproveita o texto legível embutido
      const cru = decodificar(bytes).replace(/[^\x09\x0A\x0D\x20-\x7E\u00A0-\u024F]/g, " ");
      const texto = limpar(cru);
      if (texto.replace(/\s/g, "").length < 200) return vazio(`Formato ${tipo} legado sem texto legível — converta para PDF ou DOCX`);
      return { trechos: [{ page: null, text: texto }], chars: texto.length, pages: null, ocrUsed: false, fileType: tipo, suportado: true };
    }
    case "midia":
      return vazio("Áudio/vídeo não é indexado");
  }

  // texto puro, csv, exportações do Google (gdoc/gslides => text/plain, gsheet => csv)
  const cru = decodificar(bytes);
  if (!cru.trim()) return vazio("Sem texto extraível");
  const texto = limpar(/^\s*</.test(cru) || /<\/(html|body|p|div)>/i.test(cru) ? stripHtml(cru) : cru);
  if (!texto) return vazio("Sem texto extraível");
  return {
    trechos: [{ page: null, text: texto }],
    chars: texto.length, pages: null, ocrUsed: false, fileType: tipo, suportado: true,
  };
}

export { GatewayBlocked };
