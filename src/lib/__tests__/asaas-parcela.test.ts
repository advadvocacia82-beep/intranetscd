import { describe, it, expect } from "vitest";
import {
  competenciaFortaleza,
  hojeFortaleza,
  nomeArquivoCarne,
  nomeArquivoParcela,
  dueDateAsaas,
  parcelasElegiveisCarne,
  selecionarParcelaDoMes,
  situacaoParcela,
} from "@/lib/asaas-parcela";

const parcelas = [
  { asaas_charge_id: "pay_1", data_vencimento: "2026-01-10" },
  { asaas_charge_id: "pay_2", data_vencimento: "2026-02-10" },
  { asaas_charge_id: "pay_3", data_vencimento: "2026-03-10" },
];

describe("datas em America/Fortaleza", () => {
  it("usa Fortaleza e não o fuso do servidor na virada do dia", () => {
    // 01/03/2026 00:30 UTC = 28/02/2026 21:30 em Fortaleza
    expect(hojeFortaleza(new Date("2026-03-01T00:30:00Z"))).toBe("2026-02-28");
    expect(competenciaFortaleza(new Date("2026-03-01T00:30:00Z"))).toBe("2026-02");
  });

  it("também acerta a virada do ano", () => {
    expect(hojeFortaleza(new Date("2027-01-01T01:00:00Z"))).toBe("2026-12-31");
  });
});

describe("selecionarParcelaDoMes", () => {
  it("escolhe a parcela da competência atual", () => {
    const r = selecionarParcelaDoMes(parcelas, "2026-02-05");
    expect(r.parcela?.asaas_charge_id).toBe("pay_2");
    expect(r.motivo).toBe("mes_atual");
  });

  it("na virada do mês sem parcela no mês, aponta a próxima a vencer", () => {
    const r = selecionarParcelaDoMes(
      [
        { asaas_charge_id: "pay_1", data_vencimento: "2026-01-31" },
        { asaas_charge_id: "pay_2", data_vencimento: "2026-03-31" },
      ],
      "2026-02-01",
    );
    expect(r.parcela?.asaas_charge_id).toBe("pay_2");
    expect(r.motivo).toBe("proxima");
  });

  it("quando tudo já venceu, aponta a última vencida", () => {
    const r = selecionarParcelaDoMes(parcelas, "2026-06-01");
    expect(r.parcela?.asaas_charge_id).toBe("pay_3");
    expect(r.motivo).toBe("ultima_vencida");
  });

  it("ignora parcelas sem cobrança vinculada", () => {
    const r = selecionarParcelaDoMes(
      [{ data_vencimento: "2026-02-10" }, { asaas_charge_id: "pay_9", data_vencimento: "2026-02-20" }],
      "2026-02-15",
    );
    expect(r.parcela?.asaas_charge_id).toBe("pay_9");
  });

  it("29/02 em ano bissexto continua sendo a parcela do mês", () => {
    const r = selecionarParcelaDoMes([{ asaas_charge_id: "pay_b", data_vencimento: "2028-02-29" }], "2028-02-29");
    expect(r.motivo).toBe("mes_atual");
  });

  it("sem parcelas devolve nenhuma", () => {
    expect(selecionarParcelaDoMes([], "2026-02-01").motivo).toBe("nenhuma");
  });
});

describe("situacaoParcela", () => {
  it("bloqueia paga, cancelada e estornada", () => {
    for (const s of ["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH"]) {
      expect(situacaoParcela(s)).toEqual({ rotulo: "Paga", podeEmitir: false });
    }
    for (const s of ["DELETED", "REFUNDED", "CHARGEBACK", "REPROVED", "REFUND_REQUESTED"]) {
      expect(situacaoParcela(s).podeEmitir).toBe(false);
    }
  });

  it("libera pendente e vencida", () => {
    expect(situacaoParcela("PENDING")).toEqual({ rotulo: "Pendente", podeEmitir: true });
    expect(situacaoParcela("OVERDUE")).toEqual({ rotulo: "Vencida", podeEmitir: true });
  });
});

describe("integridade de vencimento e carnê", () => {
  const base = [
    { id: "pay_3", installmentNumber: 3, dueDate: "2027-01-31", status: "PENDING", bankSlipUrl: "/3.pdf" },
    { id: "pay_1", installmentNumber: 1, dueDate: "2026-11-30", status: "RECEIVED", bankSlipUrl: "/1.pdf" },
    { id: "pay_2", installmentNumber: 2, dueDate: "2026-12-31", status: "OVERDUE", bankSlipUrl: "/2.pdf" },
    { id: "pay_4", installmentNumber: 4, dueDate: "2027-02-28", status: "DELETED", bankSlipUrl: "/4.pdf" },
    { id: "pay_2", installmentNumber: 2, dueDate: "2026-12-31", status: "OVERDUE", bankSlipUrl: "/2.pdf" },
  ];

  it("usa exclusivamente o dueDate retornado pelo Asaas", () => {
    expect(dueDateAsaas({ dueDate: "2026-09-03T00:00:00Z" })).toBe("2026-09-03");
    expect(dueDateAsaas({ dueDate: "08/09/2026" })).toBeNull();
    expect(dueDateAsaas({})).toBeNull();
  });

  it("carnê pendente contém somente PENDING e OVERDUE, sem duplicar payment_id", () => {
    const resultado = parcelasElegiveisCarne(base, "pendente");
    expect(resultado.map((p) => p.id)).toEqual(["pay_2", "pay_3"]);
    expect(resultado.every((p) => ["PENDING", "OVERDUE"].includes(p.status))).toBe(true);
  });

  it("carnê completo preserva pagas válidas e exclui canceladas", () => {
    expect(parcelasElegiveisCarne(base, "completo").map((p) => p.id)).toEqual([
      "pay_1",
      "pay_2",
      "pay_3",
    ]);
  });

  it("mantém vencimentos originais na virada do mês e do ano", () => {
    expect(parcelasElegiveisCarne(base, "completo").map(dueDateAsaas)).toEqual([
      "2026-11-30",
      "2026-12-31",
      "2027-01-31",
    ]);
  });
});

describe("nomes de arquivo", () => {
  it("normaliza acentos e caracteres especiais", () => {
    expect(nomeArquivoParcela("MILENA DA SILVA SOUSA", "2026-08-31")).toBe(
      "boleto-milena-da-silva-sousa-20260831.pdf",
    );
    expect(nomeArquivoCarne("José Antônio & Cia", 12)).toBe("carne-jose-antonio-cia-12x.pdf");
  });
});
