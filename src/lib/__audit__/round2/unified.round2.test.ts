import { describe, it, expect } from "vitest";
import { buildUnifiedTransacoes } from "../../unified-transacoes";

const mk = (internals: any[], asaas: any[]) =>
  buildUnifiedTransacoes({ internals, asaas, asaasMap: new Map(), asaasChargeMap: new Map(), advboxMap: new Map() });
const lanc = (o: any = {}) => ({ id: "L1", tipo: "receita", status: "recebido", valor: 1000, data_vencimento: "2025-01-10",
  data_pagamento: "2025-01-12", asaas_charge_id: "pay_1", cliente_nome: "JOAO", descricao: "Honorarios", origem: "asaas", ...o });
const ch = (o: any = {}) => ({ id: "C1", customer_name: "JOAO", asaas_id: "pay_1", status: "PENDING", value: 1000, due_date: "2025-01-10", description: "Honorarios", ...o });

describe("round2 unified", () => {
  it("BUG1: lançamento recebido localmente (pago por fora) + cobrança PENDING => pagamento some e vira inadimplência", () => {
    const [t] = mk([lanc()], [ch()]);
    expect(t.status).toBe("recebido"); // atual: "atrasado", data_pagamento null
  });
  it("BUG2: lançamento recebido com data_pagamento + cobrança DELETED/CANCELED => recebimento some (cancelado)", () => {
    const [t] = mk([lanc()], [ch({ status: "DELETED" })]);
    expect(t.status).toBe("recebido"); // atual: cancelado
  });
  it("BUG3: valor negociado no lançamento (desconto) é sobrescrito pelo valor nominal da cobrança", () => {
    const [t] = mk([lanc({ valor: 900 })], [ch({ status: "RECEIVED", payment_date: "2025-01-12", paid_value: 900 })]);
    expect(t.valor).toBe(900); // atual: 1000
  });
  it("BUG4: cópia ADVBox pendente de cobrança CANCELADA/DELETED passa a aparecer como dívida (antes a linha Asaas, de maior prioridade, a engolia)", () => {
    const advbox = { id: "L2", tipo: "receita", status: "pendente", valor: 1000, data_vencimento: "2025-01-10", cliente_nome: "JOAO",
      descricao: "Honorarios", origem: "advbox", advbox_transaction_id: "99", asaas_charge_id: null };
    const out = mk([advbox], [ch({ status: "DELETED" })]);
    expect(out.filter((t) => t.status === "pendente" || t.status === "atrasado")).toHaveLength(0);
  });
});

import { mapAsaasStatus } from "../../unified-transacoes";
describe("round2 status", () => {
  it("BUG5: status CHARGEBACK (o valor que o webhook grava) vira atrasado/pendente em vez de cancelado => estorno pós-pagamento vira inadimplência", () => {
    expect(mapAsaasStatus("CHARGEBACK", "2025-01-10")).toBe("cancelado"); // atual: atrasado
    const [t] = mk([lanc()], [ch({ status: "CHARGEBACK" })]);
    expect(["atrasado", "pendente"]).not.toContain(t.status);
  });
  it("lançamento ligado a cobrança EXCLUÍDA na Intranet (fora da lista asaas) continua com status próprio", () => {
    const [t] = mk([lanc({ status: "pendente", data_pagamento: null })], []);
    expect(t.status).toBe("pendente"); // informativo: passa (comportamento atual)
  });
});
