/**
 * RotaDoc — operações de PDF 100% no navegador (nenhum arquivo sai do computador).
 */
import { PDFDocument, degrees, rgb, StandardFonts } from "@cantoo/pdf-lib";
import * as pdfjs from "pdfjs-dist";
// @ts-ignore - vite resolve o worker como URL
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { Document, Packer, Paragraph, TextRun, AlignmentType } from "docx";
import mammoth from "mammoth";
import jsPDF from "jspdf";

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl as string;

export const MAX_FILE_BYTES = 100 * 1024 * 1024;

export type Progress = (pct: number, label?: string) => void;

export interface ResultFile {
  name: string;
  blob: Blob;
}

const buf = (f: File | Blob) => f.arrayBuffer();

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
  return { name: "documentos-juntos.pdf", blob: new Blob([await out.save()], { type: "application/pdf" }) };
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
        blob: new Blob([await out.save()], { type: "application/pdf" }),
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
      blob: new Blob([await out.save()], { type: "application/pdf" }),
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
  const data = new Uint8Array(await buf(file));
  const pdf = await pdfjs.getDocument({ data }).promise;
  const out = await PDFDocument.create();
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const viewport = page.getViewport({ scale: 1.4 });
    const canvas = document.createElement("canvas");
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport, canvas } as any).promise;
    const jpeg = canvas.toDataURL("image/jpeg", quality);
    const img = await out.embedJpg(jpeg);
    const p = out.addPage([viewport.width, viewport.height]);
    p.drawImage(img, { x: 0, y: 0, width: viewport.width, height: viewport.height });
    onProgress?.((i / pdf.numPages) * 100, `Comprimindo página ${i}/${pdf.numPages}`);
  }
  return {
    name: `${baseName(file.name)}-comprimido.pdf`,
    blob: new Blob([await out.save()], { type: "application/pdf" }),
  };
}

/* ---------------------------- 4. Word → PDF ------------------------------ */
export async function wordToPdf(file: File, onProgress?: Progress): Promise<ResultFile> {
  const { value: html } = await mammoth.convertToHtml({ arrayBuffer: await buf(file) });
  onProgress?.(50, "Convertendo...");
  const div = document.createElement("div");
  div.innerHTML = html;
  const blocks = Array.from(div.querySelectorAll("p,h1,h2,h3,h4,li")).map((el) => ({
    text: (el.textContent || "").trim(),
    heading: /^H[1-4]$/.test(el.tagName),
    bullet: el.tagName === "LI",
  }));

  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 20;
  let y = margin;
  for (const b of blocks) {
    if (!b.text) {
      y += 4;
      continue;
    }
    doc.setFont("times", b.heading ? "bold" : "normal");
    doc.setFontSize(b.heading ? 14 : 11);
    const lines = doc.splitTextToSize((b.bullet ? "• " : "") + b.text, pageW - margin * 2);
    for (const line of lines) {
      if (y > pageH - margin) {
        doc.addPage();
        y = margin;
      }
      doc.text(line, margin, y);
      y += b.heading ? 7 : 6;
    }
    y += 2;
  }
  onProgress?.(100);
  return { name: `${baseName(file.name)}.pdf`, blob: doc.output("blob") };
}

/* ---------------------------- 5. PDF → Word ------------------------------ */
export async function pdfToWord(file: File, onProgress?: Progress): Promise<ResultFile> {
  const data = new Uint8Array(await buf(file));
  const pdf = await pdfjs.getDocument({ data }).promise;
  const paragraphs: Paragraph[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    let line = "";
    let lastY: number | null = null;
    for (const item of content.items as any[]) {
      const y = Math.round(item.transform?.[5] ?? 0);
      if (lastY !== null && Math.abs(y - lastY) > 3) {
        paragraphs.push(
          new Paragraph({
            alignment: AlignmentType.JUSTIFIED,
            children: [new TextRun({ text: line.trim(), size: 24, font: "Times New Roman" })],
          }),
        );
        line = "";
      }
      line += item.str + (item.hasEOL ? " " : "");
      lastY = y;
    }
    if (line.trim()) {
      paragraphs.push(
        new Paragraph({
          alignment: AlignmentType.JUSTIFIED,
          children: [new TextRun({ text: line.trim(), size: 24, font: "Times New Roman" })],
        }),
      );
    }
    onProgress?.((i / pdf.numPages) * 100, `Lendo página ${i}/${pdf.numPages}`);
  }
  if (!paragraphs.length) {
    throw new Error("Este PDF não tem texto selecionável. Use a ferramenta de OCR primeiro.");
  }
  const doc = new Document({
    sections: [
      {
        properties: {
          page: { size: { width: 11906, height: 16838 }, margin: { top: 1701, left: 1701, bottom: 1134, right: 1134 } },
        },
        children: paragraphs,
      },
    ],
  });
  return { name: `${baseName(file.name)}.docx`, blob: await Packer.toBlob(doc) };
}

/* --------------------------- 6. Imagem → PDF ----------------------------- */
export async function imagesToPdf(files: File[], onProgress?: Progress): Promise<ResultFile> {
  const out = await PDFDocument.create();
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    const bytes = new Uint8Array(await buf(f));
    const img = /png$/i.test(f.type) || /\.png$/i.test(f.name)
      ? await out.embedPng(bytes)
      : await out.embedJpg(bytes);
    const page = out.addPage([595.28, 841.89]); // A4 pt
    const scale = Math.min((page.getWidth() - 40) / img.width, (page.getHeight() - 40) / img.height);
    const w = img.width * scale;
    const h = img.height * scale;
    page.drawImage(img, { x: (page.getWidth() - w) / 2, y: (page.getHeight() - h) / 2, width: w, height: h });
    onProgress?.(((i + 1) / files.length) * 100, `Imagem ${i + 1}/${files.length}`);
  }
  return { name: "imagens.pdf", blob: new Blob([await out.save()], { type: "application/pdf" }) };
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
    const viewport = page.getViewport({ scale: 2 });
    const canvas = document.createElement("canvas");
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport, canvas } as any).promise;
    const blob: Blob = await new Promise((res) =>
      canvas.toBlob((b) => res(b as Blob), `image/${format}`, 0.92),
    );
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
    blob: new Blob([await doc.save()], { type: "application/pdf" }),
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
    blob: new Blob([await doc.save()], { type: "application/pdf" }),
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
    blob: new Blob([await out.save()], { type: "application/pdf" }),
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
    blob: new Blob([await doc.save()], { type: "application/pdf" }),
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
    blob: new Blob([await doc.save()], { type: "application/pdf" }),
  };
}

/* ------------------------- 13. Senha (proteger/remover) ------------------ */
export async function protectPdf(file: File, password: string): Promise<ResultFile> {
  const doc = await loadPdf(file);
  doc.encrypt({ userPassword: password, ownerPassword: password });
  return {
    name: `${baseName(file.name)}-protegido.pdf`,
    blob: new Blob([await doc.save()], { type: "application/pdf" }),
  };
}

export async function unlockPdf(file: File, password: string): Promise<ResultFile> {
  const src = await PDFDocument.load(await buf(file), { password });
  const out = await PDFDocument.create();
  const pages = await out.copyPages(src, src.getPageIndices());
  pages.forEach((p) => out.addPage(p));
  return {
    name: `${baseName(file.name)}-sem-senha.pdf`,
    blob: new Blob([await out.save()], { type: "application/pdf" }),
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
      blob: new Blob([await merged.save()], { type: "application/pdf" }),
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
    blob: new Blob([await doc.save()], { type: "application/pdf" }),
  };
}
