import { describe, expect, it } from "vitest";
import { PDFDocument, StandardFonts } from "@cantoo/pdf-lib";
import { abrirPdfEditavel, ERRO_PDF_INCOMPLETO, ERRO_PDF_SENHA } from "@/lib/pdf-abrir";

async function pdf(paginas: number, enc?: { owner: string; user: string }) {
  const d = await PDFDocument.create();
  const f = await d.embedFont(StandardFonts.Helvetica);
  for (let i = 0; i < paginas; i++) d.addPage().drawText(`Pagina ${i + 1}`, { x: 50, y: 700, font: f, size: 14 });
  if (enc) d.encrypt({ ownerPassword: enc.owner, userPassword: enc.user, permissions: { modifying: false } });
  return d.save();
}

describe("abrirPdfEditavel", () => {
  it("abre PDF normal", async () => {
    expect((await abrirPdfEditavel(await pdf(3))).getPageCount()).toBe(3);
  });
  it("PDF truncado é recusado (antes perdia páginas sem aviso)", async () => {
    const ok = await pdf(50);
    await expect(abrirPdfEditavel(ok.slice(0, Math.floor(ok.length * 0.4)))).rejects.toThrow(ERRO_PDF_INCOMPLETO);
  });
  it("PDF com senha só de proprietário (tribunal/banco) abre e fica legível", async () => {
    const doc = await abrirPdfEditavel(await pdf(2, { owner: "dono", user: "" }));
    expect(doc.getPageCount()).toBe(2);
    expect((doc as unknown as { isEncrypted?: boolean }).isEncrypted).toBe(false);
  });
  it("PDF que pede senha para abrir é recusado com mensagem clara", async () => {
    await expect(abrirPdfEditavel(await pdf(1, { owner: "dono", user: "abrir" }))).rejects.toThrow(ERRO_PDF_SENHA);
  });
});
