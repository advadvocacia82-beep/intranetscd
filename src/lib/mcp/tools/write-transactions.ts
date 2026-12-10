import { defineTool } from '@lovable.dev/mcp-js';
import { z } from 'zod';
import { audited, textResult } from '../access';
import { podeDarBaixa, statusDeBaixa, validarNovoLancamento } from '../../../../supabase/functions/_shared/fin-api-core';
import { resumirMes } from '../../despesasPessoais';

const hoje = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Fortaleza' });

async function exigirEscrita(db: any, userId: string) {
  const { data: role, error } = await db.rpc('get_financial_role', { _user_id: userId });
  if (error || !['operator', 'manager'].includes(String(role))) throw new Error('Write permission required');
}

/** Lança receita/despesa interna (não gera cobrança no Asaas). Papel operator/manager. */
export const createTransaction = defineTool({
  name: 'create_transaction',
  title: 'Lançar receita ou despesa',
  description: 'Cria um lançamento interno (receita ou despesa) no Financeiro. NÃO gera boleto/PIX: para isso use request_financial_operation depois. Valor em reais; datas AAAA-MM-DD (Fortaleza). Confirme os dados com o usuário antes de lançar.',
  inputSchema: {
    tipo: z.enum(['receita', 'despesa']),
    descricao: z.string().trim().min(1).max(300),
    valor: z.number().positive().max(10_000_000),
    vencimento: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    pago: z.boolean().default(false),
    data_pagamento: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    categoria: z.string().trim().max(120).optional(),
    cliente_nome: z.string().trim().max(200).optional(),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  handler: (args, ctx) => audited(ctx, 'create_transaction', async (db) => {
    await exigirEscrita(db, ctx.getUserId()!);
    const v = validarNovoLancamento(args as Record<string, unknown>, hoje());
    if (v.ok === false) throw new Error(v.erro);
    const dados = v.dados;
    const { data, error } = await db.from('fin_lancamentos')
      .insert({ ...dados, created_by: ctx.getUserId(), observacoes: [dados.observacoes, 'Lançado via MCP (Claude)'].filter(Boolean).join(' · ') })
      .select('id,tipo,descricao,valor,status,data_vencimento,data_pagamento').single();
    if (error) throw error;
    return textResult({ criado: data });
  }, true),
});

/** Dá baixa em lançamento manual (sem cobrança Asaas). Papel operator/manager. */
export const markTransactionPaid = defineTool({
  name: 'mark_transaction_paid',
  title: 'Dar baixa em lançamento manual',
  description: 'Marca como pago/recebido um lançamento SEM cobrança no Asaas. Lançamentos com cobrança Asaas devem ter baixa pela intranet. Confirme com o usuário antes.',
  inputSchema: { id: z.string().uuid(), data_pagamento: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  handler: ({ id, data_pagamento }, ctx) => audited(ctx, 'mark_transaction_paid', async (db) => {
    await exigirEscrita(db, ctx.getUserId()!);
    const dataPg = data_pagamento ?? hoje();
    if (dataPg > hoje()) throw new Error('Future payment date');
    const { data: l, error } = await db.from('fin_lancamentos').select('id,tipo,status,asaas_charge_id').eq('id', id).is('deleted_at', null).single();
    if (error || !l) throw new Error('Not found');
    if (l.asaas_charge_id) throw new Error('Asaas-linked: use the intranet');
    if (!podeDarBaixa(l.status)) throw new Error('Already settled or cancelled');
    const status = statusDeBaixa(l.tipo);
    const { data: up, error: e2 } = await db.from('fin_lancamentos').update({ status, data_pagamento: dataPg }).eq('id', id).eq('status', l.status).select('id');
    if (e2 || !up?.length) throw new Error('Update denied');
    return textResult({ id, status, data_pagamento: dataPg });
  }, true),
});

/** Despesas pessoais do próprio usuário (privadas; RLS garante que só ele vê). */
export const listPersonalExpenses = defineTool({
  name: 'list_personal_expenses',
  title: 'Minhas despesas pessoais',
  description: 'Lista as despesas pessoais PRIVADAS do usuário conectado no mês (AAAA-MM). Não são despesas do escritório.',
  inputSchema: { mes: z.string().regex(/^\d{4}-\d{2}$/).optional() },
  annotations: { readOnlyHint: true, openWorldHint: false },
  handler: ({ mes }, ctx) => audited(ctx, 'list_personal_expenses', async (db) => {
    const m = mes ?? hoje().slice(0, 7);
    const [y, mm] = m.split('-').map(Number);
    const fim = `${m}-${String(new Date(Date.UTC(y, mm, 0)).getUTCDate()).padStart(2, '0')}`;
    const { data, error } = await db.from('fin_despesas_pessoais').select('id,descricao,valor,data,categoria,forma_pagamento,pago')
      .gte('data', `${m}-01`).lte('data', fim).order('data', { ascending: false });
    if (error) throw error;
    const total = resumirMes((data ?? []) as any).total;
    return textResult({ mes: m, total, despesas: data ?? [] });
  }, true),
});

export const createPersonalExpense = defineTool({
  name: 'create_personal_expense',
  title: 'Lançar despesa pessoal',
  description: 'Lança uma despesa pessoal PRIVADA do usuário conectado (não entra nas contas do escritório).',
  inputSchema: {
    descricao: z.string().trim().min(1).max(200),
    valor: z.number().positive().max(10_000_000),
    data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    categoria: z.string().trim().max(60).optional(),
    forma_pagamento: z.string().trim().max(40).optional(),
    pago: z.boolean().default(true),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  handler: (a, ctx) => audited(ctx, 'create_personal_expense', async (db) => {
    const { data, error } = await db.from('fin_despesas_pessoais').insert({
      user_id: ctx.getUserId(), descricao: a.descricao, valor: Math.round(a.valor * 100) / 100, data: a.data ?? hoje(),
      categoria: a.categoria ?? 'Outros', forma_pagamento: a.forma_pagamento ?? null, pago: a.pago,
    }).select('id,descricao,valor,data,categoria,pago').single();
    if (error) throw error;
    return textResult({ criada: data });
  }, true),
});
