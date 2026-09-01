import { describe, expect, it } from "vitest";
import {
  adicionarPaginaBranca, duplicarPagina, estadoInicial, excluirPagina, girarPagina,
  moverPagina, quebrarLinhas, type ElementoEditor,
} from "@/lib/rotadoc-editor";

const elemento = (paginaId: string): ElementoEditor => ({
  id: `el-${paginaId}`,
  tipo: "texto",
  paginaId,
  x: 0.1, y: 0.1, largura: 0.3, altura: 0.05,
  texto: "teste",
});

describe("rotadoc-editor — estado de páginas", () => {
  it("cria uma página por página do PDF original", () => {
    const e = estadoInicial(3);
    expect(e.paginas.map((p) => p.origem)).toEqual([0, 1, 2]);
    expect(e.numeracao.ativa).toBe(false);
  });

  it("reordena páginas", () => {
    const e = moverPagina(estadoInicial(3), 0, 2);
    expect(e.paginas.map((p) => p.origem)).toEqual([1, 2, 0]);
  });

  it("exclui a página e os elementos dela", () => {
    const base = estadoInicial(2);
    const comEl = { ...base, elementos: [elemento(base.paginas[0].id), elemento(base.paginas[1].id)] };
    const e = excluirPagina(comEl, 0);
    expect(e.paginas).toHaveLength(1);
    expect(e.elementos.every((x) => x.paginaId === base.paginas[1].id)).toBe(true);
  });

  it("nunca deixa o documento sem páginas", () => {
    const um = estadoInicial(1);
    expect(excluirPagina(um, 0)).toBe(um);
  });

  it("duplica a página copiando os elementos", () => {
    const base = estadoInicial(1);
    const comEl = { ...base, elementos: [elemento(base.paginas[0].id)] };
    const e = duplicarPagina(comEl, 0);
    expect(e.paginas).toHaveLength(2);
    expect(e.paginas[1].id).not.toBe(e.paginas[0].id);
    expect(e.elementos).toHaveLength(2);
    expect(e.elementos[1].paginaId).toBe(e.paginas[1].id);
  });

  it("gira acumulando e normalizando em 0..359", () => {
    let e = estadoInicial(1);
    e = girarPagina(e, 0, 270);
    e = girarPagina(e, 0, 180);
    expect(e.paginas[0].rotacao).toBe(90);
  });

  it("adiciona página em branco após a página escolhida", () => {
    const e = adicionarPaginaBranca(estadoInicial(2), 0);
    expect(e.paginas.map((p) => p.origem)).toEqual([0, null, 1]);
  });
});

describe("rotadoc-editor — quebra de linhas do texto", () => {
  it("quebra pela largura disponível", () => {
    const medir = (l: string) => l.length * 10;
    expect(quebrarLinhas("um dois tres", 70, medir)).toEqual(["um dois", "tres"]);
  });

  it("respeita quebras manuais", () => {
    const medir = (l: string) => l.length;
    expect(quebrarLinhas("a\nb", 100, medir)).toEqual(["a", "b"]);
  });
});
