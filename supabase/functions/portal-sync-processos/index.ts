import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { ADVBOX_BASE } from '../_shared/advbox.ts';


const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

const norm = (s?: string | null) => String(s || '').replace(/\D/g, '');
const asText = (v: unknown) => (v === null || v === undefined ? '' : String(v).trim());
const firstText = (...values: unknown[]) => values.map(asText).find(Boolean) || null;

// CNJ válido: exatamente 20 dígitos (formato NNNNNNN-DD.AAAA.J.TR.OOOO).
function isCnjValido(numero?: string | null): boolean {
  return norm(numero).length === 20;
}

function fail(status: number, mensagem: string, codigo: string) {
  return new Response(JSON.stringify({ error: mensagem, code: codigo }), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

// Detecta processos arquivados/encerrados a partir das nomenclaturas reais do ADVBox
// (phase, stage, step, status). Ex.: "ARQUIVADO/ENCERRADO", "ARQUIVADO POR DESINTERESSE
// CLIENTE", "ARQUIVADO POR DETERMINAÇÃO JUDICIAL", step "ARQUIVAMENTO", "BAIXADO",
// "EXTINTO", "CANCELADO", "ANALISADO E NÃO DISTRIBUÍDO".
const RE_ARQUIVADO =
  /(arquiv|encerrad|baixa\b|baixad|extint|cancelad|desist|desinteresse|improced.*arquiv|nao distribuid|não distribuíd|nao distribuído)/i;

function semAcento(v: unknown) {
  return asText(v)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function isArquivado(lawsuit: any): boolean {
  const raw: any = lawsuit?.raw ?? {};
  const campos = [lawsuit?.status, lawsuit?.phase, raw?.stage, raw?.step, raw?.status, raw?.situation];
  return campos.some((c) => c && RE_ARQUIVADO.test(semAcento(c)));
}



function uniqueByAdvboxId(rows: any[]) {
  const map = new Map<string, any>();
  for (const row of rows ?? []) {
    const id = asText(row?.advbox_id);
    if (id && !map.has(id)) map.set(id, row);
  }
  return Array.from(map.values());
}

// Pagina lawsuits/movements sem limite fixo (evita cap de 1000 do PostgREST).
async function fetchAllPages<T = any>(
  sb: any,
  buildQuery: (from: number, to: number) => any,
  pageSize = 1000,
): Promise<T[]> {
  const acc: T[] = [];
  let from = 0;
  while (true) {
    const to = from + pageSize - 1;
    const { data, error } = await buildQuery(from, to);
    if (error) throw error;
    if (!data || data.length === 0) break;
    acc.push(...data);
    if (data.length < pageSize) break;
    from += pageSize;
  }
  return acc;
}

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

    const internalKey = req.headers.get('x-internal-key');
    const authHeader = req.headers.get('authorization') || '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    // Interno = x-internal-key OU Authorization com a service role (cron / funções internas).
    const isInternal = (internalKey && internalKey === SERVICE_KEY) || (!!token && token === SERVICE_KEY);


    let callerUserId: string | null = null;
    let isStaff = false;
    if (!isInternal) {
      if (!token) return fail(401, 'Sessão obrigatória', 'auth_missing');
      const { data: userData, error: userErr } = await sb.auth.getUser(token);
      callerUserId = userData?.user?.id ?? null;
      if (userErr || !callerUserId) return fail(401, 'Sessão inválida', 'auth_invalid');
      const { data: allowed } = await sb.rpc('is_approved', { _user_id: callerUserId });
      isStaff = allowed === true;
    }

    // Modo global (somente interno/cron ou equipe interna aprovada)
    if (body?.all === true) {
      if (!isInternal && !isStaff) return fail(403, 'Sem permissão', 'forbidden_all');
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
    if (!portal_cliente_id) return fail(400, 'portal_cliente_id obrigatório', 'missing_param');

    // O próprio cliente do Portal pode sincronizar SOMENTE o seu cadastro.
    if (!isInternal && !isStaff) {
      const { data: owner } = await sb
        .from('portal_clientes')
        .select('id, user_id')
        .eq('id', portal_cliente_id)
        .maybeSingle();
      if (!owner || owner.user_id !== callerUserId) {
        console.error('[portal-sync-processos] acesso negado', {
          etapa: 'autorizacao',
          user_id: callerUserId,
          portal_cliente_id,
          quando: new Date().toISOString(),
        });
        return fail(403, 'Sem permissão para sincronizar estes processos', 'forbidden_owner');
      }
    }

    const r = await syncCliente(sb, portal_cliente_id);

    return new Response(JSON.stringify({ ok: true, ...r }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e) {
    console.error('[portal-sync-processos] falha inesperada', {
      etapa: 'sync',
      erro: (e as Error)?.message,
      quando: new Date().toISOString(),
    });
    return fail(500, 'Não foi possível atualizar seus processos agora. Tente novamente em alguns instantes.', 'sync_error');
  }

});

/**
 * Extrai e valida o CNJ (NNNNNNN-DD.AAAA.J.TR.OOOO) de um processo interno do
 * ADVBox. Procura nas colunas conhecidas e, se não achar, varre TODO o payload
 * `raw` (descrição, título, pasta, observações, campos personalizados e dados
 * processuais). Devolve o CNJ formatado ou null.
 */
const RE_CNJ = /(\d{7})[.\-\s]?(\d{2})[.\-\s]?(\d{4})[.\-\s]?(\d)[.\-\s]?(\d{2})[.\-\s]?(\d{4})/;

function formatarCnj(digitos: string): string | null {
  if (digitos.length !== 20) return null;
  return `${digitos.slice(0, 7)}-${digitos.slice(7, 9)}.${digitos.slice(9, 13)}.${digitos.slice(13, 14)}.${digitos.slice(14, 16)}.${digitos.slice(16, 20)}`;
}

export function extrairCnj(lawsuit: any): string | null {
  const raw: any = lawsuit?.raw ?? {};
  const diretos = [
    lawsuit?.number,
    raw?.process_number,
    raw?.protocol_number,
    raw?.number,
    raw?.cnj,
    raw?.lawsuit_number,
  ];
  for (const v of diretos) {
    const cnj = formatarCnj(norm(v));
    if (cnj) return cnj;
  }
  // Varredura profunda: qualquer campo textual do processo interno.
  let texto = '';
  try {
    texto = JSON.stringify(raw ?? {});
  } catch {
    texto = '';
  }
  texto = `${asText(lawsuit?.name)} ${texto}`;
  const m = RE_CNJ.exec(texto);
  if (m) {
    const cnj = formatarCnj(m.slice(1).join(''));
    if (cnj) return cnj;
  }
  return null;
}

/**
 * Cascata de identificação do cliente no ADVBox:
 * 1) CPF  2) ID já vinculado  3) telefone  4) nome completo normalizado.
 * Devolve todos os IDs candidatos (o cliente pode ter mais de um cadastro).
 */
async function localizarClientesAdvbox(sb: any, pc: any) {
  const cpfNorm = norm(pc.cpf_digits || pc.cpf);
  const ids = new Set<string>();
  let origem = 'nenhum';
  let duplicado = false;

  const coletar = (rows: any[] | null | undefined) => {
    for (const r of rows ?? []) {
      const id = asText(r?.advbox_id);
      if (id) ids.add(id);
    }
  };

  if (cpfNorm.length === 11) {
    const { data } = await sb
      .from('advbox_clients')
      .select('advbox_id, name, cpf, cpf_digits, document, phone')
      .or(`cpf.eq.${cpfNorm},cpf_digits.eq.${cpfNorm},document.eq.${cpfNorm}`)
      .limit(20);
    coletar(data);
    if (ids.size) {
      origem = 'cpf';
      duplicado = ids.size > 1;
    }
  }

  if (!ids.size && pc.advbox_client_id) {
    ids.add(asText(pc.advbox_client_id));
    origem = 'id_vinculado';
  }

  const fone = norm(pc.whatsapp);
  if (!ids.size && fone.length >= 10) {
    const sufixo = fone.slice(-8);
    const { data } = await sb
      .from('advbox_clients')
      .select('advbox_id, name, phone')
      .ilike('phone', `%${sufixo}%`)
      .limit(20);
    coletar(data);
    if (ids.size) origem = 'telefone';
  }

  if (!ids.size && asText(pc.nome)) {
    const { data } = await sb
      .from('advbox_clients')
      .select('advbox_id, name')
      .ilike('name', `%${asText(pc.nome).replace(/[%,]/g, ' ')}%`)
      .limit(50);
    const alvo = semAcento(pc.nome);
    coletar((data ?? []).filter((c: any) => semAcento(c.name) === alvo));
    if (ids.size) origem = 'nome';
  }

  return { ids: Array.from(ids), origem, duplicado };
}



/**
 * Garante que os processos vinculados tenham andamentos no cache local.
 * Para os que estão sem nenhum movimento, busca direto no ADVBox
 * (`last_movements?lawsuit_id=`) e grava em advbox_movements — sem duplicar,
 * pois o upsert usa advbox_id como chave.
 */
async function garantirAndamentosNoCache(sb: any, lawsuitIds: number[]) {
  const token = Deno.env.get('ADVBOX_API_TOKEN');
  if (!token || !lawsuitIds.length) return;

  const { data: existentes } = await sb
    .from('advbox_movements')
    .select('lawsuit_id')
    .in('lawsuit_id', lawsuitIds);
  const comCache = new Set((existentes ?? []).map((m: any) => Number(m.lawsuit_id)));
  const faltando = lawsuitIds.filter((id) => !comCache.has(Number(id))).slice(0, 25);
  if (!faltando.length) return;

  for (const lid of faltando) {
    try {
      const resp = await fetch(`${ADVBOX_BASE}/last_movements?lawsuit_id=${lid}&limit=500`, {
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      });
      if (!resp.ok) continue;
      const json = await resp.json().catch(() => ({}));
      const items: any[] = json?.data ?? [];
      if (!items.length) continue;
      const porId = new Map<string, any>();
      for (const m of items) {
        const aid = m?.id ? String(m.id) : `pp-${lid}-${m?.date}-${asText(m?.description).slice(0, 32)}`;
        porId.set(aid, {
          advbox_id: aid,
          lawsuit_id: lid,
          date: m?.date ?? m?.created_at ?? null,
          type: m?.type ?? null,
          description: m?.description ?? m?.text ?? null,
          user_id: m?.user_id ?? null,
          user_name: m?.user ?? m?.user_name ?? null,
          source: 'portal-sync',
          raw: m,
        });
      }
      const { error } = await sb
        .from('advbox_movements')
        .upsert(Array.from(porId.values()), { onConflict: 'advbox_id' });
      if (error) console.error('[portal-sync-processos] cache andamentos', lid, error.message);
    } catch (e) {
      console.error('[portal-sync-processos] buscar andamentos no ADVBox', lid, (e as Error)?.message);
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
}

async function syncCliente(sb: any, portalClienteId: string) {

  const { data: pc, error: pcErr } = await sb
    .from('portal_clientes')
    .select('id, nome, cpf, cpf_digits, whatsapp, advbox_client_id')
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

  // 1) Localizar o(s) cadastros do cliente no ADVBox pela cascata:
  //    CPF -> ID já vinculado -> telefone -> nome completo normalizado.
  const { ids: candidatos, origem, duplicado } = await localizarClientesAdvbox(sb, pc);
  result.match_origem = origem;

  if (!candidatos.length) {
    result.status = duplicado ? 'duplicado' : 'nao_encontrado';
    result.mensagem = duplicado
      ? 'Duplicidade encontrada no ADVBox para este CPF'
      : 'Cliente não localizado no ADVBox';
    await marcarSync(sb, pc.id, result);
    return result;
  }

  const advboxClientId = candidatos[0];
  result.advbox_client_id = advboxClientId;
  result.advbox_client_ids = candidatos;

  await sb
    .from('portal_clientes')
    .update({ advbox_client_id: advboxClientId })
    .eq('id', pc.id);

  // 2) Buscar os processos internos do cliente no cache do ADVBox.
  // Não olhamos só o cadastro principal: varremos todos os IDs candidatos e
  // também os processos cujo customer_name bate com o nome normalizado.
  const cids = candidatos.map((c) => Number(c)).filter((n) => Number.isFinite(n));
  const lawsuits = await fetchAllPages<any>(sb, (from, to) =>
    sb
      .from('advbox_lawsuits')
      .select('*')
      .in('customer_id', cids)
      .order('updated_at', { ascending: false })
      .range(from, to),
  );

  const porNome = pc.nome
    ? await fetchAllPages<any>(sb, (from, to) =>
        sb
          .from('advbox_lawsuits')
          .select('*')
          .ilike('customer_name', `%${asText(pc.nome).replace(/[%,]/g, ' ')}%`)
          .order('updated_at', { ascending: false })
          .range(from, to),
      ).catch(() => [])
    : [];

  const uniqueLawsuits = uniqueByAdvboxId([
    ...(lawsuits ?? []),
    ...(porNome ?? []).filter((l: any) => semAcento(l.customer_name) === semAcento(pc.nome)),
  ]);

  // Filtro obrigatório: só processos com número CNJ válido. O CNJ é procurado em
  // TODOS os campos do processo (número, protocolo, título, pasta, observações,
  // campos personalizados e dados processuais dentro de raw).
  const cnjPorLawsuit = new Map<string, string>();
  for (const l of uniqueLawsuits) {
    const cnj = extrairCnj(l);
    if (cnj) cnjPorLawsuit.set(asText(l.advbox_id), cnj);
  }
  const cnjValidos = uniqueLawsuits.filter((l: any) => cnjPorLawsuit.has(asText(l.advbox_id)));

  if (!cnjValidos.length) {
    result.status = 'sem_processos';
    result.mensagem = 'Nenhum processo com CNJ válido encontrado para este cliente no ADVBox';
    await marcarSync(sb, pc.id, result);
    return result;
  }

  // Regra obrigatória: processos arquivados/encerrados NÃO vão para o Portal do Cliente.
  // Processos sem andamentos AINDA são vinculados (o Portal mostra situação e histórico vazio).
  const arquivados = cnjValidos.filter((l: any) => isArquivado(l));
  const processosComMov = cnjValidos.filter((l: any) => !isArquivado(l));
  result.arquivados_ocultos = arquivados.length;

  // Marca como arquivado o que já estava vinculado e hoje está encerrado.
  if (arquivados.length) {
    const ids = arquivados.map((l: any) => asText(l.advbox_id)).filter(Boolean);
    const { error: arqErr } = await sb
      .from('portal_processos_vinculados')
      .update({ arquivado: true })
      .eq('portal_cliente_id', pc.id)
      .in('advbox_process_id', ids);
    if (arqErr) console.error('[portal-sync-processos] marcar arquivados', arqErr);
  }

  if (!processosComMov.length) {
    result.status = 'sem_processos';
    result.mensagem = 'Cliente possui apenas processos arquivados/encerrados';
    await marcarSync(sb, pc.id, result);
    return result;
  }


  // 3) Upsert em portal_processos_vinculados
  const processoIdsPorLawsuit = new Map<number, string>(); // advbox_lawsuit_id -> portal_processos_vinculados.id

  for (const l of processosComMov) {
    const raw: any = l.raw ?? {};
    const advboxProcessId = asText(l.advbox_id);
    if (!advboxProcessId) continue;
    const numeroProcesso =
      cnjPorLawsuit.get(advboxProcessId) ??
      firstText(l.number, raw?.process_number, raw?.protocol_number);

    const nomeSimples = firstText(
      raw?.folder,
      l.name,
      raw?.type,
      l.area,
      numeroProcesso ? `Processo ${numeroProcesso}` : `Processo ADVBox ${advboxProcessId}`,
    );
    const upsertRow = {
      portal_cliente_id: pc.id,
      arquivado: false,
      advbox_process_id: advboxProcessId,

      advbox_client_id: advboxClientId,
      numero_processo: numeroProcesso,
      nome_simples: nomeSimples,
      tipo_acao: firstText(l.area, raw?.type, raw?.action, raw?.group),
      tribunal: firstText(l.court, raw?.court),
      vara: firstText(raw?.jurisdiction, raw?.court_district),
      comarca: firstText(raw?.district, raw?.city),
      parte_contraria: Array.isArray(raw?.opposing) ? raw.opposing[0]?.name ?? null : null,
      advogado_responsavel: firstText(l.responsible_name, raw?.responsible),
      status: firstText(l.status, l.phase, raw?.stage, raw?.status_closure, raw?.step),
      ultima_atualizacao: l.last_movement_at ?? l.updated_at ?? null,
      dados: { ...raw, advbox_lawsuit_id: advboxProcessId, cpf_cliente: cpfNorm, cnj: numeroProcesso },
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
    processoIdsPorLawsuit.set(Number(advboxProcessId), up.id);
    result.processos++;
  }

  // 4) Andamentos por lawsuit_id
  const lawsuitIds = Array.from(processoIdsPorLawsuit.keys());
  if (lawsuitIds.length) {
    // Processos recém-vinculados podem não ter andamentos no cache local
    // (o /last_movements global tem hard block). Buscamos direto no ADVBox.
    await garantirAndamentosNoCache(sb, lawsuitIds);

    // Busca todos os movements em lote (paginado, sem cortar em 1000).
    const movs = await fetchAllPages<any>(sb, (from, to) =>
      sb
        .from('advbox_movements')
        .select('*')
        .in('lawsuit_id', lawsuitIds)
        .order('date', { ascending: false })
        .range(from, to),
    );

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
    const vistosNoLote = new Set<string>();
    for (const m of movs ?? []) {
      const processoId = processoIdsPorLawsuit.get(Number(m.lawsuit_id));
      if (!processoId) continue;
      const advboxMovId = asText(m.advbox_id ?? m.id);
      if (!advboxMovId) continue;
      const key = `${processoId}|${advboxMovId}`;
      if (jaTem.has(key) || vistosNoLote.has(advboxMovId)) continue;
      vistosNoLote.add(advboxMovId);
      rows.push({
        processo_id: processoId,
        advbox_movement_id: advboxMovId,
        data_movimentacao: m.date,
        texto_original: firstText([m.type, m.description].filter(Boolean).join(' — '), m.description, m.type)?.slice(0, 4000),
      });
    }

    // Upsert em blocos de 200 para permitir re-sync sem erro de duplicidade.
    for (let i = 0; i < rows.length; i += 200) {
      const slice = rows.slice(i, i + 200);
      const { error } = await sb
        .from('portal_movimentacoes')
        .upsert(slice, { onConflict: 'advbox_movement_id' });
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

  // Registra/atualiza falha estruturada quando o cliente não terminou com processos.
  // Estados definitivos (sem CNJ / sem andamentos) NÃO são tratados como falha de vínculo:
  // são situações estruturais do ADVBox, não pendências de sincronização.
  const definitivos = new Set(['sem_processos', 'sem_andamentos']);
  const falhouReal = result.status !== 'ok' && !definitivos.has(result.status);
  try {
    if (falhouReal) {
      const { data: pc } = await sb
        .from('portal_clientes')
        .select('nome, cpf_digits')
        .eq('id', portalClienteId)
        .maybeSingle();
      await sb.from('portal_vinculo_falhas').insert({
        portal_cliente_id: portalClienteId,
        cliente_nome: pc?.nome ?? null,
        cpf_digits: pc?.cpf_digits ?? null,
        motivo: result.status || 'sync_pendente',
        detalhes: {
          mensagem: result.mensagem,
          advbox_client_id: result.advbox_client_id,
          processos: result.processos,
          andamentos: result.andamentos,
        },
      });
    } else {
      await sb
        .from('portal_vinculo_falhas')
        .update({ resolvido: true, resolvido_at: new Date().toISOString() })
        .eq('portal_cliente_id', portalClienteId)
        .eq('resolvido', false);
    }
  } catch (e) {
    console.error('[portal-sync-processos] registrar falha', e);
  }
}

