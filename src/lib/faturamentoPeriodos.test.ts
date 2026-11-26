import { describe, expect, it } from "vitest";
import {
  dedupeFinRows, isRepasseDespesa, janelasFaturamento, repassesPendentes, resumirPeriodo, type FinRowExt,
} from "./faturamentoPeriodos";

const base: FinRowExt = {
  id: "1", tipo: "receita", valor: 100, data_vencimento: "2026-03-10", data_pagamento: "2026-03-10",
  status: "recebido", categoria: null, cliente_nome: "ANA SOUZA", descricao: "Honorários",
  origem: "manual", fonte: "lancamento", centro_custo_id: null,
};
const row = (o: Partial<FinRowExt>): FinRowExt => ({ ...base, ...o });

describe("janelasFaturamento", () => {
  it("ano, 3 e 6 meses a partir de 26/11/2026", () => {
    const j = janelasFaturamento("2026-11-26");
    expect(j[0]).toMatchObject({ ini: "2026-01-01", fim: "2026-12-31" });
    expect(j[1]).toMatchObject({ ini: "2026-09-01", fim: "2026-11-30" });
    expect(j[2]).toMatchObject({ ini: "2026-06-01", fim: "2026-11-30" });
  });
  it("vira o ano nas janelas curtas", () => {
    const j = janelasFaturamento("2026-02-15");
    expect(j[1]).toMatchObject({ ini: "2025-12-01", fim: "2026-02-28" });
    expect(j[2]).toMatchObject({ ini: "2025-09-01", fim: "2026-02-28" });
  });
});

describe("repasse de cliente", () => {
  it("despesa reembolsável não conta como despesa do escritório", () => {
    const rows = [
      row({ id: "a", tipo: "despesa", valor: 500, reembolsavel: true }),
      row({ id: "b", tipo: "despesa", valor: 200, reembolsavel: false }),
    ];
    const r = resumirPeriodo(rows, "2026-01-01", "2026-12-31");
    expect(r.despesaEscritorio).toBe(200);
    expect(r.repasseDespesa).toBe(500);
  });
  it("reconhece o subtipo reembolsavel_cliente e categoria de repasse", () => {
    expect(isRepasseDespesa(row({ tipo: "despesa", subtipo_despesa: "reembolsavel_cliente" }))).toBe(true);
    expect(isRepasseDespesa(row({ tipo: "despesa", categoria: "Despesa Reembolsável" }))).toBe(true);
    expect(isRepasseDespesa(row({ tipo: "despesa", categoria: "Repasse ao cliente" }))).toBe(true); // categoria gravada pela opção "Repasse para cliente"
    expect(isRepasseDespesa(row({ tipo: "despesa", categoria: "Internet" }))).toBe(false);
  });
  it("reembolso recebido do cliente não entra no faturamento", () => {
    const r = resumirPeriodo(
      [row({ id: "h", valor: 1000 }), row({ id: "r", valor: 300, categoria: "Reembolso de custas" })],
      "2026-01-01", "2026-12-31",
    );
    expect(r.receita).toBe(1000);
    expect(r.repasseReceita).toBe(300);
  });
  it("repasses pendentes = reembolsáveis ainda não reembolsados", () => {
    const rows = [
      row({ id: "a", tipo: "despesa", valor: 500, reembolsavel: true }),
      row({ id: "b", tipo: "despesa", valor: 100, reembolsavel: true, reembolsado_em: "2026-04-01" }),
    ];
    expect(repassesPendentes(rows)).toEqual({ valor: 500, qtd: 1 });
  });
});

describe("resumirPeriodo", () => {
  it("só conta receita paga, pela data de pagamento, e ignora cancelada/pendente", () => {
    const rows = [
      row({ id: "1", valor: 100 }),
      row({ id: "2", valor: 50, status: "pendente", data_pagamento: null }),
      row({ id: "3", valor: 70, status: "cancelado" }),
      row({ id: "4", valor: 20, data_pagamento: "2025-12-31" }),
    ];
    expect(resumirPeriodo(rows, "2026-01-01", "2026-12-31").receita).toBe(100);
  });
});

describe("dedupeFinRows", () => {
  it("mesma receita no ADVBox e no Asaas conta uma vez", () => {
    const asaas = row({ id: "a", fonte: "cobranca_pagamento", origem: "asaas", asaas_charge_id: "pay_1" });
    const advbox = row({ id: "b", fonte: "transacao_advbox", origem: "advbox", advbox_transaction_id: "99" });
    const out = dedupeFinRows([advbox, asaas]);
    expect(out).toHaveLength(1);
    expect(out[0].id).toBe("a");
  });
  it("duas cobranças Asaas diferentes não viram uma", () => {
    const a = row({ id: "a", fonte: "cobranca_pagamento", origem: "asaas", asaas_charge_id: "pay_1" });
    const b = row({ id: "b", fonte: "cobranca_pagamento", origem: "asaas", asaas_charge_id: "pay_2" });
    expect(dedupeFinRows([a, b])).toHaveLength(2);
  });
  it("lançamentos manuais iguais nunca são mesclados", () => {
    expect(dedupeFinRows([row({ id: "m1" }), row({ id: "m2" })])).toHaveLength(2);
  });
  it("duas mensalidades iguais pagas no mesmo dia (vencimentos diferentes) contam as duas", () => {
    const a = row({ id: "a", fonte: "transacao_advbox", origem: "advbox", advbox_transaction_id: "1",
      valor: 500, descricao: "Mensalidade", data_vencimento: "2026-01-10", data_pagamento: "2026-03-15" });
    const b = row({ id: "b", fonte: "transacao_advbox", origem: "advbox", advbox_transaction_id: "2",
      valor: 500, descricao: "Mensalidade", data_vencimento: "2026-02-10", data_pagamento: "2026-03-15" });
    const out = dedupeFinRows([a, b]);
    expect(out).toHaveLength(2);
    expect(resumirPeriodo(out, "2026-01-01", "2026-12-31").receita).toBe(1000);
  });
});

describe("repasse: categoria estrita", () => {
  it("repasse a advogado parceiro continua sendo despesa do escritório", () => {
    expect(isRepasseDespesa(row({ tipo: "despesa", categoria: "Repasse a advogado parceiro" }))).toBe(false);
    expect(isRepasseDespesa(row({ tipo: "despesa", categoria: "Comissão / repasse de honorários" }))).toBe(false);
  });
  it("reembolso e repasse ao cliente são repasse", () => {
    expect(isRepasseDespesa(row({ tipo: "despesa", categoria: "Reembolso de custas" }))).toBe(true);
    expect(isRepasseDespesa(row({ tipo: "despesa", categoria: "Repasse ao cliente" }))).toBe(true);
  });
  it("receita de êxito repassada a parceiro continua faturamento", () => {
    const r = resumirPeriodo([row({ id: "x", valor: 900, categoria: "Repasse de êxito (parceiro)" })], "2026-01-01", "2026-12-31");
    expect(r.receita).toBe(900);
  });
});

describe("datas com horário", () => {
  it("pagamento em timestamp no último dia do período entra", () => {
    const r = resumirPeriodo([row({ id: "t", data_pagamento: "2026-11-30T14:00:00" as any })], "2026-11-01", "2026-11-30");
    expect(r.receita).toBe(100);
  });
});
