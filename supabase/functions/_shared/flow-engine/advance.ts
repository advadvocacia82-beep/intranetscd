// Decisão do caminho (apenas regras determinísticas nesta etapa) e avanço da execução.

import { logEvent, raiseException } from './events.ts';
import { carregarGrafo, normalizar, proximoStepKey, type Step, type VersionGraph } from './graph.ts';
import { criarTarefa, type CriarTarefaCtx } from './tasks.ts';

export interface AvancoResult {
  runsProcessadas: number;
  tarefasCriadas: number;
  tarefasSimuladas: number;
  runsConcluidas: number;
  aguardando: number;
  excecoes: number;
  naFila: number;
}

const MAX_SALTOS = 12;

/** Decide o outcome de uma tarefa concluída. Só regras — a IA entra na Etapa 4. */
function decidirOutcome(step: Step, textoConclusao: string | null): { key: string | null; proximo: string | null } | null {
  const outcomes = step.outcomes ?? [];

  // 1. caminho único
  if (outcomes.length === 0) return { key: null, proximo: proximoStepKey(step) };
  if (outcomes.length === 1) return { key: outcomes[0].outcome_key, proximo: outcomes[0].proximo_step_key };

  // 2. regra determinística: correspondência exata com rótulo ou sinônimo
  const texto = normalizar(textoConclusao);
  if (texto) {
    for (const o of outcomes) {
      const alvos = [o.rotulo, o.outcome_key, ...(o.sinonimos ?? [])].map(normalizar).filter(Boolean);
      if (alvos.some((a) => texto === a || texto.includes(a))) {
        return { key: o.outcome_key, proximo: o.proximo_step_key };
      }
    }
  }

  // 3. ambíguo → Etapa 4
  return null;
}

function avaliarCondicao(step: Step, ctx: Record<string, string>): boolean {
  const cfg = step.config ?? {};
  const atual = normalizar(ctx[cfg.campo ?? ''] ?? '');
  const esperado = normalizar(cfg.valor ?? '');
  switch (cfg.operador) {
    case 'igual':
      return atual === esperado;
    case 'diferente':
      return atual !== esperado;
    case 'contem':
      return atual.includes(esperado);
    case 'nao_contem':
      return !atual.includes(esperado);
    case 'preenchido':
      return atual.length > 0;
    case 'vazio':
      return atual.length === 0;
    default:
      return false;
  }
}

