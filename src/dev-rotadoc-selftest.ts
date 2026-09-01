/* Arquivo temporário de verificação em navegador real (removido após os testes). */
import { PDFDocument, StandardFonts, rgb } from "@cantoo/pdf-lib";
import {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType,
  Header, Footer, PageBreak, ImageRun, AlignmentType,
} from "docx";
import * as ops from "@/lib/rotadoc-ops";

async function pdfComTexto(paginas: number): Promise<File> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 0; i < paginas; i++) {
    const p = doc.addPage([595.28, 841.89]);
    p.drawText(`RECURSO INOMINADO - pagina ${i + 1}`, { x: 50, y: 760, size: 18, font, color: rgb(0, 0, 0) });
    p.drawText("Excelentissimo Senhor Doutor Juiz de Direito", { x: 50, y: 700, size: 12, font });
  }
  return new File([(await doc.save()) as unknown as BlobPart], "peca.pdf", { type: "application/pdf" });
}

function pngGrande(w = 900, h = 1200): Promise<File> {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const ctx = c.getContext("2d")!;
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, "#123"); g.addColorStop(1, "#eee");
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#000"; ctx.font = "72px serif";
  ctx.fillText("CONTRATO", 60, 200);
  return new Promise((res) => c.toBlob((b) => res(new File([b!], "foto.png", { type: "image/png" })), "image/png"));
}

async function pdfEscaneado(): Promise<File> {
  const c = document.createElement("canvas");
  c.width = 1240; c.height = 1754;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = "#000"; ctx.font = "48px Arial";
  ctx.fillText("PROCURACAO JUDICIAL", 90, 200);
  ctx.font = "34px Arial";
  ctx.fillText("Outorgante Maria da Silva outorga poderes", 90, 300);
  ctx.fillText("ao advogado para representar em juizo.", 90, 360);
  const blob: Blob = await new Promise((r) => c.toBlob((b) => r(b!), "image/jpeg", 0.9));
  const doc = await PDFDocument.create();
  const img = await doc.embedJpg(new Uint8Array(await blob.arrayBuffer()));
  const page = doc.addPage([595.28, 841.89]);
  page.drawImage(img, { x: 0, y: 0, width: 595.28, height: 841.89 });
  return new File([(await doc.save()) as unknown as BlobPart], "escaneado.pdf", { type: "application/pdf" });
}

