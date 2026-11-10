import { describe, expect, it } from "vitest";
import { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, ImageRun, Header } from "docx";
import { importarArquivoParaHtml } from "../importarArquivo";

function arquivo(bytes: Uint8Array, name: string): File {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  const file = new File([buffer], name);
  // jsdom's File omits the browser arrayBuffer/text methods.
  Object.defineProperty(file, "arrayBuffer", { value: async () => buffer });
  Object.defineProperty(file, "text", { value: async () => new TextDecoder().decode(bytes) });
  return file;
}

describe("importação real de modelos", () => {
  it("lê Word com parâmetros, negrito, tabela e imagem sem carregar outro leitor", async () => {
    const png = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aP9sAAAAASUVORK5CYII="), c => c.charCodeAt(0));
    const doc = new Document({ sections: [{
      headers: { default: new Header({ children: [new Paragraph("Cabeçalho")] }) },
      children: [
        new Paragraph({ children: [new TextRun({ text: "Requerente: [[Requerente]]", bold: true })] }),
        new Table({ rows: [new TableRow({ children: [new TableCell({ children: [new Paragraph("[[Idade]]")] })] })] }),
        new Paragraph({ children: [new ImageRun({ type: "png", data: png, transformation: { width: 20, height: 20 } })] }),
      ],
    }] });
    const result = await importarArquivoParaHtml(arquivo(await Packer.toBuffer(doc), "modelo.docx"));
    expect(result.html).toContain("<strong>Requerente: [[Requerente]]</strong>");
    expect(result.html).toContain("[[Idade]]");
    expect(result.html).toContain("data:image/png;base64,");
    expect(result.temTabela).toBe(true);
    expect(result.temImagem).toBe(true);
    expect(result.temCabecalhoRodape).toBe(true);
  });

  it("mantém marcadores no TXT e escapa conteúdo HTML", async () => {
    const result = await importarArquivoParaHtml(arquivo(new TextEncoder().encode("Nome: [[Nome]]\nA < B"), "modelo.txt"));
    expect(result.html).toContain("[[Nome]]");
    expect(result.html).toContain("A &lt; B");
  });

  it("rejeita Word inválido sem produzir um modelo vazio", async () => {
    await expect(importarArquivoParaHtml(arquivo(new TextEncoder().encode("invalido"), "modelo.docx"))).rejects.toThrow();
  });
});