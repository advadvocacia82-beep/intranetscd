import { describe, expect, it } from "vitest";
import { agruparFollowups, diaMais, isoFortaleza } from "../followups";

describe("follow-ups", () => {
  const agora = new Date("2026-12-11T15:00:00Z"); // 12:00 em Fortaleza
  const f = (id: string, agendado_para: string, status = "pendente") => ({ id, agendado_para, status });
  it("agrupa por situação no dia de Fortaleza", () => {
    const g = agruparFollowups([
      f("ontem", "2026-12-10T12:00:00Z"),
      f("hoje-cedo", "2026-12-11T11:00:00Z"),
      f("hoje-tarde", "2026-12-11T20:00:00Z"),
      f("noite-hoje", "2026-12-12T02:00:00Z"), // 23h de Fortaleza ainda é hoje
      f("amanha", "2026-12-12T12:00:00Z"),
      f("ok", "2026-12-09T12:00:00Z", "enviado"),
    ], agora);
    expect(g.atrasados.map((x) => x.id)).toEqual(["ontem", "hoje-cedo"]);
    expect(g.hoje.map((x) => x.id)).toEqual(["hoje-tarde", "noite-hoje"]);
    expect(g.proximos.map((x) => x.id)).toEqual(["amanha"]);
    expect(g.concluidos.map((x) => x.id)).toEqual(["ok"]);
  });
  it("datas no fuso de Fortaleza", () => {
    expect(isoFortaleza("2026-12-12", "09:00")).toBe("2026-12-12T12:00:00.000Z");
    expect(diaMais(1, new Date("2026-12-12T02:30:00Z"))).toBe("2026-12-12"); // 23:30 do dia 11 + 1
  });
});
