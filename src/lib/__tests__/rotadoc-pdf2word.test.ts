import { describe, expect, it } from "vitest";
import { detectarTabelas, linhasDaPagina, nomeDaFonte, type LinhaPdf } from "@/lib/rotadoc-pdf2word";

/** Item de texto no formato que o leitor de PDF entrega. */
const item = (str: string, x: number, y: number, largura: number, fonte = "F1", tamanho = 12) => ({
  str,
  transform: [tamanho, 0, 0, tamanho, x, y],
  width: largura,
  fontName: fonte,
});

describe("fonte real do PDF", () => {
  it("usa a fonte declarada em vez de chutar serif/sans", () => {
    expect(nomeDaFonte("ABCDEF+TimesNewRomanPS-BoldMT")).toBe("Times New Roman");
    expect(nomeDaFonte("Arial-BoldMT")).toBe("Arial");
    expect(nomeDaFonte("Calibri")).toBe("Calibri");
    expect(nomeDaFonte("serif")).toBe("Times New Roman");
    expect(nomeDaFonte("")).toBe("Arial");
  });
});

describe("formatação por trecho", () => {
  const estilos = {
    N: { fontFamily: "Times New Roman" },
    B: { fontFamily: "Times New Roman Bold" },
    I: { fontFamily: "Times New Roman Italic" },
  };

  it("guarda negrito só no trecho em negrito", () => {
    const linhas = linhasDaPagina(
      [item("OUTORGANTE:", 70, 700, 80, "B"), item(" Fulano de Tal", 152, 700, 90, "N")],
      estilos,
    );
    expect(linhas).toHaveLength(1);
    expect(linhas[0].trechos.map((t) => [t.texto.trim(), t.negrito])).toEqual([
      ["OUTORGANTE:", true],
      ["Fulano de Tal", false],
    ]);
    expect(linhas[0].trechos[0].fonte).toBe("Times New Roman");
  });

  it("detecta itálico do PDF", () => {
    const [linha] = linhasDaPagina([item("caput", 70, 680, 40, "I")], estilos);
    expect(linha.trechos[0].italico).toBe(true);
  });

  it("junta trechos vizinhos de mesmo estilo em um único run", () => {
    const [linha] = linhasDaPagina(
      [item("Documento", 70, 660, 60, "N"), item("de teste", 134, 660, 50, "N")],
      estilos,
    );
    expect(linha.trechos).toHaveLength(1);
    expect(linha.texto).toBe("Documento de teste");
  });
});

describe("tabelas", () => {
  const linha = (base: number, colunas: Array<[string, number]>): LinhaPdf => {
    const trechos = colunas.map(([texto, x]) => ({
      texto,
      x,
      fim: x + 60,
      tamanho: 11,
      negrito: false,
      italico: false,
      fonte: "Arial",
    }));
    return {
      y: base,
      base,
      x: trechos[0].x,
      fim: trechos[trechos.length - 1].fim,
      tamanho: 11,
      texto: trechos.map((t) => t.texto).join(" "),
      trechos,
    };
  };

  it("reconhece colunas alinhadas em linhas consecutivas", () => {
    const linhas = [
      linha(700, [["Competência", 70], ["Valor", 300]]),
      linha(686, [["01/2024", 70], ["1.200,00", 300]]),
      linha(672, [["02/2024", 70], ["1.300,00", 300]]),
    ];
    const faixas = detectarTabelas(linhas);
    expect(faixas).toHaveLength(1);
    expect(faixas[0]).toMatchObject({ inicio: 0, fim: 2 });
    expect(faixas[0].colunas.length).toBe(2);
  });

  it("não transforma parágrafo comum em tabela", () => {
    const linhas = [
      linha(700, [["Pelo presente instrumento particular de procuração", 70]]),
      linha(686, [["o outorgante nomeia seu bastante procurador", 70]]),
    ];
    expect(detectarTabelas(linhas)).toHaveLength(0);
  });
});
