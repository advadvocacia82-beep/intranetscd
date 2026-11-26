import { describe, expect, it } from "vitest";
import { computeGroups, computeKpisFromGroups, mapAsaasStatus, buildUnifiedTransacoes, type UnifiedTx } from "./unified-transacoes";
import { classificarCobrancaAsaas, diasDeAtraso, isInadimplente, totalInadimplencia } from "./inadimplencia";

const HOJE = "2026-11-26";
const tx = (o: Partial<UnifiedTx>): UnifiedTx => ({
  id: "x", source: "internal", tipo: "receita", descricao: "Honorários", cliente_nome: "ANA",
  categoria: "Honorários", valor: 100, status: "pendente", data_vencimento: "2026-10-10",
  data_pagamento: null, data_lancamento: "2026-10-01", competencia: "2026-10-10",
  asaas_charge_id: null, invoice_url: null, bank_slip_url: null, customer_email: null, raw: {}, ...o,
});

describe("isInadimplente", () => {
  it("só conta o que já venceu e está em aberto", () => {
    expect(isInadimplente(tx({ data_vencimento: "2026-11-25" }), HOJE)).toBe(true);
    expect(isInadimplente(tx({ data_vencimento: "2026-11-26" }), HOJE)).toBe(false); // vence hoje
    expect(isInadimplente(tx({ data_vencimento: "2027-03-10" }), HOJE)).toBe(false); // futuro
    expect(isInadimplente(tx({ status: "recebido" }), HOJE)).toBe(false);
    expect(isInadimplente(tx({ status: "cancelado" }), HOJE)).toBe(false);
    expect(isInadimplente(tx({ tipo: "despesa" }), HOJE)).toBe(false);
    expect(isInadimplente(tx({ data_vencimento: null }), HOJE)).toBe(false);
  });
  it("dias de atraso", () => {
    expect(diasDeAtraso("2026-11-16", HOJE)).toBe(10);
    expect(diasDeAtraso("2026-12-01", HOJE)).toBe(0);
  });
  it("total ignora parcelas futuras (o erro que dava R$ 351 mil)", () => {
    const r = totalInadimplencia([
      tx({ valor: 500, data_vencimento: "2026-09-10" }),
      tx({ valor: 300, data_vencimento: "2026-11-01", status: "atrasado" }),
      tx({ valor: 9999, data_vencimento: "2027-05-10" }),
      tx({ valor: 700, status: "recebido", data_pagamento: "2026-10-12" }),
    ], HOJE);
    expect(r).toEqual({ valor: 800, qtd: 2 });
  });
});

describe("status do Asaas", () => {
  it("excluída, reprovada e estornada não são dívida", () => {
    for (const s of ["DELETED", "REPROVED", "REFUNDED", "CANCELLED", "CANCELED", "REFUND_REQUESTED"]) {
      expect(mapAsaasStatus(s, "2026-01-01")).toBe("cancelado");
    }
  });
  it("negativação continua em aberto; recebida após negativação está paga", () => {
    expect(mapAsaasStatus("DUNNING_REQUESTED", "2026-01-01")).toBe("atrasado");
    expect(mapAsaasStatus("DUNNING_RECEIVED", "2026-01-01")).toBe("recebido");
    expect(mapAsaasStatus("RECEIVED_IN_CASH", "2026-01-01")).toBe("recebido");
  });
});

describe("cobrança substituída", () => {
  it("a cobrança antiga (substituída) não vira pendente nem atrasada", () => {
    const out = buildUnifiedTransacoes({
      internals: [],
      asaas: [
        { id: "1", asaas_id: "pay_old", status: "OVERDUE", due_date: "2026-09-10", value: 500, replaced_by_charge_id: "pay_new", customer_name: "ANA" },
        { id: "2", asaas_id: "pay_new", status: "OVERDUE", due_date: "2026-09-10", value: 500, customer_name: "ANA" },
      ],
      asaasMap: new Map(), asaasChargeMap: new Map(), advboxMap: new Map(),
    });
    expect(out).toHaveLength(1);
    expect(out[0].asaas_charge_id).toBe("pay_new");
  });
  it("lançamento espelho de cobrança substituída não conta como aberto", () => {
    const out = buildUnifiedTransacoes({
      internals: [{ id: "L1", tipo: "receita", status: "pendente", valor: 500, data_vencimento: "2026-09-10", asaas_charge_id: "pay_old", origem: "asaas", cliente_nome: "ANA", descricao: "H" }],
      asaas: [{ id: "1", asaas_id: "pay_old", status: "OVERDUE", due_date: "2026-09-10", value: 500, replaced_by_charge_id: "pay_new" }],
      asaasMap: new Map(), asaasChargeMap: new Map(), advboxMap: new Map(),
    });
    expect(out[0].status).toBe("cancelado");
  });
});

describe("KPIs do Painel", () => {
  it("inadimplência = só vencidas; despesas sem repasse", () => {
    const unified: UnifiedTx[] = [
      tx({ id: "r1", status: "recebido", data_pagamento: "2026-11-10", valor: 1000 }),
      tx({ id: "p1", valor: 200, data_vencimento: "2026-11-28" }),            // pendente do mês (futuro)
      tx({ id: "v1", valor: 400, data_vencimento: "2026-11-05", status: "atrasado" }), // vencida
      tx({ id: "f1", valor: 99999, data_vencimento: "2027-08-10" }),          // parcela futura
      tx({ id: "d1", tipo: "despesa", status: "pago", data_pagamento: "2026-11-12", valor: 150, raw: { reembolsavel: false } }),
      tx({ id: "d2", tipo: "despesa", status: "pago", data_pagamento: "2026-11-12", valor: 600, raw: { reembolsavel: true } }),
    ];
    const k = computeKpisFromGroups(computeGroups(unified, "2026-11-01", "2026-11-30"), HOJE);
    expect(k.totalRecebido).toBe(1000);
    expect(k.totalPendenteMes).toBe(600);          // 200 futuro + 400 vencida, ambas vencem em novembro
    expect(k.totalInadimplencia).toBe(400);        // só a vencida
    expect(k.qtdInadimplencia).toBe(1);
    expect(k.totalDespesasPagas).toBe(150);        // sem o repasse
    expect(k.totalRepassePagas).toBe(600);
  });
});

describe("classificar cobrança do Asaas", () => {
  it("pago inclui baixa manual e recebida após negativação", () => {
    for (const st of ["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH", "DUNNING_RECEIVED"]) {
      expect(classificarCobrancaAsaas(st, "2026-01-01", HOJE)).toBe("paga");
    }
  });
  it("morta: excluída, estornada, cancelada, reprovada", () => {
    for (const st of ["DELETED", "REFUNDED", "CANCELED", "CANCELLED", "REPROVED", "CHARGEBACK_REQUESTED"]) {
      expect(classificarCobrancaAsaas(st, "2026-01-01", HOJE)).toBe("morta");
    }
  });
  it("atraso pela DATA, não pelo status defasado (PENDING vencido é atrasada)", () => {
    expect(classificarCobrancaAsaas("PENDING", "2026-11-25", HOJE)).toBe("atrasada");
    expect(classificarCobrancaAsaas("OVERDUE", "2026-11-25", HOJE)).toBe("atrasada");
    expect(classificarCobrancaAsaas("PENDING", "2026-11-26", HOJE)).toBe("pendente"); // vence hoje
    expect(classificarCobrancaAsaas("DUNNING_REQUESTED", "2026-10-01", HOJE)).toBe("atrasada"); // negativação: segue em aberto
  });
});
