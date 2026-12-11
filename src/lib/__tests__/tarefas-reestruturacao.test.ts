import { describe, expect, it } from "vitest";
import {
  agendaDaSemana, calcularKpis, categoriaDe, conclusaoAdvbox, contarBlocos, indicadores, intervaloProximos3, linhasGestao,
  naoRespondidos, nomeCurto, paradas, periodoDe, segundaDaSemana, semaforoDe, separarPorBloco, somarDias, tarefasDe,
  taxaDeConclusao, textoPrazo, visaoDe, type TarefaPainel,
} from "../../../supabase/functions/_shared/tarefas-painel-core";
import {
  assinaturaDe, chaveDe, compararRetratos, contextoChat, devidosAgora, faixasDeAtualizacao, mensagemUsuario, montarConteudo,
  pacoteColaborador, pacoteEquipe, retratoDe, tarefasCitadas, textoWhatsApp, ultimoDiaUtilDaSemana, type ConfigIa,
} from "../../../supabase/functions/_shared/tarefas-assistente-core";
import { paginateUntilEmpty } from "../../../supabase/functions/_shared/advbox";
import { corpoNovaTarefa } from "../../pages/advbox/AdvboxTarefas";
import { corpoDaResposta } from "../../components/tarefas/ResponderTarefaDialog";

const HOJE = "2026-12-09"; // quarta
const AGORA = Date.parse("2026-12-09T13:00:00Z"); // 10h em Fortaleza
let n = 0;
const t = (o: Partial<TarefaPainel>): TarefaPainel => ({ id: `t${++n}`, advbox_task_id: String(1000 + n), status: "pending", ...o });
const sueli = { id: "s", nome: "DRA. SUELI COSTA DIAS", advbox_user_id: 1 };
const cleciana = { id: "c", nome: "CLECIANA MARIA DA SILVA", advbox_user_id: 2 };
const leonardo = { id: "l", nome: "LEONARDO ALVES", advbox_user_id: 3 };
const EQUIPE = [sueli, cleciana, leonardo];

const BASE: TarefaPainel[] = [
  t({ task: "PRAZO", responsible_user_ids: [1], date_deadline: "2026-12-01" }),
  t({ task: "PRAZO", responsible_user_ids: [1], date_deadline: "2026-12-08 00:00:00" }),
  t({ task: "AUDIÊNCIA", responsible_user_ids: [1], date_deadline: HOJE }),
  t({ task: "PETIÇÃO INICIAL", responsible_user_ids: [1, 2], date_deadline: "2026-12-10" }),
  t({ task: "RECURSO", responsible_user_ids: [2], date_deadline: "2026-12-11" }),
  t({ task: "RECURSO", responsible_user_ids: [2], date_deadline: "2026-12-13" }),
  t({ task: "PROTOCOLO", responsible_user_ids: [2], date_deadline: "2026-12-14" }),
  t({ task: "LIGAR PARA CLIENTE", responsible_user_ids: [3] }),
  t({ task: "COMENTÁRIO", responsible_user_ids: [1], created_at_advbox: "2026-12-07 09:00:00" }),
  t({ task: "Comentário", responsible_user_ids: [1], created_at_advbox: "2026-12-09 09:30:00" }),
  t({ task: "ALERTA DE TAREFA EXCLUÍDA", responsible_user_ids: [1], date_deadline: HOJE }),
  t({ task: "CONTESTAÇÃO", responsible_user_ids: [3], status: "completed", concluida_em: "2026-12-08T18:00:00-03:00", conclusao_origem: "advbox" }),
  t({ task: "COMENTÁRIO", responsible_user_ids: [3], status: "completed", concluida_em: "2026-12-08T18:00:00-03:00" }),
];

