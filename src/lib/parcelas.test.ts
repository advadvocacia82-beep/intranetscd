import { describe, expect, it } from "vitest";
import { addMonthsISO, dividirCentavos, montarPlano } from "./parcelas";

describe("addMonthsISO", () => {
  it("dia 31 vai para o último dia do mês curto, sem pular de mês", () => {
    expect(addMonthsISO("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonthsISO("2026-01-31", 2)).toBe("2026-03-31");
    expect(addMonthsISO("2028-01-31", 1)).toBe("2028-02-29");
  });
  it("vira o ano", () => {
    expect(addMonthsISO("2026-11-15", 3)).toBe("2027-02-15");
  });
});

describe("dividirCentavos", () => {
  it("a soma fecha exatamente no total", () => {
    const p = dividirCentavos(100000, 3);
    expect(p).toEqual([33334, 33333, 33333]);
    expect(p.reduce((a, b) => a + b, 0)).toBe(100000);
  });
});

describe("montarPlano", () => {
  it("parcelas em meses diferentes mesmo começando no dia 31", () => {
    const r = montarPlano({ total: 900, parcelas: 3, primeiroVencimento: "2026-01-31", competencia: "2026-01-31" });
    expect(r.itens.map((i) => i.vencimento)).toEqual(["2026-01-31", "2026-02-28", "2026-03-31"]);
    expect(r.itens.reduce((s, i) => s + i.valor, 0)).toBeCloseTo(900, 2);
  });
  it("entrada + parcelas: soma = total e entrada separada", () => {
    const r = montarPlano({
      total: 10000,
      parcelas: 3,
      primeiroVencimento: "2026-12-10",
      competencia: "2026-12-10",
      entrada: { valor: 2500, vencimento: "2026-11-26" },
    });
    expect(r.ok).toBe(true);
    expect(r.itens[0]).toMatchObject({ ehEntrada: true, valor: 2500, vencimento: "2026-11-26" });
    expect(r.itens.slice(1).map((i) => i.valor)).toEqual([2500, 2500, 2500]);
    expect(r.itens.reduce((s, i) => s + i.valor, 0)).toBeCloseTo(10000, 2);
  });
  it("recusa entrada maior ou igual ao total", () => {
    const r = montarPlano({
      total: 1000, parcelas: 2, primeiroVencimento: "2026-12-10", competencia: "2026-12-10",
      entrada: { valor: 1000, vencimento: "2026-11-26" },
    });
    expect(r.ok).toBe(false);
  });
});
