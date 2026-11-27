/**
 * Importação de arquivos existentes (DOCX, PDF, TXT) para HTML de modelo.
 *
 * Prioridade DOCX: o mammoth é configurado para preservar o máximo de
 * formatação (negrito, itálico, sublinhado, alinhamento, listas, tabelas e
 * imagens embutidas como data URI). Nada de texto puro.
 */
import mammoth from "mammoth/mammoth.browser";
import JSZip from "jszip";

export interface ArquivoImportado {
  html: string;
  nomeArquivo: string;
  extensao: "docx" | "pdf" | "txt";
  temImagem: boolean;
  temTabela: boolean;
  temCabecalhoRodape: boolean;
  paragrafos: number;
  /** Texto foi reconhecido por OCR (PDF escaneado, sem camada de texto). */
  ocrAplicado?: boolean;
}

export const MAX_BYTES_MODELO = 25 * 1024 * 1024;

/** Progresso opcional (usado no OCR, que é demorado). */
export type ProgressoImportacao = (pct: number, label?: string) => void;


const MAPA_ESTILOS = [
  "p[style-name='Title'] => h1.titulo:fresh",
  "p[style-name='Subtitle'] => h2:fresh",
  "p[style-name='Heading 1'] => h1:fresh",
  "p[style-name='Heading 2'] => h2:fresh",
  "p[style-name='Heading 3'] => h3:fresh",
  "u => u",
  "strike => s",
];

