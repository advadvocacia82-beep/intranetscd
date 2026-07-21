import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

const norm = (s?: string | null) => String(s || '').replace(/\D/g, '');

/**
 * Sincroniza processos e andamentos do ADVBox para um cliente do Portal,
 * cruzando pelo CPF normalizado. Também suporta modo "all" para varrer
 * todos os clientes do portal.
 *
 * Body:
 *   { portal_cliente_id: uuid }              -> sincroniza 1 cliente
 *   { all: true }                            -> sincroniza todos
 */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const body = await req.json().catch(() => ({}));
    const sb = createClient(SUPABASE_URL, SERVICE_KEY);

    // Modo global
    if (body?.all === true) {
      const { data: clientes, error } = await sb
        .from('portal_clientes')
        .select('id, nome, cpf');
      if (error) throw error;

      const resumo = {
        clientes_analisados: 0,
        clientes_encontrados: 0,
        processos_vinculados: 0,
        andamentos_importados: 0,
        nao_encontrados: 0,
        erros: 0,
        detalhes: [] as any[],
      };

      for (const c of clientes ?? []) {
        resumo.clientes_analisados++;
        try {
          const r = await syncCliente(sb, c.id);
          if (r.advbox_client_id) resumo.clientes_encontrados++;
          else resumo.nao_encontrados++;
          resumo.processos_vinculados += r.processos;
          resumo.andamentos_importados += r.andamentos;
          resumo.detalhes.push({ cliente: c.nome, cpf: c.cpf, ...r });
        } catch (e: any) {
          resumo.erros++;
          resumo.detalhes.push({ cliente: c.nome, cpf: c.cpf, erro: e?.message });
        }
      }

      return new Response(JSON.stringify({ ok: true, ...resumo }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Modo individual
    const { portal_cliente_id } = body;
    if (!portal_cliente_id) throw new Error('portal_cliente_id obrigatório');

    const r = await syncCliente(sb, portal_cliente_id);
    return new Response(JSON.stringify({ ok: true, ...r }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e) {
    console.error('[portal-sync-processos]', e);
    return new Response(JSON.stringify({ error: (e as Error).message }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});

async function syncCliente(sb: any, portalClienteId: string) {
  const { data: pc, error: pcErr } = await sb
    .from('portal_clientes')
    .select('id, nome, cpf, advbox_client_id')
    .eq('id', portalClienteId)
    .single();
  if (pcErr || !pc) throw new Error('Cliente não encontrado no Portal');

  const cpfNorm = norm(pc.cpf);
  const result: any = {
    portal_cliente_id: pc.id,
    cpf_normalizado: cpfNorm,
    advbox_client_id: null as string | null,
    processos: 0,
    andamentos: 0,
    status: 'ok' as string,
    mensagem: '' as string,
  };

  // 1) Localizar advbox_client_id (persistente ou por CPF/document)
  let advboxClientId: string | null = pc.advbox_client_id || null;
  let duplicado = false;
  if (!advboxClientId && cpfNorm) {
    // Busca em cpf ou document — ambos gravam CPF normalizado
    const { data: matches } = await sb
      .from('advbox_clients')
      .select('advbox_id, name, cpf, document')
      .or(`cpf.eq.${cpfNorm},document.eq.${cpfNorm}`)
      .limit(5);

    const distintos = Array.from(
      new Set((matches ?? []).map((m: any) => String(m.advbox_id))),
    );
    if (distintos.length === 1) {
      advboxClientId = distintos[0];
      await sb
        .from('portal_clientes')
        .update({ advbox_client_id: advboxClientId })
        .eq('id', pc.id);
    } else if (distintos.length > 1) {
      duplicado = true;
    }
  }

  if (!advboxClientId) {
    result.status = duplicado ? 'duplicado' : 'nao_encontrado';
    result.mensagem = duplicado
      ? 'Duplicidade encontrada no ADVBox para este CPF'
      : 'Cliente não localizado no ADVBox';
    await marcarSync(sb, pc.id, result);
    return result;
  }
  result.advbox_client_id = advboxClientId;

  // 2) Buscar todos os processos deste cliente no cache local
  const cid = Number(advboxClientId);
  const { data: lawsuits, error: lsErr } = await sb
    .from('advbox_lawsuits')
    .select('*')
    .eq('customer_id', cid);
  if (lsErr) throw lsErr;

  if (!lawsuits?.length) {
    result.status = 'sem_processos';
    result.mensagem = 'Nenhum processo encontrado para este CPF';
    await marcarSync(sb, pc.id, result);
    return result;
  }

  // 3) Upsert em portal_processos_vinculados
  const processoIdsPorLawsuit = new Map<number, string>(); // advbox_lawsuit_id -> portal_processos_vinculados.id
  for (const l of lawsuits) {
    const raw: any = l.raw ?? {};
    const advboxProcessId = String(l.advbox_id);
    const upsertRow = {
      portal_cliente_id: pc.id,
      advbox_process_id: advboxProcessId,
      advbox_client_id: advboxClientId,
      numero_processo: l.number ?? raw?.number ?? null,
      nome_simples: raw?.folder ?? l.name ?? null,
      tipo_acao: l.area ?? raw?.action ?? null,
      tribunal: l.court ?? raw?.court ?? null,
      vara: raw?.jurisdiction ?? null,
      comarca: raw?.district ?? null,
      parte_contraria: Array.isArray(raw?.opposing) ? raw.opposing[0]?.name ?? null : null,
      advogado_responsavel: l.responsible_name ?? null,
      status: l.status ?? l.phase ?? null,
      ultima_atualizacao: l.last_movement_at ?? l.updated_at ?? null,
      dados: raw,
    };
    const { data: up, error: upErr } = await sb
      .from('portal_processos_vinculados')
      .upsert(upsertRow, { onConflict: 'portal_cliente_id,advbox_process_id' })
      .select('id')
      .single();
    if (upErr) {
      console.error('[portal-sync-processos] upsert processo falhou', upErr);
      continue;
    }
    processoIdsPorLawsuit.set(Number(l.advbox_id), up.id);
    result.processos++;
  }

  // 4) Andamentos por lawsuit_id
  const lawsuitIds = Array.from(processoIdsPorLawsuit.keys());
  if (lawsuitIds.length) {
    // Busca todos os movements em lote
    const { data: movs } = await sb
      .from('advbox_movements')
      .select('*')
      .in('lawsuit_id', lawsuitIds)
      .order('date', { ascending: false });

    // IDs já sincronizados no portal para estes processos (para dedupe)
    const portalProcIds = Array.from(processoIdsPorLawsuit.values());
    const { data: existentes } = await sb
      .from('portal_movimentacoes')
      .select('advbox_movement_id, processo_id')
      .in('processo_id', portalProcIds);
    const jaTem = new Set(
      (existentes ?? [])
        .map((e: any) => `${e.processo_id}|${e.advbox_movement_id}`)
        .filter((k: string) => !k.endsWith('|null')),
    );

    const rows: any[] = [];
    for (const m of movs ?? []) {
      const processoId = processoIdsPorLawsuit.get(Number(m.lawsuit_id));
      if (!processoId) continue;
      const advboxMovId = String(m.advbox_id ?? m.id);
      const key = `${processoId}|${advboxMovId}`;
      if (jaTem.has(key)) continue;
      rows.push({
        processo_id: processoId,
        advbox_movement_id: advboxMovId,
        data_movimentacao: m.date,
        texto_original: [m.type, m.description].filter(Boolean).join(' — ').slice(0, 4000),
      });
    }

    // Insert em blocos de 200
    for (let i = 0; i < rows.length; i += 200) {
      const slice = rows.slice(i, i + 200);
      const { error } = await sb.from('portal_movimentacoes').insert(slice);
      if (error) {
        console.error('[portal-sync-processos] insert andamentos falhou', error);
      } else {
        result.andamentos += slice.length;
      }
    }
  }

  result.mensagem = `Cliente vinculado: ${result.processos} processos e ${result.andamentos} andamentos importados.`;
  await marcarSync(sb, pc.id, result);
  return result;
}

async function marcarSync(sb: any, portalClienteId: string, result: any) {
  await sb
    .from('portal_clientes')
    .update({
      ultima_sincronizacao_advbox: new Date().toISOString(),
      status_sincronizacao: result.status,
      ultima_sync_resultado: {
        advbox_client_id: result.advbox_client_id,
        processos: result.processos,
        andamentos: result.andamentos,
        mensagem: result.mensagem,
      },
    })
    .eq('id', portalClienteId);

  await sb.from('portal_logs').insert({
    portal_cliente_id: portalClienteId,
    acao: 'sync_processos',
    detalhes: result,
  });
}
