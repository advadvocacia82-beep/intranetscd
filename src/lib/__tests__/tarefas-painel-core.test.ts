import { describe, expect, it } from "vitest";
import {
  agendaProximaSemana, calcularKpis, concluidasPorDia, diaDoPrazo, diaFortaleza, ehDiaUtil, horarioDevido,
  listaLimitada, mensagemGestor, mensagemManha, mensagemNovas, paradas, periodoDe, pertenceA, porColaborador,
  segundaDaSemana, tipoIgnorado, type TarefaPainel,
} from "../../../supabase/functions/_shared/tarefas-painel-core";

const HOJE = "2026-12-11"; // sexta
const t = (o: Partial<TarefaPainel>): TarefaPainel => ({ id: Math.random().toString(36), status: "pending", ...o });
const ana = { id: "a", nome: "ANA SOUZA", advbox_user_id: 1 };
const bia = { id: "b", nome: "BIA LIMA", advbox_user_id: 2 };

describe("datas", () => {
  it("dia em Fortaleza não vira o dia seguinte à noite", () => {
    expect(diaFortaleza("2026-12-12T02:30:00Z")).toBe("2026-12-11");
    expect(diaDoPrazo("2026-12-11 00:00:00")).toBe("2026-12-11");
    expect(diaDoPrazo("")).toBeNull();
  });
  it("semanas e períodos", () => {
    expect(segundaDaSemana(HOJE)).toBe("2026-12-07");
    expect(segundaDaSemana("2026-12-13")).toBe("2026-12-07"); // domingo
    expect(periodoDe("semana", HOJE)).toEqual({ de: "2026-12-07", ate: "2026-12-13" });
    expect(periodoDe("proxima", HOJE)).toEqual({ de: "2026-12-14", ate: "2026-12-20" });
    expect(periodoDe("mes", HOJE)).toEqual({ de: "2026-12-01", ate: "2026-12-31" });
    expect(periodoDe("personalizado", HOJE, "2026-12-20", "2026-12-01")).toEqual({ de: "2026-12-01", ate: "2026-12-20" });
  });
  it("dia útil respeita fim de semana e feriado", () => {
    expect(ehDiaUtil(HOJE)).toBe(true);
    expect(ehDiaUtil("2026-12-12")).toBe(false);
    expect(ehDiaUtil("2026-12-25", ["2026-12-25"])).toBe(false);
  });
  it("horário devido com janela", () => {
    expect(horarioDevido("08:00", "08:00")).toBe(true);
    expect(horarioDevido("07:59", "08:00")).toBe(false);
    expect(horarioDevido("10:59", "08:00")).toBe(true);
    expect(horarioDevido("11:00", "08:00")).toBe(false);
  });
});