describe("PARTE 1.2 — tarefa x comentário x alerta", () => {
  it("classifica pelo tipo do ADVBox", () => {
    expect(categoriaDe({ task: "COMENTÁRIO" })).toBe("comentario");
    expect(categoriaDe({ task: " comentario  de cliente" })).toBe("comentario");
    expect(categoriaDe({ task: "ALERTA DE TAREFA EXCLUÍDA" })).toBe("alerta");
    expect(categoriaDe({ task: "Alerta de tarefa excluida" })).toBe("alerta");
    expect(categoriaDe({ task: "IMPUGNAÇÃO À CONTESTAÇÃO" })).toBe("tarefa");
    expect(categoriaDe({ task: "" })).toBe("tarefa");
  });
  it("contagem antes e depois: comentários e alertas param de inflar as pendentes", () => {
    const antes = BASE.filter((x) => x.status !== "completed").length;
    const depois = contarBlocos(BASE, HOJE).pendentes;
    expect(antes).toBe(11);
    expect(depois).toBe(8);
    expect(calcularKpis(BASE, HOJE, periodoDe("semana", HOJE)).pendentes).toBe(8);
    expect(paradas([t({ task: "COMENTÁRIO", alterado_em: "2026-01-01T12:00:00Z" })], HOJE)).toHaveLength(0);
  });
  it("taxa de conclusão só com tarefas reais", () => {
    const semana = periodoDe("semana", HOJE);
    // 1 concluída real; devidas até domingo: 01/12, 08/12, 09/12, 10/12, 11/12, 13/12 = 6 → 1/7
    expect(taxaDeConclusao(BASE, semana)).toBe(14);
    expect(indicadores(BASE, HOJE, semana, AGORA).concluidasPeriodo).toBe(1); // o comentário concluído não conta
  });
});

describe("PARTE 1.3 — conclusões", () => {
  it("data de conclusão vem do ADVBox quando todos concluíram", () => {
    expect(conclusaoAdvbox([{ user_id: 1, completed: "2026-12-08 17:16:54" }, { user_id: 2, completed: "2026-12-09 08:00:00" }]))
      .toBe("2026-12-09T08:00:00-03:00");
    expect(conclusaoAdvbox([{ user_id: 1, completed: "2026-12-08 17:16:54" }, { user_id: 2, completed: null }])).toBeNull();
    expect(conclusaoAdvbox([])).toBeNull();
  });
  it("quem já concluiu a própria parte vê a tarefa como concluída", () => {
    const x = t({ task: "PETIÇÃO", responsible_user_ids: [1, 2], date_deadline: "2026-12-01",
      responsaveis: [{ user_id: 1, completed: "2026-12-08 10:00:00" }, { user_id: 2, completed: null }] });
    expect(visaoDe(x, sueli).status).toBe("completed");
    expect(visaoDe(x, cleciana).status).toBe("pending");
    expect(contarBlocos(tarefasDe([x], sueli), HOJE).atrasadas).toBe(0);
    expect(contarBlocos(tarefasDe([x], cleciana), HOJE).atrasadas).toBe(1);
  });
});

describe("PARTE 1.4 — o MESMO número em todas as telas", () => {
  const p3 = intervaloProximos3(HOJE);
  it("próximos 3 dias = os 3 dias depois de amanhã", () => expect(p3).toEqual({ de: "2026-12-11", ate: "2026-12-13" }));
  for (const c of EQUIPE) {
    it(`${c.nome}: Painel = Minhas Tarefas = Agenda`, () => {
      const minhas = tarefasDe(BASE, c);
      const painel = linhasGestao(BASE, EQUIPE, HOJE, periodoDe("semana", HOJE), AGORA).find((l) => l.colaborador.id === c.id)!;
      const blocos = separarPorBloco(minhas, HOJE);                    // Minhas Tarefas
      const menu = contarBlocos(minhas, HOJE);                          // contador do menu
      const seg = segundaDaSemana(HOJE);
      const agenda = [...agendaDaSemana(minhas, seg), ...agendaDaSemana(minhas, somarDias(seg, 7))];
      const naAgenda = (de: string, ate: string) => agenda.filter((d) => d.dia >= de && d.dia <= ate).reduce((s, d) => s + d.tarefas.length, 0);
      expect([painel.atrasadas, painel.hoje, painel.amanha, painel.proximos3])
        .toEqual([blocos.atrasadas.length, blocos.hoje.length, blocos.amanha.length, blocos.proximos3.length]);
      expect([menu.hoje, menu.amanha, menu.proximos3])
        .toEqual([naAgenda(HOJE, HOJE), naAgenda("2026-12-10", "2026-12-10"), naAgenda(p3.de, p3.ate)]);
      expect(painel.pendentes).toBe(menu.pendentes);
    });
  }
  it("números esperados", () => {
    const l = linhasGestao(BASE, EQUIPE, HOJE, periodoDe("semana", HOJE), AGORA);
    const de = (id: string) => { const x = l.find((y) => y.colaborador.id === id)!; return [x.atrasadas, x.hoje, x.amanha, x.proximos3, x.sem_prazo, x.concluidasPeriodo]; };
    expect(de("s")).toEqual([2, 1, 1, 0, 0, 0]);
    expect(de("c")).toEqual([0, 0, 1, 2, 0, 0]);
    expect(de("l")).toEqual([0, 0, 0, 0, 1, 1]);
    expect(l.find((y) => y.colaborador.id === "s")!.semaforo).toBe("vermelho"); // atraso de 8 dias
    expect(semaforoDe(1, 2, 0)).toBe("amarelo");
    expect(semaforoDe(0, 0, 0)).toBe("verde");
  });
  it("textos do cartão", () => {
    expect(textoPrazo(t({ date_deadline: "2026-12-12" }), HOJE)).toBe("faltam 3 dias");
    expect(textoPrazo(t({ date_deadline: HOJE }), HOJE)).toBe("vence hoje");
    expect(textoPrazo(t({ date_deadline: "2026-12-07" }), HOJE)).toBe("atrasada há 2 dias");
    expect(nomeCurto("CLECIANA MARIA DA SILVA")).toBe("Cleciana Maria");
    expect(nomeCurto("DRA. SUELI COSTA DIAS")).toBe("Dra. Sueli Costa");
  });
});

