import { createClient } from 'jsr:@supabase/supabase-js@2';
import { corsHeaders, paginateAll, startSyncRun, finishSyncRun, normalizeTaskDone } from '../_shared/advbox.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });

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

  const runId = await startSyncRun(supabase, 'advbox-tasks-sync');
  const start = Date.now();
  const errors: string[] = [];

  try {
    const { items, total } = await paginateAll('posts', token);
    console.log(`[tasks-sync] ${items.length}/${total} tarefas coletadas`);

    let upserted = 0;
    const CHUNK = 500;
    for (let i = 0; i < items.length; i += CHUNK) {
      const chunk = items.slice(i, i + CHUNK);
      const rows = chunk.map((t: any) => ({
        advbox_id: t.id,
        title: t.task ?? t.title ?? t.description ?? null,
        status: t.status ?? null,
        done: normalizeTaskDone(t.status),
        date_deadline: t.date_deadline ?? t.deadline ?? null,
        start_date: t.start_date ?? t.date_start ?? null,
        lawsuit_id: t.lawsuit_id ?? null,
        customer_id: t.customer_id ?? null,
        responsible_id: t.responsible_id ?? null,
        responsible_name: t.responsible ?? t.responsible_name ?? null,
        priority: t.priority ?? null,
        raw: t,
        updated_at: new Date().toISOString(),
      }));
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
