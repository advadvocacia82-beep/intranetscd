import { createClient } from 'jsr:@supabase/supabase-js@2';
import { corsHeaders, paginateUntilEmpty, startSyncRun, finishSyncRun, syncEmAndamento, normalizeTaskDone } from '../_shared/advbox.ts';
import { autorizarSyncAdvbox } from '../_shared/advbox-auth.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  const negado = await autorizarSyncAdvbox(req);
  if (negado) return negado;

  const token = Deno.env.get('ADVBOX_API_TOKEN');
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  );
  if (!token) {
    return new Response(JSON.stringify({ ok: false, error: 'ADVBOX_API_TOKEN não configurado' }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500,
    });
  }

  if (await syncEmAndamento(supabase, 'advbox-tasks-sync')) {
    return new Response(JSON.stringify({ ok: true, skipped: 'já em andamento' }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
  const runId = await startSyncRun(supabase, 'advbox-tasks-sync');
  const start = Date.now();
  const errors: string[] = [];

  try {
    // O total anunciado pelo ADVBox é inflado: a coleta anda até a lista acabar.
    const { items, total, complete, declaredTotal } = await paginateUntilEmpty('posts', token);
    console.log(`[tasks-sync] ${items.length} tarefas coletadas (anunciado ${declaredTotal})`);

    let upserted = 0;
    const CHUNK = 500;
    for (let i = 0; i < items.length; i += CHUNK) {
      const chunk = items.slice(i, i + CHUNK);
      // Formato real do /posts (o mesmo lido pela advbox-sync-history): responsáveis em users[],
      // processo em lawsuits_id/lawsuit, início em date. Concluída = todos os responsáveis concluíram.
      const rows = chunk.map((t: any) => {
        const users = Array.isArray(t.users) ? t.users : [];
        const concluida = users.length > 0 ? users.every((u: any) => !!u?.completed) : normalizeTaskDone(t.status);
        const lw = t.lawsuit || {};
        return {
          advbox_id: t.id,
          title: t.task ?? t.title ?? t.description ?? null,
          status: concluida ? 'completed' : (t.status ?? 'pending'),
          done: concluida,
          date_deadline: t.date_deadline ?? t.deadline ?? null,
          start_date: t.date ?? t.start_date ?? t.date_start ?? null,
          lawsuit_id: t.lawsuits_id ?? lw.id ?? t.lawsuit_id ?? null,
          customer_id: lw.customers?.[0]?.customer_id ?? lw.customers?.[0]?.id ?? t.customer_id ?? null,
          responsible_id: users[0]?.user_id ?? t.responsible_id ?? null,
          responsible_name: users.map((u: any) => u?.name).filter(Boolean).join(', ') || t.responsible || t.responsible_name || null,
          priority: t.priority ?? null,
          raw: t,
          updated_at: new Date().toISOString(),
        };
      });
      const { error } = await supabase.from('advbox_tasks').upsert(rows, { onConflict: 'advbox_id' });
      if (error) { console.error('[tasks-sync] upsert', error); errors.push(error.message); }
      else upserted += rows.length;
    }

    await supabase.from('advbox_dashboard_cache').upsert({
      id: 'singleton',
      tasks_count: items.length,
      updated_at: new Date().toISOString(),
    });

    const durationMs = Date.now() - start;
    if (!complete) errors.push(`Coleta interrompida: ${items.length} tarefas recebidas`);
    const status = errors.length === 0 ? 'success' : 'partial';
    await finishSyncRun(supabase, runId, status, upserted, errors.join('; ') || undefined, { durationMs, total });
    return new Response(JSON.stringify({ ok: true, totalSynced: upserted, total, durationMs, errors }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e) {
    const msg = (e as Error).message;
    await finishSyncRun(supabase, runId, 'error', 0, msg);
    return new Response(JSON.stringify({ ok: false, error: msg }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500,
    });
  }
});