describe("não respondido", () => {
  it("comentário aberto há mais de 24 h e tarefa com pergunta parada", () => {
    const lista = [...BASE, t({ task: "DILIGÊNCIA", responsible_user_ids: [1], local: "Cliente já enviou o documento?", alterado_em: "2026-12-05T12:00:00Z" })];
    const nr = naoRespondidos(tarefasDe(lista, sueli), AGORA);
    expect(nr.filter((x) => x.motivo === "mencao")).toHaveLength(1); // o de 07/12; o de hoje ainda não tem 24 h
    expect(nr.filter((x) => x.motivo === "pergunta")).toHaveLength(1);
    expect(indicadores(tarefasDe(lista, sueli), HOJE, periodoDe("semana", HOJE), AGORA).comentariosSemResposta).toBe(1);
  });
});

describe("PARTE 1.1 — coleta até o fim (total do ADVBox é inflado)", () => {
  it("1010 itens com total anunciado 1065 = coleta COMPLETA", async () => {
    const todos = Array.from({ length: 1010 }, (_, i) => ({ id: i + 1 }));
    const fetcher = async (url: string) => {
      const u = new URL(url, "https://x/");
      const off = Number(u.searchParams.get("offset")); const lim = Number(u.searchParams.get("limit"));
      return { totalCount: 1065, data: todos.slice(off, off + Math.min(lim, 150)) }; // e ainda entrega menos que o pedido por página
    };
    const r = await paginateUntilEmpty("posts", "tk", { fetcher });
    expect(r.items).toHaveLength(1010);
    expect(r.complete).toBe(true);
    expect(r.declaredTotal).toBe(1065);
    expect(r.duplicates).toBe(0);
  }, 20_000);
  it("página que falha = coleta parcial (nunca fecha tarefa)", async () => {
    let chamadas = 0;
    const fetcher = async (url: string) => {
      chamadas++;
      if (url.includes("offset=2")) throw new Error("429");
      return { totalCount: 5, data: [{ id: 1 }, { id: 2 }] };
    };
    const r = await paginateUntilEmpty("posts", "tk", { fetcher, pageSize: 2 });
    expect(r.complete).toBe(false);
    expect(chamadas).toBeGreaterThan(3);
  }, 40_000);
});

const CFG: ConfigIa = {
  automatico: true, modelo: "gpt-4o-mini", limite_diario: 200, hora_plano: "07:30", hora_fechamento: "18:00", hora_semanal: "17:00",
  atualizacao_inicio: "08:00", atualizacao_fim: "18:00", atualizacao_intervalo_h: 2, enviar_whatsapp: false, modo_teste: true,
  telefone_teste: null, enviar_plano: true, enviar_fechamento: false, enviar_semanal: true, enviar_gestao: true, telefone_gestao: null,
  link_intranet: "https://x/tarefas",
};

