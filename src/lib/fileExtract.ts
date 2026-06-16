// Client-side text extraction for chat attachments.
// PDF: pdfjs-dist (sem worker externo: configura inline)
// DOCX: mammoth
// TXT/MD: FileReader.readAsText

import * as pdfjsLib from "pdfjs-dist";
// @ts-ignore — Vite resolve o worker como URL
import pdfWorker from "pdfjs-dist/build/pdf.worker.min.mjs?url";

(pdfjsLib as any).GlobalWorkerOptions.workerSrc = pdfWorker;

export async function extractPdfText(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const pdf = await (pdfjsLib as any).getDocument({ data: buf }).promise;
  const out: string[] = [];
  const max = Math.min(pdf.numPages, 50);
  for (let i = 1; i <= max; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    out.push(content.items.map((it: any) => it.str).join(" "));
  }
  return out.join("\n\n").trim();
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
  | { kind: "text"; name: string; mime: string; text: string }
  | { kind: "image"; name: string; mime: string; dataUrl: string; file?: File };

export async function processFile(file: File): Promise<Attachment> {
  const name = file.name;
  const mime = file.type || "";

  if (mime.startsWith("image/")) {
    const dataUrl = await fileToDataUrl(file);
    return { kind: "image", name, mime, dataUrl, file };
  }

  if (mime === "application/pdf" || /\.pdf$/i.test(name)) {
    const text = await extractPdfText(file);
    return { kind: "text", name, mime: "application/pdf", text };
  }

  if (
    mime ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    /\.docx$/i.test(name)
  ) {
    const text = await extractDocxText(file);
    return { kind: "text", name, mime: "docx", text };
  }

  // texto puro / md / csv / json
  const text = await extractPlainText(file);
  return { kind: "text", name, mime: mime || "text/plain", text };
}
