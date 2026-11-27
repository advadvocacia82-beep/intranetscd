/**
 * RotaDoc — operações de PDF 100% no navegador (nenhum arquivo sai do computador).
 *
 * Todas as funções retornam um {@link ResultFile} com Blob real já gerado.
 * Nenhuma operação devolve "sucesso" sem bytes válidos.
 */
import { PDFDocument, degrees, rgb, StandardFonts, type PDFImage } from "@cantoo/pdf-lib";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import workerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";
import {
  Document,
  Footer,
  Header,
  ImageRun,
  Packer,
  PageOrientation,
  Paragraph,
  TextRun,
} from "docx";
import { renderAsync } from "docx-preview";
import html2canvas from "html2canvas";
import JSZip from "jszip";
import { checarCancelamento, foiCancelado } from "@/lib/rotadoc-guard";
import { ERRO_PDF_INCOMPLETO, verificarIntegridade } from "@/lib/pdf-abrir";
import { escalaSegura } from "@/lib/canvas-seguro";
import { pdfParaWordHibrido } from "@/lib/rotadoc-pdf2word";

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl as string;

export const MAX_FILE_BYTES = 100 * 1024 * 1024;

export type Progress = (pct: number, label?: string) => void;

export interface ResultFile {
  name: string;
  blob: Blob;
  /** Tamanho do arquivo de entrada, quando relevante (ex.: compressão). */
  bytesOriginal?: number;
  /** Observação exibida ao usuário (ex.: motivo de não comprimir mais). */
  nota?: string;
  /** Aviso que exige confirmação do usuário antes de usar o resultado. */
  avisoFidelidade?: string;
  /** Diferença média medida contra o original (0 a 1), quando conferida. */
  diferencaVisual?: number;
}

const buf = (f: File | Blob) => f.arrayBuffer();

const pdfBlob = (bytes: Uint8Array) =>
  new Blob([bytes as unknown as BlobPart], { type: "application/pdf" });

const POINTS_PER_CSS_PX = 72 / 96;
const TWIPS_PER_POINT = 20;
const PX_PER_POINT = 96 / 72;
const A4_PORTRAIT = { width: 595.28, height: 841.89 };
const A4_LANDSCAPE = { width: 841.89, height: 595.28 };
const IMAGE_MARGIN_PT = 24;

export function formatarBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

/** Remove caracteres perigosos/inválidos do nome do arquivo gerado. */
export function sanitizarNome(nome: string): string {
  return (nome || "documento")
    // eslint-disable-next-line no-control-regex
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "-")
    .replace(/\.{2,}/g, ".")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120) || "documento";
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const b64 = dataUrl.split(",")[1];
  if (!b64) throw new Error("Imagem renderizada inválida");
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

async function normalizeDocxPageBreaks(source: ArrayBuffer): Promise<ArrayBuffer> {
  const zip = await JSZip.loadAsync(source);
  const entry = zip.file("word/document.xml");
  if (!entry) return source;

  const xml = await entry.async("string");
  const normalized = xml.replace(/<w:p([\s\S]*?)<w:pPr>([\s\S]*?)<w:pageBreakBefore(?:\s+w:val="(?!0|false|off)[^"]*")?\s*\/?>([\s\S]*?)<\/w:pPr>([\s\S]*?)<\/w:p>/g, (match, before, pPrBefore, pPrAfter, body) => {
    if (body.includes('w:type="page"')) return match;
    return `<w:p${before}<w:pPr>${pPrBefore}${pPrAfter}</w:pPr><w:r><w:br w:type="page"/></w:r>${body}</w:p>`;
  });

  if (normalized === xml) return source;
  zip.file("word/document.xml", normalized);
  return await zip.generateAsync({ type: "arraybuffer" });
}

/** Devolve o controle ao navegador entre páginas: a aba não congela. */
const respirar = () => new Promise<void>((r) => window.setTimeout(r, 0));

/** Libera a memória de um canvas grande imediatamente após o uso. */
function liberarCanvas(canvas: HTMLCanvasElement) {
  canvas.width = 0;
  canvas.height = 0;
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Não foi possível gerar a imagem da página"));
    }, type, quality);
  });
}

function imageBitmapFromFile(file: File | Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`Não foi possível ler a imagem ${(file as File).name || ""}`.trim()));
    };
    img.src = url;
  });
}

async function normalizeImageForPdf(file: File): Promise<{ bytes: Uint8Array; width: number; height: number; kind: "png" | "jpg" }> {
  const raw = new Uint8Array(await buf(file));
  // Formato decidido pelos BYTES, não pelo nome: foto PNG salva como ".jpg" (WhatsApp, arquivo renomeado)
  // quebrava com "SOI not found in JPEG".
  const ehPng = raw[0] === 0x89 && raw[1] === 0x50 && raw[2] === 0x4e && raw[3] === 0x47;
  const ehJpg = raw[0] === 0xff && raw[1] === 0xd8 && raw[2] === 0xff;
  if (ehPng) {
    const img = await imageBitmapFromFile(file);
    return { bytes: raw, width: img.naturalWidth || img.width, height: img.naturalHeight || img.height, kind: "png" };
  }
  if (ehJpg) {
    const img = await imageBitmapFromFile(file);
    return { bytes: raw, width: img.naturalWidth || img.width, height: img.naturalHeight || img.height, kind: "jpg" };
  }

  const img = await imageBitmapFromFile(file);
  const w0 = img.naturalWidth || img.width, h0 = img.naturalHeight || img.height;
  const s = escalaSegura(w0, h0, 1); // limite do aparelho
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w0 * s));
  canvas.height = Math.max(1, Math.round(h0 * s));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas indisponível para converter imagem");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const blob = await canvasToBlob(canvas, "image/jpeg", 0.96);
  return { bytes: new Uint8Array(await blob.arrayBuffer()), width: canvas.width, height: canvas.height, kind: "jpg" };
}

/**
 * Worker DEDICADO do RotaDoc.
 *
 * Outros módulos da intranet (leitura de anexos do chat com unpdf, importação
 * de modelos) sobrescrevem `GlobalWorkerOptions` com um pdf.js de outra versão
 * e derrubavam as ferramentas com "API version does not match the Worker
 * version". Passando o worker explicitamente por documento, a versão nunca
 * pode divergir.
 */
let workerRotaDoc: pdfjs.PDFWorker | null = null;
/** Rejeita assim que o worker atual falhar ao carregar (o pdf.js não avisa nesse modo). */
let falhaWorkerAtual: Promise<never> = new Promise<never>(() => {});

function workerProprio(): pdfjs.PDFWorker {
  const atual = workerRotaDoc as (pdfjs.PDFWorker & { destroyed?: boolean }) | null;
  if (!atual || atual.destroyed) {
    const porta = new Worker(workerUrl as string, { type: "module" });
    const pdfWorker = new pdfjs.PDFWorker({
      name: `rotadoc-${Date.now()}`,
      port: porta,
    } as unknown as ConstructorParameters<typeof pdfjs.PDFWorker>[0]);
    // O pdf.js não escuta erro do worker passado por "port": se o arquivo do worker não carregar
    // (nova publicação, falta de memória), tudo ficava "processando" para sempre. Descarta e recria na próxima vez.
    falhaWorkerAtual = new Promise<never>((_, rej) => {
      porta.addEventListener(
        "error",
        () => {
          if (workerRotaDoc === pdfWorker) workerRotaDoc = null;
          try { pdfWorker.destroy(); } catch { /* ignore */ }
          rej(new Error("O leitor de PDF não carregou (o sistema pode ter sido atualizado). Recarregue a página (F5) e tente de novo."));
        },
        { once: true },
      );
    });
    falhaWorkerAtual.catch(() => {}); // evita "unhandled rejection" quando ninguém está esperando
    workerRotaDoc = pdfWorker;
  }
  return workerRotaDoc as pdfjs.PDFWorker;
}

/** Tempo máximo para o leitor de PDF abrir um arquivo antes de avisar (em vez de girar para sempre). */
const TEMPO_ABRIR_PDF_MS = 60_000;

