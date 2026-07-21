import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ZAPI_INSTANCE = Deno.env.get('ZAPI_INSTANCE_ID')!;
const ZAPI_TOKEN = Deno.env.get('ZAPI_TOKEN')!;
const ZAPI_CLIENT_TOKEN = Deno.env.get('ZAPI_CLIENT_TOKEN')!;

function onlyDigits(s: string) { return (s || '').replace(/\D/g, ''); }

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const { convite_id, portal_url } = await req.json();
    const sb = createClient(SUPABASE_URL, SERVICE_KEY);
    const { data: c } = await sb.from('portal_convites').select('*').eq('id', convite_id).single();
    if (!c) throw new Error('Convite não encontrado');
    if (!c.whatsapp) throw new Error('WhatsApp ausente');

    const phone = (() => {
      const wa = onlyDigits(c.whatsapp);
      return wa.startsWith('55') ? wa : `55${wa}`;
    })();
    const link = `${portal_url || 'https://intranetscd.lovable.app'}/portal/cadastro?convite=${c.token}`;
    const msg = `Olá${c.nome ? `, ${c.nome}` : ''}.\n\nO escritório disponibilizou seu acesso ao *Portal do Cliente*.\n\nPor lá você poderá acompanhar seu processo de forma simples e segura.\n\nCadastre-se usando seu CPF:\n${link}`;

    const resp = await fetch(`https://api.z-api.io/instances/${ZAPI_INSTANCE}/token/${ZAPI_TOKEN}/send-text`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Client-Token': ZAPI_CLIENT_TOKEN },
      body: JSON.stringify({ phone, message: msg }),
    });
    if (!resp.ok) throw new Error('Falha ao enviar convite: ' + (await resp.text()));

    await sb.from('portal_convites').update({ status: 'enviado', enviado_at: new Date().toISOString() }).eq('id', c.id);
    return new Response(JSON.stringify({ ok: true }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ error: (e as Error).message }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }
});
