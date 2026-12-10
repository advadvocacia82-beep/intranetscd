import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { contarPaginasPdf, dividirPdf, emParalelo } from "../anexoGrande";

async function pdfCom(paginas: number): Promise<File> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < paginas; i++) doc.addPage([200, 200]);
  const bytes = await doc.save();
  return new File([bytes as BlobPart], "processo.pdf", { type: "application/pdf" });
}

describe("anexoGrande", () => {
  it("divide PDF em partes de 16 páginas mantendo a numeração original", async () => {
    const f = await pdfCom(40);
    expect(await contarPaginasPdf(f)).toBe(40);
    const partes = await dividirPdf(f);
    expect(partes.map((p) => [p.paginaInicial, p.paginas])).toEqual([[1, 16], [17, 16], [33, 8]]);
    expect(partes[1].arquivo.name).toBe("processo (p. 17-32).pdf");
    expect(await contarPaginasPdf(partes[2].arquivo)).toBe(8);
  });

  it("emParalelo preserva a ordem e respeita o limite", async () => {
    let ativos = 0, pico = 0;
    const r = await emParalelo([30, 5, 20, 1, 10], 2, async (ms, i) => {
      ativos++; pico = Math.max(pico, ativos);
      await new Promise((res) => setTimeout(res, ms));
      ativos--;
      return i;
    });
    expect(r).toEqual([0, 1, 2, 3, 4]);
    expect(pico).toBeLessThanOrEqual(2);
  });
});