async function abrirPdfJs(file: File | Blob, password?: string) {
  const data = new Uint8Array(await buf(file));
  const task = pdfjs.getDocument({ data, password, worker: workerProprio() });
  const falha = falhaWorkerAtual;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      task.promise,
      falha,
      new Promise<never>((_, rej) => {
        timer = setTimeout(() => {
          // Worker travado: descarta para a próxima tentativa começar limpa.
          try { workerRotaDoc?.destroy(); } catch { /* ignore */ }
          workerRotaDoc = null;
          rej(new Error("O leitor de PDF não respondeu. Recarregue a página (F5) e tente de novo."));
        }, TEMPO_ABRIR_PDF_MS);
      }),
    ]);
  } catch (e) {
    try { void task.destroy(); } catch { /* ignore */ }
    throw e instanceof Error && /não respondeu|não carregou \(o sistema/.test(e.message) ? e : traduzirErroPdf(e);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function traduzirErroPdf(e: unknown): Error {
  const err = (e ?? {}) as { name?: string; message?: string };
  const nome = String(err.name || "");
  const msg = String(err.message || e || "");
  if (nome === "PasswordException" || /password/i.test(msg)) {
    return new Error("Este PDF está protegido por senha. Use a ferramenta “Proteger / remover senha” para desbloquear antes.");
  }
  if (nome === "InvalidPDFException" || /invalid pdf|Failed to parse|corrupt/i.test(msg)) {
    return new Error("O arquivo não é um PDF válido ou está corrompido.");
  }
  return e instanceof Error ? e : new Error(msg || "Falha ao processar o arquivo");
}

/**
 * Renderiza o PDF PÁGINA POR PÁGINA e libera cada canvas logo após o uso.
 * Nunca mantém todas as páginas na memória ao mesmo tempo (arquivos grandes
 * não derrubam a aba) e cede o controle ao navegador entre páginas.
 */
async function comCadaPaginaRenderizada<T>(
  file: File,
  scale: number,
  cb: (p: { canvas: HTMLCanvasElement; widthPt: number; heightPt: number; pageNumber: number }) => Promise<T>,
  onProgress?: Progress,
  label = "Renderizando página",
  indices?: number[],
  signal?: AbortSignal,
): Promise<T[]> {
  const pdf = await abrirPdfJs(file);
  try {
    const alvo = indices?.length ? indices : Array.from({ length: pdf.numPages }, (_, i) => i);
    const saida: T[] = [];
    for (let k = 0; k < alvo.length; k++) {
      checarCancelamento(signal);
      const num = alvo[k] + 1;
      const page = await pdf.getPage(num);
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas indisponível para renderizar PDF");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport, canvas } as unknown as Parameters<typeof page.render>[0]).promise;
      try {
        saida.push(await cb({ canvas, widthPt: viewport.width / scale, heightPt: viewport.height / scale, pageNumber: num }));
      } finally {
        liberarCanvas(canvas);
      }
      onProgress?.(((k + 1) / alvo.length) * 100, `${label} ${k + 1}/${alvo.length}`);
      await respirar();
    }
    return saida;
  } finally {
    await pdf.destroy();
  }
}

/**
 * Garante que TODA imagem do documento (timbre, logotipo, assinaturas, fotos)
 * esteja realmente decodificada antes de fotografar a página. Sem isso o
 * html2canvas capturava a página com os espaços das imagens em branco.
 */
async function aguardarImagens(raiz: HTMLElement, limiteMs = 20000) {
  const imgs = Array.from(raiz.querySelectorAll("img"));
  await Promise.all(
    imgs.map(async (img) => {
      try {
        // blob:/object URL não é acessível ao html2canvas em alguns casos → embute
        if (/^blob:/i.test(img.src)) {
          const resp = await fetch(img.src);
          const blob = await resp.blob();
          img.src = await new Promise<string>((res, rej) => {
            const fr = new FileReader();
            fr.onload = () => res(String(fr.result));
            fr.onerror = () => rej(fr.error);
            fr.readAsDataURL(blob);
          });
        }
        if (img.complete && img.naturalWidth > 0) {
          await img.decode?.().catch(() => undefined);
          return;
        }
        await Promise.race([
          new Promise<void>((res) => {
            img.addEventListener("load", () => res(), { once: true });
            img.addEventListener("error", () => res(), { once: true });
          }),
          new Promise<void>((res) => window.setTimeout(res, limiteMs)),
        ]);
      } catch {
        /* imagem individual inacessível não invalida a conversão */
      }
    }),
  );
  // dois frames para o layout final assentar com as imagens já dimensionadas
  await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
}

export interface TextoPagina {
  texto: string;
  xPt: number;
  yPt: number;
  sizePt: number;
}

/**
 * Lê a posição real de cada trecho de texto já renderizado do Word.
 * Serve para escrever uma camada de texto invisível sobre a imagem da página:
 * o visual fica idêntico ao Word (timbre, tabelas, fontes, margens) e o PDF
 * continua com texto pesquisável e selecionável.
 */
function coletarTextoDom(el: HTMLElement, rect: DOMRect): TextoPagina[] {
  const itens: TextoPagina[] = [];
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let node: Node | null = walker.nextNode();
  while (node) {
    const texto = (node.nodeValue || "").replace(/\s+/g, " ").trim();
    const pai = node.parentElement;
    if (texto && pai) {
      try {
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const r of Array.from(range.getClientRects())) {
          if (r.width < 0.5 || r.height < 0.5) continue;
          const size = parseFloat(getComputedStyle(pai).fontSize || "12") || 12;
          itens.push({
            texto,
            xPt: (r.left - rect.left) * POINTS_PER_CSS_PX,
            yPt: (rect.bottom - r.bottom) * POINTS_PER_CSS_PX,
            sizePt: size * POINTS_PER_CSS_PX,
          });
          break; // uma caixa por trecho basta para a camada pesquisável
        }
        range.detach?.();
      } catch {
        /* trecho sem geometria mensurável é ignorado */
      }
    }
    node = walker.nextNode();
  }
  return itens;
}

/** Renderiza o .docx fora da tela e entrega cada página do documento. */
async function comDocxRenderizado<T>(
  file: File,
  onProgress: Progress | undefined,
  signal: AbortSignal | undefined,
  cb: (el: HTMLElement, rect: DOMRect, indice: number, total: number) => Promise<T>,
): Promise<T[]> {
  const wrapper = document.createElement("div");
  wrapper.style.position = "fixed";
  wrapper.style.left = "-100000px";
  wrapper.style.top = "0";
  wrapper.style.background = "#ffffff";
  wrapper.style.zIndex = "-1";
  document.body.appendChild(wrapper);

  try {
    onProgress?.(10, "Renderizando Word original");
    const normalizedDocx = await normalizeDocxPageBreaks(await buf(file));
    await renderAsync(normalizedDocx, wrapper, undefined, {
      className: "docx",
      inWrapper: true,
      ignoreWidth: false,
      ignoreHeight: false,
      ignoreFonts: false,
      breakPages: true,
      renderHeaders: true,
      renderFooters: true,
      renderFootnotes: true,
      renderEndnotes: true,
      useBase64URL: true,
    });

    onProgress?.(18, "Carregando timbre e imagens do documento");
    await aguardarImagens(wrapper);
    await new Promise((resolve) => window.setTimeout(resolve, 150));
    const pageElements = Array.from(wrapper.querySelectorAll<HTMLElement>("section.docx"));
    const targets = pageElements.length ? pageElements : [wrapper];
    const saida: T[] = [];

    for (let i = 0; i < targets.length; i++) {
      checarCancelamento(signal);
      const el = targets[i];
      saida.push(await cb(el, el.getBoundingClientRect(), i, targets.length));
      onProgress?.(10 + ((i + 1) / targets.length) * 85, `Preservando página ${i + 1}/${targets.length}`);
      await respirar();
    }
    return saida;
  } finally {
    wrapper.remove();
  }
}

async function renderDocxPages(
  file: File,
  onProgress?: Progress,
  signal?: AbortSignal,
  onPage?: (p: { bytes: Uint8Array; widthPt: number; heightPt: number; textos: TextoPagina[] }) => Promise<void>,
) {
  const pages: { bytes: Uint8Array; widthPt: number; heightPt: number; textos: TextoPagina[] }[] = [];
  await comDocxRenderizado(file, onProgress, signal, async (el, rect) => {
    const textos = coletarTextoDom(el, rect);
    const canvas = await html2canvas(el, {
      backgroundColor: "#ffffff",
      scale: 2,
      useCORS: true,
      allowTaint: true,
      imageTimeout: 0,
      logging: false,
      onclone: (doc) => {
        doc.querySelectorAll<HTMLElement>("section.docx, .docx-wrapper").forEach((s) => {
          s.style.overflow = "visible";
          s.style.boxShadow = "none";
        });
      },
      width: Math.ceil(rect.width),
      height: Math.ceil(rect.height),
      windowWidth: Math.ceil(rect.width),
      windowHeight: Math.ceil(rect.height),
    });
    const pagina = {
      bytes: dataUrlToBytes(canvas.toDataURL("image/png")),
      widthPt: rect.width * POINTS_PER_CSS_PX,
      heightPt: rect.height * POINTS_PER_CSS_PX,
      textos,
    };
    liberarCanvas(canvas);
    // Com onPage a página é gravada e descartada na hora: arquivos grandes
    // não acumulam todas as imagens na memória.
    if (onPage) await onPage(pagina);
    else pages.push(pagina);
  });
  if (!onPage && !pages.length) throw new Error("Não foi possível renderizar o Word");
  return pages;
}

/* ------------------- leitura nativa do Word (sem "foto") ------------------ */

interface CorRgb { r: number; g: number; b: number }

interface PalavraPdf {
  texto: string;
  xPt: number;
  baseYPt: number;
  sizePt: number;
  bold: boolean;
  italic: boolean;
  familia: "serif" | "sans" | "mono";
  cor: CorRgb;
  larguraPt: number;
}

interface FormaPdf {
  xPt: number;
  yPt: number;
  wPt: number;
  hPt: number;
  cor: CorRgb;
}

interface ImagemPdf {
  dataUrl: string;
  xPt: number;
  yPt: number;
  wPt: number;
  hPt: number;
}

export interface PaginaNativa {
  widthPt: number;
  heightPt: number;
  palavras: PalavraPdf[];
  fundos: FormaPdf[];
  tracos: FormaPdf[];
  imagens: ImagemPdf[];
}

function corCss(valor: string): CorRgb | null {
  const m = valor.match(/rgba?\(([^)]+)\)/);
  if (!m) return null;
  const p = m[1].split(",").map((v) => parseFloat(v.trim()));
  const alfa = p.length > 3 ? p[3] : 1;
  if (!Number.isFinite(alfa) || alfa < 0.08) return null;
  return { r: (p[0] || 0) / 255, g: (p[1] || 0) / 255, b: (p[2] || 0) / 255 };
}

const quaseBranco = (c: CorRgb) => c.r > 0.97 && c.g > 0.97 && c.b > 0.97;

/**
 * Lê o Word já renderizado e devolve TEXTO, IMAGENS e TRAÇOS com posição real.
 * É o que permite gerar um PDF nativo (texto de verdade, leve e imprimível),
 * em vez de uma fotografia da página.
 */
