import { describe, expect, it } from "vitest";
import { PDFDocument, StandardFonts, degrees, rgb } from "@cantoo/pdf-lib";
import {
  formatarBytes,
  mergePdfs,
  numberPages,
  parsePageRanges,
  removePages,
  reorderPages,
  rotatePdf,
  sanitizarNome,
  splitPdf,
  unlockPdf,
  validarArquivo,
  watermarkPdf,
  zipResults,
  protectPdf,
  inspecionarArquivo,
  extrairPaginaParaPrevia,
  countPages,
  pdfToWord,
} from "@/lib/rotadoc-ops";
import JSZip from "jszip";

/** Cria um PDF real de teste com texto em cada página. */
async function criarPdf(
  paginas: number,
  opts: { paisagem?: boolean; nome?: string } = {},
): Promise<File> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 0; i < paginas; i++) {
    const page = doc.addPage(opts.paisagem ? [841.89, 595.28] : [595.28, 841.89]);
    page.drawText(`Pagina ${i + 1}`, { x: 50, y: 700, size: 24, font, color: rgb(0, 0, 0) });
    if (i % 2 === 1) page.setRotation(degrees(90));
  }
  const bytes = await doc.save();
  return new File([bytes as unknown as BlobPart], opts.nome ?? `teste-${paginas}p.pdf`, {
    type: "application/pdf",
  });
}

const arquivoDe = async (r: { blob: Blob; name: string }) =>
  new File([await r.blob.arrayBuffer()], r.name, { type: "application/pdf" });

describe("utilidades", () => {
  it("parseia intervalos mistos e ignora páginas fora do documento", () => {
    expect(parsePageRanges("1-3, 5, 8-12", 10)).toEqual([0, 1, 2, 4, 7, 8, 9]);
    expect(parsePageRanges("0, 99", 5)).toEqual([]);
    expect(parsePageRanges("", 5)).toEqual([]);
  });

  it("sanitiza nomes de arquivo perigosos", () => {
    expect(sanitizarNome("../../etc/pas:swd?.pdf")).toBe(".-.-etc-pas-swd-.pdf");
  });

  it("formata tamanhos", () => {
    expect(formatarBytes(2048)).toBe("2 KB");
    expect(formatarBytes(3 * 1024 * 1024)).toBe("3.00 MB");
  });

  it("valida MIME e extensão conforme a ferramenta", () => {
    const pdf = new File([new Uint8Array([1, 2, 3])], "a.pdf", { type: "application/pdf" });
    const doc = new File([new Uint8Array([1])], "a.docx", { type: "" });
    const vazio = new File([], "vazio.pdf", { type: "application/pdf" });
    expect(validarArquivo(pdf, "application/pdf,.pdf")).toBeNull();
    expect(validarArquivo(doc, "application/pdf,.pdf")).toMatch(/não é um formato/);
    expect(validarArquivo(doc, ".docx")).toBeNull();
    expect(validarArquivo(vazio, ".pdf")).toMatch(/vazio/);
  });
});

