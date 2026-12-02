import { describe, expect, it } from "vitest";
import { classificarPrazo, dataBrDeIso, isoDia, somarDiasIso } from "@/lib/prazos-processuais";

describe("prazos processuais", () => {
  const hoje = "2026-12-02";
  it("prazo de hoje é 'hoje', não atrasado", () => {
    expect(classificarPrazo("2026-12-02", "pendente", hoje)).toBe("hoje");
  });
  it("ontem é vencido; amanhã e até 7 dias é próximo; depois é futuro", () => {
    expect(classificarPrazo("2026-12-01", "pendente", hoje)).toBe("vencido");
    expect(classificarPrazo("2026-12-03", "pendente", hoje)).toBe("proximo");
    expect(classificarPrazo("2026-12-09", "pendente", hoje)).toBe("proximo");
    expect(classificarPrazo("2026-12-10", "pendente", hoje)).toBe("futuro");
  });
  it("cumprido/cancelado não conta como vencido", () => {
    expect(classificarPrazo("2026-11-01", "cumprido", hoje)).toBe("cumprido");
    expect(classificarPrazo("2026-11-01", "Cancelado", hoje)).toBe("cumprido");
  });
  it("data exibida nunca muda de dia (nem com hora junto)", () => {
    expect(dataBrDeIso("2026-12-02")).toBe("02/12/2026");
    expect(dataBrDeIso("2026-12-02T00:00:00+00:00")).toBe("02/12/2026");
    expect(dataBrDeIso(null)).toBe("—");
  });
  it("soma de dias atravessa mês e ano", () => {
    expect(somarDiasIso("2026-12-28", 7)).toBe("2027-01-04");
    expect(isoDia("lixo")).toBe("");
  });
});
