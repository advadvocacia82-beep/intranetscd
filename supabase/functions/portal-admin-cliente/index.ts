import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ZAPI_INSTANCE = Deno.env.get('ZAPI_INSTANCE_ID')!;
const ZAPI_TOKEN = Deno.env.get('ZAPI_TOKEN')!;
const ZAPI_CLIENT_TOKEN = Deno.env.get('ZAPI_CLIENT_TOKEN')!;

const onlyDigits = (s: string) => (s || '').replace(/\D/g, '');

async function sendWa(phone: string, message: string) {
  const p = onlyDigits(phone);
  const finalPhone = p.length === 11 ? `55${p}` : p.startsWith('55') ? p : `55${p}`;
  if (!ZAPI_INSTANCE || !ZAPI_TOKEN || !ZAPI_CLIENT_TOKEN) {
    throw new Error('Z-API do escritório não configurada');
  }
  const response = await fetch(`https://api.z-api.io/instances/${ZAPI_INSTANCE}/token/${ZAPI_TOKEN}/send-text`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Client-Token': ZAPI_CLIENT_TOKEN },
    body: JSON.stringify({ phone: finalPhone, message }),
  });
  const text = await response.text();
  let data: any = {};
  try { data = text ? JSON.parse(text) : {}; } catch { data = { raw: text }; }
  const ok = response.ok && !data?.error && !data?.message?.includes?.('Error');
  if (!ok) {
    console.error('[portal-admin-cliente] Z-API envio falhou', response.status, data);
    throw new Error(`Falha ao enviar WhatsApp pela Z-API (${response.status})`);
  }
  return data;
}

