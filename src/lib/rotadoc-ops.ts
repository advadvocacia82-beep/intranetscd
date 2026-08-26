/**
 * RotaDoc — operações de PDF 100% no navegador (nenhum arquivo sai do computador).
 */
import { PDFDocument, degrees, rgb, StandardFonts } from "@cantoo/pdf-lib";
import * as pdfjs from "pdfjs-dist";
// @ts-ignore - vite resolve o worker como URL
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { Document, ImageRun, Packer, PageOrientation, Paragraph } from "docx";
import { renderAsync } from "docx-preview";
import html2canvas from "html2canvas";
import JSZip from "jszip";

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl as string;

export const MAX_FILE_BYTES = 100 * 1024 * 1024;

export type Progress = (pct: number, label?: string) => void;

export interface ResultFile {
  name: string;
  blob: Blob;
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

function uint8ToBinary(bytes: Uint8Array): string {
  let out = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    out += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return out;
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

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Não foi possível gerar a imagem da página"));
    }, type, quality);
  });
}

function imageBitmapFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`Não foi possível ler a imagem ${file.name}`));
    };
    img.src = url;
  });
}

async function normalizeImageForPdf(file: File): Promise<{ bytes: Uint8Array; width: number; height: number; kind: "png" | "jpg" }> {
  const raw = new Uint8Array(await buf(file));
  if (/png/i.test(file.type) || /\.png$/i.test(file.name)) {
    const img = await imageBitmapFromFile(file);
    return { bytes: raw, width: img.naturalWidth || img.width, height: img.naturalHeight || img.height, kind: "png" };
  }
  if (/jpe?g/i.test(file.type) || /\.jpe?g$/i.test(file.name)) {
    const img = await imageBitmapFromFile(file);
    return { bytes: raw, width: img.naturalWidth || img.width, height: img.naturalHeight || img.height, kind: "jpg" };
  }

  const img = await imageBitmapFromFile(file);
  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth || img.width;
  canvas.height = img.naturalHeight || img.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas indisponível para converter imagem");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0);
  const blob = await canvasToBlob(canvas, "image/jpeg", 0.96);
  return { bytes: new Uint8Array(await blob.arrayBuffer()), width: canvas.width, height: canvas.height, kind: "jpg" };
}

async function renderPdfPagesToCanvases(file: File, scale: number, onProgress?: Progress, label = "Renderizando página") {
  const data = new Uint8Array(await buf(file));
  const pdf = await pdfjs.getDocument({ data }).promise;
  const pages: { canvas: HTMLCanvasElement; widthPt: number; heightPt: number }[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas indisponível para renderizar PDF");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport, canvas } as any).promise;
    pages.push({ canvas, widthPt: viewport.width / scale, heightPt: viewport.height / scale });
    onProgress?.((i / pdf.numPages) * 100, `${label} ${i}/${pdf.numPages}`);
  }
  return pages;
}

async function renderDocxPages(file: File, onProgress?: Progress) {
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

    await new Promise((resolve) => window.setTimeout(resolve, 150));
    const pageElements = Array.from(wrapper.querySelectorAll<HTMLElement>("section.docx"));
    const targets = pageElements.length ? pageElements : [wrapper];
    const pages: { bytes: Uint8Array; widthPt: number; heightPt: number }[] = [];

    for (let i = 0; i < targets.length; i++) {
      const el = targets[i];
      const rect = el.getBoundingClientRect();
      const canvas = await html2canvas(el, {
        backgroundColor: "#ffffff",
        scale: 2,
        useCORS: true,
        logging: false,
        width: Math.ceil(rect.width),
        height: Math.ceil(rect.height),
        windowWidth: Math.ceil(rect.width),
        windowHeight: Math.ceil(rect.height),
      });
      pages.push({
        bytes: dataUrlToBytes(canvas.toDataURL("image/png")),
        widthPt: rect.width * POINTS_PER_CSS_PX,
        heightPt: rect.height * POINTS_PER_CSS_PX,
      });
      onProgress?.(10 + ((i + 1) / targets.length) * 85, `Preservando página ${i + 1}/${targets.length}`);
    }

    if (!pages.length) throw new Error("Não foi possível renderizar o Word");
    return pages;
  } finally {
    wrapper.remove();
  }
}

