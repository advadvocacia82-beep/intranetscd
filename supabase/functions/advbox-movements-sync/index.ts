import { createClient } from 'jsr:@supabase/supabase-js@2';
import { corsHeaders, paginateAll, startSyncRun, finishSyncRun, syncEmAndamento, dataAdvbox } from '../_shared/advbox.ts';
import { autorizarSyncAdvbox } from '../_shared/advbox-auth.ts';

const HARD_BLOCK = 9900;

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

  if (await syncEmAndamento(supabase, 'advbox-movements-sync')) {
    return new Response(JSON.stringify({ ok: true, skipped: 'já em andamento' }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
  const runId = await startSyncRun(supabase, 'advbox-movements-sync');
  const start = Date.now();
  const errors: string[] = [];

  try {
    console.log('[movements-sync] paginando /last_movements até hard block 9900');
    const { items, total, reachedMaxOffset } = await paginateAll('last_movements', token, {
      maxOffset: HARD_BLOCK,
    });
    console.log(`[movements-sync] ${items.length} movs (total ADVBox: ${total}, hardblock: ${reachedMaxOffset})`);

    let upserted = 0;
    const CHUNK = 500;
    for (let i = 0; i < items.length; i += CHUNK) {
      const chunk = items.slice(i, i + CHUNK);
      // Deduplica por advbox_id dentro do chunk (último vence) — evita
      // erro "ON CONFLICT DO UPDATE command cannot affect row a second time"
      const seen = new Map<string, any>();
      for (const m of chunk) {
        const advboxId = m.id ? String(m.id) : `lm-${m.lawsuit_id}-${m.date}-${(m.description || '').slice(0, 32)}`;
        seen.set(advboxId, {
          advbox_id: advboxId,
          lawsuit_id: m.lawsuit_id ?? m.process_id ?? null,
          date: dataAdvbox(m.date ?? m.created_at),
          type: m.type ?? null,
          description: m.description ?? m.text ?? null,
          user_id: m.user_id ?? null,
          user_name: m.user ?? m.user_name ?? null,
          source: 'last_movements',
          raw: m,
        });
      }
      const rows = Array.from(seen.values());
      const { error } = await supabase.from('advbox_movements').upsert(rows, { onConflict: 'advbox_id' });
      if (error) {
        console.error('[movements-sync] upsert', error);
        errors.push(error.message);
      } else {
        upserted += rows.length;
      }
    }

    // Atualiza cache (count total real após upsert)
    const { count } = await supabase.from('advbox_movements').select('*', { count: 'exact', head: true });
    await supabase.from('advbox_dashboard_cache').upsert({
      id: 'singleton',
      movements_count: count ?? items.length,
      next_movements_offset: reachedMaxOffset ? HARD_BLOCK : 0,
      updated_at: new Date().toISOString(),
    });

    const durationMs = Date.now() - start;
    const status = errors.length === 0 ? 'success' : 'partial';
    await finishSyncRun(supabase, runId, status, upserted, errors.join('; ') || undefined, {
      durationMs, total, reachedMaxOffset,
    });
    return new Response(JSON.stringify({ ok: true, totalSynced: upserted, total, reachedMaxOffset, durationMs, errors }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e) {
    const msg = (e as Error).message;
    console.error('[movements-sync] erro fatal', msg);
    await finishSyncRun(supabase, runId, 'error', 0, msg);
    return new Response(JSON.stringify({ ok: false, error: msg }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500,
    });
  }
});
