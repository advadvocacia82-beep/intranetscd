// flow-resolve-exception — resolução das exceções da automação em um clique.
//
// Toda resolução: grava em `flow_run_events` (autor, ação, justificativa), fecha a exceção e
// devolve a run para `ativo` para o motor continuar sozinho no próximo tick.
//
// Ações: escolher_resultado | repetir | trocar_responsavel | pular_etapa | encerrar | ignorar

import { createClient } from 'jsr:@supabase/supabase-js@2';
import { corsHeaders } from '../_shared/advbox.ts';

type Acao = 'escolher_resultado' | 'repetir' | 'trocar_responsavel' | 'pular_etapa' | 'encerrar' | 'ignorar';

interface Body {
  exception_id: string;
  acao: Acao;
  outcome_key?: string;
  advbox_user_id?: number;
  destino_step_key?: string;
  justificativa?: string;
}

const EXIGE_JUSTIFICATIVA: Acao[] = ['pular_etapa', 'encerrar'];

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  try {
    // ── autenticação e autorização (verify_jwt = false → validação em código)
    const authHeader = req.headers.get('Authorization') ?? '';
    const token = authHeader.replace(/^Bearer\s+/i, '');
    if (!token) return json({ ok: false, error: 'não autenticado' }, 401);

    const { data: userData } = await admin.auth.getUser(token);
    const user = userData?.user;
    if (!user) return json({ ok: false, error: 'sessão inválida' }, 401);

    const { data: papel } = await admin
      .from('user_roles')
      .select('role')
      .eq('user_id', user.id)
      .eq('role', 'admin')
      .maybeSingle();
    if (!papel) return json({ ok: false, error: 'apenas administradores podem resolver exceções' }, 403);

    const body = (await req.json().catch(() => ({}))) as Body;
    if (!body.exception_id || !body.acao) return json({ ok: false, error: 'exception_id e acao são obrigatórios' }, 400);
    const justificativa = (body.justificativa ?? '').trim();
    if (EXIGE_JUSTIFICATIVA.includes(body.acao) && justificativa.length < 5) {
      return json({ ok: false, error: 'justificativa obrigatória para esta ação' }, 400);
    }

    const { data: exc } = await admin.from('flow_exceptions').select('*').eq('id', body.exception_id).maybeSingle();
    if (!exc) return json({ ok: false, error: 'exceção não encontrada' }, 404);
    if (exc.status !== 'aberta') return json({ ok: false, error: 'esta exceção já foi tratada' }, 409);

    const { data: run } = exc.run_id
      ? await admin.from('flow_runs').select('*').eq('id', exc.run_id).maybeSingle()
      : { data: null };
    const { data: tarefa } = exc.run_task_id
      ? await admin.from('flow_run_tasks').select('*').eq('id', exc.run_task_id).maybeSingle()
      : { data: null };

    const stepKey: string | null = tarefa?.step_key ?? exc.payload?.step_key ?? run?.current_step_key ?? null;
    let step: any = null;
    if (run?.version_id && stepKey) {
      const { data } = await admin
        .from('flow_steps')
        .select('*')
        .eq('version_id', run.version_id)
        .eq('step_key', stepKey)
        .maybeSingle();
      step = data;
    }

    let detalhe: Record<string, unknown> = {};
    let novoStatusRun: string | null = 'ativo';

    switch (body.acao) {
      // ── Escolher o resultado correto: retoma a execução automática dali em diante
      case 'escolher_resultado': {
        if (!body.outcome_key) return json({ ok: false, error: 'outcome_key obrigatório' }, 400);
        if (!tarefa || !step) return json({ ok: false, error: 'tarefa/etapa da exceção não localizada' }, 400);

        const { data: outs } = await admin
          .from('flow_step_outcomes')
          .select('outcome_key, proximo_step_key')
          .eq('step_id', step.id);
        const permitido = (outs ?? []).some((o: any) => o.outcome_key === body.outcome_key);
        if (!permitido) return json({ ok: false, error: 'resultado não pertence a esta etapa' }, 400);

        await admin
          .from('flow_run_tasks')
          .update({
            outcome_key: body.outcome_key,
            outcome_confianca: 1,
            outcome_origem: 'manual',
            outcome_justificativa: justificativa || 'Resultado escolhido manualmente',
            outcome_decidido_em: new Date().toISOString(),
            concluido_em: tarefa.concluido_em ?? new Date().toISOString(),
          })
          .eq('id', tarefa.id);

        // Aprendizado: par (texto original → resultado correto), apenas como sugestão no construtor
        const textoOriginal = String(tarefa.texto_conclusao_bruto ?? exc.payload?.texto_conclusao ?? '').trim();
        const iaErrou = ['BAIXA_CONFIANCA', 'NAO_CLASSIFICADO'].includes(exc.tipo);
        if (textoOriginal && iaErrou) {
          await admin.from('flow_learning_examples').insert({
            step_id: step.id,
            step_key: stepKey,
            version_id: run?.version_id ?? null,
            outcome_key: body.outcome_key,
            texto: textoOriginal.slice(0, 1000),
            origem: 'correcao_humana',
            run_task_id: tarefa.id,
            created_by: user.id,
          });
        }
        detalhe = { outcome_key: body.outcome_key, aprendizado_registrado: Boolean(textoOriginal && iaErrou) };
        break;
      }

      // ── Repetir a operação que falhou (a tarefa nunca chegou ao ADVBOX)
      case 'repetir': {
        if (tarefa && !tarefa.advbox_post_id) {
          await admin.from('flow_run_tasks').delete().eq('id', tarefa.id);
          detalhe = { tarefa_reenfileirada: true };
        } else if (tarefa) {
          await admin.from('flow_run_tasks').update({ ultimo_erro: null, ausente_ciclos: 0 }).eq('id', tarefa.id);
          detalhe = { tarefa_mantida: true, motivo: 'já existe no ADVBOX — não recriada' };
        }
        break;
      }

      // ── Trocar o responsável (usuário do ADVBOX não existe mais)
      case 'trocar_responsavel': {
        if (!body.advbox_user_id) return json({ ok: false, error: 'advbox_user_id obrigatório' }, 400);
        if (step) {
          await admin
            .from('flow_steps')
            .update({ config: { ...(step.config ?? {}), responsavel_advbox_user_id: Number(body.advbox_user_id) } })
            .eq('id', step.id);
        }
        if (tarefa && !tarefa.advbox_post_id) {
          await admin.from('flow_run_tasks').delete().eq('id', tarefa.id);
        } else if (tarefa) {
          await admin
            .from('flow_run_tasks')
            .update({ responsavel_advbox_user_id: Number(body.advbox_user_id) })
            .eq('id', tarefa.id);
        }
        detalhe = { advbox_user_id: body.advbox_user_id };
        break;
      }

      // ── Pular a etapa (justificativa obrigatória)
      case 'pular_etapa': {
        const destino = body.destino_step_key ?? step?.config?.proximo_step_key ?? null;
        if (!destino) return json({ ok: false, error: 'não há próxima etapa definida para pular' }, 400);
        if (tarefa) await admin.from('flow_run_tasks').update({ status: 'ignorada' }).eq('id', tarefa.id);
        if (run) await admin.from('flow_runs').update({ current_step_key: destino }).eq('id', run.id);
        detalhe = { destino };
        break;
      }

      // ── Encerrar a execução (justificativa obrigatória)
      case 'encerrar': {
        novoStatusRun = 'cancelado';
        detalhe = { encerrada: true };
        break;
      }

      // ── Ignorar (sem ação)
      case 'ignorar': {
        detalhe = { ignorada: true };
        break;
      }

      default:
        return json({ ok: false, error: 'ação desconhecida' }, 400);
    }

    await admin
      .from('flow_exceptions')
      .update({
        status: body.acao === 'ignorar' ? 'ignorada' : 'resolvida',
        resolvido_por: user.id,
        resolvido_em: new Date().toISOString(),
        payload: { ...(exc.payload ?? {}), resolucao: { acao: body.acao, justificativa, ...detalhe } },
      })
      .eq('id', exc.id);

    if (run) {
      if (novoStatusRun === 'cancelado') {
        await admin
          .from('flow_runs')
          .update({ status: 'cancelado', concluido_em: new Date().toISOString() })
          .eq('id', run.id);
      } else if (run.status === 'em_excecao') {
        // só volta a andar quando não sobra nenhuma exceção aberta na run
        const { count } = await admin
          .from('flow_exceptions')
          .select('id', { count: 'exact', head: true })
          .eq('run_id', run.id)
          .eq('status', 'aberta');
        if (!count) await admin.from('flow_runs').update({ status: 'ativo' }).eq('id', run.id);
      }

      await admin.from('flow_run_events').insert({
        run_id: run.id,
        tipo: 'excecao_resolvida',
        payload: {
          exception_id: exc.id,
          tipo_excecao: exc.tipo,
          acao: body.acao,
          justificativa,
          autor: user.id,
          autor_email: user.email ?? null,
          ...detalhe,
        },
      });
    }

    return json({ ok: true, acao: body.acao, ...detalhe });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error('[flow-resolve-exception]', msg);
    return json({ ok: false, error: msg }, 500);
  }
});
