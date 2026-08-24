// TEMP probe — remove after diagnostics
import jsPDF from "jspdf";
import * as ops from "@/lib/rotadoc-ops";

function makePdf(pages = 3): File {
  const doc = new jsPDF();
  for (let i = 0; i < pages; i++) {
    if (i > 0) doc.addPage();
    doc.text(`Pagina de teste ${i + 1} com texto selecionavel`, 20, 30);
  }
  return new File([doc.output("blob")], "teste.pdf", { type: "application/pdf" });
}

async function makeJpg(): File | Promise<File> {
  const c = document.createElement("canvas");
  c.width = 600; c.height = 800;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, 600, 800);
  ctx.fillStyle = "#000"; ctx.fillText("assinatura", 20, 40);
  const blob: Blob = await new Promise((r) => c.toBlob((b) => r(b!), "image/jpeg", 0.9));
  return new File([blob], "img.jpg", { type: "image/jpeg" });
}

export async function runAll() {
  const pdf = makePdf();
  const img = await makeJpg();
  const out: Record<string, string> = {};
  const t = async (name: string, fn: () => Promise<any>) => {
    try {
      const r = await fn();
      const arr = Array.isArray(r) ? r : [r];
      out[name] = `OK ${arr.map((x: any) => `${x.name}:${x.blob?.size ?? "?"}`).join(",")}`;
    } catch (e: any) {
      out[name] = `ERRO ${e?.message ?? e}`;
    }
  };
  await t("juntar", () => ops.mergePdfs([pdf, makePdf(2)]));
  await t("dividir", () => ops.splitPdf(pdf, "1-2", "extrair"));
  await t("comprimir", () => ops.compressPdf(pdf, 0.6));
  await t("pdf-word", () => ops.pdfToWord(pdf));
  await t("img-pdf", () => ops.imagesToPdf([img]));
  await t("pdf-img", () => ops.pdfToImages(pdf, "jpeg"));
  await t("girar", () => ops.rotatePdf(pdf, 90, ""));
  await t("remover", () => ops.removePages(pdf, "2"));
  await t("reordenar", () => ops.reorderPages(pdf, [2, 0, 1]));
  await t("thumbs", async () => ({ name: String((await ops.renderThumbnails(pdf)).length), blob: null }));
  await t("numerar", () => ops.numberPages(pdf, "rodape-centro"));
  await t("marca-dagua", () => ops.watermarkPdf(pdf, { text: "COPIA", image: null, opacity: 0.3, diagonal: true }));
  await t("senha-proteger", () => ops.protectPdf(pdf, "1234"));
  await t("assinar", () => ops.signPdf(pdf, img, 1, { x: 0.5, y: 0.8 }, 0.28));
  await t("senha-remover", async () => {
    const prot = await ops.protectPdf(pdf, "1234");
    return ops.unlockPdf(new File([prot.blob], "p.pdf", { type: "application/pdf" }), "1234");
  });
  return out;
}
(window as any).__rotadocProbe = runAll;
