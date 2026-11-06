import { describe, it, expect } from "vitest";
import { resumoContrato, aggregateComContratos } from "./faturamentoContratos";

const c = { id: "c1", cliente_nome: "Fulano", cliente_advbox_id: null, descricao: null, valor_total: 6500, data_contrato: "2026-10-01", status: "ativo" as const, observacoes: null, deleted_at: null };
const entrada = { id: "l1", descricao: "Entrada", valor: 5500, status: "pago", data_vencimento: "2026-10-01", data_pagamento: "2026-10-01", cliente_nome: "Fulano" };
const parcela = { id: "l2", descricao: "Parcela", valor: 1000, status: "pendente", data_vencimento: "2026-11-01", data_pagamento: null, cliente_nome: "Fulano" };

describe("contratos", () => {
  it("6.500 com entrada 5.500 paga e parcela 1.000 a vencer", () => {
    const r = resumoContrato(c, [entrada, parcela], "2026-10-15");
    expect(r).toMatchObject({ contratado: 6500, recebido: 5500, saldo: 1000, emAtraso: 0 });
  });
  it("parcela vencida sem pagamento fica em atraso 1.000", () => {
    expect(resumoContrato(c, [entrada, parcela], "2026-11-05").emAtraso).toBe(1000);
  });
  it("faturamento não soma lançamento vinculado de novo no contratado", () => {
    const rows = [entrada, parcela, { ...parcela, id: "l3", valor: 300, descricao: "avulsa" }].map((r) => ({ ...r, tipo: "receita", categoria: null, origem: null, fonte: null, centro_custo_id: null }));
    const vinc = [{ contrato_id: "c1", lancamento_id: "l1" }, { contrato_id: "c1", lancamento_id: "l2" }];
    const { kpis } = aggregateComContratos(rows, {}, [c], vinc, { start: new Date("2026-01-01T12:00"), end: new Date("2026-12-31T12:00"), hoje: "2026-11-05" });
    expect(kpis).toEqual({ contratado: 6800, recebido: 5500, saldo: 1300, emAtraso: 1300 });
  });
});