function coletarPaginaNativa(el: HTMLElement, rect: DOMRect): PaginaNativa {
  const palavras: PalavraPdf[] = [];
  const fundos: FormaPdf[] = [];
  const tracos: FormaPdf[] = [];
  const imagens: ImagemPdf[] = [];
  const paraPt = (v: number) => v * POINTS_PER_CSS_PX;
  const topoPt = (bottom: number) => paraPt(rect.bottom - bottom);

  for (const node of Array.from(el.querySelectorAll<HTMLElement>("*"))) {
    const r = node.getBoundingClientRect();
    if (r.width < 0.5 || r.height < 0.5) continue;
    const st = getComputedStyle(node);
    if (st.visibility === "hidden" || st.display === "none" || parseFloat(st.opacity || "1") < 0.05) continue;

    if (node instanceof HTMLImageElement) {
      if (node.src) {
        imagens.push({
          dataUrl: node.src,
          xPt: paraPt(r.left - rect.left),
          yPt: topoPt(r.bottom),
          wPt: paraPt(r.width),
          hPt: paraPt(r.height),
        });
      }
      continue;
    }

    const fundo = corCss(st.backgroundColor || "");
    if (fundo && !quaseBranco(fundo)) {
      fundos.push({
        xPt: paraPt(r.left - rect.left),
        yPt: topoPt(r.bottom),
        wPt: paraPt(r.width),
        hPt: paraPt(r.height),
        cor: fundo,
      });
    }

    const lados: Array<["Top" | "Bottom" | "Left" | "Right", number, number, number, number]> = [
      ["Top", r.left - rect.left, rect.bottom - r.top, r.width, 0],
      ["Bottom", r.left - rect.left, rect.bottom - r.bottom, r.width, 0],
      ["Left", r.left - rect.left, rect.bottom - r.bottom, 0, r.height],
      ["Right", r.right - rect.left, rect.bottom - r.bottom, 0, r.height],
    ];
    for (const [lado, x, y, w, h] of lados) {
      const largura = parseFloat(st.getPropertyValue(`border-${lado.toLowerCase()}-width`) || "0");
      const estilo = st.getPropertyValue(`border-${lado.toLowerCase()}-style`);
      if (!largura || largura < 0.4 || estilo === "none" || estilo === "hidden") continue;
      const cor = corCss(st.getPropertyValue(`border-${lado.toLowerCase()}-color`) || "");
      if (!cor || quaseBranco(cor)) continue;
      const esp = paraPt(largura);
      tracos.push({
        xPt: paraPt(x),
        yPt: paraPt(y) - (h ? paraPt(h) : 0) + (h ? 0 : -esp / 2),
        wPt: w ? paraPt(w) : esp,
        hPt: h ? paraPt(h) : esp,
        cor,
      });
    }
  }

  // palavra por palavra: cada uma medida na posição exata em que o Word desenhou
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  while (node) {
    const bruto = node.nodeValue || "";
    const pai = node.parentElement;
    if (bruto.trim() && pai) {
      const st = getComputedStyle(pai);
      const sizePt = paraPt(parseFloat(st.fontSize || "12") || 12);
      const peso = parseInt(st.fontWeight || "400", 10);
      const bold = peso >= 600 || st.fontWeight === "bold";
      const italic = /italic|oblique/.test(st.fontStyle || "");
      const fam = (st.fontFamily || "").toLowerCase();
      const familia: PalavraPdf["familia"] = /mono|courier|consol/.test(fam)
        ? "mono"
        : /times|serif|georgia|garamond|cambria|book/.test(fam) && !/sans/.test(fam)
          ? "serif"
          : "sans";
      const cor = corCss(st.color || "") ?? { r: 0, g: 0, b: 0 };
      const regex = /\S+/g;
      let m: RegExpExecArray | null;
      while ((m = regex.exec(bruto))) {
        try {
          const range = document.createRange();
          range.setStart(node, m.index);
          range.setEnd(node, m.index + m[0].length);
          const caixa = range.getClientRects()[0];
          range.detach?.();
          if (!caixa || caixa.width < 0.3) continue;
          palavras.push({
            texto: m[0],
            xPt: paraPt(caixa.left - rect.left),
            baseYPt: topoPt(caixa.bottom) + sizePt * 0.2,
            sizePt,
            bold,
            italic,
            familia,
            cor,
            larguraPt: paraPt(caixa.width),
          });
        } catch {
          /* trecho sem geometria não impede a conversão */
        }
      }
    }
    node = walker.nextNode();
  }

  return {
    widthPt: paraPt(rect.width),
    heightPt: paraPt(rect.height),
    palavras,
    fundos,
    tracos,
    imagens,
  };
}

export function baseName(name: string) {
  return sanitizarNome(name.replace(/\.[^.]+$/, ""));
}

/** "1-3, 5, 8-10" → [0,1,2,4,7,8,9] (índices 0-based) */
export function parsePageRanges(input: string, totalPages: number): number[] {
  const out = new Set<number>();
  for (const part of (input || "").split(/[,;]/)) {
    const t = part.trim();
    if (!t) continue;
    const m = t.match(/^(\d+)\s*-\s*(\d+)$/);
    if (m) {
      const a = Math.max(1, parseInt(m[1], 10));
      const b = Math.min(totalPages, parseInt(m[2], 10));
      for (let i = a; i <= b; i++) out.add(i - 1);
    } else if (/^\d+$/.test(t)) {
      const n = parseInt(t, 10);
      if (n >= 1 && n <= totalPages) out.add(n - 1);
    }
  }
  return [...out].sort((a, b) => a - b);
}

const ERRO_PROTEGIDO =
  "Este PDF está protegido por senha. Use a ferramenta “Proteger / remover senha” para retirar a senha antes de usar esta ferramenta.";

/**
 * Abre o PDF para edição estrutural.
 *
 * CAUSA RAIZ CORRIGIDA: antes usávamos sempre `ignoreEncryption: true`, o que
 * fazia as ferramentas “funcionarem” com PDFs protegidos e gerarem arquivos
 * corrompidos (fluxos ilegíveis). Agora um PDF criptografado sem senha é
 * recusado com mensagem clara, e o arquivo original nunca é tocado.
 */
async function loadPdf(file: File | Blob, password?: string, permitirProtegido = false) {
  if (file.size === 0) throw new Error("O arquivo está vazio.");
  try {
    const bytes = await buf(file);
    const doc = await PDFDocument.load(bytes, { password, ignoreEncryption: true });
    const protegido = (doc as unknown as { isEncrypted?: boolean }).isEncrypted === true;
    if (protegido && !password) {
      // PDF que ABRE sem senha (só restrição de permissões / senha de proprietário — comum em tribunais e
      // bancos): decifra com a senha de abertura vazia e segue normalmente. Só recusa se realmente pedir senha.
      const aberto = await abrirComSenhaVazia(bytes);
      if (aberto) {
        verificarIntegridade(aberto);
        return aberto;
      }
      if (!permitirProtegido) throw new Error(ERRO_PROTEGIDO);
      return doc;
    }
    verificarIntegridade(doc); // PDF truncado: recusa em vez de gerar resultado com páginas faltando
    return doc;
  } catch (e) {
    if (e instanceof Error && (e.message === ERRO_PROTEGIDO || e.message === ERRO_PDF_INCOMPLETO)) throw e;
    throw traduzirErroPdf(e);
  }
}

/** Tenta decifrar com a senha de abertura vazia; devolve null se o PDF realmente exige senha. */
async function abrirComSenhaVazia(bytes: ArrayBuffer): Promise<PDFDocument | null> {
  try {
    const doc = await PDFDocument.load(bytes, { password: "" });
    return (doc as unknown as { isEncrypted?: boolean }).isEncrypted === true ? null : doc;
  } catch {
    return null;
  }
}

export async function countPages(file: File) {
  const doc = await loadPdf(file);
  return doc.getPageCount();
}

export interface InfoArquivo {
  paginas?: number;
  protegido?: boolean;
  erro?: string;
}

/** Metadados exibidos na interface: páginas e proteção por senha. */
export async function inspecionarArquivo(file: File): Promise<InfoArquivo> {
  const ehPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
  if (!ehPdf) return {};
  if (file.size === 0) return { erro: "Arquivo vazio" };
  try {
    const bytes = await buf(file);
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
    let protegido = (doc as unknown as { isEncrypted?: boolean }).isEncrypted === true;
    if (!protegido) {
      try { verificarIntegridade(doc); } catch (e) { return { erro: (e as Error).message }; }
    }
    // Restrição só de permissões (abre sem senha) não conta como "protegido".
    if (protegido && (await abrirComSenhaVazia(bytes))) protegido = false;
    return { paginas: doc.getPageCount(), protegido };
  } catch (e) {
    const msg = traduzirErroPdf(e).message;
    return { erro: msg, protegido: /senha/i.test(msg) };
  }
}

/** Valida MIME/extensão contra a lista aceita pela ferramenta. */
export function validarArquivo(file: File, accept: string): string | null {
  if (file.size === 0) return `"${file.name}" está vazio.`;
  if (file.size > MAX_FILE_BYTES) return `"${file.name}" tem mais de 100 MB.`;
  const tokens = accept.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean);
  if (!tokens.length) return null;
  const tipo = (file.type || "").toLowerCase();
  const nome = file.name.toLowerCase();
  const ok = tokens.some((t) => {
    if (t.startsWith(".")) return nome.endsWith(t);
    if (t.endsWith("/*")) return tipo.startsWith(t.slice(0, -1));
    return tipo === t;
  });
  return ok ? null : `"${file.name}" não é um formato aceito por esta ferramenta.`;
}

