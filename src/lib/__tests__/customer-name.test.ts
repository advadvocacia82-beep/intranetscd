import { describe, it, expect } from "vitest";
import { resolveCustomerNameDetailed, isOfficeName } from "@/lib/customer-name";

describe("resolução do nome do cliente", () => {
  it("TESTE 1 — cobrança Asaas usa o nome real do cliente, nunca o do escritório", () => {
    const r = resolveCustomerNameDetailed({
      saved: "Escritório Sueli Pereira Dias",
      asaasChargeId: "pay_1",
      asaasChargeNames: new Map([["pay_1", "MARIA DA SILVA"]]),
    });
    expect(r.name).toBe("MARIA DA SILVA");
  });

  it("TESTE 7 — customer indisponível marca pendência e não grava nome do escritório", () => {
    const r = resolveCustomerNameDetailed({
      saved: "Escritório Sueli Pereira Dias",
      asaasCustomerId: "cus_9",
      asaasCustomerNames: new Map(),
    });
    expect(r.source).toBe("pendente");
    expect(isOfficeName(r.name)).toBe(false);
  });

  it("prioriza o customer oficial do Asaas sobre a cobrança", () => {
    const r = resolveCustomerNameDetailed({
      asaasCustomerId: "cus_1",
      asaasChargeId: "pay_1",
      asaasCustomerNames: new Map([["cus_1", "JOÃO PEREIRA"]]),
      asaasChargeNames: new Map([["pay_1", "NOME ANTIGO"]]),
    });
    expect(r.name).toBe("JOÃO PEREIRA");
    expect(r.source).toBe("asaas_customer");
  });

  it("nunca cai no nome do escritório como último recurso", () => {
    const r = resolveCustomerNameDetailed({ tipo: "receita" });
    expect(r.name).toBe("Cliente em identificação");
    expect(isOfficeName(r.name)).toBe(false);
  });

  it("mantém nome salvo válido em lançamentos não-Asaas", () => {
    const r = resolveCustomerNameDetailed({ saved: "ANA COSTA" });
    expect(r.name).toBe("ANA COSTA");
  });
});
