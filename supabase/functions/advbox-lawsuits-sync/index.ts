import { createClient } from 'jsr:@supabase/supabase-js@2';
import { corsHeaders, paginateAll, startSyncRun, finishSyncRun, syncEmAndamento, dataAdvbox } from '../_shared/advbox.ts';
import { autorizarSyncAdvbox } from '../_shared/advbox-auth.ts';

const primeiro = (...vs: any[]) => {
  for (const v of vs) if (v !== null && v !== undefined && String(v).trim() !== '') return v;
  return null;
};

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

  // Uma de cada vez: duas coletas completas simultâneas estouram o limite de requisições do ADVBox.
  if (await syncEmAndamento(supabase, 'advbox-lawsuits-sync')) {
    return new Response(JSON.stringify({ ok: true, skipped: 'já em andamento' }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
  const runId = await startSyncRun(supabase, 'advbox-lawsuits-sync');
  const start = Date.now();
  const errors: string[] = [];

  try {
    console.log('[lawsuits-sync] iniciando paginação completa');
    const { items, total, complete } = await paginateAll('lawsuits', token);
    console.log(`[lawsuits-sync] ${items.length}/${total} processos coletados`);

    let upserted = 0;
    const CHUNK = 500;
    for (let i = 0; i < items.length; i += CHUNK) {
      const chunk = items.slice(i, i + CHUNK);
      // Campo vazio vindo do ADVBox não apaga número, pasta nem cliente já gravados.
      const { data: atuais } = await supabase
        .from('advbox_lawsuits')
        .select('advbox_id, number, name, customer_id, customer_name')
        .in('advbox_id', chunk.map((l: any) => l.id));
      const antes = new Map(((atuais || []) as any[]).map((a) => [Number(a.advbox_id), a]));
      const rows = chunk.map((l: any) => ({
        ...(() => { const a: any = antes.get(Number(l.id)) || {}; return {
          number: primeiro(l.process_number, l.number, a.number),
          name: primeiro(l.folder, l.name, a.name),
          customer_id: primeiro(l.customers?.[0]?.customer_id, l.customers?.[0]?.id, a.customer_id),
          customer_name: primeiro(l.customers?.[0]?.name, a.customer_name),
        }; })(),
        advbox_id: l.id,
        status: l.status ?? null,
        status_id: l.status_id ?? null,
        phase: l.stage ?? l.phase ?? null,
        phase_id: l.stage_id ?? l.phase_id ?? null,
        area: l.type ?? l.area ?? null,
        responsible_id: l.responsible_id ?? null,
        responsible_name: l.responsible ?? l.responsible_name ?? null,
        value: l.value ?? l.amount ?? null,
        court: l.court ?? l.forum ?? null,
        distribuicao_at: dataAdvbox(l.date_distribution ?? l.distribuicao_at),
        encerrado_at: dataAdvbox(l.date_closure ?? l.encerrado_at),
        last_movement_at: dataAdvbox(l.last_movement ?? l.last_movement_at),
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
    if (!complete) errors.push(`Coleta parcial: ${items.length}/${total} processos`);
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
