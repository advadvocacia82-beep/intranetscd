// Ferramentas de leitura do menu Jurídico. Todas respeitam as permissões (RLS) do usuário conectado.
import { defineTool, ToolError } from '@lovable.dev/mcp-js';
import { z } from 'zod';
import { paging, date } from '../schemas';
import { audited, diaDeHoje, pagina, termo, textResult } from '../access';
import {
  calcularKpis, periodoDe, porColaborador, paradas, type TarefaPainel,
} from '../../../../supabase/functions/_shared/tarefas-painel-core';

const corta = (v: unknown, n: number) => { const s = String(v ?? ''); return s.length > n ? `${s.slice(0, n)}…` : s; };

export const listDeadlines = defineTool({
  name: 'list_deadlines', title: 'Consultar prazos processuais',
  description: 'Prazos processuais (menu Jurídico > Prazos), em ordem de vencimento. Por padrão só os abertos; "vencidos" = abertos com data antes de hoje (Fortaleza).',
  inputSchema: { ...paging, situacao: z.enum(['abertos', 'vencidos', 'cumpridos', 'todos']).default('abertos'),
    from: date.optional(), to: date.optional(), search: z.string().trim().min(1).max(100).optional().describe('Título ou descrição') },
  annotations: { readOnlyHint: true, openWorldHint: true },
  handler: (args, ctx) => audited(ctx, 'list_deadlines', async db => {
    let q = db.from('prazos_processuais').select('id,titulo,descricao,tipo_prazo,data_prazo,status,lawsuit_advbox_id,processo_id,responsavel_id,sentenca_id,created_at', { count: 'exact' })
      .order('data_prazo', { ascending: true }).order('id').range(args.offset, args.offset + args.limit - 1);
    const fechados = '(cumprido,concluido,cancelado)';
    if (args.situacao === 'abertos') q = q.not('status', 'in', fechados);
    if (args.situacao === 'vencidos') q = q.not('status', 'in', fechados).lt('data_prazo', diaDeHoje());
    if (args.situacao === 'cumpridos') q = q.in('status', ['cumprido', 'concluido']);
    if (args.from) q = q.gte('data_prazo', args.from); if (args.to) q = q.lte('data_prazo', args.to);
    const t = termo(args.search); if (t) q = q.or(`titulo.ilike.%${t}%,descricao.ilike.%${t}%`);
    const { data, error, count } = await q.abortSignal(ctx.signal); if (error) throw error;
    return pagina(data, count, args.offset, args.limit, { hoje: diaDeHoje() });
  }, false),
});

export const listMovements = defineTool({
  name: 'list_movements', title: 'Consultar andamentos/movimentações',
  description: 'Andamentos dos processos vindos do ADVBox (mais recentes primeiro). Informe o advbox_id do processo (lawsuit_id) ou o número do processo; sem filtro mostra as últimas movimentações do escritório.',
  inputSchema: { ...paging, lawsuit_id: z.number().int().positive().optional(), process_number: z.string().trim().min(7).max(40).optional(),
    from: date.optional(), to: date.optional() },
  annotations: { readOnlyHint: true, openWorldHint: true },
  handler: (args, ctx) => audited(ctx, 'list_movements', async db => {
    let lawsuit = args.lawsuit_id ?? null;
    if (!lawsuit && args.process_number) {
      const dig = args.process_number.replace(/\D/g, '');
      const { data: proc, error } = await db.from('advbox_lawsuits').select('advbox_id,number').ilike('number', `%${dig.slice(0, 7)}%`).limit(5);
      if (error) throw error;
      const exato = (proc ?? []).filter(p => String(p.number ?? '').replace(/\D/g, '') === dig);
      if (exato.length !== 1) throw new ToolError(exato.length ? 'Número de processo ambíguo; use lawsuit_id.' : 'Processo não encontrado; confira o número ou use list_processes.');
      lawsuit = Number(exato[0].advbox_id);
    }
    let q = db.from('advbox_movements').select('lawsuit_id,date,type,description,user_name', { count: 'exact' })
      .order('date', { ascending: false, nullsFirst: false }).order('id').range(args.offset, args.offset + args.limit - 1);
    if (lawsuit) q = q.eq('lawsuit_id', lawsuit);
    if (args.from) q = q.gte('date', `${args.from}T00:00:00-03:00`); if (args.to) q = q.lte('date', `${args.to}T23:59:59-03:00`);
    const { data, error, count } = await q.abortSignal(ctx.signal); if (error) throw error;
    return pagina((data ?? []).map(m => ({ ...m, description: corta(m.description, 1500) })), count, args.offset, args.limit);
  }, false),
});

