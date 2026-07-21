import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

function onlyDigits(s: string) { return (s || '').replace(/\D/g, ''); }
async function hashCode(code: string) {
  const buf = new TextEncoder().encode(code + ':portal-scd-2026');
  const d = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(d)).map(b => b.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const { cpf, whatsapp, code, nome, senha, finalidade = 'cadastro' } = await req.json();
    const cpfClean = onlyDigits(cpf);
    const waClean = onlyDigits(whatsapp);
    if (cpfClean.length !== 11) throw new Error('CPF inválido');
    if (!code || code.length !== 6) throw new Error('Código inválido');

    const sb = createClient(SUPABASE_URL, SERVICE_KEY);
    const code_hash = await hashCode(code);

    // Busca código ativo mais recente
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
      if (!senha || senha.length < 6) throw new Error('Senha inválida');
      if (!nome) throw new Error('Nome obrigatório');
      const email = `${cpfClean}@portal.scd.local`;

      // Verifica se CPF já registrado
      const { data: exist } = await sb.from('portal_clientes').select('id').eq('cpf', cpfClean).maybeSingle();
      if (exist) throw new Error('Este CPF já está cadastrado. Faça login ou recupere sua senha.');

      // Cria usuário auth
      const { data: authData, error: authErr } = await sb.auth.admin.createUser({
        email, password: senha, email_confirm: true,
        user_metadata: { full_name: nome, is_client: true, cpf: cpfClean },
      });
      if (authErr) throw new Error('Erro ao criar conta: ' + authErr.message);

      // Busca advbox_client_id por CPF
      const { data: advClient } = await sb.from('advbox_clients')
        .select('advbox_id')
        .eq('cpf_cnpj', cpfClean)
        .maybeSingle();

      const { data: pc, error: pcErr } = await sb.from('portal_clientes').insert({
        user_id: authData.user!.id,
        nome, cpf: cpfClean, whatsapp: waClean,
        advbox_client_id: advClient?.advbox_id ? String(advClient.advbox_id) : null,
        status: 'ativo',
        consentimento_lgpd: true,
        consentimento_at: new Date().toISOString(),
      }).select().single();
      if (pcErr) throw pcErr;

      await sb.from('portal_notif_prefs').insert({ portal_cliente_id: pc.id });
      await sb.from('portal_logs').insert({ portal_cliente_id: pc.id, acao: 'cadastro_concluido', detalhes: { advbox: !!advClient } });

      // Dispara sync inicial (não bloqueia)
      if (advClient?.advbox_id) {
        fetch(`${SUPABASE_URL}/functions/v1/portal-sync-processos`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${SERVICE_KEY}` },
          body: JSON.stringify({ portal_cliente_id: pc.id }),
        }).catch(() => {});
      }

      return new Response(JSON.stringify({ ok: true, email, portal_cliente_id: pc.id }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Recuperação de senha: só valida — o cliente redefine na próxima chamada
    return new Response(JSON.stringify({ ok: true, token: codigo.id }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ error: (e as Error).message }), {
      status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
