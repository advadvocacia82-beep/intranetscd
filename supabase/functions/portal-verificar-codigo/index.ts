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

function friendly(msg: string): string {
  const m = (msg || '').toLowerCase();
  if (m.includes('código expirado') || m.includes('expirado')) return 'Código expirado. Solicite outro.';
  if (m.includes('código incorreto') || m.includes('incorreto')) return 'Código inválido.';
  if (m.includes('excesso de tentativas')) return 'Excesso de tentativas. Solicite outro código.';
  if (m.includes('cpf inválido')) return 'CPF inválido.';
  if (m.includes('e-mail inválido') || m.includes('email inválido')) return 'E-mail inválido.';
  if (m.includes('senha inválida')) return 'Senha inválida (mínimo 6 caracteres).';
  if (m.includes('já está cadastrado') || m.includes('já está em uso') || m.includes('already been registered')) {
    return 'Este CPF ou e-mail já está cadastrado. Faça login ou redefina sua senha.';
  }
  return 'Não foi possível concluir seu cadastro. Tente novamente.';
}

async function findAuthUserByEmail(sb: any, email: string): Promise<string | null> {
  // paginate through admin users looking for email (case-insensitive)
  const target = email.toLowerCase();
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 200 });
    if (error) return null;
    const users = data?.users || [];
    const found = users.find((u: any) => (u.email || '').toLowerCase() === target);
    if (found) return found.id;
    if (users.length < 200) return null;
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const respond = (status: number, body: Record<string, unknown>) =>
    new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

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

      // CPF já cadastrado no portal
      const { data: existCpf } = await sb.from('portal_clientes').select('id').eq('cpf', cpfClean).maybeSingle();
      if (existCpf) throw new Error('Este CPF já está cadastrado. Faça login ou redefina sua senha.');

      // E-mail já cadastrado no portal
      const { data: existEmail } = await sb.from('portal_clientes')
        .select('id').ilike('email', emailClean).maybeSingle();
      if (existEmail) throw new Error('Este e-mail já está em uso. Faça login ou redefina sua senha.');

      // Criar (ou reaproveitar) usuário de auth
      let userId: string | null = null;
      const { data: authData, error: authErr } = await sb.auth.admin.createUser({
        email: emailClean, password: senha, email_confirm: true,
        user_metadata: { full_name: nome, is_client: true, cpf: cpfClean },
      });

      if (authErr) {
        const msg = (authErr.message || '').toLowerCase();
        const alreadyExists = msg.includes('already') || msg.includes('registered') || msg.includes('exists');
        if (!alreadyExists) {
          console.error('[portal-verificar-codigo] createUser failed:', authErr);
          throw new Error('Não foi possível concluir seu cadastro. Tente novamente.');
        }
        // Reaproveita conta órfã (auth existe, portal_clientes não)
        const existingId = await findAuthUserByEmail(sb, emailClean);
        if (!existingId) {
          console.error('[portal-verificar-codigo] auth user exists mas não localizado:', emailClean);
          throw new Error('Este e-mail já está em uso. Faça login ou redefina sua senha.');
        }
        const { error: updErr } = await sb.auth.admin.updateUserById(existingId, {
          password: senha,
          email_confirm: true,
          user_metadata: { full_name: nome, is_client: true, cpf: cpfClean },
        });
        if (updErr) {
          console.error('[portal-verificar-codigo] updateUserById failed:', updErr);
          throw new Error('Não foi possível concluir seu cadastro. Tente novamente.');
        }
        userId = existingId;
      } else {
        userId = authData.user!.id;
      }

      const { data: advClient } = await sb.from('advbox_clients')
        .select('advbox_id').eq('cpf_cnpj', cpfClean).maybeSingle();

      const { data: pc, error: pcErr } = await sb.from('portal_clientes').insert({
        user_id: userId,
        nome, cpf: cpfClean, whatsapp: waClean, email: emailClean,
        advbox_client_id: advClient?.advbox_id ? String(advClient.advbox_id) : null,
        status: 'ativo', whatsapp_verificado: true,
        consentimento_lgpd: true, consentimento_at: new Date().toISOString(),
      }).select().single();
      if (pcErr) {
        console.error('[portal-verificar-codigo] insert portal_clientes failed:', pcErr);
        throw new Error('Não foi possível concluir seu cadastro. Tente novamente.');
      }

      await sb.from('portal_notif_prefs').insert({ portal_cliente_id: pc.id });
      await sb.from('portal_logs').insert({ portal_cliente_id: pc.id, acao: 'cadastro_concluido', detalhes: { advbox: !!advClient } });

      if (advClient?.advbox_id) {
        fetch(`${SUPABASE_URL}/functions/v1/portal-sync-processos`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${SERVICE_KEY}` },
          body: JSON.stringify({ portal_cliente_id: pc.id }),
        }).catch(() => {});
      }

      return respond(200, { ok: true, email: emailClean, portal_cliente_id: pc.id });
    }

    if (finalidade === 'recuperar_senha') {
      if (!senha || senha.length < 6) throw new Error('Senha inválida (mínimo 6 caracteres)');
      const { data: pc } = await sb.from('portal_clientes')
        .select('id, user_id, email').eq('cpf', cpfClean).maybeSingle();
      if (!pc?.user_id) throw new Error('Cadastro não encontrado para este CPF.');
      const { error: updErr } = await sb.auth.admin.updateUserById(pc.user_id, { password: senha });
      if (updErr) {
        console.error('[portal-verificar-codigo] recuperar_senha update failed:', updErr);
        throw new Error('Não foi possível redefinir sua senha. Tente novamente.');
      }
      await sb.from('portal_logs').insert({ portal_cliente_id: pc.id, acao: 'senha_redefinida_whatsapp' });
      return respond(200, { ok: true, email: pc.email });
    }

    return respond(200, { ok: true });
  } catch (e) {
    const raw = (e as Error).message || '';
    console.error('[portal-verificar-codigo] error:', raw);
    // Devolve 200 com error amigável + detail com o motivo real (para diagnóstico do cliente/escritório).
    return new Response(JSON.stringify({ error: friendly(raw), detail: raw }), {
      status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});