function escaparHtml(txt: string): string {
  return txt
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/** Alinhamento/recuo vêm no atributo style do docx original quando possível. */
async function importarDocx(file: File): Promise<{ html: string; temCabecalhoRodape: boolean }> {
  const arrayBuffer = await file.arrayBuffer();

  const resultado = await mammoth.convertToHtml(
    { arrayBuffer },
    {
      styleMap: MAPA_ESTILOS,
      includeDefaultStyleMap: true,
      convertImage: mammoth.images.imgElement(async (image) => {
        const base64 = await image.read("base64");
        return { src: `data:${image.contentType};base64,${base64}` };
      }),
    }
  );

  // Cabeçalho/rodapé não são convertidos pelo mammoth; detectamos no pacote.
  let temCabecalhoRodape = false;
  try {
    const zip = await JSZip.loadAsync(arrayBuffer);
    temCabecalhoRodape = Object.keys(zip.files).some((n) =>
      /word\/(header|footer)\d*\.xml$/i.test(n)
    );
  } catch {
    temCabecalhoRodape = false;
  }

  return { html: resultado.value || "", temCabecalhoRodape };
}

const linhasParaHtml = (linhas: string[]) =>
  linhas.map((l) => (l ? `<p>${escaparHtml(l)}</p>` : "<p><br></p>")).join("");

/** Quantidade de texto real (sem tags) — usada para detectar PDF escaneado. */
function textoUtil(html: string): number {
  return html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().length;
}

async function importarPdf(
  file: File,
  onProgress?: ProgressoImportacao,
): Promise<{ html: string; ocrAplicado: boolean }> {
  const pdfjs: any = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const worker = await import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url");
  pdfjs.GlobalWorkerOptions.workerSrc = (worker as any).default;

  onProgress?.(5, "Lendo o PDF");
  let doc: any;
  try {
    doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  } catch (e) {
    // Depois de uma nova publicação o arquivo do leitor de PDF antigo some ("fake worker failed" /
    // "dynamically imported module"): explicar em vez de mostrar o erro técnico.
    const msg = String((e as Error)?.message || e);
    if (/fake worker|dynamically imported module|importing a module script/i.test(msg)) {
      throw new Error("O sistema foi atualizado. Recarregue a página (F5) e importe o arquivo de novo.");
    }
    if (/password/i.test(msg)) throw new Error("Este PDF está protegido por senha. Remova a senha no RotaDoc e importe de novo.");
    throw e;
  }
  const blocos: string[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const conteudo = await page.getTextContent();
    let linha = "";
    let ultimoY: number | null = null;
    const linhas: string[] = [];
    for (const item of conteudo.items as any[]) {
      const y = Math.round(item.transform?.[5] ?? 0);
      if (ultimoY !== null && Math.abs(y - ultimoY) > 3) {
        if (linha.trim()) linhas.push(linha.trim());
        linha = "";
      }
      linha += item.str ?? "";
      ultimoY = y;
    }
    if (linha.trim()) linhas.push(linha.trim());
    blocos.push(...linhas);
    if (p < doc.numPages) blocos.push("");
    onProgress?.(5 + (p / doc.numPages) * 15, `Extraindo texto ${p}/${doc.numPages}`);
  }

  const html = linhasParaHtml(blocos);
  // PDF escaneado (imagem): não há camada de texto — cai para OCR no navegador.
  if (textoUtil(html) >= 40) return { html, ocrAplicado: false };

  onProgress?.(20, "PDF sem texto: reconhecendo por OCR…");
  const { ocrTextoPorPagina } = await import("@/lib/rotadoc-ops");
  const paginas = await ocrTextoPorPagina(file, (pct, label) =>
    onProgress?.(20 + pct * 0.8, label),
  );
  const ocrLinhas: string[] = [];
  paginas.forEach((linhas, i) => {
    ocrLinhas.push(...linhas);
    if (i < paginas.length - 1) ocrLinhas.push("");
  });
  const htmlOcr = linhasParaHtml(ocrLinhas);
  if (textoUtil(htmlOcr) < 20) {
    throw new Error(
      "Este PDF não tem texto reconhecível (parece uma imagem de baixa qualidade). Envie o arquivo em DOCX ou um PDF com texto.",
    );
  }
  return { html: htmlOcr, ocrAplicado: true };
}


async function importarTxt(file: File): Promise<string> {
  const texto = await file.text();
  return texto
    .split(/\r?\n/)
    .map((l) => (l.trim() ? `<p>${escaparHtml(l)}</p>` : "<p><br></p>"))
    .join("");
}

export function extensaoDoArquivo(nome: string): "docx" | "pdf" | "txt" | null {
  const ext = nome.split(".").pop()?.toLowerCase();
  if (ext === "docx") return "docx";
  if (ext === "pdf") return "pdf";
  if (ext === "txt") return "txt";
  return null;
}

export async function importarArquivoParaHtml(
  file: File,
  onProgress?: ProgressoImportacao,
): Promise<ArquivoImportado> {
  const extensao = extensaoDoArquivo(file.name);
  if (!extensao) throw new Error("Formato não suportado. Envie DOCX, PDF ou TXT.");
  if (file.size > MAX_BYTES_MODELO) {
    throw new Error(
      `Arquivo muito grande (${(file.size / 1024 / 1024).toFixed(1)} MB). O limite é 25 MB.`,
    );
  }

  let html = "";
  let temCabecalhoRodape = false;
  let ocrAplicado = false;

  if (extensao === "docx") {
    const r = await importarDocx(file);
    html = r.html;
    temCabecalhoRodape = r.temCabecalhoRodape;
  } else if (extensao === "pdf") {
    const r = await importarPdf(file, onProgress);
    html = r.html;
    ocrAplicado = r.ocrAplicado;
  } else {
    html = await importarTxt(file);
  }

  html = html.trim();
  if (textoUtil(html) < 5 && !/<img\b/i.test(html)) {
    throw new Error(
      "Não encontramos texto neste arquivo. Verifique se o documento não está vazio ou protegido.",
    );
  }

  return {
    html,
    nomeArquivo: file.name,
    extensao,
    temImagem: /<img\b/i.test(html),
    temTabela: /<table\b/i.test(html),
    temCabecalhoRodape,
    paragrafos: (html.match(/<p\b/gi) || []).length,
    ocrAplicado,
  };
}



/** Nome sugerido do modelo a partir do arquivo. */
export function nomeSugerido(nomeArquivo: string): string {
  return nomeArquivo
    .replace(/\.(docx|pdf|txt)$/i, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
}