export const listPublications = defineTool({
  name: 'list_publications', title: 'Consultar publicações (DJEN)',
  description: 'Publicações/intimações do DJEN (menu Publicações), mais recentes primeiro. Filtros: situação (nova, lida, arquivada), período de disponibilização, número do processo e texto. O texto vem resumido (até 2.000 caracteres).',
  inputSchema: { ...paging, status: z.enum(['nova', 'lida', 'arquivada']).optional(), from: date.optional(), to: date.optional(),
    process_number: z.string().trim().min(7).max(40).optional(), search: z.string().trim().min(2).max(100).optional() },
  annotations: { readOnlyHint: true, openWorldHint: true },
  handler: (args, ctx) => audited(ctx, 'list_publications', async db => {
    let q = db.from('djen_publicacoes').select('id,data_disponibilizacao,sigla_tribunal,nome_orgao,tipo_comunicacao,numero_processo_mascara,numero_processo,nome_classe,status,link,texto_limpo,prazo_id', { count: 'exact' })
      .order('data_disponibilizacao', { ascending: false }).order('id').range(args.offset, args.offset + args.limit - 1);
    if (args.status) q = q.eq('status', args.status);
    if (args.from) q = q.gte('data_disponibilizacao', args.from); if (args.to) q = q.lte('data_disponibilizacao', args.to);
    if (args.process_number) q = q.ilike('numero_processo', `%${args.process_number.replace(/\D/g, '')}%`);
    const t = termo(args.search); if (t) q = q.ilike('texto_limpo', `%${t}%`);
    const { data, error, count } = await q.abortSignal(ctx.signal); if (error) throw error;
    return pagina((data ?? []).map(p => ({ ...p, texto_limpo: corta(p.texto_limpo, 2000) })), count, args.offset, args.limit);
  }, false),
});

export const listSentences = defineTool({
  name: 'list_sentences', title: 'Consultar sentenças e decisões',
  description: 'Sentenças/decisões cadastradas (menu Sentenças), mais recentes primeiro. Sentenças restritas só aparecem para quem tem acesso. Busca por cliente ou número do processo; filtro por resultado.',
  inputSchema: { ...paging, search: z.string().trim().min(2).max(100).optional(), resultado: z.string().trim().min(2).max(40).optional(),
    from: date.optional(), to: date.optional() },
  annotations: { readOnlyHint: true, openWorldHint: true },
  handler: (args, ctx) => audited(ctx, 'list_sentences', async db => {
    let q = db.from('sentencas').select('id,cliente_nome,numero_processo,tipo_decisao,tipo_acao,resultado,data_sentenca,data_intimacao,tribunal,vara,valor_condenacao,responsavel_nome,resumo,updated_at', { count: 'exact' })
      .order('data_sentenca', { ascending: false, nullsFirst: false }).order('id').range(args.offset, args.offset + args.limit - 1);
    const t = termo(args.search); const dig = t.replace(/\D/g, '');
    if (t) q = dig.length >= 7 ? q.ilike('numero_processo', `%${dig.slice(0, 7)}%`) : q.ilike('cliente_nome', `%${t}%`);
    if (args.resultado) q = q.ilike('resultado', `%${termo(args.resultado)}%`);
    if (args.from) q = q.gte('data_sentenca', args.from); if (args.to) q = q.lte('data_sentenca', args.to);
    const { data, error, count } = await q.abortSignal(ctx.signal); if (error) throw error;
    return pagina((data ?? []).map(s => ({ ...s, resumo: corta(s.resumo, 1200) })), count, args.offset, args.limit);
  }, false),
});

export const listInss = defineTool({
  name: 'list_inss', title: 'Consultar INSS (administrativo e judicial)',
  description: 'Casos do INSS. tipo="administrativo": pedidos/protocolos do menu INSS Administrativo. tipo="judicial": processos do menu INSS Judicial (fase, benefício, NB, DER/DIB). Busca por cliente, CPF ou número.',
  inputSchema: { ...paging, tipo: z.enum(['administrativo', 'judicial']), search: z.string().trim().min(2).max(100).optional(),
    status: z.string().trim().min(2).max(60).optional().describe('Situação (administrativo) ou fase (judicial)'),
    incluir_arquivados: z.boolean().default(false) },
  annotations: { readOnlyHint: true, openWorldHint: true },
  handler: (args, ctx) => audited(ctx, 'list_inss', async db => {
    const t = termo(args.search); const dig = t.replace(/\D/g, '');
    if (args.tipo === 'administrativo') {
      let q = db.from('inss_administrativo').select('id,cliente,cpf,pedido,numero_protocolo,status,observacoes,updated_at', { count: 'exact' })
        .order('updated_at', { ascending: false }).order('id').range(args.offset, args.offset + args.limit - 1);
      if (t) q = dig.length >= 6 ? q.or(`cpf.ilike.%${dig}%,numero_protocolo.ilike.%${dig}%`) : q.ilike('cliente', `%${t}%`);
      if (args.status) q = q.ilike('status', `%${termo(args.status)}%`);
      const { data, error, count } = await q.abortSignal(ctx.signal); if (error) throw error;
      return pagina(data, count, args.offset, args.limit);
    }
    let q = db.from('inss_judicial_processos').select('id,cliente_nome,cpf,numero_processo,tipo_beneficio,fase,nb,der,dib,dip,rmi,tribunal,vara,responsavel,arquivado,updated_at', { count: 'exact' })
      .order('updated_at', { ascending: false }).order('id').range(args.offset, args.offset + args.limit - 1);
    if (!args.incluir_arquivados) q = q.or('arquivado.is.null,arquivado.eq.false');
    if (t) q = dig.length >= 6 ? q.or(`cpf.ilike.%${dig}%,numero_processo.ilike.%${dig.slice(0, 7)}%,nb.ilike.%${dig}%`) : q.ilike('cliente_nome', `%${t}%`);
    if (args.status) q = q.ilike('fase', `%${termo(args.status)}%`);
    const { data, error, count } = await q.abortSignal(ctx.signal); if (error) throw error;
    return pagina(data, count, args.offset, args.limit);
  }, false),
});

