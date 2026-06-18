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

  const runId = await startSyncRun(supabase, 'advbox-clients-sync');
  const start = Date.now();
  const errors: string[] = [];

  try {
    const { items, total } = await paginateAll('customers', token);
    console.log(`[clients-sync] ${items.length}/${total} clientes coletados`);

    let upserted = 0;
    const CHUNK = 500;
    for (let i = 0; i < items.length; i += CHUNK) {
      const chunk = items.slice(i, i + CHUNK);
      const rows = chunk.map((c: any) => {
        const cpfRaw = c.cpf ?? c.CPF ?? null;
        const cnpjRaw = c.cnpj ?? c.CNPJ ?? null;
        const docRaw = c.document ?? c.documento ?? cpfRaw ?? cnpjRaw ?? null;
        const onlyDigits = (v: any) => (v ? String(v).replace(/\D/g, '') : null);
        const cpf = onlyDigits(cpfRaw);
        const cnpj = onlyDigits(cnpjRaw);
        const document = onlyDigits(docRaw);
        const personType = c.type ?? c.person_type ?? (cnpj ? 'PJ' : cpf ? 'PF' : null);
        return {
          advbox_id: c.id,
          name: c.name ?? null,
          document,
          cpf,
          cnpj,
          person_type: personType,
          email: c.email ?? null,
          phone: c.cellphone ?? c.cell_phone ?? c.mobile ?? c.phone ?? null,
          type: personType,
          raw: c,
          updated_at: new Date().toISOString(),
        };
      });
      const { error } = await supabase.from('advbox_clients').upsert(rows, { onConflict: 'advbox_id' });
      if (error) { console.error('[clients-sync] upsert', error); errors.push(error.message); }
      else upserted += rows.length;
    }

    await supabase.from('advbox_dashboard_cache').upsert({
      id: 'singleton',
      clients_count: items.length,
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