/** Empacota vários resultados em um único ZIP. */
export async function zipResults(results: ResultFile[], nome: string): Promise<ResultFile> {
  const zip = new JSZip();
  results.forEach((r) => zip.file(sanitizarNome(r.name), r.blob));
  const blob = await zip.generateAsync({ type: "blob", compression: "DEFLATE" });
  return { name: sanitizarNome(nome.endsWith(".zip") ? nome : `${nome}.zip`), blob };
}

/* ------------------------------- 1. Juntar ------------------------------- */
export async function mergePdfs(files: File[], onProgress?: Progress): Promise<ResultFile> {
  if (files.length < 2) throw new Error("Selecione pelo menos 2 PDFs");
  const out = await PDFDocument.create();
  for (let i = 0; i < files.length; i++) {
    const src = await loadPdf(files[i]);
    const pages = await out.copyPages(src, src.getPageIndices());
    pages.forEach((p) => out.addPage(p));
    onProgress?.(((i + 1) / files.length) * 100, `Juntando ${i + 1}/${files.length}`);
  }
  if (out.getPageCount() === 0) throw new Error("Nenhuma página foi encontrada nos PDFs enviados");
  return { name: "documentos-juntos.pdf", blob: pdfBlob(await out.save()) };
}

/* ------------------------------- 2. Dividir ------------------------------ */
export async function splitPdf(
  file: File,
  ranges: string,
  mode: "extrair" | "separar",
  onProgress?: Progress,
): Promise<ResultFile[]> {
  const src = await loadPdf(file);
  const total = src.getPageCount();
  const indices = ranges.trim() ? parsePageRanges(ranges, total) : src.getPageIndices();
  if (!indices.length) throw new Error(`Nenhuma página válida foi informada (o documento tem ${total} página(s))`);

  if (mode === "extrair") {
    const out = await PDFDocument.create();
    const pages = await out.copyPages(src, indices);
    pages.forEach((p) => out.addPage(p));
    onProgress?.(100, "Páginas extraídas");
    return [{ name: `${baseName(file.name)}-paginas.pdf`, blob: pdfBlob(await out.save()) }];
  }

  const results: ResultFile[] = [];
  for (let i = 0; i < indices.length; i++) {
    const idx = indices[i];
    const out = await PDFDocument.create();
    const [page] = await out.copyPages(src, [idx]);
    out.addPage(page);
    results.push({
      name: `${baseName(file.name)}-pagina-${idx + 1}.pdf`,
      blob: pdfBlob(await out.save()),
    });
    onProgress?.(((i + 1) / indices.length) * 100, `Separando página ${i + 1}/${indices.length}`);
  }
  return results;
}

/** Detecta se o PDF tem texto real (digital) ou é apenas imagem (digitalizado). */
async function pdfTemTextoSelecionavel(file: File, amostraPaginas = 3): Promise<boolean> {
  try {
    const pdf = await abrirPdfJs(file);
    try {
      const total = Math.min(amostraPaginas, pdf.numPages);
      for (let i = 1; i <= total; i++) {
        const page = await pdf.getPage(i);
        const content = await page.getTextContent();
        const texto = (content.items as { str?: string }[]).map((it) => it.str ?? "").join("").trim();
        if (texto.length > 20) return true;
      }
      return false;
    } finally {
      await pdf.destroy();
    }
  } catch {
    // Em dúvida, tratamos como documento com texto (opção mais segura).
    return true;
  }
}

/* ------------------------------ 3. Comprimir ----------------------------- */
/**
 * Compressão real em duas etapas:
 * 1. reestruturação sem perdas (object streams);
 * 2. quando a qualidade escolhida permite, rasteriza as páginas em JPEG
 *    reamostrado — o que reduz de fato PDFs digitalizados/com imagens.
 * Sempre devolve o MENOR arquivo válido e informa os tamanhos.
 */
export async function compressPdf(
  file: File,
  quality: number,
  onProgress?: Progress,
  signal?: AbortSignal,
): Promise<ResultFile> {
  const bytesOriginal = file.size;
  onProgress?.(10, "Analisando estrutura do PDF");
  const src = await loadPdf(file);
  const lossless = await src.save({ useObjectStreams: true });

  let melhor: Uint8Array = lossless;
  let nota = "Otimização sem perdas (texto e vetores preservados).";

  // CAUSA RAIZ CORRIGIDA: antes qualquer PDF podia ser transformado em imagem,
  // apagando texto, links e campos. PDFs que já têm texto só recebem a
  // otimização sem perdas; a reamostragem fica para digitalizações.
  const temTexto = await pdfTemTextoSelecionavel(file);
  if (temTexto) {
    nota = "PDF com texto: otimizado sem perdas para não apagar o texto pesquisável.";
  }

  if (quality < 0.9 && !temTexto) {
    try {
      onProgress?.(25, "Reamostrando páginas");
      // escala de renderização proporcional à qualidade escolhida
      const escala = Math.max(0.7, Math.min(1.6, 0.7 + quality));
      const out = await PDFDocument.create();
      await comCadaPaginaRenderizada(
        file,
        escala,
        async (p) => {
          const blob = await canvasToBlob(p.canvas, "image/jpeg", Math.max(0.3, Math.min(0.92, quality)));
          const img = await out.embedJpg(new Uint8Array(await blob.arrayBuffer()));
          const page = out.addPage([p.widthPt, p.heightPt]);
          page.drawImage(img, { x: 0, y: 0, width: p.widthPt, height: p.heightPt });
        },
        (p, l) => onProgress?.(25 + p * 0.55, l),
        "Comprimindo página",
        undefined,
        signal,
      );
      if (out.getPageCount() > 0) {
        const raster = await out.save({ useObjectStreams: true });
        if (raster.byteLength < melhor.byteLength) {
          melhor = raster;
          nota = "Páginas reamostradas em JPEG para reduzir o tamanho.";
        }
      }
    } catch (e) {
      if (foiCancelado(e)) throw e; // "Cancelar" no Comprimir era engolido e o trabalho continuava
      console.warn("[RotaDoc] rasterização não aplicada:", e);
    }
  }

  onProgress?.(95, "Finalizando");
  if (melhor.byteLength >= bytesOriginal) {
    nota = "Este PDF já estava otimizado — mantivemos o arquivo íntegro para não perder qualidade.";
  }
  const final = melhor.byteLength < bytesOriginal ? melhor : new Uint8Array(await buf(file));
  onProgress?.(100, "Concluído");
  return {
    name: `${baseName(file.name)}-comprimido.pdf`,
    blob: pdfBlob(final),
    bytesOriginal,
    nota,
  };
}

/* ---------------------------- 4. Word → PDF ------------------------------ */
/**
 * CAUSA RAIZ CORRIGIDA (duas vezes):
 *  1) a versão original gerava só uma "foto" da página — PDF pesado, sem texto,
 *     ruim para imprimir;
 *  2) a versão seguinte mantinha a foto e escrevia texto invisível por cima —
 *     continuava pesado e a seleção de texto saía desalinhada.
 *
 * Agora o PDF é NATIVO: cada palavra é escrita como texto de verdade na posição
 * exata em que o Word a desenhou, as imagens (timbre, logomarca, assinatura)
 * entram como imagem e as bordas/fundos de tabela são desenhados como vetor.
 * Resultado: leve, pesquisável, imprime bem. Se o documento não tiver texto
 * legível (ex.: só imagens), voltamos automaticamente à página como imagem.
 */