describe("PARTE 4 — agenda do assistente", () => {
  const tipos = (dia: string, hora: string, fer: string[] = []) => devidosAgora(CFG, dia, hora, fer).map((d) => `${d.tipo}${d.faixa ? `@${d.faixa}` : ""}`);
  it("horários em dia útil", () => {
    expect(tipos(HOJE, "07:15")).toEqual([]);
    expect(tipos(HOJE, "07:30")).toEqual(["plano_dia"]);
    expect(tipos(HOJE, "08:05")).toEqual(["plano_dia", "atualizacao@08:00"]);
    expect(tipos(HOJE, "10:07")).toEqual(["atualizacao@10:00"]);
    expect(tipos(HOJE, "16:20")).toEqual(["atualizacao@16:00"]);
    expect(tipos(HOJE, "18:01")).toEqual(["fechamento"]);
    expect(faixasDeAtualizacao(CFG)).toEqual(["08:00", "10:00", "12:00", "14:00", "16:00"]);
  });
  it("relatório da semana só na sexta às 17h; fim de semana e feriado não rodam", () => {
    expect(tipos("2026-12-11", "17:05")).toContain("semanal");
    expect(tipos(HOJE, "17:05")).not.toContain("semanal");
    expect(tipos("2026-12-12", "07:30")).toEqual([]);
    expect(tipos("2026-12-25", "07:30", ["2026-12-25"])).toEqual([]);
    expect(ultimoDiaUtilDaSemana("2026-12-21", ["2026-12-25"])).toBe("2026-12-24"); // sexta feriado → quinta
    expect(tipos("2026-12-24", "17:10", ["2026-12-25"])).toContain("semanal");
  });
  it("chave única por item", () => {
    expect(chaveDe("plano_dia", HOJE, "", "s")).toBe("plano:2026-12-09:s");
    expect(chaveDe("atualizacao", HOJE, "10:00", "s")).toBe("atualizacao:2026-12-09:10:00:s");
  });
  it("se nada mudou a assinatura é igual (IA não é chamada); nova tarefa, conclusão ou prazo mudam", () => {
    const minhas = tarefasDe(BASE, sueli);
    const r1 = retratoDe(minhas);
    expect(assinaturaDe(retratoDe(tarefasDe([...BASE], sueli)))).toBe(assinaturaDe(r1));
    const comNova = retratoDe(tarefasDe([...BASE, t({ task: "NOVA", responsible_user_ids: [1], date_deadline: HOJE })], sueli));
    expect(assinaturaDe(comNova)).not.toBe(assinaturaDe(r1));
    const m = compararRetratos(r1, comNova);
    expect(m.novas).toHaveLength(1);
    const concluiu = retratoDe(tarefasDe(BASE.map((x, i) => (i === 2 ? { ...x, status: "completed" } : x)), sueli));
    expect(compararRetratos(r1, concluiu).saiu).toHaveLength(1);
    expect(assinaturaDe(r1, "tarde")).not.toBe(assinaturaDe(r1)); // lembrete de prazo vencendo à tarde
    expect(retratoDe(minhas)).not.toHaveProperty(BASE[10].id); // alerta fica fora
  });
});

