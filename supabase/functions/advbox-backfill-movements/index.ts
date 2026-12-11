import { createClient } from 'jsr:@supabase/supabase-js@2';
import { corsHeaders, advboxFetch, sleep, BATCH_SIZE, startSyncRun, finishSyncRun, syncEmAndamento, dataAdvbox } from '../_shared/advbox.ts';
import { autorizarSyncAdvbox } from '../_shared/advbox-auth.ts';

const WINDOW = 150;
// Para antes do limite de 150 s da função: o progresso é salvo processo a processo.
const ORCAMENTO_MS = 110_000;
const SLEEP_BETWEEN_LAWSUITS_MS = 2000;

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

  if (await syncEmAndamento(supabase, 'advbox-backfill-movements')) {
    return new Response(JSON.stringify({ ok: true, skipped: 'já em andamento' }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
  const runId = await startSyncRun(supabase, 'advbox-backfill-movements');
  const start = Date.now();
  const errors: string[] = [];

  try {
    // Próximos processos ainda sem histórico carregado (progresso guardado no próprio processo).
    const { data: lawsuits, error: lsErr } = await supabase
      .from('advbox_lawsuits')
      .select('advbox_id, backfill_tentativas')
      .is('backfill_em', null)
      .lt('backfill_tentativas', 3)
      .order('advbox_id', { ascending: true })
      .limit(WINDOW);
    if (lsErr) throw lsErr;
    const window = lawsuits ?? [];
    console.log(`[backfill] janela de ${window.length} processos`);
    let processados = 0;
    let totalUpserted = 0;
    for (let i = 0; i < window.length; i += BATCH_SIZE) {
      if (Date.now() - start > ORCAMENTO_MS) { console.log('[backfill] orçamento de tempo atingido — continua na próxima execução'); break; }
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
                date: dataAdvbox(m.date ?? m.created_at),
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
      for (const r of results) {
        if (r.status !== 'fulfilled') continue;
        totalUpserted += r.value.count;
        processados++;
        const lw: any = window.find((l: any) => l.advbox_id === r.value.lid);
        await supabase.from('advbox_lawsuits').update(
          r.value.error
            ? { backfill_tentativas: (lw?.backfill_tentativas ?? 0) + 1 }
            : { backfill_em: new Date().toISOString() },
        ).eq('advbox_id', r.value.lid);
      }
      await sleep(SLEEP_BETWEEN_LAWSUITS_MS);
    }

    const durationMs = Date.now() - start;
    const status = errors.length === 0 ? 'success' : 'partial';
    await finishSyncRun(supabase, runId, status, totalUpserted, errors.slice(0, 5).join('; ') || undefined, {
      durationMs, processedLawsuits: processados,
    });
    return new Response(JSON.stringify({ ok: true, processedLawsuits: processados, totalSynced: totalUpserted, durationMs, errors: errors.slice(0, 10) }), {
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
