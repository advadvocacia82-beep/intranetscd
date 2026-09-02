/**
 * Importação de arquivos existentes (DOCX, PDF, TXT) para HTML de modelo.
 *
 * Prioridade DOCX: o mammoth é configurado para preservar o máximo de
 * formatação (negrito, itálico, sublinhado, alinhamento, listas, tabelas e
 * imagens embutidas como data URI). Nada de texto puro.
 */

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
  const mammoth: any = await import("mammoth/mammoth.browser");
  const arrayBuffer = await file.arrayBuffer();

  const resultado = await mammoth.convertToHtml(
    { arrayBuffer },
    {
      styleMap: MAPA_ESTILOS,
      includeDefaultStyleMap: true,
      convertImage: mammoth.images.imgElement(async (image: any) => {
        const base64 = await image.read("base64");
        return { src: `data:${image.contentType};base64,${base64}` };
      }),
    }
  );

  // Cabeçalho/rodapé não são convertidos pelo mammoth; detectamos no pacote.
  let temCabecalhoRodape = false;
  try {
    const JSZip = (await import("jszip")).default;
    const zip = await JSZip.loadAsync(arrayBuffer);
    temCabecalhoRodape = Object.keys(zip.files).some((n) =>
      /word\/(header|footer)\d*\.xml$/i.test(n)
    );
  } catch {
    temCabecalhoRodape = false;
  }

  return { html: resultado.value || "", temCabecalhoRodape };
}

async function importarPdf(file: File): Promise<string> {
  const pdfjs: any = await import("pdfjs-dist");
  const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
  pdfjs.GlobalWorkerOptions.workerSrc = (worker as any).default;

  const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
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
  }
  return blocos
    .map((l) => (l ? `<p>${escaparHtml(l)}</p>` : "<p><br></p>"))
    .join("");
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

export async function importarArquivoParaHtml(file: File): Promise<ArquivoImportado> {
  const extensao = extensaoDoArquivo(file.name);
  if (!extensao) throw new Error("Formato não suportado. Envie DOCX, PDF ou TXT.");

  let html = "";
  let temCabecalhoRodape = false;

  if (extensao === "docx") {
    const r = await importarDocx(file);
    html = r.html;
    temCabecalhoRodape = r.temCabecalhoRodape;
  } else if (extensao === "pdf") {
    html = await importarPdf(file);
  } else {
    html = await importarTxt(file);
  }

  html = html.trim() || "<p></p>";

  return {
    html,
    nomeArquivo: file.name,
    extensao,
    temImagem: /<img\b/i.test(html),
    temTabela: /<table\b/i.test(html),
    temCabecalhoRodape,
    paragrafos: (html.match(/<p\b/gi) || []).length,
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
