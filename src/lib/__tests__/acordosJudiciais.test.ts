import { describe, it, expect } from "vitest";
import { gerarParcelas, somarMeses, situacaoParcela, resumoAcordo, honorariosDoAcordo, type ParcelaAcordo } from "@/lib/acordosJudiciais";

const p = (o: Partial<ParcelaAcordo>): ParcelaAcordo => ({
  id: "p", acordo_id: "a", numero: 1, data_vencimento: "2026-12-10", valor: 100,
  data_pagamento: null, valor_pago: null, observacoes: null, ...o,
});

describe("acordos judiciais — parcelas", () => {
  it("a soma das parcelas é exatamente o valor do acordo (centavos na última)", () => {
    const ps = gerarParcelas(1000, 3, "2026-01-15");
    expect(ps.map((x) => x.valor)).toEqual([333.33, 333.33, 333.34]);
    expect(ps.reduce((s, x) => s + Math.round(x.valor * 100), 0)).toBe(100000);
    expect(ps.map((x) => x.data_vencimento)).toEqual(["2026-01-15", "2026-02-15", "2026-03-15"]);
  });

  it("vencimento no dia 31 cai no último dia dos meses curtos e vira o ano", () => {
    expect(somarMeses("2026-01-31", 1)).toBe("2026-02-28");
    expect(somarMeses("2028-01-31", 1)).toBe("2028-02-29");
    expect(somarMeses("2026-11-30", 2)).toBe("2027-01-30");
    expect(gerarParcelas(300, 3, "2026-12-31").map((x) => x.data_vencimento)).toEqual(["2026-12-31", "2027-01-31", "2027-02-28"]);
  });

  it("entrada inválida não gera parcela", () => {
    expect(gerarParcelas(0, 3, "2026-01-15")).toEqual([]);
    expect(gerarParcelas(100, 0, "2026-01-15")).toEqual([]);
    expect(gerarParcelas(100, 2, "15/01/2026")).toEqual([]);
  });

  it("situação: paga > atrasada > a vencer; vence hoje ainda não está atrasada", () => {
    expect(situacaoParcela(p({ data_pagamento: "2026-12-01", data_vencimento: "2026-11-01" }), "2026-12-15")).toBe("paga");
    expect(situacaoParcela(p({ data_vencimento: "2026-12-14" }), "2026-12-15")).toBe("atrasada");
    expect(situacaoParcela(p({ data_vencimento: "2026-12-15" }), "2026-12-15")).toBe("pendente");
  });

  it("resumo: recebido usa o valor pago, atraso só de parcela vencida em aberto", () => {
    const r = resumoAcordo({ valor_total: 300 }, [
      p({ numero: 1, data_vencimento: "2026-10-10", data_pagamento: "2026-10-12", valor_pago: 90 }),
      p({ numero: 2, data_vencimento: "2026-11-10" }),
      p({ numero: 3, data_vencimento: "2027-01-10" }),
    ], "2026-12-15");
    expect(r).toMatchObject({ qtd: 3, pagas: 1, recebido: 90, aReceber: 200, emAtraso: 100, proximoVencimento: "2026-11-10", diferenca: 0 });
    expect(resumoAcordo({ valor_total: 350 }, [p({})], "2026-12-15").diferenca).toBe(250);
  });

  it("honorários: valor informado vence o percentual", () => {
    expect(honorariosDoAcordo({ valor_total: 1000, honorarios_valor: 250, honorarios_percentual: 30 })).toBe(250);
    expect(honorariosDoAcordo({ valor_total: 1000, honorarios_valor: null, honorarios_percentual: 30 })).toBe(300);
    expect(honorariosDoAcordo({ valor_total: 1000, honorarios_valor: null, honorarios_percentual: null })).toBeNull();
  });
});