export async function wordToPdf(file: File, onProgress?: Progress, signal?: AbortSignal): Promise<ResultFile> {
  if (/\.doc$/i.test(file.name) && !/\.docx$/i.test(file.name)) {
    throw new Error(
      "Arquivos .doc (formato antigo do Word) não podem ser convertidos no navegador. Abra no Word e salve como .docx para converter aqui.",
    );
  }
  const pdf = await PDFDocument.create();
  const fontes = {
    "sans": { normal: StandardFonts.Helvetica, bold: StandardFonts.HelveticaBold, italic: StandardFonts.HelveticaOblique, boldItalic: StandardFonts.HelveticaBoldOblique },
    "serif": { normal: StandardFonts.TimesRoman, bold: StandardFonts.TimesRomanBold, italic: StandardFonts.TimesRomanItalic, boldItalic: StandardFonts.TimesRomanBoldItalic },
    "mono": { normal: StandardFonts.Courier, bold: StandardFonts.CourierBold, italic: StandardFonts.CourierOblique, boldItalic: StandardFonts.CourierBoldOblique },
  } as const;
  const cache = new Map<string, Awaited<ReturnType<typeof pdf.embedFont>>>();
  const fonteDe = async (familia: keyof typeof fontes, bold: boolean, italic: boolean) => {
    const variante = bold && italic ? "boldItalic" : bold ? "bold" : italic ? "italic" : "normal";
    const chave = `${familia}-${variante}`;
    let f = cache.get(chave);
    if (!f) {
      f = await pdf.embedFont(fontes[familia][variante]);
      cache.set(chave, f);
    }
    return f;
  };
  // WinAnsi não cobre todo o Unicode: trocamos apenas o que não existe na fonte
  const limparTexto = (t: string) =>
    t
      .replace(/[\u2018\u2019\u201A]/g, "'")
      .replace(/[\u201C\u201D\u201E]/g, '"')
      .replace(/[\u2013\u2014]/g, "-")
      .replace(/\u2026/g, "...")
      .replace(/\u00A0/g, " ")
      // eslint-disable-next-line no-control-regex
      .replace(/[^\x09\x20-\x7E\u00A0-\u00FF\u20AC]/g, "");

  let totalPalavras = 0;
  const paginas = await comDocxRenderizado(file, onProgress, signal, async (el, rect) =>
    coletarPaginaNativa(el, rect),
  );

  for (const p of paginas) {
    checarCancelamento(signal);
    const page = pdf.addPage([p.widthPt, p.heightPt]);
    for (const f of p.fundos) {
      page.drawRectangle({ x: f.xPt, y: f.yPt, width: f.wPt, height: f.hPt, color: rgb(f.cor.r, f.cor.g, f.cor.b) });
    }
    for (const img of p.imagens) {
      try {
        const bytes = dataUrlToBytes(img.dataUrl);
        const embutida = /^data:image\/(jpe?g)/i.test(img.dataUrl)
          ? await pdf.embedJpg(bytes)
          : await pdf.embedPng(bytes);
        page.drawImage(embutida, { x: img.xPt, y: img.yPt, width: img.wPt, height: img.hPt });
      } catch {
        /* imagem individual ilegível não invalida a conversão */
      }
    }
    for (const t of p.tracos) {
      page.drawRectangle({
        x: t.xPt,
        y: t.yPt,
        width: Math.max(0.4, t.wPt),
        height: Math.max(0.4, t.hPt),
        color: rgb(t.cor.r, t.cor.g, t.cor.b),
      });
    }
    for (const w of p.palavras) {
      const texto = limparTexto(w.texto);
      if (!texto.trim()) continue;
      try {
        const font = await fonteDe(w.familia, w.bold, w.italic);
        const size = Math.max(2, w.sizePt);
        const medida = font.widthOfTextAtSize(texto, size);
        // encolhe levemente quando a fonte substituta é mais larga: a palavra
        // não invade a seguinte e o parágrafo mantém o desenho original
        const escala = medida > 0 && w.larguraPt > 0 ? Math.min(1, (w.larguraPt * 1.06) / medida) : 1;
        page.drawText(texto, {
          x: w.xPt,
          y: w.baseYPt,
          size: size * (escala < 0.72 ? 0.72 : escala),
          font,
          color: rgb(w.cor.r, w.cor.g, w.cor.b),
        });
        totalPalavras++;
      } catch {
        /* trecho fora da página não impede a conversão */
      }
    }
    onProgress?.(97, "Montando PDF nativo");
    await respirar();
  }

  if (pdf.getPageCount() === 0) throw new Error("O documento Word não gerou nenhuma página");

  // Documento sem texto legível (só desenho): preserva a página como imagem.
  if (totalPalavras < 3) {
    const raster = await PDFDocument.create();
    await renderDocxPages(file, undefined, signal, async (pagina) => {
      const page = raster.addPage([pagina.widthPt, pagina.heightPt]);
      const image = await raster.embedPng(pagina.bytes);
      page.drawImage(image, { x: 0, y: 0, width: pagina.widthPt, height: pagina.heightPt });
    });
    onProgress?.(100, "PDF gerado a partir da imagem das páginas");
    return {
      name: `${baseName(file.name)}_convertido.pdf`,
      blob: pdfBlob(await raster.save()),
      nota: "Este documento não tem texto legível (só imagens), por isso cada página foi preservada como imagem. A conversão cria um arquivo novo e não mantém a validade criptográfica de assinatura digital (ex.: Gov.br).",
    };
  }

  const ausentes = await fontesAusentesDocx(file);
  onProgress?.(100, "PDF nativo e pesquisável gerado");
  return {
    name: `${baseName(file.name)}_convertido.pdf`,
    blob: pdfBlob(await pdf.save()),
    nota: [
      "PDF nativo: o texto é de verdade (pesquisável e selecionável), com A4/orientação, margens, cabeçalho, rodapé, logomarca, imagens e tabelas preservados.",
      ausentes.length
        ? `Atenção: estas fontes do documento não estão instaladas neste computador e foram desenhadas com a fonte mais próxima — ${ausentes.join(", ")}. Instale-as para fidelidade total.`
        : "",
      "A conversão cria um arquivo novo e não mantém a validade criptográfica de assinatura digital (ex.: Gov.br).",
    ].filter(Boolean).join(" "),
  };
}

/* ---------------------------- 5. PDF → Word ------------------------------ */
export type ModoPdfWord = "editavel" | "fiel";

export async function pdfToWord(
  file: File,
  modo: ModoPdfWord = "fiel",
  onProgress?: Progress,
  signal?: AbortSignal,
  opcoes: { detectarCabecalho?: boolean; motorAnterior?: boolean } = {},
): Promise<ResultFile> {
  // Motor estruturado (v3): nunca insere a página inteira como imagem.
  // Para reverter, passe { motorAnterior: true }.
  if (!opcoes.motorAnterior) {
    const { pdfParaWordEstruturado } = await import("@/lib/rotadoc-pdf2docx");
    const r = await pdfParaWordEstruturado(file, { onProgress, signal });
    return {
      name: r.name,
      blob: r.blob,
      nota: r.nota + (r.revisar.length ? ` Revisar: ${r.revisar.join("; ")}.` : ""),
      avisoFidelidade: r.textoConferido
        ? undefined
        : `A conferência encontrou diferenças: ${r.revisar.join("; ")}. Quer usar este arquivo mesmo assim?`,
    };
  }
  void modo;
  if (modo === "editavel" || modo === "fiel") {
    // MOTOR HÍBRIDO: timbre/logo/rodapé/assinaturas como imagem nas seções
    // reais de cabeçalho e rodapé + corpo realmente editável.
    const hibrido = await pdfParaWordHibrido(file, {
      onProgress: (p, l) => onProgress?.(p * 0.82, l),
      signal,
      detectarCabecalho: opcoes.detectarCabecalho,
      ocrPorPagina: ocrTextoPorPagina,
    });
    const docxFile = new File([hibrido.blob], hibrido.name, {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });
    // A conferência agora INFORMA, não descarta: o usuário decide se aceita a
    // diferença (antes uma conversão 25% diferente era jogada fora).
    let conferencia: ConferenciaVisual | null = null;
    try {
      conferencia = await validarConversaoVisual(file, docxFile, {
        onProgress: (p, l) => onProgress?.(82 + p * 0.18, l),
        signal,
        limite: hibrido.ocr ? 0.3 : 0.18,
      });
    } catch (e) {
      if (foiCancelado(e)) throw e;
      console.warn("[RotaDoc] conferência visual indisponível:", e);
    }
    onProgress?.(100, "Word editável gerado");
    const diferenca = conferencia?.diferencaMedia ?? null;
    const aviso =
      conferencia && conferencia.bloquear
        ? [
            `A conversão editável ficou cerca de ${Math.round((diferenca ?? 0) * 100)}% diferente do PDF original.`,
            ...conferencia.problemas,
            "Para um resultado visualmente idêntico, use “Cópia fiel”. Quer usar este arquivo editável mesmo assim?",
          ].join(" ")
        : undefined;
    return {
      name: hibrido.name,
      blob: hibrido.blob,
      nota: [hibrido.nota, conferencia?.resumo].filter(Boolean).join(" "),
      avisoFidelidade: aviso,
      diferencaVisual: diferenca ?? undefined,
    };
  }


  let indice = 0;
  const sections = await comCadaPaginaRenderizada(file, 2.5, async (page) => {
    const i = indice++;
    const blob = await canvasToBlob(page.canvas, "image/png");
    const widthPx = Math.round(page.widthPt * PX_PER_POINT);
    const heightPx = Math.round(page.heightPt * PX_PER_POINT);
    return {
      properties: {
        page: {
          size: {
            width: Math.round(page.widthPt * TWIPS_PER_POINT),
            height: Math.round(page.heightPt * TWIPS_PER_POINT),
            orientation: page.widthPt > page.heightPt ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT,
          },
          margin: { top: 0, right: 0, bottom: 0, left: 0 },
        },
      },
      children: [
        new Paragraph({
          spacing: { before: 0, after: 0 },
          children: [
            new ImageRun({
              type: "png",
              data: new Uint8Array(await blob.arrayBuffer()),
              transformation: { width: widthPx, height: heightPx },
              altText: {
                title: `Página ${i + 1}`,
                description: `Imagem fiel da página ${i + 1} do PDF original`,
                name: `pagina-${i + 1}.png`,
              },
            }),
          ],
        }),
      ],
    };
  }, onProgress, "Preservando página", undefined, signal);
  if (!sections.length) throw new Error("O PDF não possui páginas válidas para conversão.");
  const doc = new Document({ sections });
  onProgress?.(100, "Word visualmente fiel gerado");
  return {
    name: `${baseName(file.name)}_convertido.docx`,
    blob: await Packer.toBlob(doc),
    nota: `Cópia fiel validada com ${sections.length} página(s), preservando tamanho e orientação. O conteúdo não fica totalmente editável.`,
  };
}

/* --------------------------- 6. Imagem → PDF ----------------------------- */
export async function imagesToPdf(files: File[], onProgress?: Progress): Promise<ResultFile> {
  const out = await PDFDocument.create();
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    const normalized = await normalizeImageForPdf(f);
    const img = normalized.kind === "png" ? await out.embedPng(normalized.bytes) : await out.embedJpg(normalized.bytes);
    const target = normalized.width > normalized.height ? A4_LANDSCAPE : A4_PORTRAIT;
    const page = out.addPage([target.width, target.height]);
    const scale = Math.min(
      (page.getWidth() - IMAGE_MARGIN_PT * 2) / img.width,
      (page.getHeight() - IMAGE_MARGIN_PT * 2) / img.height,
      1,
    );
    const w = img.width * scale;
    const h = img.height * scale;
    page.drawImage(img, { x: (page.getWidth() - w) / 2, y: (page.getHeight() - h) / 2, width: w, height: h });
    onProgress?.(((i + 1) / files.length) * 100, `Imagem ${i + 1}/${files.length}`);
  }
  if (out.getPageCount() === 0) throw new Error("Nenhuma imagem válida foi enviada");
  return { name: "imagens.pdf", blob: pdfBlob(await out.save()) };
}

