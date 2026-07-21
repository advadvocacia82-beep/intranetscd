import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ZAPI_INSTANCE = Deno.env.get('ZAPI_INSTANCE_ID')!;
const ZAPI_TOKEN = Deno.env.get('ZAPI_TOKEN')!;
const ZAPI_CLIENT_TOKEN = Deno.env.get('ZAPI_CLIENT_TOKEN')!;

function onlyDigits(s: string) { return (s || '').replace(/\D/g, ''); }

async function hashCode(code: string) {
  const buf = new TextEncoder().encode(code + ':portal-scd-2026');
  const digest = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const { cpf, whatsapp, nome, finalidade = 'cadastro' } = await req.json();
    const cpfClean = onlyDigits(cpf);
    let waClean = onlyDigits(whatsapp);
    if (cpfClean.length !== 11) throw new Error('CPF inválido');

    const sbLookup = createClient(SUPABASE_URL, SERVICE_KEY);

    if (finalidade === 'recuperar_senha') {
      const { data: pc } = await sbLookup.from('portal_clientes')
        .select('whatsapp, nome').eq('cpf', cpfClean).maybeSingle();
      if (!pc) throw new Error('Cadastro não encontrado para este CPF.');
      waClean = onlyDigits(pc.whatsapp);
    }

    if (waClean.length < 10) throw new Error('WhatsApp inválido');

    const sb = createClient(SUPABASE_URL, SERVICE_KEY);

    // Rate limit: 3 códigos ativos em 10min
    const { count } = await sb.from('portal_verificacao_codigos')
      .select('*', { count: 'exact', head: true })
      .eq('cpf', cpfClean)
      .gte('created_at', new Date(Date.now() - 10 * 60 * 1000).toISOString());
    if ((count ?? 0) >= 3) throw new Error('Muitas tentativas. Aguarde 10 minutos e tente novamente.');

    // Gera código
    const code = String(Math.floor(100000 + Math.random() * 900000));
    const code_hash = await hashCode(code);
    const expires_at = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    const ip = req.headers.get('x-forwarded-for') ?? req.headers.get('cf-connecting-ip') ?? null;

    await sb.from('portal_verificacao_codigos').insert({
      cpf: cpfClean, whatsapp: waClean, code_hash, finalidade, expires_at, ip,
    });

    // Envia via Z-API
    const phone = waClean.length === 11 ? `55${waClean}` : (waClean.startsWith('55') ? waClean : `55${waClean}`);
    const mensagem = `Olá${nome ? `, ${nome}` : ''}.\n\nSeu código de acesso ao Portal do Cliente é:\n\n*${code}*\n\nEste código é válido por 10 minutos.\nNão compartilhe com ninguém.`;

    const zapiUrl = `https://api.z-api.io/instances/${ZAPI_INSTANCE}/token/${ZAPI_TOKEN}/send-text`;
    const resp = await fetch(zapiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Client-Token': ZAPI_CLIENT_TOKEN },
      body: JSON.stringify({ phone, message: mensagem }),
    });
    if (!resp.ok) {
      const t = await resp.text();
      console.error('Z-API falhou:', resp.status, t);
      throw new Error('Não foi possível enviar o código pelo WhatsApp. Verifique o número.');
    }

    await sb.from('portal_logs').insert({ acao: 'codigo_solicitado', detalhes: { cpf: cpfClean, finalidade }, ip });

    return new Response(JSON.stringify({ ok: true, expires_in: 600 }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ error: (e as Error).message }), {
      status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
