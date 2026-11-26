/**
 * Consistência entre as telas do Financeiro: os MESMOS dados, passados pelo cálculo de cada tela,
 * têm de dar os MESMOS totais (era a causa de "um menu mostra 20 mil, outro 18, outro 19").
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { buildUnifiedTransacoes, computeGroups, computeKpisFromGroups } from "./unified-transacoes";
import { resumirPeriodo, unifiedToFinRow } from "./faturamentoPeriodos";
import { computeDRE } from "./faturamentoCliente";
import { totalInadimplencia, classificarCobrancaAsaas } from "./inadimplencia";

const HOJE = "2026-11-26";
const INI = "2026-11-01";
const FIM = "2026-11-30";

const L = (o: any) => ({
  id: "L" + Math.random().toString(36).slice(2, 8), tipo: "receita", status: "pendente", valor: 100, cliente_nome: "ANA",
  descricao: "Honorários", categoria: null, origem: "manual", data_vencimento: "2026-11-10", data_pagamento: null,
  created_at: "2026-10-01T10:00:00Z", asaas_charge_id: null, advbox_transaction_id: null, ...o,
});
const A = (o: any) => ({
  id: "C" + Math.random().toString(36).slice(2, 8), asaas_id: "pay_" + Math.random().toString(36).slice(2, 8),
  status: "PENDING", value: 100, due_date: "2026-11-10", customer_name: "ANA", description: "Cobrança", created_at: "2026-10-01T10:00:00Z", ...o,
});

// Cenário "bagunçado" de verdade
const internals = [
  L({ id: "m1", status: "recebido", valor: 1000, data_pagamento: "2026-11-05" }),                    // recebido normal
  L({ id: "m2", status: "recebido", valor: 400, data_pagamento: null, data_vencimento: "2026-11-12" }), // baixa sem data → vale o vencimento
  L({ id: "m3", status: "recebido", valor: 300, categoria: "Reembolso de custas", data_pagamento: "2026-11-08" }), // reembolso de cliente
  L({ id: "m4", status: "pendente", valor: 500, data_vencimento: "2026-11-02" }),                     // vencida
  L({ id: "m5", status: "pendente", valor: 700, data_vencimento: "2026-12-10" }),                     // futura (não é inadimplência)
  L({ id: "m6", status: "cancelado", valor: 9999 }),                                                  // cancelada
  L({ id: "d1", tipo: "despesa", status: "pago", valor: 250, data_pagamento: "2026-11-07", reembolsavel: false }),
  L({ id: "d2", tipo: "despesa", status: "pago", valor: 800, data_pagamento: "2026-11-09", reembolsavel: true }), // repasse
  // mesma parcela espelhada do Asaas (duplicada) e outra substituída
  L({ id: "x1", status: "pendente", valor: 600, data_vencimento: "2026-10-20", asaas_charge_id: "pay_old", origem: "asaas" }),
];
const asaas = [
  A({ asaas_id: "pay_old", status: "OVERDUE", value: 600, due_date: "2026-10-20", replaced_by_charge_id: "pay_new" }), // substituída → não conta
  A({ asaas_id: "pay_new", status: "OVERDUE", value: 600, due_date: "2026-10-20", customer_name: "BIA" }),               // vale
  A({ asaas_id: "pay_del", status: "DELETED", value: 5000, due_date: "2026-10-01", customer_name: "CAIO" }),             // excluída → não conta
  A({ asaas_id: "pay_ok", status: "RECEIVED", value: 200, due_date: "2026-11-03", payment_date: "2026-11-04", customer_name: "DUDA" }),
  A({ asaas_id: "pay_cash", status: "RECEIVED_IN_CASH", value: 150, due_date: "2026-11-15", payment_date: "2026-11-16", customer_name: "EVA" }),
  A({ asaas_id: "pay_dun", status: "DUNNING_REQUESTED", value: 350, due_date: "2026-09-10", customer_name: "FABIO" }),   // negativação: segue em aberto
];

const unified = buildUnifiedTransacoes({ internals, asaas, asaasMap: new Map(), asaasChargeMap: new Map(), advboxMap: new Map() });

describe("mesmos dados, mesmos totais em todas as telas", () => {
  const kpi = computeKpisFromGroups(computeGroups(unified, INI, FIM), HOJE); // Painel, Transações, Visão por Cliente
  const rows = unified.map(unifiedToFinRow);
  const fat = resumirPeriodo(rows, INI, FIM);                                  // Faturamento por Cliente / Relatório Gerencial
  const dre = computeDRE(rows, { start: new Date(2026, 10, 1), end: new Date(2026, 10, 30) });

  it("Recebido igual (Painel = Faturamento = DRE) e sem reembolso de cliente", () => {
    // 1000 + 400 (baixa sem data, vale o vencimento) + 200 + 150 (baixa em dinheiro) = 1750; o reembolso de 300 fica de fora
    expect(kpi.totalRecebido).toBe(1750);
    expect(fat.receita).toBe(1750);
    expect(dre.receitaTotal).toBe(1750);
  });

  it("Despesa igual e sem repasse de cliente", () => {
    expect(kpi.totalDespesasPagas).toBe(250);
    expect(fat.despesaEscritorio).toBe(250);
    expect(dre.despesaTotal).toBe(250);
    expect(kpi.totalRepassePagas).toBe(800);
    expect(fat.repasseDespesa).toBe(800);
    expect(dre.repasseDespesaTotal).toBe(800);
  });

  it("Inadimplência: só vencidas, sem excluída/substituída; negativação conta", () => {
    // m4 500 (venceu 02/11) + pay_new 600 + pay_dun 350 (negativação) = 1.450
    // fora: m5 (futura), pay_old (substituída), pay_del (excluída), x1 (espelho da substituída)
    const esperado = 500 + 600 + 350;
    expect(kpi.totalInadimplencia).toBe(esperado);
    expect(totalInadimplencia(unified, HOJE).valor).toBe(esperado);
  });

  it("a mesma regra classifica a cobrança em Boletos & Cobranças", () => {
    expect(classificarCobrancaAsaas("RECEIVED_IN_CASH", "2026-11-15", HOJE)).toBe("paga");
    expect(classificarCobrancaAsaas("DELETED", "2026-10-01", HOJE)).toBe("morta");
    expect(classificarCobrancaAsaas("DUNNING_REQUESTED", "2026-09-10", HOJE)).toBe("atrasada");
  });

  it("nada some nem se repete: cancelada e substituída/excluída não entram em nenhuma lista de dívida", () => {
    const abertas = unified.filter((t) => t.tipo === "receita" && (t.status === "pendente" || t.status === "atrasado"));
    const ids = abertas.map((t) => t.asaas_charge_id ?? t.id);
    expect(ids).not.toContain("pay_old");
    expect(ids).not.toContain("pay_del");
    expect(unified.some((t) => t.valor === 9999 && t.status !== "cancelado")).toBe(false);
  });
});
