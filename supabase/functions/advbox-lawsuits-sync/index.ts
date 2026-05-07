import { createClient } from 'jsr:@supabase/supabase-js@2';
import { corsHeaders, paginateAll, startSyncRun, finishSyncRun } from '../_shared/advbox.ts';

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

  const runId = await startSyncRun(supabase, 'advbox-lawsuits-sync');
  const start = Date.now();
  const errors: string[] = [];

  try {
    console.log('[lawsuits-sync] iniciando paginação completa');
    const { items, total } = await paginateAll('lawsuits', token);
    console.log(`[lawsuits-sync] ${items.length}/${total} processos coletados`);

    let upserted = 0;
    const CHUNK = 500;
    for (let i = 0; i < items.length; i += CHUNK) {
      const chunk = items.slice(i, i + CHUNK);
      const rows = chunk.map((l: any) => ({
        advbox_id: l.id,
        number: l.process_number ?? l.number ?? null,
        name: l.folder ?? l.name ?? null,
        status: l.status ?? null,
        status_id: l.status_id ?? null,
        phase: l.stage ?? l.phase ?? null,
        phase_id: l.stage_id ?? l.phase_id ?? null,
        area: l.type ?? l.area ?? null,
        customer_id: l.customers?.[0]?.customer_id ?? l.customers?.[0]?.id ?? null,
        customer_name: l.customers?.[0]?.name ?? null,
        responsible_id: l.responsible_id ?? null,
        responsible_name: l.responsible ?? l.responsible_name ?? null,
        value: l.value ?? l.amount ?? null,
        court: l.court ?? l.forum ?? null,
        distribuicao_at: l.date_distribution ?? l.distribuicao_at ?? null,
        encerrado_at: l.date_closure ?? l.encerrado_at ?? null,
        last_movement_at: l.last_movement ?? l.last_movement_at ?? null,
        raw: l,
        updated_at: new Date().toISOString(),
      }));
      const { error } = await supabase.from('advbox_lawsuits').upsert(rows, { onConflict: 'advbox_id' });
      if (error) {
        console.error('[lawsuits-sync] upsert chunk', error);
        errors.push(error.message);
      } else {
        upserted += rows.length;
      }
    }

    await supabase.from('advbox_dashboard_cache').upsert({
      id: 'singleton',
      lawsuits_count: items.length,
      last_full_sync_at: new Date().toISOString(),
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
    console.error('[lawsuits-sync] erro fatal', msg);
    await finishSyncRun(supabase, runId, 'error', 0, msg);
    return new Response(JSON.stringify({ ok: false, error: msg }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500,
    });
  }
});