function portalLoginMessage(cliente: any, tempPass?: string) {
  const PORTAL_URL = 'https://intranetscd.lovable.app/portal-cliente/login';
  const cpf = onlyDigits(cliente.cpf);
  return [
    `Olá ${cliente.nome}! 👋`,
    ``,
    `Seus dados de acesso ao *Portal do Cliente ScD Advocacia*:`,
    ``,
    `🔗 Link: ${PORTAL_URL}`,
    cliente.email ? `📧 E-mail: ${cliente.email}` : null,
    cpf ? `🆔 CPF: ${cpf}` : null,
    tempPass ? `🔐 Senha temporária: *${tempPass}*` : null,
    ``,
    `Você pode entrar com *e-mail + senha* ou *CPF + senha*.`,
    tempPass ? `Troque a senha após o primeiro acesso.` : null,
    ``,
    `Qualquer dúvida, é só responder por aqui.`,
  ].filter(Boolean).join('\n');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const sb = createClient(SUPABASE_URL, SERVICE_KEY);
    const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
    if (!token) throw new Error('Sessão obrigatória');
    const { data: userData, error: userErr } = await sb.auth.getUser(token);
    const userId = userData?.user?.id;
    if (userErr || !userId) throw new Error('Sessão inválida');
    const { data: allowed, error: allowedErr } = await sb.rpc('is_approved', { _user_id: userId });
    if (allowedErr || allowed !== true) throw new Error('Sem permissão para administrar clientes');

    const body = await req.json();
    const { action, id } = body;

    if (action === 'create') {
      const cpf = onlyDigits(body.cpf);
      const wa = onlyDigits(body.whatsapp);
      if (!body.nome || cpf.length !== 11 || wa.length < 10) throw new Error('Dados inválidos');
      const email = body.email || `${cpf}@portal.scd.local`;
      const tempPass = Math.random().toString(36).slice(-10) + 'A1!';

      // Se CPF ou e-mail já existir, reaproveita o cadastro: atualiza dados, reseta senha e reenvia login por WhatsApp.
      const { data: existByCpf } = await sb.from('portal_clientes').select('*').eq('cpf', cpf).maybeSingle();
      const { data: existByEmail } = !existByCpf
        ? await sb.from('portal_clientes').select('*').eq('email', email).maybeSingle()
        : { data: null } as any;
      const existing: any = existByCpf || existByEmail;
      if (existing) {
        // Idempotência: se já houve reaproveitamento/envio de login recente (janela de 10 min),
        // não gera novo convite, não reseta senha e não reenvia WhatsApp.
        const dedupWindow = new Date(Date.now() - 10 * 60 * 1000).toISOString();
        const { data: recentLog } = await sb
          .from('portal_logs')
          .select('id, acao, created_at')
          .eq('portal_cliente_id', existing.id)
          .in('acao', ['reaproveitado_por_admin', 'dados_login_enviados_zapi', 'criado_por_admin'])
          .gte('created_at', dedupWindow)
          .order('created_at', { ascending: false })
          .limit(1);

        if (recentLog && recentLog.length > 0) {
          return new Response(
            JSON.stringify({
              ok: true, id: existing.id, reused: true, preserved: true, idempotent: true,
              skipped_reason: 'convite_recente',
              last_action_at: recentLog[0].created_at,
            }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
          );
        }

        // Reaproveita SEM alterar nome/e-mail/whatsapp já cadastrados.
        // Reseta senha e reenvia login apenas quando não há convite recente.
        if (existing.user_id) {
          await sb.auth.admin.updateUserById(existing.user_id, {
            password: tempPass, email_confirm: true,
          }).catch(() => {});
        }
        await sb.from('portal_logs').insert({
          portal_cliente_id: existing.id,
          acao: 'reaproveitado_por_admin',
          detalhes: { motivo: existByCpf ? 'cpf_existente' : 'email_existente', preservou_dados: true },
        } as any);
        try {
          await sendWa(existing.whatsapp || wa, portalLoginMessage(existing, tempPass));
        } catch (e) { console.error('[create/reuse] sendWa falhou', e); }
        // Reforça sync em background após reaproveitamento.
        fetch(`${SUPABASE_URL}/functions/v1/portal-sync-processos`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-internal-key': SERVICE_KEY },
          body: JSON.stringify({ portal_cliente_id: existing.id }),
        }).catch(() => {});
        return new Response(JSON.stringify({ ok: true, id: existing.id, reused: true, preserved: true }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      let authUserId: string | null = null;
      const { data: auth, error: authErr } = await sb.auth.admin.createUser({
        email, password: tempPass, email_confirm: true,
        user_metadata: { full_name: body.nome, is_client: true, cpf },
      });
      if (authErr) {
        const msg = (authErr as any)?.message || '';
        const code = (authErr as any)?.code || '';
        if (code === 'email_exists' || /already.*registered|exists/i.test(msg)) {
          // Reaproveita auth user órfão (sem portal_clientes vinculado)
          let foundId: string | null = null;
          for (let page = 1; page <= 20 && !foundId; page++) {
            const { data: list, error: listErr } = await sb.auth.admin.listUsers({ page, perPage: 200 });
            if (listErr) break;
            const u = list.users.find((x: any) => (x.email || '').toLowerCase() === email.toLowerCase());
            if (u) foundId = u.id;
            if (!list.users.length || list.users.length < 200) break;
          }
          if (!foundId) throw new Error('E-mail já registrado; não foi possível reaproveitar a conta.');
          const { error: updErr } = await sb.auth.admin.updateUserById(foundId, {
            password: tempPass,
            email_confirm: true,
            user_metadata: { full_name: body.nome, is_client: true, cpf },
          });
          if (updErr) throw updErr;
          authUserId = foundId;
        } else {
          throw authErr;
        }
      } else {
        authUserId = auth.user!.id;
      }

      const { data: pc, error: pcErr } = await sb.from('portal_clientes').insert({
        user_id: authUserId, nome: body.nome, cpf, whatsapp: wa, email,
        status: 'ativo', consentimento_lgpd: false,
      } as any).select().single();
      if (pcErr) throw pcErr;

      await sb.from('portal_notif_prefs').insert({ portal_cliente_id: pc.id } as any);
      await sb.from('portal_logs').insert({ portal_cliente_id: pc.id, acao: 'criado_por_admin', detalhes: {} } as any);
      await sb.from('portal_clientes').update({ status_sincronizacao: 'pendente' }).eq('id', pc.id);

      await sendWa(wa, portalLoginMessage({ nome: body.nome, email, cpf }, tempPass));

      // Fire-and-forget: sincroniza processos do ADVBox em background para exibir imediatamente após primeiro acesso.
      fetch(`${SUPABASE_URL}/functions/v1/portal-sync-processos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-internal-key': SERVICE_KEY },
        body: JSON.stringify({ portal_cliente_id: pc.id }),
      })
        .then(() =>
          fetch(`${SUPABASE_URL}/functions/v1/gerar-explicacoes`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${SERVICE_KEY}` },
            body: JSON.stringify({ portal_cliente_id: pc.id }),
          }),
        )
        .catch((err) => console.error('[portal-admin-cliente] auto-sync falhou', err));

      return new Response(JSON.stringify({ ok: true, id: pc.id }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    if (!id) throw new Error('id obrigatório');
    const { data: cliente } = await sb.from('portal_clientes').select('*').eq('id', id).maybeSingle();
    if (!cliente) throw new Error('Cliente não encontrado');

    if (action === 'update') {
      const patch: any = {};
      ['nome', 'email', 'observacoes'].forEach(k => { if (body[k] !== undefined) patch[k] = body[k]; });
      if (body.cpf) patch.cpf = onlyDigits(body.cpf);
      if (body.whatsapp) patch.whatsapp = onlyDigits(body.whatsapp);
      await sb.from('portal_clientes').update(patch).eq('id', id);
      await sb.from('portal_logs').insert({ portal_cliente_id: id, acao: 'atualizado_por_admin', detalhes: patch } as any);
    } else if (action === 'block') {
      await sb.from('portal_clientes').update({ bloqueado: true, bloqueado_motivo: body.motivo || null } as any).eq('id', id);
      await sb.from('portal_logs').insert({ portal_cliente_id: id, acao: 'bloqueado', detalhes: { motivo: body.motivo } } as any);
    } else if (action === 'unblock') {
      await sb.from('portal_clientes').update({ bloqueado: false, bloqueado_motivo: null } as any).eq('id', id);
      await sb.from('portal_logs').insert({ portal_cliente_id: id, acao: 'desbloqueado', detalhes: {} } as any);
    } else if (action === 'reset_password') {
      const tempPass = Math.random().toString(36).slice(-10) + 'A1!';
      await sb.auth.admin.updateUserById(cliente.user_id, { password: tempPass });
      await sb.from('portal_logs').insert({ portal_cliente_id: id, acao: 'senha_redefinida_por_admin', detalhes: {} } as any);
      await sendWa(cliente.whatsapp, `Olá ${cliente.nome}!\n\nSua nova senha temporária do Portal do Cliente ScD Advocacia é:\n\n*${tempPass}*\n\nTroque no primeiro acesso.`);
    } else if (action === 'send_login_info') {
      if (!cliente.whatsapp) throw new Error('Cliente sem WhatsApp cadastrado');
      const tempPass = Math.random().toString(36).slice(-10) + 'A1!';
      await sb.auth.admin.updateUserById(cliente.user_id, { password: tempPass });
      const zapi = await sendWa(cliente.whatsapp, portalLoginMessage(cliente, tempPass));
      await sb.from('portal_logs').insert({
        portal_cliente_id: id,
        acao: 'dados_login_enviados_zapi',
        detalhes: { canal: 'z-api', messageId: zapi?.messageId || zapi?.id || zapi?.zaapId || null },
      } as any);
      return new Response(JSON.stringify({ ok: true, sent: true }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    } else if (action === 'sync_processos') {
      // Executa e aguarda a sincronização individual para retornar o resultado real ao painel.
      const syncResp = await fetch(`${SUPABASE_URL}/functions/v1/portal-sync-processos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-internal-key': SERVICE_KEY },
        body: JSON.stringify({ portal_cliente_id: id }),
      });
      const syncText = await syncResp.text();
      let syncData: any = {};
      try { syncData = syncText ? JSON.parse(syncText) : {}; } catch { syncData = { raw: syncText }; }
      if (!syncResp.ok || syncData?.error) {
        throw new Error(syncData?.error || `Falha ao sincronizar processos (${syncResp.status})`);
      }
      await sb.from('portal_logs').insert({ portal_cliente_id: id, acao: 'sync_concluido', detalhes: syncData } as any);
      return new Response(JSON.stringify({ ok: true, sync: syncData }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    } else if (action === 'delete') {
      await sb.auth.admin.deleteUser(cliente.user_id).catch(() => {});
      await sb.from('portal_clientes').delete().eq('id', id);
      await sb.from('portal_logs').insert({ acao: 'cliente_excluido', detalhes: { nome: cliente.nome, cpf: cliente.cpf } } as any);
    } else {
      throw new Error('Ação desconhecida');
    }

    return new Response(JSON.stringify({ ok: true }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ error: (e as Error).message }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }
});
