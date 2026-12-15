import { describe, it, expect } from "vitest";
import { eventosDeAcordos, eventosDeLancamentos, gradeDoMes, mesVizinho } from "@/lib/agendaFinanceira";

const acordo = (o: any) => ({ id: "a1", cliente_nome: "Maria", parte_contraria: "INSS", numero_processo: "0001", status: "ativo", valor_total: 300, ...o });
const parcela = (o: any) => ({ id: "p1", acordo_id: "a1", numero: 1, data_vencimento: "2026-12-10", valor: 100, data_pagamento: null, valor_pago: null, observacoes: null, ...o });
const tx = (o: any) => ({ id: "i_1", source: "internal", tipo: "receita", descricao: "Honorários", cliente_nome: "João", categoria: "", valor: 50, status: "pendente", data_vencimento: "2026-12-20", asaas_charge_id: null, ...o });

describe("agenda do financeiro", () => {
  it("parcelas de acordo: atrasada, paga e a vencer; acordo cancelado fica fora", () => {
    const ev = eventosDeAcordos(
      [acordo({}), acordo({ id: "a2", status: "cancelado" })] as any,
      [parcela({}), parcela({ id: "p2", numero: 2, data_vencimento: "2026-12-20" }), parcela({ id: "p3", numero: 3, data_vencimento: "2026-11-01", data_pagamento: "2026-11-01" }), parcela({ id: "p4", acordo_id: "a2" })] as any,
      "2026-12-15",
    );
    expect(ev.map((e) => [e.id, e.atrasado, e.pago])).toEqual([["acordo:p1", true, false], ["acordo:p2", false, false], ["acordo:p3", false, true]]);
    expect(ev[0].detalhe).toBe("Parcela 1/3 • de INSS • 0001");
    expect(ev[0].link).toBe("/financeiro/acordos-judiciais?acordo=a1");
  });

  it("lançamentos: só em aberto com vencimento; classifica a receber, boleto e a pagar", () => {
    const ev = eventosDeLancamentos([
      tx({}),
      tx({ id: "i_2", asaas_charge_id: "pay_1" }),
      tx({ id: "i_3", tipo: "despesa", status: "atrasado", data_vencimento: "2026-12-01" }),
      tx({ id: "i_4", status: "recebido" }),
      tx({ id: "i_5", status: "cancelado" }),
      tx({ id: "i_6", data_vencimento: null }),
    ] as any, "2026-12-15");
    expect(ev.map((e) => [e.id, e.tipo, e.atrasado])).toEqual([["lanc:i_1", "receber", false], ["lanc:i_2", "boleto", false], ["lanc:i_3", "pagar", true]]);
  });

  it("grade do mês começa no domingo e fecha semanas inteiras", () => {
    const g = gradeDoMes("2026-12"); // 01/12/2026 é terça-feira
    expect(g[0]).toEqual([null, null, "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05"]);
    expect(g.every((s) => s.length === 7)).toBe(true);
    expect(g.flat().filter(Boolean)).toHaveLength(31);
    expect(gradeDoMes("2026-02").flat().filter(Boolean)).toHaveLength(28);
  });

  it("mês vizinho vira o ano", () => {
    expect(mesVizinho("2026-12", 1)).toBe("2027-01");
    expect(mesVizinho("2026-01", -1)).toBe("2025-12");
  });
});
