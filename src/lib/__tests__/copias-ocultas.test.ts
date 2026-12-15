import { describe, it, expect } from "vitest";
import { dedupeCrossSource, copiasOcultas, type UnifiedTx } from "@/lib/unified-transacoes";

function tx(p: Partial<UnifiedTx> & { id: string }): UnifiedTx {
  return {
    source: "internal", tipo: "receita", descricao: "Honorários", cliente_nome: "Fulano de Tal",
    categoria: "Honorários", valor: 8000, status: "pendente", data_vencimento: "2026-12-10",
    data_pagamento: null, data_lancamento: null, competencia: null, asaas_charge_id: null,
    invoice_url: null, bank_slip_url: null, customer_email: null, raw: {}, ...p,
  };
}

describe("copiasOcultas", () => {
  it("guarda a cópia que a deduplicação escondeu, para a exclusão levar o grupo inteiro", () => {
    const advbox = tx({ id: "i_1", raw: { id: "1", origem: "advbox", advbox_transaction_id: "900" } });
    const planilha = tx({ id: "i_2", raw: { id: "2", origem: "import_planilha_2026_04" } });
    const out = dedupeCrossSource([advbox, planilha]);
    expect(out).toHaveLength(1);
    const escondidas = copiasOcultas(out[0]);
    expect(escondidas).toHaveLength(1);
    expect([out[0].id, escondidas[0].id].sort()).toEqual(["i_1", "i_2"]);
  });

  it("lançamentos manuais iguais nunca são tratados como cópia", () => {
    const a = tx({ id: "i_1", raw: { id: "1", origem: "manual" } });
    const b = tx({ id: "i_2", raw: { id: "2", origem: "manual" } });
    const out = dedupeCrossSource([a, b]);
    expect(out).toHaveLength(2);
    expect(copiasOcultas(out[0])).toHaveLength(0);
    expect(copiasOcultas(out[1])).toHaveLength(0);
  });

  it("refazer a deduplicação não acumula cópias repetidas", () => {
    const advbox = tx({ id: "i_1", raw: { id: "1", origem: "advbox", advbox_transaction_id: "900" } });
    const planilha = tx({ id: "i_2", raw: { id: "2", origem: "import_planilha_2026_04" } });
    dedupeCrossSource([advbox, planilha]);
    const out = dedupeCrossSource([advbox, planilha]);
    expect(copiasOcultas(out[0])).toHaveLength(1);
  });
});
