import { createClient } from 'jsr:@supabase/supabase-js@2';
import { corsHeaders, paginateAll, startSyncRun, finishSyncRun } from '../_shared/advbox.ts';
import { autorizarSyncAdvbox } from '../_shared/advbox-auth.ts';

/** Primeiro valor preenchido (o ADVBox manda "" em campos vazios — `??` não pula string vazia). */
const primeiro = (...vs: any[]) => {
  for (const v of vs) if (v !== null && v !== undefined && String(v).trim() !== '') return v;
  return null;
};

const onlyDigits = (v: any) => (v == null ? null : String(v).replace(/\D/g, ''));

function parseIdentification(raw: any, name: string): { document: string | null; cpf: string | null; cnpj: string | null; person_type: string | null } {
  let digits = onlyDigits(raw);
  // CPF/CNPJ numérico perde o zero à esquerda (ex.: 0123… vira 123…): recompõe.
  if (digits && digits.length === 10) digits = digits.padStart(11, '0');
  if (digits && (digits.length === 12 || digits.length === 13)) digits = digits.padStart(14, '0');
  if (!digits) return { document: null, cpf: null, cnpj: null, person_type: null };
  if (digits.length === 11) return { document: digits, cpf: digits, cnpj: null, person_type: 'PF' };
  if (digits.length === 14) return { document: digits, cpf: null, cnpj: digits, person_type: 'PJ' };
  console.warn(`[clients-sync] documento rejeitado (len=${digits.length}) cliente="${name}" raw="${raw}"`);
  return { document: null, cpf: null, cnpj: null, person_type: null };
}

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

  const runId = await startSyncRun(supabase, 'advbox-clients-sync');
  const start = Date.now();
  const errors: string[] = [];

  try {
    const { items, total, complete } = await paginateAll('customers', token);
    console.log(`[clients-sync] ${items.length}/${total} clientes coletados`);

    let upserted = 0;
    let rejectedDocs = 0;
    const CHUNK = 500;
    for (let i = 0; i < items.length; i += CHUNK) {
      const chunk = items.slice(i, i + CHUNK);
      // Valores já gravados: um campo vazio vindo do ADVBox NUNCA apaga nome, CPF, e-mail ou telefone.
      const { data: atuais } = await supabase
        .from('advbox_clients')
        .select('advbox_id, name, document, cpf, cnpj, person_type, email, phone, type')
        .in('advbox_id', chunk.map((c: any) => c.id));
      const antes = new Map(((atuais || []) as any[]).map((a) => [Number(a.advbox_id), a]));
      const rows = chunk.map((c: any) => {
        // FONTE OFICIAL DO CPF/CNPJ: campo `identification` da API ADVBox.
        // O antigo campo `document` do payload vinha vazio/lixo e por isso o CPF era corrompido.
        const idRaw = primeiro(c.identification, c.cpf, c.CPF, c.cnpj, c.CNPJ);
        const parsed = parseIdentification(idRaw, c.name ?? '');
        if (idRaw && !parsed.document) rejectedDocs++;
        const a: any = antes.get(Number(c.id)) || {};
        const temDoc = !!parsed.document;
        return {
          advbox_id: c.id,
          name: primeiro(c.name, a.name),
          document: temDoc ? parsed.document : a.document ?? null,
          cpf: temDoc ? parsed.cpf : a.cpf ?? null,
          cnpj: temDoc ? parsed.cnpj : a.cnpj ?? null,
          person_type: temDoc ? parsed.person_type : a.person_type ?? null,
          email: primeiro(c.email, a.email),
          phone: primeiro(c.cellphone, c.cell_phone, c.mobile, c.phone, a.phone),
          type: temDoc ? parsed.person_type : a.type ?? null,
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
    const status = errors.length === 0 && complete ? 'success' : 'partial';
    if (!complete) errors.push(`Coleta parcial: ${items.length}/${total} clientes`);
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
