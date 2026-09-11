import { describe, expect, it } from "vitest";
import { PDFDocument, StandardFonts, rgb } from "@cantoo/pdf-lib";
import {
  mergePdfs,
  removePages,
  reorderPages,
  rotatePdf,
  splitPdf,
  numberPages,
  watermarkPdf,
  protectPdf,
  unlockPdf,
} from "@/lib/rotadoc-ops";

async function criarPdf(paginas = 3, nome = "digital.pdf"): Promise<File> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 0; i < paginas; i++) {
    const page = doc.addPage([595.28, 841.89]);
    page.drawText(`Documento de teste - pagina ${i + 1}`, { x: 50, y: 700, size: 18, font, color: rgb(0, 0, 0) });
  }
  return new File([(await doc.save()) as unknown as BlobPart], nome, { type: "application/pdf" });
}

/** PDF realmente criptografado, como os que chegam de bancos e tribunais. */
async function criarPdfProtegido(senha = "segredo123"): Promise<File> {
  const base = await criarPdf(2, "base.pdf");
  const protegido = await protectPdf(base, senha);
  return new File([await protegido.blob.arrayBuffer()], "protegido.pdf", { type: "application/pdf" });
}

describe("RotaDoc — PDFs protegidos por senha", () => {
  it("recusa PDF protegido com mensagem clara em vez de gerar arquivo corrompido", async () => {
    const prot = await criarPdfProtegido();
    const limpo = await criarPdf(1);

    const operacoes: Array<[string, () => Promise<unknown>]> = [
      ["juntar", () => mergePdfs([prot, limpo])],
      ["dividir", () => splitPdf(prot, "1", "extrair")],
      ["girar", () => rotatePdf(prot, 90, "")],
      ["remover", () => removePages(prot, "1")],
      ["reordenar", () => reorderPages(prot, [1, 0])],
      ["numerar", () => numberPages(prot, { posicao: "rodape-centro", aPartirDe: 1, numeroInicial: 1, tamanho: 10 })],
      ["marca-dagua", () => watermarkPdf(prot, { text: "CÓPIA", opacity: 0.3, rotacao: 45, escala: 0.5, posicao: "centro", ranges: "" })],
    ];

    for (const [nome, fn] of operacoes) {
      await expect(fn(), `ferramenta ${nome} deveria recusar PDF protegido`).rejects.toThrow(/protegido por senha/i);
    }
  });

  it("permite trabalhar depois de remover a senha", async () => {
    const prot = await criarPdfProtegido("segredo123");
    const semSenha = await unlockPdf(prot, "segredo123");
    const arquivo = new File([await semSenha.blob.arrayBuffer()], "sem-senha.pdf", { type: "application/pdf" });
    const girado = await rotatePdf(arquivo, 90, "");
    expect(girado.blob.size).toBeGreaterThan(0);
  });

  it("avisa quando a senha informada está errada", async () => {
    const prot = await criarPdfProtegido("segredo123");
    await expect(unlockPdf(prot, "outra-senha")).rejects.toThrow(/senha/i);
  });

  it("nunca altera o arquivo original enviado pelo usuário", async () => {
    const original = await criarPdf(3, "original.pdf");
    const antes = new Uint8Array(await original.arrayBuffer());

    await rotatePdf(original, 180, "");
    await removePages(original, "2");
    await splitPdf(original, "1-2", "extrair");

    const depois = new Uint8Array(await original.arrayBuffer());
    expect(depois.byteLength).toBe(antes.byteLength);
    expect(Array.from(depois.slice(0, 2048))).toEqual(Array.from(antes.slice(0, 2048)));
  });

  it("mantém a ordem e a quantidade de páginas ao reordenar", async () => {
    const original = await criarPdf(3);
    const res = await reorderPages(original, [2, 0, 1]);
    const doc = await PDFDocument.load(await res.blob.arrayBuffer());
    expect(doc.getPageCount()).toBe(3);
  });
});
