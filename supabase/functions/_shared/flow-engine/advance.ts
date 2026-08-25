// Decisão do caminho (regra → IA → exceção) e avanço da execução.
//
// Pipeline de decisão (do mais barato/confiável para o mais caro), Etapa 4:
//   1. saída única        → segue, sem IA
//   2. regra determinística (rótulo, sinônimo, palavra-chave) → segue, sem IA
//   3. classificação por IA (flow-classify) entre os resultados CADASTRADOS
//   4. exceção (CONCLUSAO_SEM_TEXTO / BAIXA_CONFIANCA / NAO_CLASSIFICADO / IA_INDISPONIVEL)

import { logEvent, raiseException } from './events.ts';
import { carregarGrafo, normalizar, proximoStepKey, type Step, type VersionGraph } from './graph.ts';
import { criarTarefa, type CriarTarefaCtx } from './tasks.ts';
import { classificarDesfecho } from './classify.ts';
import { decidirComLimiar, decidirPorRegra, LIMIAR_PADRAO, type OutcomePermitido } from './classify-core.ts';

export interface AvancoResult {
  runsProcessadas: number;
  tarefasCriadas: number;
  tarefasSimuladas: number;
  runsConcluidas: number;
  aguardando: number;
  excecoes: number;
  naFila: number;
  classificacoesIa: number;
  classificacoesCache: number;
}

const MAX_SALTOS = 12;

/** Marcador de conclusão simulada — não é texto de colaborador, não vai para a IA. */
const TEXTO_SIMULADO = '[SIMULACAO]';

function outcomesDoStep(step: Step): OutcomePermitido[] {
  return (step.outcomes ?? []).map((o) => ({
    outcome_key: o.outcome_key,
    rotulo: o.rotulo,
    sinonimos: o.sinonimos ?? [],
    exemplos: (o as any).exemplos ?? [],
    descricao: (o as any).descricao ?? null,
    proximo_step_key: o.proximo_step_key,
  }));
}

/** Pipeline 1 + 2: só regras determinísticas. `null` = precisa de IA. */
function decidirOutcome(step: Step, textoConclusao: string | null): { key: string | null; proximo: string | null } | null {
  const outcomes = outcomesDoStep(step);
  if (!outcomes.length) return { key: null, proximo: proximoStepKey(step) };
  const r = decidirPorRegra(outcomes, textoConclusao);
  if (!r) return null;
  return { key: r.outcome_key, proximo: r.proximo_step_key ?? proximoStepKey(step) };
}

function destinoDoOutcome(step: Step, key: string | null): string | null {
  if (!key) return proximoStepKey(step);
  const alvo = (step.outcomes ?? []).find((o) => o.outcome_key === key);
  return alvo?.proximo_step_key ?? proximoStepKey(step);
}


