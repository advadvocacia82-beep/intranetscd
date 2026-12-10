import { describe, expect, it } from "vitest";
import { dataBr, lerValor, limitesDoMes, mesDeslocado, resumirMes, rotuloMes, type DespesaPessoal } from "@/lib/despesasPessoais";

const d = (valor: number, categoria: string, pago = true): DespesaPessoal =>
  ({ id: String(Math.random()), descricao: "x", valor, data: "2026-12-05", categoria, forma_pagamento: null, pago, observacao: null });

describe("despesas pessoais", () => {
  it("lê valores em formato brasileiro", () => {
    expect(lerValor("1.234,56")).toBe(1234.56);
    expect(lerValor("R$ 50")).toBe(50);
    expect(lerValor("50.5")).toBe(50.5);
    expect(lerValor("0")).toBeNull();
    expect(lerValor("abc")).toBeNull();
    expect(lerValor("-10")).toBeNull();
  });
  it("limites do mês, inclusive fevereiro bissexto e dezembro", () => {
    expect(limitesDoMes("2028-02")).toEqual({ inicio: "2028-02-01", fim: "2028-02-29" });
    expect(limitesDoMes("2026-12")).toEqual({ inicio: "2026-12-01", fim: "2026-12-31" });
  });
  it("navega entre meses atravessando o ano", () => {
    expect(mesDeslocado("2026-12", 1)).toBe("2027-01");
    expect(mesDeslocado("2027-01", -1)).toBe("2026-12");
    expect(rotuloMes("2026-12")).toBe("dezembro de 2026");
  });
  it("resumo soma em centavos, separa pago e a pagar, ordena categorias", () => {
    const r = resumirMes([d(0.1, "Lazer"), d(0.2, "Lazer"), d(100, "Moradia", false)]);
    expect(r.total).toBe(100.3);
    expect(r.pago).toBe(0.3);
    expect(r.aPagar).toBe(100);
    expect(r.porCategoria[0]).toMatchObject({ categoria: "Moradia", valor: 100 });
    expect(r.porCategoria[1].valor).toBe(0.3);
  });
  it("mês vazio não divide por zero", () => {
    expect(resumirMes([])).toMatchObject({ total: 0, quantidade: 0, porCategoria: [] });
  });
  it("data exibida não muda de dia", () => {
    expect(dataBr("2026-12-01")).toBe("01/12/2026");
  });
});
