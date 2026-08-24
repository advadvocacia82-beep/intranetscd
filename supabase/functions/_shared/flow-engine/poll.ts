// Observação das tarefas em aberto: varredura ÚNICA de /posts por tick (custo fixo ~3 chamadas),
// com diff feito no Postgres. Fallback para o espelho local `advbox_tasks.raw` quando o orçamento
// de chamadas estiver esgotado (nunca presume conclusão).

import { AdvboxFlowClient } from '../advbox-client.ts';
import { logEvent, raiseException } from './events.ts';

const PAGE = 200;
const CICLOS_PARA_REMOVIDA = 2;

export interface PollResult {
  tarefasObservadas: number;
  concluidas: number;
  removidas: number;
  fonte: 'api' | 'espelho' | 'nenhuma';
}

function primeiraConclusao(post: any): { em: string; userId: number | null } | null {
  for (const u of post?.users ?? []) {
    if (u?.completed) return { em: String(u.completed), userId: u.user_id ?? null };
  }
  return null;
}

export async function observarTarefas(
  supabase: any,
  client: AdvboxFlowClient | null,
): Promise<PollResult> {
  const { data: abertas } = await supabase
    .from('flow_run_tasks')
    .select('id, run_id, step_key, advbox_post_id, responsavel_advbox_user_id, ausente_ciclos')
    .is('concluido_em', null)
    .not('advbox_post_id', 'is', null)
    .in('status', ['criada']);

  const lista = abertas ?? [];
  if (!lista.length) return { tarefasObservadas: 0, concluidas: 0, removidas: 0, fonte: 'nenhuma' };

  const porId = new Map<number, any>();
  let fonte: PollResult['fonte'] = 'espelho';

  if (client && client.budgetRestante >= 3) {
    fonte = 'api';
    try {
      const primeira = await client.get(`posts?limit=${PAGE}&offset=0`);
      for (const p of primeira?.data ?? []) porId.set(Number(p.id), p);
      const total = Number(primeira?.totalCount ?? primeira?.total ?? 0);
      const paginas = Math.min(Math.ceil(total / PAGE), 5);
      for (let i = 1; i < paginas; i++) {
        if (client.budgetRestante <= 1) break;
        const pg = await client.get(`posts?limit=${PAGE}&offset=${i * PAGE}`);
        const itens = pg?.data ?? [];
        if (!itens.length) break;
        for (const p of itens) porId.set(Number(p.id), p);
      }
    } catch (e) {
      console.error('[flow-engine] observarTarefas API', e instanceof Error ? e.message : e);
      fonte = 'espelho';
    }
  }

  if (fonte === 'espelho') {
    const ids = lista.map((t: any) => Number(t.advbox_post_id));
    const { data: espelho } = await supabase
      .from('advbox_tasks')
      .select('advbox_id, raw')
      .in('advbox_id', ids);
    for (const t of espelho ?? []) if (t.raw) porId.set(Number(t.advbox_id), t.raw);
  }

  // Sem nenhuma fonte de verdade → não marca nada (nunca presume conclusão)
  if (!porId.size) return { tarefasObservadas: lista.length, concluidas: 0, removidas: 0, fonte };

  let concluidas = 0;
  let removidas = 0;

  for (const tarefa of lista) {
    const post = porId.get(Number(tarefa.advbox_post_id));

    if (!post) {
      const ciclos = (tarefa.ausente_ciclos ?? 0) + 1;
      await supabase.from('flow_run_tasks').update({ ausente_ciclos: ciclos }).eq('id', tarefa.id);
      if (ciclos >= CICLOS_PARA_REMOVIDA) {
        removidas++;
        await supabase.from('flow_run_tasks').update({ status: 'removida' }).eq('id', tarefa.id);
        await raiseException(supabase, {
          runId: tarefa.run_id,
          runTaskId: tarefa.id,
          tipo: 'TAREFA_REMOVIDA',
          severidade: 'alta',
          mensagem: `Tarefa ${tarefa.advbox_post_id} desapareceu do ADVBOX em ${ciclos} ciclos consecutivos`,
          payload: { advbox_post_id: tarefa.advbox_post_id, step_key: tarefa.step_key },
        });
      }
      continue;
    }

    if (tarefa.ausente_ciclos) {
      await supabase.from('flow_run_tasks').update({ ausente_ciclos: 0 }).eq('id', tarefa.id);
    }

    // reatribuição: registra, não trava
    const responsaveis = (post.users ?? []).map((u: any) => Number(u.user_id));
    if (
      tarefa.responsavel_advbox_user_id &&
      responsaveis.length &&
      !responsaveis.includes(Number(tarefa.responsavel_advbox_user_id))
    ) {
      await logEvent(supabase, tarefa.run_id, 'tarefa_reatribuida', {
        step_key: tarefa.step_key,
        de: tarefa.responsavel_advbox_user_id,
        para: responsaveis,
      });
      await supabase
        .from('flow_run_tasks')
        .update({ responsavel_advbox_user_id: responsaveis[0] })
        .eq('id', tarefa.id);
    }

    const conclusao = primeiraConclusao(post);
    if (!conclusao) continue;

    concluidas++;
    const textoBruto = [post.notes, post.local].filter(Boolean).join('\n').slice(0, 4000);
    await supabase
      .from('flow_run_tasks')
      .update({
        concluido_em: new Date(conclusao.em.replace(' ', 'T') + 'Z').toISOString(),
        concluido_por_advbox_user_id: conclusao.userId,
        texto_conclusao_bruto: textoBruto,
        status: 'concluida',
      })
      .eq('id', tarefa.id);

    await logEvent(supabase, tarefa.run_id, 'tarefa_concluida', {
      step_key: tarefa.step_key,
      advbox_post_id: tarefa.advbox_post_id,
      concluido_em: conclusao.em,
      concluido_por: conclusao.userId,
    });
  }

  return { tarefasObservadas: lista.length, concluidas, removidas, fonte };
}
