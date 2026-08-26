import { describe, it, expect } from "vitest";
import { formatarDataExtenso, formatarMoedaExtenso, inteiroExtenso } from "../formatar";

describe("formatarMoedaExtenso", () => {
  it("formata reais com centavos", () => {
    expect(formatarMoedaExtenso(1234.56)).toBe(
      "um mil, duzentos e trinta e quatro reais e cinquenta e seis centavos"
    );
  });

  it("usa singular para um real e um centavo", () => {
    expect(formatarMoedaExtenso(1)).toBe("um real");
    expect(formatarMoedaExtenso(1.01)).toBe("um real e um centavo");
  });

  it("omite centavos quando zerados", () => {
    expect(formatarMoedaExtenso(2500)).toBe("dois mil e quinhentos reais");
    expect(formatarMoedaExtenso(100)).toBe("cem reais");
  });

  it("trata só centavos e zero", () => {
    expect(formatarMoedaExtenso(0.5)).toBe("cinquenta centavos");
    expect(formatarMoedaExtenso(0)).toBe("zero reais");
  });

  it("aceita string em pt-BR", () => {
    expect(formatarMoedaExtenso("R$ 2.500,00")).toBe("dois mil e quinhentos reais");
  });

  it("trata milhões e negativos", () => {
    expect(formatarMoedaExtenso(1000000)).toBe("um milhão de reais".replace(" de", ""));
    expect(formatarMoedaExtenso(-15.9)).toBe("menos quinze reais e noventa centavos");
  });

  it("devolve vazio para entrada inválida", () => {
    expect(formatarMoedaExtenso("")).toBe("");
    expect(formatarMoedaExtenso(null)).toBe("");
  });
});

describe("inteiroExtenso", () => {
  it("cobre casos de escala", () => {
    expect(inteiroExtenso(0)).toBe("zero");
    expect(inteiroExtenso(15)).toBe("quinze");
    expect(inteiroExtenso(101)).toBe("cento e um");
    expect(inteiroExtenso(1000)).toBe("mil");
    expect(inteiroExtenso(2015)).toBe("dois mil e quinze");
    expect(inteiroExtenso(1234)).toBe("um mil, duzentos e trinta e quatro");
    expect(inteiroExtenso(2000000)).toBe("dois milhões");
  });
});

describe("formatarDataExtenso", () => {
  it("formata data ISO", () => {
    expect(formatarDataExtenso("1978-03-12")).toBe("12 de março de 1978");
  });

  it("formata data brasileira", () => {
    expect(formatarDataExtenso("26/08/2026")).toBe("26 de agosto de 2026");
  });

  it("formata objeto Date", () => {
    expect(formatarDataExtenso(new Date(2025, 0, 1))).toBe("1 de janeiro de 2025");
  });

  it("devolve vazio para valores inválidos", () => {
    expect(formatarDataExtenso("")).toBe("");
    expect(formatarDataExtenso("não é data")).toBe("");
    expect(formatarDataExtenso(null)).toBe("");
  });
});
