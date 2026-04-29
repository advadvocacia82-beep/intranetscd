import { createClient } from 'jsr:@supabase/supabase-js@2';
import { corsHeaders, advboxFetch, sleep, BATCH_SIZE, startSyncRun, finishSyncRun } from '../_shared/advbox.ts';

const WINDOW = 150;
const SLEEP_BETWEEN_LAWSUITS_MS = 2000;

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

  const runId = await startSyncRun(supabase, 'advbox-backfill-movements');
  const start = Date.now();
  const errors: string[] = [];

  try {
    // Lê progresso atual
    const { data: cache } = await supabase
      .from('advbox_dashboard_cache')
      .select('backfill_progress')
      .eq('id', 'singleton')
      .single();
    const progress: Array<{ lawsuit_id: number; status: string; last_run_at: string }> = cache?.backfill_progress ?? [];
    const doneIds = new Set(progress.filter((p) => p.status === 'done').map((p) => p.lawsuit_id));

    // Pega próximos lawsuits que ainda não foram backfillados, ordenados por updated_at desc
    const { data: lawsuits, error: lsErr } = await supabase
      .from('advbox_lawsuits')
      .select('advbox_id')
      .order('updated_at', { ascending: false })
      .limit(WINDOW * 4); // buffer
    if (lsErr) throw lsErr;

    const window = (lawsuits ?? []).filter((l: any) => !doneIds.has(l.advbox_id)).slice(0, WINDOW);
    console.log(`[backfill] janela de ${window.length} processos (já feitos: ${doneIds.size})`);

    let totalUpserted = 0;
    const newProgress = [...progress];

    for (let i = 0; i < window.length; i += BATCH_SIZE) {
      const batch = window.slice(i, i + BATCH_SIZE);
      const results = await Promise.allSettled(
        batch.map(async (l: any) => {
          const lid = l.advbox_id;
          try {
            // tenta endpoint específico
            const res = await advboxFetch(`last_movements?lawsuit_id=${lid}&limit=500`, token!);
            const items = res?.data ?? [];
            if (items.length === 0) return { lid, count: 0 };
            // Deduplica por advbox_id (evita duplicatas dentro do mesmo lawsuit)
            const seen = new Map<string, any>();
            for (const m of items) {
              const aid = m.id ? String(m.id) : `bf-${lid}-${m.date}-${(m.description || '').slice(0, 32)}`;
              seen.set(aid, {
                advbox_id: aid,
                lawsuit_id: lid,
                date: m.date ?? m.created_at ?? null,
                type: m.type ?? null,
                description: m.description ?? m.text ?? null,
                user_id: m.user_id ?? null,
                user_name: m.user ?? m.user_name ?? null,
                source: 'backfill',
                raw: m,
              });
            }
            const rows = Array.from(seen.values());
            const { error } = await supabase.from('advbox_movements').upsert(rows, { onConflict: 'advbox_id' });
            if (error) throw error;
            return { lid, count: rows.length };
          } catch (e) {
            errors.push(`lawsuit ${lid}: ${(e as Error).message}`);
            return { lid, count: 0, error: (e as Error).message };
          }
        })
      );
      results.forEach((r) => {
        if (r.status === 'fulfilled') {
          totalUpserted += r.value.count;
          newProgress.push({
            lawsuit_id: r.value.lid,
            status: r.value.error ? 'error' : 'done',
            last_run_at: new Date().toISOString(),
          });
        }
      });
      await sleep(SLEEP_BETWEEN_LAWSUITS_MS);
    }

    await supabase.from('advbox_dashboard_cache').upsert({
      id: 'singleton',
      backfill_progress: newProgress.slice(-2000), // mantém só últimos 2000 pra não inflar
      updated_at: new Date().toISOString(),
    });

    const durationMs = Date.now() - start;
    const status = errors.length === 0 ? 'success' : 'partial';
    await finishSyncRun(supabase, runId, status, totalUpserted, errors.slice(0, 5).join('; ') || undefined, {
      durationMs, processedLawsuits: window.length,
    });
    return new Response(JSON.stringify({ ok: true, processedLawsuits: window.length, totalSynced: totalUpserted, durationMs, errors: errors.slice(0, 10) }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e) {
    const msg = (e as Error).message;
    console.error('[backfill] erro fatal', msg);
    await finishSyncRun(supabase, runId, 'error', 0, msg);
    return new Response(JSON.stringify({ ok: false, error: msg }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500,
    });
  }
});
