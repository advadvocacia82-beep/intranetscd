import { describe, expect, it } from "vitest";
import { inicioPeriodo, leadNoPeriodo } from "../periodoLeads";

// Quarta-feira, 16/12/2026, 10:38 em Fortaleza
const agora = new Date("2026-12-16T13:38:00Z");

describe("filtro de período dos leads do CRM", () => {
  it("Hoje considera só o dia de Fortaleza", () => {
    expect(leadNoPeriodo("2026-12-16T03:30:00Z", "dia", agora)).toBe(true); // 00:30 Fortaleza
    expect(leadNoPeriodo("2026-12-16T02:30:00Z", "dia", agora)).toBe(false); // 23:30 do dia 15
  });
  it("Últimos 7 dias inclui hoje e os 6 dias anteriores", () => {
    expect(inicioPeriodo("7dias", agora)).toBe("2026-12-10");
    expect(leadNoPeriodo("2026-12-10T12:00:00Z", "7dias", agora)).toBe(true);
    expect(leadNoPeriodo("2026-12-09T12:00:00Z", "7dias", agora)).toBe(false);
  });
  it("Esta semana começa na segunda-feira", () => {
    expect(inicioPeriodo("semana", agora)).toBe("2026-12-14");
    expect(leadNoPeriodo("2026-12-13T12:00:00Z", "semana", agora)).toBe(false);
  });
  it("Este mês começa no dia 1", () => {
    expect(inicioPeriodo("mes", agora)).toBe("2026-12-01");
    expect(leadNoPeriodo("2026-11-30T12:00:00Z", "mes", agora)).toBe(false);
  });
});
