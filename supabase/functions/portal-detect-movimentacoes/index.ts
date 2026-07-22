import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ZAPI_INSTANCE = Deno.env.get('ZAPI_INSTANCE_ID')!;
const ZAPI_TOKEN = Deno.env.get('ZAPI_TOKEN')!;
const ZAPI_CLIENT_TOKEN = Deno.env.get('ZAPI_CLIENT_TOKEN')!;

// Detecta novas movimentações em processos vinculados ao portal.
// Fonte primária: public.processo_andamentos (por numero_processo).
// Para cada nova: insere em portal_movimentacoes, dispara tradução via IA
// e — se o cliente permitir — envia notificação no WhatsApp.
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const body = await req.json().catch(() => ({} as any));
    const onlyClienteId: string | undefined = body?.portal_cliente_id;
    const sb = createClient(SUPABASE_URL, SERVICE_KEY);

    // Todos processos vinculados (opcionalmente filtrados por cliente)
    let q = sb.from('portal_processos_vinculados').select('id, portal_cliente_id, numero_processo').not('numero_processo', 'is', null);
    if (onlyClienteId) q = q.eq('portal_cliente_id', onlyClienteId);
    const { data: vinculos, error: vinErr } = await q;
    if (vinErr) throw vinErr;

    let novasTotal = 0;
    let enviadasWa = 0;

    for (const v of vinculos ?? []) {
      // Busca andamentos existentes desse processo
      const { data: ands } = await sb
        .from('processo_andamentos')
        .select('id, data_movimentacao, descricao, tipo')
        .eq('numero_processo', v.numero_processo)
        .order('data_movimentacao', { ascending: false })
        .limit(50);

      if (!ands?.length) continue;

      // IDs já sincronizados p/ este processo
      const { data: existentes } = await sb
        .from('portal_movimentacoes')
        .select('advbox_movement_id')
        .eq('processo_id', v.id);
      const jaTem = new Set((existentes ?? []).map((e: any) => e.advbox_movement_id).filter(Boolean));

      const novas = ands.filter((a: any) => !jaTem.has(String(a.id)));
      if (!novas.length) continue;

      // Insere novas em portal_movimentacoes
      const rows = novas.map((a: any) => ({
        processo_id: v.id,
        advbox_movement_id: String(a.id),
        data_movimentacao: a.data_movimentacao,
        texto_original: [a.tipo, a.descricao].filter(Boolean).join(' — ').slice(0, 4000),
      }));
      const { data: inseridas } = await sb.from('portal_movimentacoes').insert(rows).select('id, texto_original, data_movimentacao');

      novasTotal += inseridas?.length ?? 0;

      // Preferências de notificação do cliente
      const { data: prefs } = await sb
        .from('portal_notif_prefs')
        .select('*')
        .eq('portal_cliente_id', v.portal_cliente_id)
        .maybeSingle();
      const { data: cliente } = await sb
        .from('portal_clientes')
        .select('nome, whatsapp, status')
        .eq('id', v.portal_cliente_id)
        .maybeSingle();

      // Traduz somente a última movimentação oficial do tribunal.
      const ultimaInserida = [...(inseridas ?? [])].sort(
        (a: any, b: any) => new Date(b.data_movimentacao || 0).getTime() - new Date(a.data_movimentacao || 0).getTime(),
      )[0];
      if (ultimaInserida) {
        let timer: ReturnType<typeof setTimeout> | undefined;
        try {
          const ctrl = new AbortController();
          timer = setTimeout(() => ctrl.abort(), 9000);
          const tr = await fetch(`${SUPABASE_URL}/functions/v1/portal-traduzir-movimentacao`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${SERVICE_KEY}` },
            body: JSON.stringify({ movimentacao_id: ultimaInserida.id }),
            signal: ctrl.signal,
          });
          clearTimeout(timer);
          timer = undefined;
          const trJson = await tr.json().catch(() => ({}));

          // Envia WA se cliente ativo, aceita e (importante || receber_todas)
          const podeNotificar =
            cliente?.status === 'ativo' &&
            cliente?.whatsapp &&
            (prefs?.receber_todas ?? true) &&
            (!prefs?.so_importantes || trJson?.importante === true);

          if (podeNotificar) {
            const nome = cliente?.nome ?? 'Cliente';
            const linha1 = trJson?.o_que_aconteceu ?? 'Há uma novidade no seu processo.';
            const linha2 = trJson?.o_que_significa ?? '';
            const acao = trJson?.precisa_acao && trJson?.proximo_passo ? `\n\n📌 *Próximo passo:* ${trJson.proximo_passo}` : '';
            const msg = `Olá, ${nome}. 👋\n\nHá uma atualização no seu processo *${v.numero_processo ?? ''}*:\n\n${linha1}${linha2 ? `\n${linha2}` : ''}${acao}\n\nAcesse o Portal do Cliente para ver mais detalhes.`;

            const phone = (cliente!.whatsapp!.replace(/\D/g, '')).replace(/^(?!55)/, '55');
            const resp = await fetch(`https://api.z-api.io/instances/${ZAPI_INSTANCE}/token/${ZAPI_TOKEN}/send-text`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'Client-Token': ZAPI_CLIENT_TOKEN },
              body: JSON.stringify({ phone, message: msg }),
            });
            const ok = resp.ok;
            await sb.from('portal_movimentacoes').update({
              enviada_whatsapp: ok,
              status_whatsapp: ok ? 'enviado' : `erro: ${resp.status}`,
              enviada_at: new Date().toISOString(),
            }).eq('id', ultimaInserida.id);
            if (ok) enviadasWa++;
          }
        } catch (err) {
          console.error('erro tradução/wa mov', ultimaInserida.id, err);
        } finally {
          if (timer) clearTimeout(timer);
        }
      }

      await sb.from('portal_logs').insert({
        portal_cliente_id: v.portal_cliente_id,
        acao: 'detect_movimentacoes',
        detalhes: { processo: v.numero_processo, novas: inseridas?.length ?? 0 },
      });
    }

    return new Response(JSON.stringify({ ok: true, novas: novasTotal, whatsapp: enviadasWa }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ error: (e as Error).message }), {
      status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