describe("indicadores", () => {
  const tarefas = [
    t({ responsible_user_ids: [1], date_deadline: "2026-12-01" }),                 // atrasada (ana)
    t({ responsible_user_ids: [1], date_deadline: HOJE }),                         // hoje (ana)
    t({ responsible_user_ids: [2], date_deadline: "2026-12-15" }),                 // próxima semana (bia)
    t({ responsible_user_ids: [2] }),                                              // sem prazo (bia)
    t({ responsible_user_ids: [1], status: "completed", concluida_em: "2026-12-09T15:00:00Z" }), // concluída na semana
    t({ responsible_user_ids: [2], status: "completed", concluida_em: "2026-11-20T15:00:00Z" }), // fora
  ];
  it("KPIs da semana", () => {
    const k = calcularKpis(tarefas, HOJE, periodoDe("semana", HOJE));
    expect(k).toMatchObject({ atrasadas: 1, venceHoje: 1, proximos7: 1, concluidasPeriodo: 1, semPrazo: 1, pendentes: 4 });
    // 1 concluída ÷ (1 concluída + 2 pendentes com prazo até domingo) = 33%
    expect(k.taxaConclusao).toBe(33);
  });
  it("por colaborador ordena por atrasadas", () => {
    const l = porColaborador(tarefas, [bia, ana], HOJE, periodoDe("semana", HOJE));
    expect(l[0].colaborador.id).toBe("a");
    expect(l[0]).toMatchObject({ pendentes: 2, atrasadas: 1, venceHoje: 1, concluidasPeriodo: 1, emDia: 50 });
    expect(l[1]).toMatchObject({ pendentes: 2, proximaSemana: 1, emDia: 100 });
  });
  it("pertence pelo id e, sem id, pelo nome exato", () => {
    expect(pertenceA(t({ responsible_user_ids: [2], responsible: "ANA SOUZA" }), ana)).toBe(false);
    expect(pertenceA(t({ responsible: "Bia Lima, Ana Souza" }), ana)).toBe(true);
  });
  it("gráfico, agenda e paradas", () => {
    const serie = concluidasPorDia(tarefas, HOJE, 28);
    expect(serie).toHaveLength(28);
    expect(serie.find((x) => x.dia === "2026-12-09")?.concluidas).toBe(1);
    const ag = agendaProximaSemana(tarefas, HOJE);
    expect(ag.map((x) => x.dia)).toEqual(["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18"]);
    expect(ag[1].tarefas).toHaveLength(1);
    const p = paradas([t({ alterado_em: "2026-11-20T12:00:00Z" }), t({ alterado_em: "2026-12-05T12:00:00Z" })], HOJE, 15);
    expect(p).toHaveLength(1);
    expect(p[0].diasParada).toBe(21);
  });
  it("ignora tipos configurados", () => {
    expect(tipoIgnorado(t({ task: "Comentário" }), ["COMENTÁRIO"])).toBe(true);
    expect(tipoIgnorado(t({ task: "COMENTÁRIOS DO CLIENTE" }), ["COMENTÁRIO"])).toBe(false);
    expect(tipoIgnorado(t({ task: "PRAZO" }), ["COMENTÁRIO"])).toBe(false);
  });
});

describe("mensagens", () => {
  it("limita a 10 tarefas com link", () => {
    const s = listaLimitada(Array.from({ length: 13 }, (_, i) => `• ${i}`), "https://x");
    expect(s.split("\n")).toHaveLength(11);
    expect(s).toContain("e mais 3, veja na intranet: https://x");
  });
  it("manhã junta atrasadas e hoje numa mensagem; vazia sem nada", () => {
    const m = mensagemManha({
      nome: "ANA SOUZA", hoje: HOJE, link: "L",
      atrasadas: [t({ task: "PRAZO", customers_display: "JOÃO", date_deadline: "2026-12-08" })],
      venceHoje: [t({ task: "AUDIÊNCIA", date_deadline: HOJE })],
      resumoIa: "Linha 1\nLinha 2\nLinha 3\nLinha 4",
    });
    expect(m).toContain("Bom dia, Ana!");
    expect(m).toContain("3 dia(s) de atraso");
    expect(m).toContain("vencem HOJE");
    expect(m).not.toContain("Linha 4");
    expect(mensagemManha({ nome: "X", hoje: HOJE, link: "L", atrasadas: [], venceHoje: [] })).toBe("");
  });
  it("nova tarefa no formato pedido", () => {
    expect(mensagemNovas("BIA LIMA", [t({ task: "PETIÇÃO", customers_display: "MARIA", date_deadline: "2026-12-20" })], "L"))
      .toBe("Olá Bia, você tem uma nova tarefa: PETIÇÃO – cliente MARIA. Prazo: 20/12/2026.");
  });
  it("relatório do gestor", () => {
    const l = porColaborador([t({ responsible_user_ids: [1], date_deadline: "2026-12-01" })], [ana, bia], HOJE, periodoDe("semana", HOJE));
    const m = mensagemGestor(l, HOJE, periodoDe("semana", HOJE), "L");
    expect(m).toContain("Atrasadas: *1*");
    expect(m).toContain("• ANA SOUZA: 1");
  });
});