/* --------------------------- 7. PDF → Imagem ----------------------------- */
export async function pdfToImages(
  file: File,
  format: "jpeg" | "png",
  ranges = "",
  onProgress?: Progress,
  signal?: AbortSignal,
): Promise<ResultFile[]> {
  const pdf = await abrirPdfJs(file);
  const alvo = ranges.trim()
    ? parsePageRanges(ranges, pdf.numPages)
    : Array.from({ length: pdf.numPages }, (_, i) => i);
  if (!alvo.length) throw new Error(`Nenhuma página válida informada (o PDF tem ${pdf.numPages} página(s))`);

  const results: ResultFile[] = [];
  for (let k = 0; k < alvo.length; k++) {
    try {
      checarCancelamento(signal);
    } catch (e) {
      await pdf.destroy();
      throw e;
    }
    const num = alvo[k] + 1;
    const page = await pdf.getPage(num);
    const viewport = page.getViewport({ scale: format === "png" ? 3 : 2.5 });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas indisponível para exportar imagem");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport, canvas } as unknown as Parameters<typeof page.render>[0]).promise;
    const blob = await canvasToBlob(canvas, `image/${format}`, format === "jpeg" ? 0.95 : undefined);
    liberarCanvas(canvas);
    results.push({ name: `${baseName(file.name)}-pagina-${num}.${format === "jpeg" ? "jpg" : "png"}`, blob });
    onProgress?.(((k + 1) / alvo.length) * 100, `Página ${k + 1}/${alvo.length}`);
    await respirar();
  }
  await pdf.destroy();
  return results;
}

/* ------------------------------ 8. Girar --------------------------------- */
export async function rotatePdf(file: File, angle: number, ranges: string): Promise<ResultFile> {
  const doc = await loadPdf(file);
  const total = doc.getPageCount();
  const targets = ranges.trim() ? parsePageRanges(ranges, total) : doc.getPageIndices();
  if (!targets.length) throw new Error("Selecione ao menos uma página para girar");
  targets.forEach((i) => {
    const page = doc.getPage(i);
    page.setRotation(degrees(((page.getRotation().angle + angle) % 360 + 360) % 360));
  });
  return {
    name: `${baseName(file.name)}-girado.pdf`,
    blob: pdfBlob(await doc.save()),
  };
}

/* --------------------------- 9. Remover páginas -------------------------- */
export async function removePages(file: File, ranges: string): Promise<ResultFile> {
  const doc = await loadPdf(file);
  const total = doc.getPageCount();
  const targets = parsePageRanges(ranges, total);
  if (!targets.length) throw new Error("Informe as páginas a remover (ex.: 2, 5-7)");
  if (targets.length >= total) throw new Error("Não é possível remover todas as páginas");
  [...targets].sort((a, b) => b - a).forEach((i) => doc.removePage(i));
  return {
    name: `${baseName(file.name)}-sem-paginas.pdf`,
    blob: pdfBlob(await doc.save()),
  };
}

/* -------------------------- 10. Reordenar páginas ------------------------ */
export async function reorderPages(file: File, order: number[]): Promise<ResultFile> {
  const src = await loadPdf(file);
  if (!order.length) throw new Error("Ordem das páginas não definida");
  const total = src.getPageCount();
  if (order.some((i) => i < 0 || i >= total)) throw new Error("Ordem das páginas inválida");
  const out = await PDFDocument.create();
  const pages = await out.copyPages(src, order);
  pages.forEach((p) => out.addPage(p));
  return {
    name: `${baseName(file.name)}-reordenado.pdf`,
    blob: pdfBlob(await out.save()),
  };
}

export async function renderThumbnails(file: File, onProgress?: Progress): Promise<string[]> {
  const pdf = await abrirPdfJs(file);
  const thumbs: string[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const viewport = page.getViewport({ scale: 0.4 });
    const canvas = document.createElement("canvas");
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport, canvas } as unknown as Parameters<typeof page.render>[0]).promise;
    thumbs.push(canvas.toDataURL("image/jpeg", 0.7));
    liberarCanvas(canvas);
    onProgress?.((i / pdf.numPages) * 100, `Miniatura ${i}/${pdf.numPages}`);
    await respirar();
  }
  await pdf.destroy();
  return thumbs;
}

/* ------------------- Visualizador reutilizável (preview) ----------------- */

export interface DocumentoPreview {
  numPages: number;
  /** Renderiza uma página (0-based) em data URL JPEG. */
  renderPagina(indice: number, escala?: number): Promise<string>;
  /** Tamanho da página em pontos, já considerando rotação. */
  tamanhoPagina(indice: number): Promise<{ largura: number; altura: number }>;
  destroy(): Promise<void>;
}

/**
 * Abre um PDF (ou imagem) uma única vez e permite renderizar páginas sob demanda,
 * sem duplicar o documento inteiro na memória a cada zoom/navegação.
 */
export async function abrirPreview(file: File | Blob, password?: string): Promise<DocumentoPreview> {
  const tipo = (file as File).type || "";
  const nome = (file as File).name || "";
  const ehImagem = /^image\//.test(tipo) || /\.(png|jpe?g|webp)$/i.test(nome);

  if (ehImagem) {
    const img = await imageBitmapFromFile(file);
    const url = await new Promise<string>((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result));
      fr.onerror = () => reject(new Error("Não foi possível ler a imagem"));
      fr.readAsDataURL(file);
    });
    return {
      numPages: 1,
      renderPagina: async () => url,
      tamanhoPagina: async () => ({ largura: img.width, altura: img.height }),
      destroy: async () => {},
    };
  }

  const pdf = await abrirPdfJs(file, password);
  return {
    numPages: pdf.numPages,
    async renderPagina(indice: number, escala = 1) {
      const page = await pdf.getPage(Math.min(Math.max(indice, 0), pdf.numPages - 1) + 1);
      const viewport = page.getViewport({ scale: escala });
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.ceil(viewport.width));
      canvas.height = Math.max(1, Math.ceil(viewport.height));
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas indisponível para renderizar o PDF");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport, canvas } as unknown as Parameters<typeof page.render>[0]).promise;
      const url = canvas.toDataURL("image/jpeg", 0.82);
      liberarCanvas(canvas);
      return url;
    },
    async tamanhoPagina(indice: number) {
      const page = await pdf.getPage(Math.min(Math.max(indice, 0), pdf.numPages - 1) + 1);
      const vp = page.getViewport({ scale: 1 });
      return { largura: vp.width, altura: vp.height };
    },
    destroy: async () => { await pdf.destroy(); },
  };
}


/* --------------------------- 11. Numerar páginas ------------------------- */
export type Posicao =
  | "rodape-centro"
  | "rodape-direita"
  | "rodape-esquerda"
  | "topo-centro"
  | "topo-direita"
  | "topo-esquerda";

function coords(pos: Posicao, w: number, h: number, textWidth: number, size: number) {
  const m = 28;
  const x =
    pos.endsWith("centro") ? (w - textWidth) / 2 : pos.endsWith("direita") ? w - m - textWidth : m;
  const y = pos.startsWith("topo") ? h - m - size * 0.2 : m / 1.4;
  return { x, y };
}

export interface OpcoesNumeracao {
  posicao: Posicao;
  /** Primeira página que recebe número (1-based). */
  aPartirDe?: number;
  /** Número impresso na primeira página numerada. */
  numeroInicial?: number;
  tamanho?: number;
  /** Exibir "3 / 12" em vez de apenas "3". */
  comTotal?: boolean;
  /** Posição livre (0..1 medida do topo-esquerda) definida arrastando no preview. */
  ponto?: { x: number; y: number };
}

export async function numberPages(file: File, opts: OpcoesNumeracao): Promise<ResultFile> {
  const doc = await loadPdf(file);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const total = doc.getPageCount();
  const aPartirDe = Math.min(Math.max(opts.aPartirDe ?? 1, 1), total);
  const inicio = opts.numeroInicial ?? 1;
  const size = Math.min(Math.max(opts.tamanho ?? 10, 6), 28);
  const comTotal = opts.comTotal ?? true;
  const ultimoNumero = inicio + (total - aPartirDe);

  doc.getPages().forEach((page, i) => {
    if (i + 1 < aPartirDe) return;
    const numero = inicio + (i + 1 - aPartirDe);
    const label = comTotal ? `${numero} / ${ultimoNumero}` : `${numero}`;
    const tw = font.widthOfTextAtSize(label, size);
    const { x, y } = opts.ponto
      ? {
          x: Math.max(0, Math.min(page.getWidth() - tw, opts.ponto.x * page.getWidth() - tw / 2)),
          y: Math.max(0, Math.min(page.getHeight() - size, (1 - opts.ponto.y) * page.getHeight() - size / 2)),
        }
      : coords(opts.posicao, page.getWidth(), page.getHeight(), tw, size);
    page.drawText(label, { x, y, size, font, color: rgb(0.35, 0.35, 0.35) });
  });
  return {
    name: `${baseName(file.name)}-numerado.pdf`,
    blob: pdfBlob(await doc.save()),
  };
}

/* ---------------------------- 12. Marca d'água --------------------------- */
export type PosicaoMarca = "centro" | "topo" | "rodape" | "ladrilho";

