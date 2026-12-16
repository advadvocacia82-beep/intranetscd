import { describe, expect, it, vi } from 'vitest';
vi.mock('./supabase', () => ({ supabaseForUser: vi.fn() }));
import { supabaseForUser } from './supabase';
import * as juridico from './tools/juridico';
import * as comercial from './tools/comercial';
import clients from './tools/list-clients';
import processes from './tools/list-processes';
import tasks from './tools/list-tasks';
import contracts from './tools/list-contracts';
import transactions from './tools/list-transactions';
import charges from './tools/list-charges';
import financialClients from './tools/list-financial_clients';
import type { ToolContext } from '@lovable.dev/mcp-js';

/** Banco simulado: registra cada chamada da consulta e devolve linhas de exemplo. */
function bancoFalso(linhas: Record<string, unknown[]> = {}) {
  const chamadas: Array<{ tabela: string; metodo: string; args: unknown[] }> = [];
  const consulta = (tabela: string) => {
    let inserido: Record<string, unknown> | null = null;
    const resultado = () => ({ data: linhas[tabela] ?? [], error: null, count: (linhas[tabela] ?? []).length });
    const q: any = new Proxy({}, {
      get(_t, prop: string) {
        if (prop === 'then') return (ok: any, ko: any) => Promise.resolve(resultado()).then(ok, ko);
        if (prop === 'single' || prop === 'maybeSingle') return () => Promise.resolve({ data: inserido ?? (linhas[tabela] ?? [])[0] ?? null, error: null });
        if (prop === 'insert') return (row: any) => { chamadas.push({ tabela, metodo: 'insert', args: [row] }); inserido = { id: 'novo', ...row }; return q; };
        const conhecidos = ['select','order','range','eq','neq','lt','lte','gt','gte','ilike','or','in','not','is','limit','abortSignal','insert','update'];
        if (!conhecidos.includes(prop)) throw new Error(`método inesperado na consulta: ${prop}`);
        return (...args: unknown[]) => { chamadas.push({ tabela, metodo: prop, args }); return q; };
      },
    });
    return q;
  };
  const db = {
    from: (t: string) => consulta(t),
    rpc: async (nome: string) => {
      chamadas.push({ tabela: `rpc:${nome}`, metodo: 'rpc', args: [] });
      if (nome === 'is_approved') return { data: true, error: null };
      if (nome === 'get_financial_role') return { data: 'manager', error: null };
      if (nome === 'colaboradores_advbox_basico') return { data: [{ id: 'c1', nome: 'ANA', advbox_user_id: 1, ativo: true, advbox_ativo: true, intranet_ativo: true }], error: null };
      return { data: [], error: null };
    },
  };
  return { db, chamadas };
}

const ctx = { isAuthenticated: () => true, getUserId: () => 'u1', getClientId: () => 'claude', getToken: () => 't', signal: new AbortController().signal } as unknown as ToolContext;
const rodar = (tool: any, args: Record<string, unknown>) => tool.handler(tool.inputSchema ? Object.fromEntries(Object.entries(args)) : args, ctx);

