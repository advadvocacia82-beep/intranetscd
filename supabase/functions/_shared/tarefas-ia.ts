// Análise de tarefas por IA (OpenAI, com Claude de reserva — mesma camada do docai).
// Guardada em `analises_ia`: no máximo uma análise por colaborador (ou da equipe) por dia.
import { chat } from "./docai/ai.ts";
import {
  type ColaboradorPainel, type TarefaPainel, calcularKpis, diaDoPrazo, diasDeAtraso, diaConclusao,
  estaConcluida, paradas, periodoDe, pertenceA, porColaborador, somarDias, ultimaMovimentacao,
} from "./tarefas-painel-core.ts";

export interface AnaliseColaborador {
  resumo: string;
  prioridades: Array<{ tarefa: string; motivo: string }>;
  alertas: string[];
}

export interface AnaliseEquipe {
  resumo: string;
  sobrecarregados: string[];
  mais_atrasos: string[];
  paradas: string[];
  sugestoes: string[];
}

const MODELO = "openai (docai/ai)";

function resumoTarefa(t: TarefaPainel, hoje: string) {
  return {
    tarefa: String(t.task ?? "").slice(0, 80),
    cliente: String(t.customers_display ?? "").split(",")[0].slice(0, 60),
    processo: t.process_number || null,
    prazo: diaDoPrazo(t.date_deadline),
    dias_atraso: diasDeAtraso(t, hoje) || undefined,
    dias_sem_movimentacao: (() => {
      const u = ultimaMovimentacao(t);
      return u ? Math.max(0, Math.round((Date.parse(`${hoje}T12:00:00Z`) - Date.parse(`${u}T12:00:00Z`)) / 86_400_000)) : undefined;
    })(),
  };
}

function lerJson<T>(texto: string): T {
  const m = texto.match(/\{[\s\S]*\}/);
  if (!m) throw new Error("A IA não devolveu uma análise válida.");
  return JSON.parse(m[0]) as T;
}

const lista = (v: unknown, max = 5) =>
  (Array.isArray(v) ? v : []).map((x) => String(x ?? "").trim()).filter(Boolean).slice(0, max);

export async function gerarAnaliseColaborador(
  c: ColaboradorPainel, tarefas: TarefaPainel[], hoje: string,
): Promise<AnaliseColaborador> {
  const minhas = tarefas.filter((t) => pertenceA(t, c));
  const pendentes = minhas.filter((t) => !estaConcluida(t));
  const lim = somarDias(hoje, 14);
  // Recorte enxuto: atrasadas, próximas 2 semanas e as mais paradas (economiza créditos).
  const relevantes = pendentes
    .filter((t) => { const p = diaDoPrazo(t.date_deadline); return !p || p <= lim; })
    .sort((a, b) => (diaDoPrazo(a.date_deadline) ?? "9999").localeCompare(diaDoPrazo(b.date_deadline) ?? "9999"))
    .slice(0, 40)
    .map((t) => resumoTarefa(t, hoje));
  const concluidas7 = minhas.filter((t) => { const d = diaConclusao(t); return d && d >= somarDias(hoje, -7); }).length;
  const k = calcularKpis(minhas, hoje, periodoDe("semana", hoje));
  const dados = {
    hoje, colaborador: c.nome, pendentes: k.pendentes, atrasadas: k.atrasadas, vencem_hoje: k.venceHoje,
    proximos_7_dias: k.proximos7, sem_prazo: k.semPrazo, concluidas_ultimos_7_dias: concluidas7,
    paradas_mais_15_dias: paradas(minhas, hoje, 15).length, tarefas: relevantes,
  };
  if (!pendentes.length) {
    return { resumo: "Nenhuma tarefa pendente. Bom trabalho!", prioridades: [], alertas: [] };
  }
  const texto = await chat({
    messages: [
      {
        role: "system",
        content:
          "Você é um assistente de gestão de um escritório de advocacia. Analise as tarefas de UM colaborador e responda " +
          "SOMENTE com JSON no formato {\"resumo\": string, \"prioridades\": [{\"tarefa\": string, \"motivo\": string}], \"alertas\": [string]}. " +
          "resumo: até 3 linhas curtas, linguagem simples, tom profissional e cordial. prioridades: exatamente as 3 tarefas mais " +
          "urgentes (ou menos, se houver menos) citando cliente quando houver; motivo curto (prazo, atraso ou tempo parado). " +
          "alertas: riscos concretos (ex.: várias tarefas vencendo no mesmo dia, atrasos longos). Use só os dados fornecidos, não invente.",
      },
      { role: "user", content: JSON.stringify(dados) },
    ],
    temperature: 0.2,
  });
  const j = lerJson<any>(texto);
  return {
    resumo: String(j?.resumo ?? "").trim().split("\n").slice(0, 3).join("\n"),
    prioridades: (Array.isArray(j?.prioridades) ? j.prioridades : []).slice(0, 3).map((p: any) => ({
      tarefa: String(p?.tarefa ?? "").slice(0, 200), motivo: String(p?.motivo ?? "").slice(0, 300),
    })).filter((p: any) => p.tarefa),
    alertas: lista(j?.alertas),
  };
}

