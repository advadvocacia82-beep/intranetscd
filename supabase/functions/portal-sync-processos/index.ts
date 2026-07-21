import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ADVBOX_TOKEN = Deno.env.get('ADVBOX_API_TOKEN')!;

// Traz processos do ADVBox para um portal_cliente
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const { portal_cliente_id } = await req.json();
    if (!portal_cliente_id) throw new Error('portal_cliente_id obrigatório');
    const sb = createClient(SUPABASE_URL, SERVICE_KEY);

    const { data: pc } = await sb.from('portal_clientes').select('*').eq('id', portal_cliente_id).single();
    if (!pc) throw new Error('Cliente não encontrado');

    // Se não tem advbox_client_id, tenta descobrir por CPF
    let advboxClientId = pc.advbox_client_id;
    if (!advboxClientId) {
      const { data: adv } = await sb.from('advbox_clients').select('advbox_id').eq('cpf_cnpj', pc.cpf).maybeSingle();
      if (adv?.advbox_id) {
        advboxClientId = String(adv.advbox_id);
        await sb.from('portal_clientes').update({ advbox_client_id: advboxClientId }).eq('id', pc.id);
      }
    }

    if (!advboxClientId) {
      return new Response(JSON.stringify({ ok: true, processos: 0, mensagem: 'CPF ainda não vinculado no ADVBox' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Busca processos deste cliente no cache local advbox_lawsuits
    const { data: lawsuits } = await sb.from('advbox_lawsuits')
      .select('*')
      .filter('dados_json->customers', 'cs', `[{"id":${advboxClientId}}]`)
      .limit(200);

    let count = 0;
    for (const l of (lawsuits ?? [])) {
      const dados: any = (l as any).dados_json ?? {};
      const upsertData = {
        portal_cliente_id: pc.id,
        advbox_process_id: String((l as any).advbox_id ?? (l as any).id),
        advbox_client_id: advboxClientId,
        numero_processo: (l as any).process_number ?? dados?.number ?? null,
        nome_simples: dados?.folder ?? dados?.action ?? null,
        tipo_acao: dados?.action ?? null,
        tribunal: dados?.court ?? null,
        vara: dados?.jurisdiction ?? null,
        comarca: dados?.district ?? null,
        parte_contraria: (Array.isArray(dados?.opposing) ? dados.opposing[0]?.name : null) ?? null,
        advogado_responsavel: (Array.isArray(dados?.lawyers) ? dados.lawyers[0]?.name : null) ?? null,
        status: (l as any).status ?? dados?.status ?? null,
        ultima_atualizacao: (l as any).updated_at ?? null,
        dados,
      };
      await sb.from('portal_processos_vinculados').upsert(upsertData, { onConflict: 'portal_cliente_id,advbox_process_id' });
      count++;
    }

    await sb.from('portal_logs').insert({ portal_cliente_id: pc.id, acao: 'sync_processos', detalhes: { count } });

    return new Response(JSON.stringify({ ok: true, processos: count }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ error: (e as Error).message }), {
      status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