export const tasksSummary = defineTool({
  name: 'tasks_summary', title: 'Resumo das tarefas por colaborador',
  description: 'Mesmos números do Painel de Tarefas: atrasadas, vencem hoje, próximos 7 dias, concluídas no período, sem prazo, taxa de conclusão e tabela por colaborador (ordenada por atrasadas), além das tarefas paradas há mais de 15 dias. Período: semana (padrão), próxima semana ou mês.',
  inputSchema: { periodo: z.enum(['semana', 'proxima', 'mes']).default('semana'), colaborador: z.string().trim().min(2).max(80).optional().describe('Parte do nome para ver só uma pessoa') },
  annotations: { readOnlyHint: true, openWorldHint: true },
  handler: (args, ctx) => audited(ctx, 'tasks_summary', async db => {
    const hoje = diaDeHoje();
    const tarefas: TarefaPainel[] = [];
    for (let de = 0; de < 20000; de += 1000) {
      const { data, error } = await db.from('advbox_tarefas_cache')
        .select('id,task,customers_display,process_number,responsible,responsible_user_ids,date_deadline,status,concluida_em,primeira_vez_vista_em,alterado_em,created_at')
        .order('id').range(de, de + 999).abortSignal(ctx.signal);
      if (error) throw error;
      tarefas.push(...((data ?? []) as TarefaPainel[]));
      if (!data || data.length < 1000) break;
    }
    const { data: colabs, error: e2 } = await db.rpc('colaboradores_advbox_basico');
    if (e2) throw e2;
    let pessoas = ((colabs ?? []) as Array<{ id: string; nome: string | null; advbox_user_id: number | null; ativo?: boolean; advbox_ativo?: boolean; intranet_ativo?: boolean }>)
      .filter(c => c.advbox_user_id && c.ativo !== false && c.advbox_ativo !== false && c.intranet_ativo !== false)
      .map(c => ({ id: c.id, nome: c.nome, advbox_user_id: Number(c.advbox_user_id) }));
    if (args.colaborador) {
      const n = termo(args.colaborador).toLowerCase();
      pessoas = pessoas.filter(c => String(c.nome ?? '').toLowerCase().includes(n));
      if (!pessoas.length) throw new ToolError('Colaborador não encontrado.');
    }
    const periodo = periodoDe(args.periodo, hoje);
    const linhas = porColaborador(tarefas, pessoas, hoje, periodo);
    const doEscopo = tarefas.filter(t => linhas.some(l => {
      const ids = (t.responsible_user_ids ?? []).map(Number);
      return ids.includes(Number(l.colaborador.advbox_user_id));
    }));
    return textResult({
      source: 'local_cache', hoje, periodo,
      kpis: calcularKpis(args.colaborador ? doEscopo : tarefas, hoje, periodo),
      por_colaborador: linhas.map(l => ({ nome: l.colaborador.nome, pendentes: l.pendentes, atrasadas: l.atrasadas, vencem_hoje: l.venceHoje,
        proxima_semana: l.proximaSemana, concluidas_periodo: l.concluidasPeriodo, em_dia_pct: l.emDia })),
      paradas_15_dias: paradas(args.colaborador ? doEscopo : tarefas, hoje, 15).slice(0, 20).map(p => ({
        tarefa: p.tarefa.task, cliente: p.tarefa.customers_display, processo: p.tarefa.process_number,
        responsavel: p.tarefa.responsible, prazo: p.tarefa.date_deadline, dias_parada: p.diasParada })),
      aviso: 'Conclusões são registradas quando a sincronização completa com o ADVBox percebe a tarefa fechada.',
    });
  }, false),
});
