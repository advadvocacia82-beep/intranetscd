import { describe, it, expect } from "vitest";
import { isoFortaleza, dataFortaleza, horaFortaleza, dataParedeFortaleza } from "@/lib/agendaTz";

describe("agenda em America/Fortaleza", () => {
  it("monta o instante sem conversão dupla", () => {
    expect(isoFortaleza("2026-09-10", "14:30")).toBe("2026-09-10T14:30:00-03:00");
    expect(new Date(isoFortaleza("2026-09-10", "14:30")).toISOString()).toBe("2026-09-10T17:30:00.000Z");
  });

  it("devolve a mesma hora escolhida ao ler de volta", () => {
    const iso = isoFortaleza("2026-09-10", "14:30");
    expect(dataFortaleza(iso)).toBe("2026-09-10");
    expect(horaFortaleza(iso)).toBe("14:30");
  });

  it("respeita duas horas de duração", () => {
    const ini = new Date(isoFortaleza("2026-09-10", "14:00")).getTime();
    const fim = new Date(isoFortaleza("2026-09-10", "16:00")).getTime();
    expect((fim - ini) / 3600000).toBe(2);
  });

  it("mantém o dia correto perto da meia-noite", () => {
    expect(horaFortaleza(isoFortaleza("2026-09-10", "23:30"))).toBe("23:30");
    expect(dataFortaleza(isoFortaleza("2026-09-10", "23:30"))).toBe("2026-09-10");
    expect(dataFortaleza(isoFortaleza("2026-09-11", "00:15"))).toBe("2026-09-11");
    // evento de 2h atravessando a meia-noite
    const fim = new Date(new Date(isoFortaleza("2026-09-10", "23:30")).getTime() + 2 * 3600000);
    expect(dataFortaleza(fim)).toBe("2026-09-11");
    expect(horaFortaleza(fim)).toBe("01:30");
  });

  it("lê horário vindo do Google em UTC como hora de Fortaleza", () => {
    expect(horaFortaleza("2026-09-10T17:30:00.000Z")).toBe("14:30");
    expect(dataParedeFortaleza("2026-09-10T17:30:00.000Z").getHours()).toBe(14);
  });
});
