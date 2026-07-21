import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

function onlyDigits(s: string) { return (s || '').replace(/\D/g, ''); }
function isValidEmail(v: string) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((v || '').trim()); }
function isValidCpf(v: string) {
  const d = onlyDigits(v);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const calc = (base: string, factor: number) => {
    let sum = 0; for (let i = 0; i < base.length; i++) sum += parseInt(base[i], 10) * (factor - i);
    const mod = (sum * 10) % 11; return mod === 10 ? 0 : mod;
  };
  return calc(d.slice(0, 9), 10) === +d[9] && calc(d.slice(0, 10), 11) === +d[10];
}
async function hashCode(code: string) {
  const buf = new TextEncoder().encode(code + ':portal-scd-2026');
  const d = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(d)).map(b => b.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const body = await req.json();
    const { cpf, whatsapp, code, nome, senha, email, finalidade = 'cadastro' } = body;
    const cpfClean = onlyDigits(cpf);
    const waClean = onlyDigits(whatsapp);
    if (cpfClean.length !== 11) throw new Error('CPF inválido');
    if (!code || code.length !== 6) throw new Error('Código inválido');

    const sb = createClient(SUPABASE_URL, SERVICE_KEY);
    const code_hash = await hashCode(code);

    const { data: rows } = await sb.from('portal_verificacao_codigos')
      .select('*')
      .eq('cpf', cpfClean)
      .eq('finalidade', finalidade)
      .eq('usado', false)
      .gte('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false })
      .limit(1);
    const codigo = rows?.[0];
    if (!codigo) throw new Error('Código expirado ou não encontrado. Solicite outro.');
    if ((codigo.tentativas ?? 0) >= 5) throw new Error('Excesso de tentativas. Solicite outro código.');
    if (codigo.code_hash !== code_hash) {
      await sb.from('portal_verificacao_codigos').update({ tentativas: (codigo.tentativas ?? 0) + 1 }).eq('id', codigo.id);
      throw new Error('Código incorreto.');
    }
    await sb.from('portal_verificacao_codigos').update({ usado: true }).eq('id', codigo.id);

    if (finalidade === 'cadastro') {
      if (!senha || senha.length < 6) throw new Error('Senha inválida (mínimo 6 caracteres)');
      if (!nome) throw new Error('Nome obrigatório');
      if (!isValidCpf(cpfClean)) throw new Error('CPF inválido');
      const emailClean = String(email || '').trim().toLowerCase();
      if (!isValidEmail(emailClean)) throw new Error('E-mail inválido');

      // CPF duplicado
      const { data: existCpf } = await sb.from('portal_clientes').select('id').eq('cpf', cpfClean).maybeSingle();
      if (existCpf) throw new Error('Este CPF já está cadastrado. Faça login ou redefina sua senha.');

      // E-mail duplicado
      const { data: existEmail } = await sb.from('portal_clientes').select('id').ilike('email', emailClean).maybeSingle();
      if (existEmail) throw new Error('Este e-mail já está em uso. Faça login ou redefina sua senha.');

      const { data: authData, error: authErr } = await sb.auth.admin.createUser({
        email: emailClean, password: senha, email_confirm: true,
        user_metadata: { full_name: nome, is_client: true, cpf: cpfClean },
      });
      if (authErr) throw new Error('Erro ao criar conta: ' + authErr.message);

      const { data: advClient } = await sb.from('advbox_clients')
        .select('advbox_id').eq('cpf_cnpj', cpfClean).maybeSingle();

      const { data: pc, error: pcErr } = await sb.from('portal_clientes').insert({
        user_id: authData.user!.id,
        nome, cpf: cpfClean, whatsapp: waClean, email: emailClean,
        advbox_client_id: advClient?.advbox_id ? String(advClient.advbox_id) : null,
        status: 'ativo', whatsapp_verificado: true,
        consentimento_lgpd: true, consentimento_at: new Date().toISOString(),
      }).select().single();
      if (pcErr) throw pcErr;

      await sb.from('portal_notif_prefs').insert({ portal_cliente_id: pc.id });
      await sb.from('portal_logs').insert({ portal_cliente_id: pc.id, acao: 'cadastro_concluido', detalhes: { advbox: !!advClient } });

      if (advClient?.advbox_id) {
        fetch(`${SUPABASE_URL}/functions/v1/portal-sync-processos`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${SERVICE_KEY}` },
          body: JSON.stringify({ portal_cliente_id: pc.id }),
        }).catch(() => {});
      }

      return new Response(JSON.stringify({ ok: true, email: emailClean, portal_cliente_id: pc.id }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (finalidade === 'recuperar_senha') {
      if (!senha || senha.length < 6) throw new Error('Senha inválida (mínimo 6 caracteres)');
      const { data: pc } = await sb.from('portal_clientes')
        .select('id, user_id, email').eq('cpf', cpfClean).maybeSingle();
      if (!pc?.user_id) throw new Error('Cadastro não encontrado para este CPF.');
      const { error: updErr } = await sb.auth.admin.updateUserById(pc.user_id, { password: senha });
      if (updErr) throw new Error('Erro ao atualizar senha: ' + updErr.message);
      await sb.from('portal_logs').insert({ portal_cliente_id: pc.id, acao: 'senha_redefinida_whatsapp' });
      return new Response(JSON.stringify({ ok: true, email: pc.email }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ ok: true }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ error: (e as Error).message }), {
      status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