export async function gerarAnaliseEquipe(
  colaboradores: ColaboradorPainel[], tarefas: TarefaPainel[], hoje: string,
): Promise<AnaliseEquipe> {
  const linhas = porColaborador(tarefas, colaboradores, hoje, periodoDe("semana", hoje))
    .filter((l) => l.pendentes + l.concluidasPeriodo > 0)
    .map((l) => ({
      nome: l.colaborador.nome, pendentes: l.pendentes, atrasadas: l.atrasadas, vencem_hoje: l.venceHoje,
      proxima_semana: l.proximaSemana, concluidas_semana: l.concluidasPeriodo, em_dia_pct: l.emDia,
      paradas_15_dias: paradas(tarefas.filter((t) => pertenceA(t, l.colaborador)), hoje, 15).length,
    }));
  const texto = await chat({
    messages: [
      {
        role: "system",
        content:
          "Você é um assistente de gestão de um escritório de advocacia. Analise a carga da EQUIPE e responda SOMENTE com JSON " +
          "{\"resumo\": string, \"sobrecarregados\": [string], \"mais_atrasos\": [string], \"paradas\": [string], \"sugestoes\": [string]}. " +
          "resumo em até 3 linhas. Cite nomes e números. sugestoes: redistribuições práticas (de quem para quem e por quê). " +
          "Use só os dados fornecidos, não invente.",
      },
      { role: "user", content: JSON.stringify({ hoje, equipe: linhas }) },
    ],
    temperature: 0.2,
  });
  const j = lerJson<any>(texto);
  return {
    resumo: String(j?.resumo ?? "").trim().split("\n").slice(0, 3).join("\n"),
    sobrecarregados: lista(j?.sobrecarregados),
    mais_atrasos: lista(j?.mais_atrasos),
    paradas: lista(j?.paradas),
    sugestoes: lista(j?.sugestoes),
  };
}

/** Lê a análise do dia ou gera e guarda (uma por dia). `forcar` substitui a do dia. */
export async function obterAnalise(
  sb: any,
  alvo: { escopo: "colaborador"; colaborador: ColaboradorPainel } | { escopo: "equipe"; colaboradores: ColaboradorPainel[] },
  tarefas: TarefaPainel[],
  hoje: string,
  opts: { forcar?: boolean; userId?: string | null } = {},
): Promise<{ conteudo: AnaliseColaborador | AnaliseEquipe; data: string; nova: boolean }> {
  const colabId = alvo.escopo === "colaborador" ? alvo.colaborador.id : null;
  const consultar = () => {
    const q = sb.from("analises_ia").select("id, conteudo, data").eq("escopo", alvo.escopo).eq("data", hoje);
    return (colabId ? q.eq("colaborador_id", colabId) : q.is("colaborador_id", null)).maybeSingle();
  };
  const { data: existente } = await consultar();
  if (existente && !opts.forcar) return { conteudo: existente.conteudo, data: hoje, nova: false };

  const conteudo = alvo.escopo === "colaborador"
    ? await gerarAnaliseColaborador(alvo.colaborador, tarefas, hoje)
    : await gerarAnaliseEquipe(alvo.colaboradores, tarefas, hoje);

  if (existente) {
    await sb.from("analises_ia").update({ conteudo, criado_em: new Date().toISOString(), criado_por: opts.userId ?? null })
      .eq("id", existente.id);
  } else {
    const { error } = await sb.from("analises_ia").insert({
      escopo: alvo.escopo, colaborador_id: colabId, data: hoje, conteudo, modelo: MODELO, criado_por: opts.userId ?? null,
    });
    // Corrida: outra chamada gravou primeiro — usa a dela.
    if (error) {
      const { data: outra } = await consultar();
      if (outra) return { conteudo: outra.conteudo, data: hoje, nova: false };
    }
  }
  return { conteudo, data: hoje, nova: true };
}