describe("PARTE 4 — conteúdo: a IA só cita tarefa que existe", () => {
  const plano = pacoteColaborador("plano_dia", sueli, BASE, HOJE, AGORA, []);
  it("plano do dia: hoje, atrasadas por prioridade, próximos 2 dias úteis e não respondido", () => {
    expect(plano.vazio).toBe(false);
    expect(plano.numeros).toMatchObject({ hoje: 1, atrasadas: 2, proximos_2_dias_uteis: 1, nao_respondido: 1 });
    expect(plano.secoes.map((s) => s.titulo)[0]).toBe("Vencem hoje");
    expect(plano.secoes.find((s) => s.titulo.startsWith("Atrasadas"))!.itens[0].nota).toBe("atrasada há 8 dias");
    const msg = JSON.parse(mensagemUsuario(plano, HOJE, "07:30"));
    expect(msg.tarefas_numeradas).toHaveLength(4);
    expect(JSON.stringify(msg)).not.toContain("ALERTA");
  });
  it("número inventado pela IA é descartado; resposta inválida vira resumo só com números", () => {
    const c = montarConteudo("plano_dia", plano, JSON.stringify({ resumo: "Comece pela audiência.", prioridades: [{ n: 1, motivo: "vence hoje" }, { n: 99, motivo: "inventada" }, { n: 1, motivo: "repetida" }], alertas: ["2 atrasadas"], sugestoes: [] }), HOJE, "07:30");
    expect(c.prioridades).toHaveLength(1);
    expect(c.prioridades[0].tarefa).toBe("AUDIÊNCIA");
    const ruim = montarConteudo("plano_dia", plano, "desculpe, não consegui", HOJE, "07:30");
    expect(ruim.prioridades).toHaveLength(0);
    expect(ruim.resumo).toContain("atrasadas: 2");
    const txt = textoWhatsApp(c, CFG.link_intranet);
    expect(txt).toContain("Plano do dia");
    expect(txt).toContain("AUDIÊNCIA");
    expect(txt).toContain("https://x/tarefas");
  });
  it("fechamento e relatório da semana", () => {
    const f = pacoteColaborador("fechamento", sueli, BASE, HOJE, AGORA, []);
    expect(f.numeros).toMatchObject({ ficaram_de_hoje: 1, atrasadas: 2, concluidas_hoje: 0 });
    const s = pacoteColaborador("semanal", leonardo, BASE, HOJE, AGORA, []);
    expect(s.numeros).toMatchObject({ concluidas_semana: 1 });
    const e = pacoteEquipe("semanal", EQUIPE, BASE, HOJE, AGORA);
    expect(e.ranking![0].nome).toBe("Leonardo Alves");
    expect(e.numeros.pendentes).toBe(8);
    expect(pacoteColaborador("plano_dia", { id: "z", nome: "SEM TAREFA", advbox_user_id: 99 }, BASE, HOJE, AGORA, []).vazio).toBe(true);
  });
  it("chat: colaborador citado → só as tarefas dele; cita só o que estava nos dados", () => {
    const ctx = contextoChat("o que a Cleciana tem para quarta?", BASE, EQUIPE, HOJE, AGORA);
    expect(ctx.linhas).toBe(4);
    expect(ctx.texto).toContain("2026-12-09 = quarta (HOJE)");
    expect(ctx.texto).not.toContain("ALERTA DE TAREFA");
    const id = [...ctx.citaveis.keys()][0];
    expect(tarefasCitadas(`Ela tem #${id} e #999999 (inventada).`, ctx.citaveis, HOJE)).toHaveLength(1);
    const geral = contextoChat("o que falta para fechar a semana?", BASE, EQUIPE, HOJE, AGORA);
    expect(geral.texto).toContain("QUADRO DA EQUIPE");
    // colaborador comum: a IA só recebe as tarefas dele
    const soLeo = contextoChat("o que a Sueli tem?", tarefasDe(BASE, leonardo), [leonardo], HOJE, AGORA);
    expect(soLeo.texto).not.toContain("AUDIÊNCIA");
  });
});

describe("o que a API do ADVBox libera", () => {
  it("concluídas por período: o filtro vai na consulta, em todas as páginas", async () => {
    const urls: string[] = [];
    const fetcher = async (url: string) => { urls.push(url); return { data: urls.length === 1 ? [{ id: 1 }] : [] }; };
    const r = await paginateUntilEmpty("posts", "tk", { fetcher, pageSize: 1000, params: { completed_start: "2026-11-06", completed_end: "2026-12-11" } });
    expect(r.complete).toBe(true);
    expect(urls[0]).toBe("posts?limit=1000&offset=0&completed_start=2026-11-06&completed_end=2026-12-11");
    expect(urls[1]).toContain("offset=1&completed_start=");
  });
  it("responder = criar tarefa nova no mesmo processo, com os campos que a API exige", () => {
    const corpo = corpoDaResposta({
      tarefa: { task: "PETIÇÃO INICIAL", advbox_task_id: "880001", lawsuit_id: 7001 }, de: 2, para: 1, tipoId: "500", texto: " Cliente assinou ontem. ", hoje: HOJE,
    });
    expect(corpo).toEqual({
      from: "2", guests: [1], tasks_id: "500", lawsuits_id: "7001", start_date: HOJE,
      comments: 'Resposta à tarefa "PETIÇÃO INICIAL" (nº 880001): Cliente assinou ontem.',
    });
    expect(corpoDaResposta({ tarefa: { task: "X", lawsuit_id: 1 }, de: 2, para: 1, tipoId: "5", texto: "ok!", prazo: "2026-12-15", hoje: HOJE }).date_deadline).toBe("2026-12-15");
  });
  it("Nova Tarefa ADVBOX envia os nomes de campo da documentação", () => {
    expect(corpoNovaTarefa({ de: 2, responsaveis: [2, 5], task_type_id: "100", lawsuit_id: " 5000 ", date_start: "2026-12-14", time_start: "14:30", time_end: "16:00", deadline: "2026-12-18", location: "Sala 3", notes: "Levar documentos", urgent: true }))
      .toEqual({ from: "2", guests: [2, 5], tasks_id: "100", lawsuits_id: "5000", start_date: "2026-12-14", start_time: "14:30", date_deadline: "2026-12-18", local: "Sala 3", comments: "Levar documentos", urgent: true, important: false });
  });
});