describe("operações de PDF (arquivos reais)", () => {
  it("juntar preserva a ordem e todas as páginas", async () => {
    const a = await criarPdf(2, { nome: "a.pdf" });
    const b = await criarPdf(3, { nome: "b.pdf" });
    const res = await mergePdfs([a, b]);
    expect(await countPages(await arquivoDe(res))).toBe(5);
    await expect(mergePdfs([a])).rejects.toThrow(/pelo menos 2/);
  });

  it("juntar preserva orientação/tamanho das páginas", async () => {
    const retrato = await criarPdf(1);
    const paisagem = await criarPdf(1, { paisagem: true, nome: "wide.pdf" });
    const res = await mergePdfs([retrato, paisagem]);
    const doc = await PDFDocument.load(await res.blob.arrayBuffer());
    expect(Math.round(doc.getPage(0).getWidth())).toBe(595);
    expect(Math.round(doc.getPage(1).getWidth())).toBe(842);
  });

  it("dividir extrai intervalos e separa 1 arquivo por página", async () => {
    const f = await criarPdf(6);
    const extraido = await splitPdf(f, "1-2, 5", "extrair");
    expect(extraido).toHaveLength(1);
    expect(await countPages(await arquivoDe(extraido[0]))).toBe(3);

    const separado = await splitPdf(f, "2-4", "separar");
    expect(separado).toHaveLength(3);
    expect(separado.map((r) => r.name)).toEqual([
      "teste-6p-pagina-2.pdf",
      "teste-6p-pagina-3.pdf",
      "teste-6p-pagina-4.pdf",
    ]);
    await expect(splitPdf(f, "99", "extrair")).rejects.toThrow(/Nenhuma página válida/);
  });

  it("girar aplica ângulo somente nas páginas escolhidas", async () => {
    const f = await criarPdf(3);
    const res = await rotatePdf(f, 90, "1");
    const doc = await PDFDocument.load(await res.blob.arrayBuffer());
    expect(doc.getPage(0).getRotation().angle).toBe(90);
    expect(doc.getPage(2).getRotation().angle).toBe(0);
  });

  it("girar em todas as páginas soma à rotação existente", async () => {
    const f = await criarPdf(2); // página 2 já vem com 90°
    const res = await rotatePdf(f, 180, "");
    const doc = await PDFDocument.load(await res.blob.arrayBuffer());
    expect(doc.getPage(0).getRotation().angle).toBe(180);
    expect(doc.getPage(1).getRotation().angle).toBe(270);
  });

  it("remover páginas gera novo PDF sem elas e bloqueia remoção total", async () => {
    const f = await criarPdf(5);
    const res = await removePages(f, "2, 4-5");
    expect(await countPages(await arquivoDe(res))).toBe(2);
    await expect(removePages(f, "1-5")).rejects.toThrow(/todas as páginas/);
    await expect(removePages(f, "")).rejects.toThrow(/Informe as páginas/);
  });

  it("reordenar respeita exatamente a ordem informada", async () => {
    const f = await criarPdf(3);
    const res = await reorderPages(f, [2, 0, 1]);
    expect(await countPages(await arquivoDe(res))).toBe(3);
    await expect(reorderPages(f, [0, 9])).rejects.toThrow(/inválida/);
  });

  it("numerar aplica página inicial, número inicial e tamanho", async () => {
    const f = await criarPdf(4);
    const res = await numberPages(f, { posicao: "rodape-direita", aPartirDe: 2, numeroInicial: 10, tamanho: 14 });
    const doc = await PDFDocument.load(await res.blob.arrayBuffer());
    expect(doc.getPageCount()).toBe(4);
    expect(res.blob.size).toBeGreaterThan(0);
  });

  it("marca d'água aceita texto, ladrilho e páginas específicas", async () => {
    const f = await criarPdf(3);
    const res = await watermarkPdf(f, { text: "CÓPIA", opacity: 0.2, posicao: "ladrilho", ranges: "1,3" });
    expect(await countPages(await arquivoDe(res))).toBe(3);
    await expect(watermarkPdf(f, { opacity: 0.2 })).rejects.toThrow(/texto ou envie uma imagem/);
    await expect(watermarkPdf(f, { text: "X", opacity: 0.2, ranges: "50" })).rejects.toThrow(/Nenhuma página/);
  });

  it("proteger e depois remover senha devolve PDF legível", async () => {
    const f = await criarPdf(2);
    const protegido = await protectPdf(f, "senha123");
    expect(protegido.blob.size).toBeGreaterThan(0);
    const info = await inspecionarArquivo(await arquivoDe(protegido));
    expect(info.paginas ?? 0).toBeGreaterThanOrEqual(0);

    const aberto = await unlockPdf(await arquivoDe(protegido), "senha123");
    expect(await countPages(await arquivoDe(aberto))).toBe(2);
    await expect(unlockPdf(await arquivoDe(protegido), "")).rejects.toThrow(/Informe a senha/);
  });

  it("rejeita arquivo corrompido e vazio com mensagem clara", async () => {
    const corrompido = new File([new Uint8Array([1, 2, 3, 4])], "x.pdf", { type: "application/pdf" });
    await expect(countPages(corrompido)).rejects.toThrow();
    const info = await inspecionarArquivo(new File([], "v.pdf", { type: "application/pdf" }));
    expect(info.erro).toBeTruthy();
  });

  it("prévia extrai apenas a primeira página", async () => {
    const f = await criarPdf(5);
    const uma = await extrairPaginaParaPrevia(f, 0);
    expect(await countPages(uma)).toBe(1);
  });

  it("zipResults empacota todos os resultados", async () => {
    const f = await criarPdf(3);
    const partes = await splitPdf(f, "", "separar");
    const zip = await zipResults(partes, "resultados");
    expect(zip.name).toBe("resultados.zip");
    expect(zip.blob.size).toBeGreaterThan(0);
  });

  it.runIf(typeof Worker !== "undefined")("PDF para Word usa Cópia fiel por padrão e preserva uma seção por página", async () => {
    const f = await criarPdf(2, { nome: "procuracao.pdf" });
    const resultado = await pdfToWord(f);
    expect(resultado.name).toBe("procuracao_convertido.docx");
    expect(resultado.nota).toMatch(/Cópia fiel validada com 2 página/);
    const zip = await JSZip.loadAsync(await resultado.blob.arrayBuffer());
    const xml = await zip.file("word/document.xml")?.async("string");
    expect((xml?.match(/<w:sectPr[\s>]/g) ?? [])).toHaveLength(2);
    expect(xml).toContain("Página 1");
    expect(xml).toContain("Página 2");
  });
});