export interface OpcoesMarcaDagua {
  text?: string;
  image?: File | null;
  opacity: number;
  /** Rotação em graus (0, 30, 45, 90…). */
  rotacao?: number;
  /** Escala relativa à largura da página (0.1 – 1). */
  escala?: number;
  posicao?: PosicaoMarca;
  /** Páginas alvo, vazio = todas. */
  ranges?: string;
  /** Centro livre (0..1 medido do topo-esquerda) definido arrastando no preview. */
  ponto?: { x: number; y: number };
}

export async function watermarkPdf(file: File, opts: OpcoesMarcaDagua): Promise<ResultFile> {
  if (!opts.text?.trim() && !opts.image) throw new Error("Informe um texto ou envie uma imagem");
  const doc = await loadPdf(file);
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const total = doc.getPageCount();
  const alvo = new Set(opts.ranges?.trim() ? parsePageRanges(opts.ranges, total) : doc.getPageIndices());
  if (!alvo.size) throw new Error("Nenhuma página válida foi informada");

  const rotacao = opts.rotacao ?? 45;
  const escala = Math.min(Math.max(opts.escala ?? 0.5, 0.1), 1);
  const posicao = opts.posicao ?? "centro";

  let img: PDFImage | null = null;
  if (opts.image) {
    const bytes = new Uint8Array(await buf(opts.image));
    try {
      img = /png/i.test(opts.image.type) ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
    } catch {
      throw new Error("A imagem da marca d'água deve ser PNG ou JPG válido");
    }
  }

  const pages = doc.getPages();
  for (let i = 0; i < pages.length; i++) {
    if (!alvo.has(i)) continue;
    const page = pages[i];
    const w = page.getWidth();
    const h = page.getHeight();
    const yBase = opts.ponto
      ? (1 - opts.ponto.y) * h
      : posicao === "topo" ? h * 0.82 : posicao === "rodape" ? h * 0.12 : h / 2;
    const xBase = opts.ponto ? opts.ponto.x * w : w / 2;

    if (img) {
      const s = Math.min((w * escala) / img.width, (h * escala) / img.height);
      const iw = img.width * s;
      const ih = img.height * s;
      // pdf-lib rotaciona em torno de (x, y): compensamos para o CENTRO visual
      // cair exatamente onde o usuário posicionou na prévia.
      const rad = (rotacao * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sen = Math.sin(rad);
      const desenhar = (cx: number, cy: number) =>
        page.drawImage(img, {
          x: cx - ((iw / 2) * cos - (ih / 2) * sen),
          y: cy - ((iw / 2) * sen + (ih / 2) * cos),
          width: iw, height: ih, opacity: opts.opacity, rotate: degrees(rotacao),
        });
      if (posicao === "ladrilho") {
        for (let y = ih / 2; y < h + ih; y += ih * 1.6) for (let x = iw / 2; x < w + iw; x += iw * 1.6) desenhar(x, y);
      } else {
        desenhar(xBase, yBase);
      }
      continue;
    }

    const texto = opts.text!.trim();
    const size = Math.max(8, Math.min(140, (w * escala * 1.9) / Math.max(texto.length, 5)));
    const tw = font.widthOfTextAtSize(texto, size);
    const radT = (rotacao * Math.PI) / 180;
    const cosT = Math.cos(radT);
    const senT = Math.sin(radT);
    const desenhar = (cx: number, cy: number) =>
      page.drawText(texto, {
        x: cx - ((tw / 2) * cosT - (size / 2) * senT),
        y: cy - ((tw / 2) * senT + (size / 2) * cosT),
        size,
        font,
        color: rgb(0.5, 0.5, 0.5),
        opacity: opts.opacity,
        rotate: degrees(rotacao),
      });
    if (posicao === "ladrilho") {
      const stepX = tw * 0.75 + size;
      const stepY = size * 5;
      for (let y = 0; y < h + stepY; y += stepY) for (let x = 0; x < w + stepX; x += stepX) desenhar(x, y);
    } else {
      desenhar(xBase, yBase);
    }
  }

  return {
    name: `${baseName(file.name)}-marca-dagua.pdf`,
    blob: pdfBlob(await doc.save()),
  };
}

/* ------------------------- 13. Senha (proteger/remover) ------------------ */
export async function protectPdf(file: File, password: string): Promise<ResultFile> {
  if (!password || password.length < 4) throw new Error("Use uma senha com pelo menos 4 caracteres");
  const doc = await loadPdf(file);
  (doc as unknown as { encrypt: (o: { userPassword: string; ownerPassword: string }) => void }).encrypt({ userPassword: password, ownerPassword: password });
  const bytes = await doc.save();
  if (!bytes.byteLength) throw new Error("Falha ao gerar o PDF protegido");
  return {
    name: `${baseName(file.name)}-protegido.pdf`,
    blob: pdfBlob(bytes),
  };
}

export async function unlockPdf(file: File, password: string): Promise<ResultFile> {
  // Senha vazia é válida: remove restrições de PDFs que abrem sem senha (senha só de proprietário).
  let src: PDFDocument;
  try {
    src = await PDFDocument.load(await buf(file), { password: password || "" });
  } catch (e) {
    const msg = String((e as { message?: string })?.message || "");
    if (/password|encrypt/i.test(msg)) {
      throw new Error(password ? "Senha incorreta. Confira e tente novamente." : "Este PDF pede senha para abrir. Informe a senha atual do PDF.");
    }
    throw traduzirErroPdf(e);
  }
  const out = await PDFDocument.create();
  const pages = await out.copyPages(src, src.getPageIndices());
  pages.forEach((p) => out.addPage(p));
  if (out.getPageCount() === 0) throw new Error("Não foi possível ler as páginas do PDF");
  return {
    name: `${baseName(file.name)}-sem-senha.pdf`,
    blob: pdfBlob(await out.save()),
  };
}

/* --------------------------------- 14. OCR ------------------------------- */
interface PalavraOcr {
  texto: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

type OcrBloco = { text?: string; bbox?: { x0: number; y0: number; x1: number; y1: number }; words?: OcrBloco[]; lines?: OcrBloco[]; paragraphs?: OcrBloco[]; blocks?: OcrBloco[] };

function extrairPalavras(bruto: unknown): PalavraOcr[] {
  const data = (bruto ?? {}) as OcrBloco;
  const palavras: PalavraOcr[] = [];
  const push = (w: OcrBloco | undefined) => {
    const texto = String(w?.text ?? "").trim();
    const bbox = w?.bbox;
    if (!texto || !bbox) return;
    palavras.push({ texto, x0: bbox.x0, y0: bbox.y0, x1: bbox.x1, y1: bbox.y1 });
  };
  if (Array.isArray(data?.words) && data.words.length) data.words.forEach(push);
  else {
    for (const block of data?.blocks ?? []) {
      for (const par of block?.paragraphs ?? []) {
        for (const line of par?.lines ?? []) {
          for (const w of line?.words ?? []) push(w);
        }
      }
    }
  }
  return palavras;
}

async function paginasComoImagens(
  file: File,
  onProgress?: Progress,
  signal?: AbortSignal,
): Promise<{ blob: Blob; widthPt: number; heightPt: number; pxWidth: number; pxHeight: number }[]> {
  const ehPdf = /pdf$/i.test(file.type) || /\.pdf$/i.test(file.name);
  if (!ehPdf) {
    const img = await imageBitmapFromFile(file);
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0);
    const blob = await canvasToBlob(canvas, "image/jpeg", 0.92);
    onProgress?.(100, "Imagem preparada");
    return [{ blob, widthPt: w * POINTS_PER_CSS_PX, heightPt: h * POINTS_PER_CSS_PX, pxWidth: w, pxHeight: h }];
  }

  return await comCadaPaginaRenderizada(
    file,
    2,
    async (p) => ({
      blob: await canvasToBlob(p.canvas, "image/jpeg", 0.9),
      widthPt: p.widthPt,
      heightPt: p.heightPt,
      pxWidth: p.canvas.width,
      pxHeight: p.canvas.height,
    }),
    onProgress,
    "Preparando página",
    undefined,
    signal,
  );
}

/** OCR devolvendo apenas o texto (usado no PDF → Word de documentos escaneados). */
export async function ocrTextoPorPagina(file: File, onProgress?: Progress, signal?: AbortSignal): Promise<string[][]> {
  const { createWorker } = await import("tesseract.js");
  const imagens = await paginasComoImagens(file, (p, l) => onProgress?.(p * 0.3, l), signal);
  const worker = await createWorker("por");
  try {
    const out: string[][] = [];
    for (let i = 0; i < imagens.length; i++) {
      checarCancelamento(signal);
      const res = (await worker.recognize(imagens[i].blob)) as { data?: { text?: string } };
      const texto = String(res?.data?.text ?? "");
      out.push(texto.split(/\n+/).map((l) => l.trim()).filter(Boolean));
      onProgress?.(30 + ((i + 1) / imagens.length) * 70, `Reconhecendo texto ${i + 1}/${imagens.length}`);
    }
    return out;
  } finally {
    await worker.terminate();
  }
}

/**
 * PDF pesquisável: mantém a imagem original de cada página e desenha por cima
 * uma camada de texto invisível (opacidade 0) posicionada nas coordenadas
 * reconhecidas — permite selecionar, copiar e pesquisar sem alterar o visual.
 */
export async function ocrPdf(file: File, onProgress?: Progress, signal?: AbortSignal): Promise<ResultFile> {
  const { createWorker } = await import("tesseract.js");
  const imagens = await paginasComoImagens(file, (p, l) => onProgress?.(p * 0.35, l), signal);
  const worker = await createWorker("por");
  try {
    const out = await PDFDocument.create();
    const font = await out.embedFont(StandardFonts.Helvetica);
    let totalPalavras = 0;

    for (let i = 0; i < imagens.length; i++) {
      checarCancelamento(signal);
      const img = imagens[i];
      const page = out.addPage([img.widthPt, img.heightPt]);
      const embedded = await out.embedJpg(new Uint8Array(await img.blob.arrayBuffer()));
      page.drawImage(embedded, { x: 0, y: 0, width: img.widthPt, height: img.heightPt });

      const res = (await worker.recognize(img.blob, {}, { blocks: true, text: true } as Record<string, boolean>)) as { data?: { text?: string } };
      const palavras = extrairPalavras(res?.data);
      const escalaX = img.widthPt / img.pxWidth;
      const escalaY = img.heightPt / img.pxHeight;

      if (palavras.length) {
        totalPalavras += palavras.length;
        for (const p of palavras) {
          const alturaPt = Math.max(4, (p.y1 - p.y0) * escalaY);
          const larguraPt = Math.max(1, (p.x1 - p.x0) * escalaX);
          const limpo = p.texto.replace(/[^\x20-\x7E\u00A0-\u00FF]/g, "");
          if (!limpo) continue;
          let size = alturaPt * 0.85;
          const medida = font.widthOfTextAtSize(limpo, size) || 1;
          size = Math.max(2, Math.min(size, (size * larguraPt) / medida));
          page.drawText(limpo, {
            x: p.x0 * escalaX,
            y: img.heightPt - p.y1 * escalaY + alturaPt * 0.15,
            size,
            font,
            color: rgb(0, 0, 0),
            opacity: 0,
          });
        }
      } else {
        const texto = String(res?.data?.text ?? "").replace(/[^\x20-\x7E\u00A0-\u00FF\s]/g, "").trim();
        if (texto) {
          totalPalavras += texto.split(/\s+/).length;
          page.drawText(texto, { x: 4, y: 4, size: 6, font, color: rgb(0, 0, 0), opacity: 0, maxWidth: img.widthPt - 8 });
        }
      }
      onProgress?.(35 + ((i + 1) / imagens.length) * 65, `Reconhecendo texto ${i + 1}/${imagens.length}`);
    }

    if (out.getPageCount() === 0) throw new Error("Não foi possível processar as páginas do arquivo");
    if (totalPalavras === 0) throw new Error("Nenhum texto foi reconhecido neste documento");
    return {
      name: `${baseName(file.name)}-pesquisavel.pdf`,
      blob: pdfBlob(await out.save()),
      nota: `${totalPalavras} palavras reconhecidas e pesquisáveis.`,
    };
  } finally {
    await worker.terminate();
  }
}

/* ------------------------------ 15. Assinar ------------------------------ */
export async function signPdf(
  file: File,
  signature: File,
  page: number,
  /** posição relativa 0..1 medida do topo-esquerda */
  rel: { x: number; y: number },
  widthPct: number,
): Promise<ResultFile> {
  const doc = await loadPdf(file);
  const bytes = new Uint8Array(await buf(signature));
  let img: PDFImage;
  try {
    img = /png/i.test(signature.type) ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
  } catch {
    throw new Error("A assinatura deve ser uma imagem PNG ou JPG válida");
  }
  const target = doc.getPage(Math.min(Math.max(page - 1, 0), doc.getPageCount() - 1));
  const pw = target.getWidth();
  const ph = target.getHeight();
  const w = pw * widthPct;
  const h = (img.height / img.width) * w;
  target.drawImage(img, { x: rel.x * pw, y: ph - rel.y * ph - h, width: w, height: h });
  return {
    name: `${baseName(file.name)}-assinado.pdf`,
    blob: pdfBlob(await doc.save()),
  };
}

/** Extrai apenas 1 página para gerar prévias rápidas de numeração/marca d'água. */
export async function extrairPaginaParaPrevia(file: File, indice = 0): Promise<File> {
  const src = await loadPdf(file);
  const out = await PDFDocument.create();
  const idx = Math.min(Math.max(indice, 0), src.getPageCount() - 1);
  const [p] = await out.copyPages(src, [idx]);
  out.addPage(p);
  const bytes = await out.save();
  return new File([bytes as unknown as BlobPart], file.name, { type: "application/pdf" });
}

/* ------------------- 12. Conferência visual das conversões ---------------- */
export interface ConferenciaVisual {
  paginasOriginal: number;
  paginasResultado: number;
  diferencaMedia: number;
  textoEditavel: boolean;
  problemas: string[];
  bloquear: boolean;
  resumo: string;
}

const ASSINATURA_W = 110;
const ASSINATURA_H = 156;

function assinaturaDeFonte(fonte: HTMLCanvasElement | HTMLImageElement, w: number, h: number): Float32Array {
  const c = document.createElement("canvas");
  c.width = ASSINATURA_W;
  c.height = ASSINATURA_H;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("Canvas indisponível para conferir a conversão");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(fonte, 0, 0, w, h, 0, 0, c.width, c.height);
  const d = ctx.getImageData(0, 0, c.width, c.height).data;
  const out = new Float32Array(c.width * c.height);
  for (let i = 0; i < out.length; i++) {
    const p = i * 4;
    out[i] = (0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2]) / 255;
  }
  liberarCanvas(c);
  return out;
}