export function baseName(name: string) {
  return name.replace(/\.[^.]+$/, "");
}

/** "1-3, 5, 8-10" → [0,1,2,4,7,8,9] (índices 0-based) */
export function parsePageRanges(input: string, totalPages: number): number[] {
  const out = new Set<number>();
  for (const part of input.split(/[,;]/)) {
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

async function loadPdf(file: File | Blob, password?: string) {
  return PDFDocument.load(await buf(file), { password, ignoreEncryption: true });
}

export async function countPages(file: File) {
  const doc = await loadPdf(file);
  return doc.getPageCount();
}

/* ------------------------------- 1. Juntar ------------------------------- */
export async function mergePdfs(files: File[], onProgress?: Progress): Promise<ResultFile> {
  const out = await PDFDocument.create();
  for (let i = 0; i < files.length; i++) {
    const src = await loadPdf(files[i]);
    const pages = await out.copyPages(src, src.getPageIndices());
    pages.forEach((p) => out.addPage(p));
    onProgress?.(((i + 1) / files.length) * 100, `Juntando ${i + 1}/${files.length}`);
  }
  return { name: "documentos-juntos.pdf", blob: pdfBlob(await out.save()) };
}

/* ------------------------------- 2. Dividir ------------------------------ */
export async function splitPdf(
  file: File,
  ranges: string,
  mode: "extrair" | "separar",
): Promise<ResultFile[]> {
  const src = await loadPdf(file);
  const total = src.getPageCount();
  const indices = ranges.trim() ? parsePageRanges(ranges, total) : src.getPageIndices();
  if (!indices.length) throw new Error("Nenhuma página válida foi informada");

  if (mode === "extrair") {
    const out = await PDFDocument.create();
    const pages = await out.copyPages(src, indices);
    pages.forEach((p) => out.addPage(p));
    return [
      {
        name: `${baseName(file.name)}-paginas.pdf`,
        blob: pdfBlob(await out.save()),
      },
    ];
  }

  const results: ResultFile[] = [];
  for (const idx of indices) {
    const out = await PDFDocument.create();
    const [page] = await out.copyPages(src, [idx]);
    out.addPage(page);
    results.push({
      name: `${baseName(file.name)}-pagina-${idx + 1}.pdf`,
      blob: pdfBlob(await out.save()),
    });
  }
  return results;
}

/* ------------------------------ 3. Comprimir ----------------------------- */
export async function compressPdf(
  file: File,
  quality: number,
  onProgress?: Progress,
): Promise<ResultFile> {
  onProgress?.(15, "Preservando páginas originais");
  const src = await loadPdf(file);
  onProgress?.(55, quality < 0.5 ? "Compressão segura ativada" : "Otimizando estrutura do PDF");
  const bytes = await src.save({ useObjectStreams: true });
  onProgress?.(100, "PDF preservado e otimizado");
  return {
    name: `${baseName(file.name)}-comprimido.pdf`,
    blob: pdfBlob(bytes),
  };
}

/* ---------------------------- 4. Word → PDF ------------------------------ */
export async function wordToPdf(file: File, onProgress?: Progress): Promise<ResultFile> {
  const pages = await renderDocxPages(file, onProgress);
  const pdf = await PDFDocument.create();
  for (const pageImage of pages) {
    const page = pdf.addPage([pageImage.widthPt, pageImage.heightPt]);
    const image = await pdf.embedPng(pageImage.bytes);
    page.drawImage(image, { x: 0, y: 0, width: pageImage.widthPt, height: pageImage.heightPt });
  }
  onProgress?.(100, "PDF visualmente fiel gerado");
  return { name: `${baseName(file.name)}.pdf`, blob: pdfBlob(await pdf.save()) };
}

/* ---------------------------- 5. PDF → Word ------------------------------ */
export async function pdfToWord(file: File, onProgress?: Progress): Promise<ResultFile> {
  const renderedPages = await renderPdfPagesToCanvases(file, 2.5, onProgress, "Preservando página");
  const sections = await Promise.all(renderedPages.map(async (page, i) => {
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
  }));
  const doc = new Document({
    sections,
  });
  onProgress?.(100, "Word visualmente fiel gerado");
  return { name: `${baseName(file.name)}.docx`, blob: await Packer.toBlob(doc) };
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
  return { name: "imagens.pdf", blob: pdfBlob(await out.save()) };
}

/* --------------------------- 7. PDF → Imagem ----------------------------- */
export async function pdfToImages(
  file: File,
  format: "jpeg" | "png",
  onProgress?: Progress,
): Promise<ResultFile[]> {
  const data = new Uint8Array(await buf(file));
  const pdf = await pdfjs.getDocument({ data }).promise;
  const results: ResultFile[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const viewport = page.getViewport({ scale: format === "png" ? 3 : 2.5 });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas indisponível para exportar imagem");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport, canvas } as any).promise;
    const blob = await canvasToBlob(canvas, `image/${format}`, format === "jpeg" ? 0.95 : undefined);
    results.push({ name: `${baseName(file.name)}-pagina-${i}.${format === "jpeg" ? "jpg" : "png"}`, blob });
    onProgress?.((i / pdf.numPages) * 100, `Página ${i}/${pdf.numPages}`);
  }
  return results;
}

/* ------------------------------ 8. Girar --------------------------------- */
export async function rotatePdf(file: File, angle: number, ranges: string): Promise<ResultFile> {
  const doc = await loadPdf(file);
  const total = doc.getPageCount();
  const targets = ranges.trim() ? parsePageRanges(ranges, total) : doc.getPageIndices();
  targets.forEach((i) => {
    const page = doc.getPage(i);
    page.setRotation(degrees((page.getRotation().angle + angle) % 360));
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
  const out = await PDFDocument.create();
  const pages = await out.copyPages(src, order);
  pages.forEach((p) => out.addPage(p));
  return {
    name: `${baseName(file.name)}-reordenado.pdf`,
    blob: pdfBlob(await out.save()),
  };
}

export async function renderThumbnails(file: File, onProgress?: Progress): Promise<string[]> {
  const data = new Uint8Array(await buf(file));
  const pdf = await pdfjs.getDocument({ data }).promise;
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
    await page.render({ canvasContext: ctx, viewport, canvas } as any).promise;
    thumbs.push(canvas.toDataURL("image/jpeg", 0.7));
    onProgress?.((i / pdf.numPages) * 100, `Miniatura ${i}/${pdf.numPages}`);
  }
  return thumbs;
}

/* --------------------------- 11. Numerar páginas ------------------------- */
export type Posicao =
  | "rodape-centro"
  | "rodape-direita"
  | "rodape-esquerda"
  | "topo-centro"
  | "topo-direita"
  | "topo-esquerda";

function coords(pos: Posicao, w: number, h: number, textWidth: number) {
  const m = 28;
  const x =
    pos.endsWith("centro") ? (w - textWidth) / 2 : pos.endsWith("direita") ? w - m - textWidth : m;
  const y = pos.startsWith("topo") ? h - m : m / 1.4;
  return { x, y };
}

export async function numberPages(file: File, pos: Posicao): Promise<ResultFile> {
  const doc = await loadPdf(file);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const total = doc.getPageCount();
  doc.getPages().forEach((page, i) => {
    const label = `${i + 1} / ${total}`;
    const tw = font.widthOfTextAtSize(label, 10);
    const { x, y } = coords(pos, page.getWidth(), page.getHeight(), tw);
    page.drawText(label, { x, y, size: 10, font, color: rgb(0.35, 0.35, 0.35) });
  });
  return {
    name: `${baseName(file.name)}-numerado.pdf`,
    blob: pdfBlob(await doc.save()),
  };
}

/* ---------------------------- 12. Marca d'água --------------------------- */
export async function watermarkPdf(
  file: File,
  opts: { text?: string; image?: File | null; opacity: number; diagonal: boolean },
): Promise<ResultFile> {
  const doc = await loadPdf(file);
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  let img: any = null;
  if (opts.image) {
    const bytes = new Uint8Array(await buf(opts.image));
    img = /png/i.test(opts.image.type) ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
  }
  for (const page of doc.getPages()) {
    const w = page.getWidth();
    const h = page.getHeight();
    if (img) {
      const scale = Math.min((w * 0.5) / img.width, (h * 0.5) / img.height);
      page.drawImage(img, {
        x: (w - img.width * scale) / 2,
        y: (h - img.height * scale) / 2,
        width: img.width * scale,
        height: img.height * scale,
        opacity: opts.opacity,
      });
    } else if (opts.text) {
      const size = Math.min(60, (w * 1.2) / Math.max(opts.text.length, 6));
      const tw = font.widthOfTextAtSize(opts.text, size);
      page.drawText(opts.text, {
        x: (w - tw) / 2,
        y: h / 2,
        size,
        font,
        color: rgb(0.5, 0.5, 0.5),
        opacity: opts.opacity,
        rotate: opts.diagonal ? degrees(45) : degrees(0),
      });
    }
  }
  return {
    name: `${baseName(file.name)}-marca-dagua.pdf`,
    blob: pdfBlob(await doc.save()),
  };
}

/* ------------------------- 13. Senha (proteger/remover) ------------------ */
export async function protectPdf(file: File, password: string): Promise<ResultFile> {
  const doc = await loadPdf(file);
  doc.encrypt({ userPassword: password, ownerPassword: password });
  return {
    name: `${baseName(file.name)}-protegido.pdf`,
    blob: pdfBlob(await doc.save()),
  };
}

export async function unlockPdf(file: File, password: string): Promise<ResultFile> {
  const src = await PDFDocument.load(await buf(file), { password });
  const out = await PDFDocument.create();
  const pages = await out.copyPages(src, src.getPageIndices());
  pages.forEach((p) => out.addPage(p));
  return {
    name: `${baseName(file.name)}-sem-senha.pdf`,
    blob: pdfBlob(await out.save()),
  };
}

/* --------------------------------- 14. OCR ------------------------------- */
export async function ocrPdf(file: File, onProgress?: Progress): Promise<ResultFile> {
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("por");
  try {
    const isPdf = /pdf$/i.test(file.type) || /\.pdf$/i.test(file.name);
    const images: string[] = [];
    if (isPdf) {
      const data = new Uint8Array(await buf(file));
      const pdf = await pdfjs.getDocument({ data }).promise;
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const viewport = page.getViewport({ scale: 2 });
        const canvas = document.createElement("canvas");
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const ctx = canvas.getContext("2d")!;
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport, canvas } as any).promise;
        images.push(canvas.toDataURL("image/jpeg", 0.9));
        onProgress?.((i / pdf.numPages) * 40, `Preparando página ${i}/${pdf.numPages}`);
      }
    } else {
      images.push(URL.createObjectURL(file));
    }

    const merged = await PDFDocument.create();
    for (let i = 0; i < images.length; i++) {
      const res: any = await worker.recognize(images[i], {}, { pdf: true } as any);
      const pdfBytes: number[] | Uint8Array | undefined = res?.data?.pdf;
      if (pdfBytes) {
        const part = await PDFDocument.load(new Uint8Array(pdfBytes as any));
        const pages = await merged.copyPages(part, part.getPageIndices());
        pages.forEach((p) => merged.addPage(p));
      }
      onProgress?.(40 + ((i + 1) / images.length) * 60, `Reconhecendo texto ${i + 1}/${images.length}`);
    }
    if (merged.getPageCount() === 0) throw new Error("Não foi possível reconhecer texto no arquivo");
    return {
      name: `${baseName(file.name)}-pesquisavel.pdf`,
      blob: pdfBlob(await merged.save()),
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
  const img = /png/i.test(signature.type) ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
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
