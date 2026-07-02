import { createClient } from 'jsr:@supabase/supabase-js@2';
import { corsHeaders, paginateAll, startSyncRun, finishSyncRun } from '../_shared/advbox.ts';

const onlyDigits = (v: any) => (v == null ? null : String(v).replace(/\D/g, ''));

function parseIdentification(raw: any, name: string): { document: string | null; cpf: string | null; cnpj: string | null; person_type: string | null } {
  const digits = onlyDigits(raw);
  if (!digits) return { document: null, cpf: null, cnpj: null, person_type: null };
  if (digits.length === 11) return { document: digits, cpf: digits, cnpj: null, person_type: 'PF' };
  if (digits.length === 14) return { document: digits, cpf: null, cnpj: digits, person_type: 'PJ' };
  console.warn(`[clients-sync] documento rejeitado (len=${digits.length}) cliente="${name}" raw="${raw}"`);
  return { document: null, cpf: null, cnpj: null, person_type: null };
}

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
    let rejectedDocs = 0;
    const CHUNK = 500;
    for (let i = 0; i < items.length; i += CHUNK) {
      const chunk = items.slice(i, i + CHUNK);
      const rows = chunk.map((c: any) => {
        // FONTE OFICIAL DO CPF/CNPJ: campo `identification` da API ADVBox.
        // O antigo campo `document` do payload vinha vazio/lixo e por isso o CPF era corrompido.
        const idRaw = c.identification ?? c.cpf ?? c.CPF ?? c.cnpj ?? c.CNPJ ?? null;
        const parsed = parseIdentification(idRaw, c.name ?? '');
        if (idRaw && !parsed.document) rejectedDocs++;
        return {
          advbox_id: c.id,
          name: c.name ?? null,
          document: parsed.document,
          cpf: parsed.cpf,
          cnpj: parsed.cnpj,
          person_type: parsed.person_type,
          email: c.email ?? null,
          phone: c.cellphone ?? c.cell_phone ?? c.mobile ?? c.phone ?? null,
          type: parsed.person_type,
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
    await finishSyncRun(supabase, runId, status, upserted, errors.join('; ') || undefined, { durationMs, total, rejectedDocs });
    return new Response(JSON.stringify({ ok: true, totalSynced: upserted, total, rejectedDocs, durationMs, errors }), {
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