describe('MCP: todas as ferramentas de leitura respondem', () => {
  const casos: Array<[string, any, Record<string, unknown>]> = [
    ['clientes por CPF', clients, { offset: 0, limit: 10, search: '123.456.789-00' }],
    ['processos por número', processes, { offset: 0, limit: 10, search: '0010058-89.2026.5.15.0137' }],
    ['tarefas atrasadas da Ana', tasks, { offset: 0, limit: 10, situacao: 'atrasadas', responsavel: 'ana' }],
    ['contratos', contracts, { offset: 0, limit: 10, search: 'maria' }],
    ['lançamentos por pagamento', transactions, { offset: 0, limit: 10, status: 'pendente', from: '2026-12-01', to: '2026-12-31', date_field: 'pagamento' }],
    ['cobranças vencidas', charges, { offset: 0, limit: 10, status: 'OVERDUE' }],
    ['clientes financeiros', financialClients, { offset: 0, limit: 10, search: '12345678000199' }],
    ['prazos vencidos', juridico.listDeadlines, { offset: 0, limit: 10, situacao: 'vencidos' }],
    ['andamentos', juridico.listMovements, { offset: 0, limit: 10, lawsuit_id: 10 }],
    ['publicações', juridico.listPublications, { offset: 0, limit: 10, status: 'nova', search: 'intimação' }],
    ['sentenças', juridico.listSentences, { offset: 0, limit: 10, search: 'joão' }],
    ['INSS adm', juridico.listInss, { offset: 0, limit: 10, tipo: 'administrativo', search: 'maria' }],
    ['INSS judicial', juridico.listInss, { offset: 0, limit: 10, tipo: 'judicial', incluir_arquivados: false }],
    ['resumo de tarefas', juridico.tasksSummary, { periodo: 'semana' }],
    ['leads', comercial.listCrmLeads, { offset: 0, limit: 10, etapa: 'followup_1' }],
    ['follow-ups vencidos', comercial.listCrmFollowups, { offset: 0, limit: 10, situacao: 'vencidos' }],
    ['potenciais', comercial.listPotentialLeads, {}],
    ['conversas', comercial.listWhatsappConversations, { offset: 0, limit: 10, setor: 'comercial', nao_lidas: true, incluir_grupos: false }],
    ['aniversariantes', comercial.listBirthdays, {}],
    ['agenda', comercial.listAgenda, { offset: 0, limit: 10 }],
  ];
  for (const [nome, tool, args] of casos) {
    it(nome, async () => {
      const { db, chamadas } = bancoFalso();
      vi.mocked(supabaseForUser).mockReturnValue(db as any);
      const r = await rodar(tool, args);
      expect(r.content[0].type).toBe('text');
      expect(() => JSON.parse(r.content[0].text)).not.toThrow();
      // sempre audita o início e o sucesso
      expect(chamadas.filter((c) => c.tabela === 'mcp_audit_logs' && c.metodo === 'insert').length).toBe(2);
    });
  }

  it('tarefas atrasadas filtram pendentes com prazo antes de hoje', async () => {
    const { db, chamadas } = bancoFalso();
    vi.mocked(supabaseForUser).mockReturnValue(db as any);
    await rodar(tasks, { offset: 0, limit: 10, situacao: 'atrasadas' });
    const t = chamadas.filter((c) => c.tabela === 'advbox_tarefas_cache');
    expect(t.some((c) => c.metodo === 'neq' && c.args[0] === 'status')).toBe(true);
    expect(t.some((c) => c.metodo === 'lt' && c.args[0] === 'date_deadline')).toBe(true);
  });

  it('busca não deixa passar curingas e vírgulas para o filtro', async () => {
    const { db, chamadas } = bancoFalso();
    vi.mocked(supabaseForUser).mockReturnValue(db as any);
    await rodar(contracts, { offset: 0, limit: 10, search: 'a%,b(c)' });
    const f = chamadas.find((c) => c.tabela === 'contratos_honorarios' && c.metodo === 'ilike');
    expect(String(f?.args[1])).not.toMatch(/[%,()].*[%,()].*[%,()]/);
    expect(String(f?.args[1])).toBe('%a  b c%');
  });

  it('andamentos por número exige processo único', async () => {
    const { db } = bancoFalso({ advbox_lawsuits: [{ advbox_id: 1, number: '0010058-89.2026.5.15.0137' }, { advbox_id: 2, number: '0010058-89.2026.5.15.0137' }] });
    vi.mocked(supabaseForUser).mockReturnValue(db as any);
    await expect(rodar(juridico.listMovements, { offset: 0, limit: 10, process_number: '0010058-89.2026.5.15.0137' })).rejects.toThrow('ambíguo');
  });

  it('agendar follow-up cria só o lembrete e repete sem duplicar', async () => {
    const quando = new Date(Date.now() + 3 * 86_400_000).toLocaleDateString('sv-SE', { timeZone: 'America/Fortaleza' });
    const base = { request_key: '11111111-1111-4111-8111-111111111111', lead_id: '22222222-2222-4222-8222-222222222222', data: quando, hora: '09:00', mensagem: 'Oi {primeiro_nome}' };
    const novo = bancoFalso({ crm_leads: [{ id: base.lead_id, nome: 'Maria' }] });
    vi.mocked(supabaseForUser).mockReturnValue(novo.db as any);
    const r = JSON.parse((await rodar(comercial.createCrmFollowup, base)).content[0].text);
    expect(r.status).toBe('agendado');
    expect(novo.chamadas.some((c) => c.tabela === 'crm_followups' && c.metodo === 'insert')).toBe(true);
    const repetido = bancoFalso({ crm_leads: [{ id: base.lead_id, nome: 'Maria' }], crm_followups: [{ id: 'f1', agendado_para: 'x' }] });
    vi.mocked(supabaseForUser).mockReturnValue(repetido.db as any);
    const r2 = JSON.parse((await rodar(comercial.createCrmFollowup, base)).content[0].text);
    expect(r2.status).toBe('ja_existia');
    expect(repetido.chamadas.some((c) => c.tabela === 'crm_followups' && c.metodo === 'insert')).toBe(false);
  });

  it('agendar no passado é recusado com mensagem clara', async () => {
    const { db } = bancoFalso({ crm_leads: [{ id: 'x', nome: 'Maria' }] });
    vi.mocked(supabaseForUser).mockReturnValue(db as any);
    await expect(rodar(comercial.createCrmFollowup, { request_key: '11111111-1111-4111-8111-111111111111', lead_id: '22222222-2222-4222-8222-222222222222', data: '2020-01-01', hora: '09:00', mensagem: 'oi' }))
      .rejects.toThrow('já passou');
  });
});
