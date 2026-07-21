import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

function onlyDigits(s: string) { return (s || '').replace(/\D/g, ''); }

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const { identifier } = await req.json();
    const raw = String(identifier || '').trim();
    if (!raw) throw new Error('Informe e-mail ou CPF');

    const sb = createClient(SUPABASE_URL, SERVICE_KEY);
    let email: string | null = null;
    let cpf: string | null = null;
    let whatsapp: string | null = null;

    if (raw.includes('@')) {
      email = raw.toLowerCase();
      const { data } = await sb.from('portal_clientes')
        .select('cpf, whatsapp, email').ilike('email', email).maybeSingle();
      if (data) { cpf = data.cpf; whatsapp = data.whatsapp; email = (data.email || email).toLowerCase(); }
    } else {
      const digits = onlyDigits(raw);
      if (digits.length !== 11) throw new Error('CPF inválido');
      const { data } = await sb.from('portal_clientes')
        .select('cpf, whatsapp, email').eq('cpf', digits).maybeSingle();
      if (!data?.email) throw new Error('Cadastro não encontrado para este CPF.');
      email = data.email.toLowerCase(); cpf = data.cpf; whatsapp = data.whatsapp;
    }

    if (!email) throw new Error('Cadastro não encontrado.');
    return new Response(JSON.stringify({ ok: true, email, cpf, whatsapp }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: (e as Error).message }), {
      status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