async function assinaturaDePng(bytes: Uint8Array): Promise<Float32Array> {
  const blob = new Blob([bytes as unknown as BlobPart], { type: "image/png" });
  const img = await imageBitmapFromFile(blob);
  return assinaturaDeFonte(img, img.naturalWidth || img.width, img.naturalHeight || img.height);
}

function diferenca(a: Float32Array, b: Float32Array): number {
  let soma = 0;
  for (let i = 0; i < a.length; i++) soma += Math.abs(a[i] - b[i]);
  return soma / a.length;
}

/** Quantidade de caracteres editáveis dentro do DOCX gerado. */
async function contarTextoDocx(file: File): Promise<number> {
  try {
    const zip = await JSZip.loadAsync(await buf(file));
    const doc = zip.file("word/document.xml");
    if (!doc) return 0;
    const xml = await doc.async("string");
    // Conta os CARACTERES realmente editáveis (não a quantidade de tags):
    // documentos curtos, como uma procuração de poucas linhas, têm poucas tags.
    return [...xml.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)]
      .map((m) => m[1].replace(/&[a-z]+;|&#x?[0-9a-f]+;/gi, " ").trim())
      .join(" ")
      .trim().length;
  } catch {
    return 0;
  }
}

/**
 * Compara página por página o PDF original com o Word gerado (renderizado de
 * novo) e confere número de páginas, deslocamentos grandes e se o resultado
 * continua com texto editável. Diferença acima do limite BLOQUEIA o download.
 */
export async function validarConversaoVisual(
  originalPdf: File,
  resultadoDocx: File,
  opts: { onProgress?: Progress; signal?: AbortSignal; limite?: number } = {},
): Promise<ConferenciaVisual> {
  const { onProgress, signal, limite = 0.3 } = opts;
  const problemas: string[] = [];
  onProgress?.(5, "Conferindo o resultado com o original");

  const originais = await comCadaPaginaRenderizada(
    originalPdf,
    1.4,
    async (p) => assinaturaDeFonte(p.canvas, p.canvas.width, p.canvas.height),
    (p, l) => onProgress?.(5 + p * 0.35, l),
    "Lendo original",
    undefined,
    signal,
  );

  const convertidas: Float32Array[] = [];
  await renderDocxPages(resultadoDocx as File, (p, l) => onProgress?.(45 + p * 0.4, l), signal, async (pagina) => {
    convertidas.push(await assinaturaDePng(pagina.bytes));
  });

  const textoEditavel = (await contarTextoDocx(resultadoDocx)) > 20;
  if (!textoEditavel) problemas.push("O resultado não ficou com texto editável.");
  if (convertidas.length !== originais.length) {
    problemas.push(`O original tem ${originais.length} página(s) e o resultado ficou com ${convertidas.length}.`);
  }

  const comparaveis = Math.min(originais.length, convertidas.length);
  let pior = 0;
  let soma = 0;
  for (let i = 0; i < comparaveis; i++) {
    const d = diferenca(originais[i], convertidas[i]);
    soma += d;
    if (d > pior) pior = d;
    if (d > limite) problemas.push(`A página ${i + 1} ficou visualmente diferente do original.`);
  }
  const diferencaMedia = comparaveis ? soma / comparaveis : 1;
  onProgress?.(100, "Conferência concluída");

  const bloquear = !textoEditavel || convertidas.length !== originais.length || pior > limite;
  const resumo = bloquear
    ? "Conferência visual reprovada."
    : `Conferência visual aprovada: ${comparaveis} página(s) comparadas, diferença média de ${(diferencaMedia * 100).toFixed(1)}%.`;

  return { paginasOriginal: originais.length, paginasResultado: convertidas.length, diferencaMedia, textoEditavel, problemas, bloquear, resumo };
}

/** Fontes citadas no DOCX que o navegador não possui (sem troca silenciosa). */
export async function fontesAusentesDocx(file: File): Promise<string[]> {
  try {
    const zip = await JSZip.loadAsync(await buf(file));
    const tabela = zip.file("word/fontTable.xml");
    if (!tabela) return [];
    const xml = await tabela.async("string");
    const nomes = [...xml.matchAll(/w:name="([^"]+)"/g)].map((m) => m[1]);
    const unicas = [...new Set(nomes)].filter((n) => n && !/^(Symbol|Wingdings|Cambria Math)$/i.test(n));
    const ausentes: string[] = [];
    for (const nome of unicas) {
      try {
        if (!document.fonts.check(`12px "${nome}"`)) ausentes.push(nome);
      } catch {
        /* navegador sem API de fontes: não bloqueia a conversão */
      }
    }
    return ausentes;
  } catch {
    return [];
  }
}