export async function avancarRuns(
  supabase: any,
  ctxBase: Omit<CriarTarefaCtx, 'lawsuitRaw'>,
  limiteCriacoes: number,
): Promise<AvancoResult> {
  const res: AvancoResult = {
    runsProcessadas: 0,
    tarefasCriadas: 0,
    tarefasSimuladas: 0,
    runsConcluidas: 0,
    aguardando: 0,
    excecoes: 0,
    naFila: 0,
  };

  const { data: runs } = await supabase
    .from('flow_runs')
    .select('*')
    .eq('status', 'ativo')
    .order('updated_at', { ascending: true })
    .limit(200);

  const grafos = new Map<string, VersionGraph>();
  const lawsuitCache = new Map<number, any>();

  for (const run of runs ?? []) {
    res.runsProcessadas++;

    let grafo = grafos.get(run.version_id);
    if (!grafo) {
      const g = await carregarGrafo(supabase, run.version_id);
      if (!g) {
        res.excecoes++;
        await raiseException(supabase, {
          runId: run.id,
          tipo: 'CONFIG_INVALIDA',
          severidade: 'alta',
          mensagem: 'Versão do fluxo sem etapas publicadas',
          payload: { version_id: run.version_id },
        });
        continue;
      }
      grafos.set(run.version_id, g);
      grafo = g;
    }

    let lawsuitRaw = lawsuitCache.get(Number(run.advbox_lawsuit_id));
    if (lawsuitRaw === undefined) {
      const { data } = await supabase
        .from('advbox_lawsuits')
        .select('raw')
        .eq('advbox_id', run.advbox_lawsuit_id)
        .maybeSingle();
      lawsuitRaw = data?.raw ?? {};
      lawsuitCache.set(Number(run.advbox_lawsuit_id), lawsuitRaw);
    }
    const ctx: CriarTarefaCtx = { ...ctxBase, lawsuitRaw };
    const contextoVars = {
      'processo.area': lawsuitRaw?.group ?? '',
      'processo.tipo': lawsuitRaw?.type ?? '',
      'processo.fase': lawsuitRaw?.stage ?? '',
      'cliente.nome': run.cliente_nome ?? '',
      'processo.numero': run.processo_numero ?? '',
    } as Record<string, string>;

    let stepKey: string | null = run.current_step_key ?? grafo.step_inicial;
    let saltos = 0;
    let statusFinal: 'ativo' | 'concluido' = 'ativo';
    let pare = false;

    while (stepKey && saltos < MAX_SALTOS && !pare) {
      saltos++;
      const step = grafo.steps.get(stepKey);
      if (!step) {
        res.excecoes++;
        await raiseException(supabase, {
          runId: run.id,
          tipo: 'DESTINO_INEXISTENTE',
          severidade: 'alta',
          mensagem: `Etapa "${stepKey}" não existe na versão publicada`,
          payload: { step_key: stepKey, version_id: run.version_id },
        });
        pare = true;
        break;
      }

      if (run.current_step_key !== stepKey) {
        await supabase.from('flow_runs').update({ current_step_key: stepKey }).eq('id', run.id);
        run.current_step_key = stepKey;
        await logEvent(supabase, run.id, 'etapa_entrada', { step_key: stepKey, tipo: step.tipo });
      }

      if (step.tipo === 'encerrar') {
        statusFinal = 'concluido';
        pare = true;
        break;
      }

      if (step.tipo === 'gatilho') {
        stepKey = proximoStepKey(step);
        continue;
      }

      if (step.tipo === 'condicao') {
        const ok = avaliarCondicao(step, contextoVars);
        const destino = ok ? step.config?.caminho_verdadeiro : step.config?.caminho_falso;
        await logEvent(supabase, run.id, 'condicao_avaliada', { step_key: step.step_key, resultado: ok, destino });
        if (!destino) {
          res.excecoes++;
          await raiseException(supabase, {
            runId: run.id,
            tipo: 'DESTINO_INEXISTENTE',
            severidade: 'media',
            mensagem: `Condição "${step.step_key}" sem destino para o resultado ${ok ? 'verdadeiro' : 'falso'}`,
            payload: { step_key: step.step_key },
          });
          pare = true;
          break;
        }
        stepKey = destino;
        continue;
      }

      // criar_tarefa / aguardar_conclusao / ramificacao dependem da tarefa da etapa
      const { data: tarefa } = await supabase
        .from('flow_run_tasks')
        .select('*')
        .eq('run_id', run.id)
        .eq('step_key', step.step_key)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (step.tipo === 'criar_tarefa' && !tarefa) {
        if (res.tarefasCriadas + res.tarefasSimuladas >= limiteCriacoes) {
          res.naFila++;
          pare = true;
          break;
        }
        const r = await criarTarefa(ctx, run, step);
        if (r === 'criada') res.tarefasCriadas++;
        else if (r === 'simulada') res.tarefasSimuladas++;
        else if (r === 'fila') res.naFila++;
        else if (r === 'erro') res.excecoes++;
        if (r === 'erro') statusFinal = 'ativo';
        pare = true; // aguarda a conclusão no próximo tick
        break;
      }

      if (!tarefa) {
        // aguardar_conclusao / ramificacao sem tarefa criada → segue pelo caminho único
        const proximo = proximoStepKey(step);
        if (!proximo) {
          res.aguardando++;
          pare = true;
          break;
        }
        stepKey = proximo;
        continue;
      }

      // Em SIMULAÇÃO nada é enviado ao ADVBOX, então a conclusão também é simulada:
      // o motor marca a tarefa como concluída (simulado=true) para que o percurso do fluxo
      // seja exercitado ponta a ponta e todos os eventos fiquem registrados na linha do tempo.
      if (tarefa.status === 'simulada' && !tarefa.concluido_em) {
        const agora = new Date().toISOString();
        await supabase
          .from('flow_run_tasks')
          .update({ concluido_em: agora, texto_conclusao_bruto: tarefa.texto_conclusao_bruto ?? '[SIMULACAO] conclusão simulada' })
          .eq('id', tarefa.id);
        tarefa.concluido_em = agora;
        tarefa.texto_conclusao_bruto = tarefa.texto_conclusao_bruto ?? '[SIMULACAO] conclusão simulada';
        await logEvent(supabase, run.id, 'tarefa_concluida_simulada', { step_key: step.step_key });
      }


      if (!tarefa.concluido_em) {
        res.aguardando++;
        if (tarefa.prazo_final && tarefa.prazo_final < new Date().toISOString().slice(0, 10)) {
          const { data: jaTem } = await supabase
            .from('flow_exceptions')
            .select('id')
            .eq('run_task_id', tarefa.id)
            .eq('tipo', 'PRAZO_ESTOURADO')
            .maybeSingle();
          if (!jaTem) {
            res.excecoes++;
            await raiseException(supabase, {
              runId: run.id,
              runTaskId: tarefa.id,
              tipo: 'PRAZO_ESTOURADO',
              severidade: 'alta',
              mensagem: `Prazo final ${tarefa.prazo_final} da etapa ${step.step_key} estourou`,
              payload: { step_key: step.step_key, prazo_final: tarefa.prazo_final },
              pausarRun: false,
            });
          }
        }
        pare = true;
        break;
      }

      // tarefa concluída → decidir caminho
      const decisao = decidirOutcome(step, tarefa.texto_conclusao_bruto);
      if (!decisao) {
        const { data: jaTem } = await supabase
          .from('flow_exceptions')
          .select('id')
          .eq('run_task_id', tarefa.id)
          .eq('tipo', 'AGUARDANDO_CLASSIFICACAO')
          .eq('status', 'aberta')
          .maybeSingle();
        if (!jaTem) {
          res.excecoes++;
          await raiseException(supabase, {
            runId: run.id,
            runTaskId: tarefa.id,
            tipo: 'AGUARDANDO_CLASSIFICACAO',
            severidade: 'media',
            mensagem: `Desfecho da etapa ${step.step_key} não resolvido por regra — aguarda classificação (Etapa 4)`,
            payload: {
              step_key: step.step_key,
              texto_conclusao: (tarefa.texto_conclusao_bruto ?? '').slice(0, 500),
              outcomes: step.outcomes.map((o) => o.outcome_key),
            },
          });
        }
        pare = true;
        break;
      }

      if (decisao.key && tarefa.outcome_key !== decisao.key) {
        await supabase
          .from('flow_run_tasks')
          .update({ outcome_key: decisao.key, outcome_confianca: 1, outcome_origem: 'regra' })
          .eq('id', tarefa.id);
      }

      // o destino tem que existir no grafo — nunca inventar
      if (decisao.proximo && !grafo.steps.has(decisao.proximo)) {
        res.excecoes++;
        await raiseException(supabase, {
          runId: run.id,
          runTaskId: tarefa.id,
          tipo: 'DESTINO_INEXISTENTE',
          severidade: 'alta',
          mensagem: `Destino "${decisao.proximo}" do resultado "${decisao.key}" não existe na versão publicada`,
          payload: { step_key: step.step_key, destino: decisao.proximo },
        });
        pare = true;
        break;
      }

      await logEvent(supabase, run.id, 'caminho_decidido', {
        step_key: step.step_key,
        outcome_key: decisao.key,
        destino: decisao.proximo,
        origem: 'regra',
      });

      if (!decisao.proximo) {
        statusFinal = 'concluido';
        pare = true;
        break;
      }
      stepKey = decisao.proximo;
    }

    if (statusFinal === 'concluido') {
      res.runsConcluidas++;
      await supabase
        .from('flow_runs')
        .update({ status: 'concluido', concluido_em: new Date().toISOString() })
        .eq('id', run.id);
      await logEvent(supabase, run.id, 'run_concluida', { step_key: run.current_step_key });
    }
  }

  return res;
}
