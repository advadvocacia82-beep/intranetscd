// flow-classify-outcome — classifica o texto de conclusão de uma tarefa em UM dos resultados
// cadastrados na etapa do fluxo. Usada pelo motor (via módulo compartilhado) e exposta aqui para
// teste manual/diagnóstico pela administradora.
//
// PRIVACIDADE: o texto é sanitizado antes de sair da Intranet (CPF/CNPJ/RG/CEP/telefone/e-mail/
// conta bancária/nº de processo → "[dado removido]") e nenhum anexo é enviado.
// Ver docs/automacao-fluxos-advbox/07-classificacao-por-ia.md.

import { createClient } from 'jsr:@supabase/supabase-js@2';
import { corsHeaders } from '../_shared/advbox.ts';
import { classificarDesfecho } from '../_shared/flow-engine/classify.ts';
import {
  decidirComLimiar,
  decidirPorRegra,
  LIMIAR_PADRAO,
  montarSystemPrompt,
  montarUserPrompt,
  type OutcomePermitido,
} from '../_shared/flow-engine/classify-core.ts';

interface Body {
  /** Modo 1: classificar a tarefa real de uma run. */
  run_task_id?: string;
  /** Modo 2: teste direto — texto + resultados. */
  texto?: string;
  step_key?: string;
  outcomes?: OutcomePermitido[];
  limiar?: number;
  modelo?: string;
  /** Só monta e devolve o prompt (revisão de privacidade), sem chamar o modelo. */
  apenas_prompt?: boolean;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  try {
    const body = (await req.json().catch(() => ({}))) as Body;

    let texto = body.texto ?? '';
    let stepKey = body.step_key ?? 'teste';
    let outcomes = body.outcomes ?? [];
    let runId: string | null = null;
    let runTaskId: string | null = body.run_task_id ?? null;
    let stepId: string | null = null;
    let limiar = body.limiar ?? null;

    if (body.run_task_id) {
      const { data: tarefa } = await supabase
        .from('flow_run_tasks')
        .select('id, run_id, step_key, texto_conclusao_bruto')
        .eq('id', body.run_task_id)
        .maybeSingle();
      if (!tarefa) return json({ ok: false, error: 'tarefa não encontrada' }, 404);

      const { data: run } = await supabase
        .from('flow_runs')
        .select('id, version_id')
        .eq('id', tarefa.run_id)
        .maybeSingle();

      const { data: step } = await supabase
        .from('flow_steps')
        .select('id, step_key, config')
        .eq('version_id', run?.version_id)
        .eq('step_key', tarefa.step_key)
        .maybeSingle();
      if (!step) return json({ ok: false, error: 'etapa não encontrada na versão publicada' }, 404);

      const { data: outs } = await supabase
        .from('flow_step_outcomes')
        .select('outcome_key, rotulo, sinonimos, exemplos, proximo_step_key')
        .eq('step_id', step.id)
        .order('ordem');

      texto = body.texto ?? tarefa.texto_conclusao_bruto ?? '';
      stepKey = tarefa.step_key;
      outcomes = (outs ?? []) as OutcomePermitido[];
      runId = tarefa.run_id;
      runTaskId = tarefa.id;
      stepId = step.id;
      limiar = limiar ?? step.config?.limiar_confianca ?? null;
    }

    if (!outcomes.length) return json({ ok: false, error: 'nenhum resultado permitido informado' }, 400);

    if (limiar == null) {
      const { data: cfg } = await supabase.from('flow_engine_config').select('limiar_confianca').eq('id', 'default').maybeSingle();
      limiar = Number(cfg?.limiar_confianca ?? LIMIAR_PADRAO);
    }

    if (body.apenas_prompt) {
      return json({
        ok: true,
        system: montarSystemPrompt(outcomes),
        user: montarUserPrompt(texto, {}),
        aviso: 'Este é exatamente o conteúdo enviado ao modelo, já sanitizado.',
      });
    }

    // Pipeline: regra primeiro (0 custo)
    const regra = decidirPorRegra(outcomes, texto);
    if (regra && regra.motivo !== 'sem_resultados') {
      return json({
        ok: true,
        origem: 'regra',
        motivo: regra.motivo,
        outcome_key: regra.outcome_key,
        confianca: 1,
        acao: 'seguir',
      });
    }

    if (!String(texto).trim()) {
      return json({ ok: true, origem: 'regra', acao: 'CONCLUSAO_SEM_TEXTO', outcome_key: null, confianca: 0 });
    }

    const r = await classificarDesfecho({
      supabase,
      runId,
      runTaskId,
      stepId,
      stepKey,
      texto,
      outcomes,
      modelo: body.modelo ?? null,
    });

    if (r.status !== 'ok' || !r.saida) {
      return json({ ok: false, origem: 'ia', acao: 'IA_INDISPONIVEL', erro: r.erro ?? 'IA indisponível' }, 503);
    }

    const final = decidirComLimiar(r.saida, outcomes, Number(limiar));
    return json({
      ok: true,
      origem: 'ia',
      modelo: r.modelo,
      cache: r.cacheHit,
      latencia_ms: r.latenciaMs,
      limiar: Number(limiar),
      outcome_key: r.saida.outcome_key,
      confianca: r.saida.confianca,
      justificativa: r.saida.justificativa,
      acao: final.acao,
      proximo_step_key: final.proximo_step_key,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error('[flow-classify-outcome]', msg);
    return json({ ok: false, error: msg }, 500);
  }
});