async function docxCompleto(): Promise<File> {
  const img = await pngGrande(300, 200);
  const doc = new Document({
    sections: [{
      properties: { page: { size: { width: 12240, height: 15840 }, margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 } } },
      headers: { default: new Header({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "ScD ADVOCACIA - TIMBRE", bold: true })] })] }) },
      footers: { default: new Footer({ children: [new Paragraph({ children: [new TextRun("Rua Exemplo, 100 - Sao Luis/MA")] })] }) },
      children: [
        new Paragraph({ children: [new TextRun({ text: "PETICAO INICIAL", bold: true, size: 32 })] }),
        new Paragraph({ children: [new TextRun("Texto do corpo com formatacao normal.")] }),
        new Table({
          width: { size: 9360, type: WidthType.DXA },
          columnWidths: [4680, 4680],
          rows: [
            new TableRow({ children: [
              new TableCell({ width: { size: 4680, type: WidthType.DXA }, children: [new Paragraph("Parcela")] }),
              new TableCell({ width: { size: 4680, type: WidthType.DXA }, children: [new Paragraph("Valor")] }),
            ] }),
            new TableRow({ children: [
              new TableCell({ width: { size: 4680, type: WidthType.DXA }, children: [new Paragraph("1")] }),
              new TableCell({ width: { size: 4680, type: WidthType.DXA }, children: [new Paragraph("R$ 1.000,00")] }),
            ] }),
          ],
        }),
        new Paragraph({ children: [new ImageRun({ type: "png", data: new Uint8Array(await img.arrayBuffer()), transformation: { width: 200, height: 133 }, altText: { title: "img", description: "img", name: "img" } })] }),
        new Paragraph({ children: [new PageBreak()] }),
        new Paragraph({ children: [new TextRun("Segunda pagina apos quebra.")] }),
      ],
    }],
  });
  const blob = await Packer.toBlob(doc);
  return new File([blob], "peticao.docx", { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
}

export async function runSelfTest() {
  const log: Record<string, string> = {};
  const reg = async (nome: string, fn: () => Promise<string>) => {
    try { log[nome] = await fn(); } catch (e: any) { log[nome] = `ERRO: ${e?.message || e}`; }
  };
  const pdf5 = await pdfComTexto(5);

  await reg("comprimir", async () => {
    const r = await ops.compressPdf(pdf5, 0.5);
    const doc = await PDFDocument.load(await r.blob.arrayBuffer());
    return `orig=${pdf5.size} final=${r.blob.size} paginas=${doc.getPageCount()} nota=${r.nota}`;
  });
  await reg("pdf-para-imagem", async () => {
    const r = await ops.pdfToImages(pdf5, "jpeg", "1-2");
    return `arquivos=${r.length} tipos=${r.map((x) => x.blob.type).join(",")} bytes=${r.map((x) => x.blob.size).join(",")}`;
  });
  await reg("imagem-para-pdf", async () => {
    const r = await ops.imagesToPdf([await pngGrande(), await pngGrande(1400, 700)]);
    const d = await PDFDocument.load(await r.blob.arrayBuffer());
    return `paginas=${d.getPageCount()} w1=${Math.round(d.getPage(0).getWidth())} w2=${Math.round(d.getPage(1).getWidth())}`;
  });
  await reg("miniaturas", async () => {
    const t = await ops.renderThumbnails(pdf5);
    return `miniaturas=${t.length} amostra=${t[0]?.slice(0, 20)}`;
  });
  await reg("word-para-pdf", async () => {
    const r = await ops.wordToPdf(await docxCompleto());
    const d = await PDFDocument.load(await r.blob.arrayBuffer());
    return `paginas=${d.getPageCount()} bytes=${r.blob.size} w=${Math.round(d.getPage(0).getWidth())}`;
  });
  await reg("pdf-para-word-editavel", async () => {
    const r = await ops.pdfToWord(pdf5, "editavel");
    const zip = await (await import("jszip")).default.loadAsync(await r.blob.arrayBuffer());
    const xml = await zip.file("word/document.xml")!.async("string");
    return `bytes=${r.blob.size} temTexto=${xml.includes("RECURSO INOMINADO")}`;
  });
  await reg("pdf-para-word-fiel", async () => {
    const r = await ops.pdfToWord(pdf5, "fiel");
    return `bytes=${r.blob.size}`;
  });
  await reg("ocr-pesquisavel", async () => {
    const r = await ops.ocrPdf(await pdfEscaneado());
    const pdfjs = await import("pdfjs-dist");
    const d = await pdfjs.getDocument({ data: new Uint8Array(await r.blob.arrayBuffer()) }).promise;
    const t = await (await d.getPage(1)).getTextContent();
    const texto = (t.items as any[]).map((i) => i.str).join(" ");
    return `nota=${r.nota} textoEncontrado="${texto.slice(0, 80)}"`;
  });
  await reg("pdf-word-escaneado-ocr", async () => {
    const r = await ops.pdfToWord(await pdfEscaneado(), "editavel");
    const zip = await (await import("jszip")).default.loadAsync(await r.blob.arrayBuffer());
    const xml = await zip.file("word/document.xml")!.async("string");
    return `bytes=${r.blob.size} trecho=${(xml.match(/<w:t[^>]*>([^<]{5,60})</) || [])[1] ?? "-"}`;
  });
  await reg("assinar", async () => {
    const r = await ops.signPdf(pdf5, await pngGrande(400, 150), 2, { x: 0.5, y: 0.8 }, 0.3);
    return `bytes=${r.blob.size}`;
  });
  await reg("word-doc-antigo-rejeitado", async () => {
    try {
      await ops.wordToPdf(new File([new Uint8Array([1, 2])], "antigo.doc", { type: "application/msword" }));
      return "NAO REJEITOU";
    } catch (e: any) { return `rejeitado: ${e.message.slice(0, 60)}`; }
  });
  return log;
}
