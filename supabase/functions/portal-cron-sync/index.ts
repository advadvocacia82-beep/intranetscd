import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

// Cron horário: para cada cliente ativo do portal, sincroniza processos
// e detecta novas movimentações (que já disparam tradução + WhatsApp).
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const sb = createClient(SUPABASE_URL, SERVICE_KEY);
  const { data: clientes } = await sb.from('portal_clientes').select('id').eq('status', 'ativo');
  let processos = 0, movs = 0, wa = 0;
  for (const c of clientes ?? []) {
    try {
      const r1 = await fetch(`${SUPABASE_URL}/functions/v1/portal-sync-processos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${SERVICE_KEY}` },
        body: JSON.stringify({ portal_cliente_id: c.id }),
      });
      const j1 = await r1.json().catch(() => ({}));
      processos += Number(j1?.processos ?? 0);

      const r2 = await fetch(`${SUPABASE_URL}/functions/v1/portal-detect-movimentacoes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${SERVICE_KEY}` },
        body: JSON.stringify({ portal_cliente_id: c.id }),
      });
      const j2 = await r2.json().catch(() => ({}));
      movs += Number(j2?.novas ?? 0);
      wa += Number(j2?.whatsapp ?? 0);
    } catch (err) {
      console.error('cron sync erro', c.id, err);
    }
  }
  return new Response(JSON.stringify({ ok: true, clientes: clientes?.length ?? 0, processos, movs, wa }), {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
});