/** Evita duplicar exceção aberta do mesmo tipo para a mesma tarefa. */
async function abrirSeInedita(supabase: any, runTaskId: string | null, tipo: string, runId?: string): Promise<boolean> {
  let q = supabase.from('flow_exceptions').select('id').eq('tipo', tipo).eq('status', 'aberta');
  q = runTaskId ? q.eq('run_task_id', runTaskId) : q.eq('run_id', runId).is('run_task_id', null);
  const { data } = await q.maybeSingle();
  return !data;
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
  opcoesIa: { limiteClassificacoes?: number; limiarGlobal?: number; modelo?: string | null; timeoutMs?: number } = {},
): Promise<AvancoResult> {
  const res: AvancoResult = {
    runsProcessadas: 0,
    tarefasCriadas: 0,
    tarefasSimuladas: 0,
    runsConcluidas: 0,
    aguardando: 0,
    excecoes: 0,
    naFila: 0,
    classificacoesIa: 0,
    classificacoesCache: 0,
  };
  const limiteIa = opcoesIa.limiteClassificacoes ?? 20;
  const limiarGlobal = opcoesIa.limiarGlobal ?? LIMIAR_PADRAO;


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
        // Proteção contra laço infinito: etapas que fazem o fluxo voltar atrás têm
        // `limite_ciclos`. Ao estourar, abre pendência em vez de criar tarefa para sempre.
        const limiteCiclos = Number(step.config?.limite_ciclos ?? 0);
        if (limiteCiclos > 0) {
          const { count } = await supabase
            .from('flow_run_tasks')
            .select('id', { count: 'exact', head: true })
            .eq('run_id', run.id)
            .eq('step_key', step.step_key);
          if ((count ?? 0) >= limiteCiclos) {
            if (await abrirSeInedita(supabase, null, 'LIMITE_DE_CICLOS_ATINGIDO', run.id)) {
              res.excecoes++;
              await raiseException(supabase, {
                runId: run.id,
                tipo: 'LIMITE_DE_CICLOS_ATINGIDO',
                severidade: 'media',
                mensagem: `A etapa "${step.step_key}" já se repetiu ${count} vez(es), o limite do fluxo. Decida como seguir.`,
                payload: { step_key: step.step_key, limite_ciclos: limiteCiclos, repeticoes: count ?? 0 },
                pausarRun: true,
              });
            }
            pare = true;
            break;
          }
        }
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
      const outcomesStep = outcomesDoStep(step);
      const limiarEtapa = Number(step.config?.limiar_confianca ?? limiarGlobal) || limiarGlobal;
      const caminhoPadrao: string | null = step.config?.caminho_padrao ?? null;

      // 0. decisão MANUAL (resolução de exceção) tem precedência sobre tudo
      let decisao: { key: string | null; proximo: string | null } | null =
        tarefa.outcome_origem === 'manual' && tarefa.outcome_key
          ? { key: tarefa.outcome_key, proximo: destinoDoOutcome(step, tarefa.outcome_key) }
          : null;

      // 1 e 2. saída única + regra determinística
      if (!decisao) decisao = decidirOutcome(step, tarefa.texto_conclusao_bruto);

      // 3. classificação por IA
      if (!decisao) {
        const textoBruto = String(tarefa.texto_conclusao_bruto ?? '').trim();
        const semTexto = !textoBruto || textoBruto.startsWith(TEXTO_SIMULADO);

        if (semTexto) {
          // sem texto NÃO chama a IA
          if (await abrirSeInedita(supabase, tarefa.id, 'CONCLUSAO_SEM_TEXTO')) {
            res.excecoes++;
            await raiseException(supabase, {
              runId: run.id,
              runTaskId: tarefa.id,
              tipo: 'CONCLUSAO_SEM_TEXTO',
              severidade: 'media',
              mensagem: `Tarefa da etapa ${step.step_key} foi concluída sem nenhum texto — escolha o resultado correto`,
              payload: { step_key: step.step_key, outcomes: outcomesStep.map((o) => o.outcome_key) },
            });
          }
          pare = true;
          break;
        }

        if (res.classificacoesIa >= limiteIa) {
          res.naFila++;
          pare = true;
          break;
        }

        const r = await classificarDesfecho({
          supabase,
          runId: run.id,
          runTaskId: tarefa.id,
          stepId: step.id,
          stepKey: step.step_key,
          texto: textoBruto,
          outcomes: outcomesStep,
          contexto: {
            tarefaTitulo: step.config?.advbox_task_nome ?? step.config?.titulo ?? step.step_key,
            tarefaDescricao: step.config?.descricao ?? null,
            processoArea: contextoVars['processo.area'] ?? null,
            processoGrupoAcao: lawsuitRaw?.group ?? null,
          },
          modelo: opcoesIa.modelo ?? null,
          timeoutMs: opcoesIa.timeoutMs,
        });

        if (r.cacheHit) res.classificacoesCache++;
        else res.classificacoesIa++;

        if (r.status === 'indisponivel' || !r.saida) {
          if (await abrirSeInedita(supabase, tarefa.id, 'IA_INDISPONIVEL')) {
            res.excecoes++;
            await raiseException(supabase, {
              runId: run.id,
              runTaskId: tarefa.id,
              tipo: 'IA_INDISPONIVEL',
              severidade: 'alta',
              mensagem: `Não foi possível classificar o desfecho da etapa ${step.step_key}: ${r.erro ?? 'IA indisponível'}`,
              payload: { step_key: step.step_key, erro: (r.erro ?? '').slice(0, 300), modelo: r.modelo },
            });
          }
          pare = true;
          break;
        }

        const final = decidirComLimiar(r.saida, outcomesStep, limiarEtapa, caminhoPadrao);
        await logEvent(supabase, run.id, 'classificacao_ia', {
          step_key: step.step_key,
          outcome_key: r.saida.outcome_key,
          confianca: r.saida.confianca,
          limiar: limiarEtapa,
          acao: final.acao,
          modelo: r.modelo,
          cache: r.cacheHit,
        });

        if (final.acao === 'BAIXA_CONFIANCA' || final.acao === 'NAO_CLASSIFICADO') {
          await supabase
            .from('flow_run_tasks')
            .update({
              outcome_confianca: r.saida.confianca,
              outcome_origem: 'ia',
              outcome_justificativa: r.saida.justificativa,
              outcome_modelo: r.modelo,
            })
            .eq('id', tarefa.id);

          if (await abrirSeInedita(supabase, tarefa.id, final.acao)) {
            res.excecoes++;
            await raiseException(supabase, {
              runId: run.id,
              runTaskId: tarefa.id,
              tipo: final.acao,
              severidade: 'media',
              mensagem:
                final.acao === 'BAIXA_CONFIANCA'
                  ? `A IA sugeriu "${r.saida.outcome_key}" com ${Math.round(r.saida.confianca * 100)}% de certeza (limiar ${Math.round(limiarEtapa * 100)}%) — confirme o resultado`
                  : `A IA não conseguiu classificar o desfecho da etapa ${step.step_key} — escolha o resultado correto`,
              payload: {
                step_key: step.step_key,
                texto_conclusao: textoBruto.slice(0, 1000),
                sugestoes:
                  final.acao === 'BAIXA_CONFIANCA'
                    ? [{ outcome_key: r.saida.outcome_key, confianca: r.saida.confianca, justificativa: r.saida.justificativa }]
                    : [],
                ia: { outcome_key: r.saida.outcome_key, confianca: r.saida.confianca, justificativa: r.saida.justificativa, modelo: r.modelo },
                limiar: limiarEtapa,
                outcomes: outcomesStep.map((o) => ({ outcome_key: o.outcome_key, rotulo: o.rotulo })),
              },
            });
          }
          pare = true;
          break;
        }

        decisao = { key: final.outcome_key, proximo: final.proximo_step_key };
        await supabase
          .from('flow_run_tasks')
          .update({
            outcome_key: final.outcome_key,
            outcome_confianca: r.saida.confianca,
            outcome_origem: 'ia',
            outcome_justificativa: r.saida.justificativa,
            outcome_modelo: r.modelo,
            outcome_decidido_em: new Date().toISOString(),
          })
          .eq('id', tarefa.id);
      } else if (decisao.key && tarefa.outcome_key !== decisao.key) {
        await supabase
          .from('flow_run_tasks')
          .update({
            outcome_key: decisao.key,
            outcome_confianca: 1,
            outcome_origem: 'regra',
            outcome_decidido_em: new Date().toISOString(),
          })
          .eq('id', tarefa.id);
      }


      if (!decisao) {
        res.aguardando++;
        pare = true;
        break;
      }

      // o destino tem que existir no grafo — nunca inventar
      if (decisao.proximo && !grafo.steps.has(decisao.proximo)) {
        res.excecoes++;
        await raiseException(supabase, {
          runId: run.id,
          runTaskId: tarefa.id,
          tipo: 'FLUXO_QUEBRADO',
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
