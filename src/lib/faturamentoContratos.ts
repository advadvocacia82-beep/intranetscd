/** Contract-only accounting. Transactions are read-only. */
import { supabase } from '@/integrations/supabase/client';
import { format } from 'date-fns';
import { normalize, type FinRow, type ClienteFatRow } from '@/lib/faturamentoCliente';
import { dataRecebimento, isRepasseDespesa, isRepasseReceita } from '@/lib/faturamentoPeriodos';

export type Contrato = {
  id: string; cliente_nome: string; cliente_advbox_id: number | null; descricao: string | null;
  valor_total: number | null; data_contrato: string; status: 'ativo' | 'encerrado' | 'cancelado';
  observacoes: string | null; deleted_at: string | null;
  tipo_honorario?: 'fixo' | 'percentual' | 'misto'; percentual?: number | null; base_percentual?: string | null;
};
export type LancVinculado = {
  id: string; descricao: string | null; valor: number | null; status: string | null;
  data_vencimento: string | null; data_pagamento: string | null; cliente_nome: string | null;
  deleted_at?: string | null; tipo?: string | null; categoria?: string | null; subtipo_receita?: string | null;
};
export type Vinculo = { contrato_id: string | null; lancamento_id: string; modo?: 'manual' | 'excluido' };
export type Atribuicao = { contrato_id: string; origem: 'manual' | 'automatico' };
const FMT_HOJE = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Fortaleza' });
/** Início da janela de atribuição automática (data do contrato − 30 dias); null se a data for inválida. */
export const limiteContrato = (dc: unknown): string | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dc ?? ""));
  if (!m) return null;
  const t = Date.UTC(+m[1], +m[2] - 1, +m[3]) - 30 * 864e5;
  if (Number.isNaN(t)) return null;
  const d = new Date(t), p2 = (n: number) => String(n).padStart(2, '0');
  return `${String(d.getUTCFullYear()).padStart(4, '0')}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`;
};
export const todayISO = () => FMT_HOJE.format(new Date());
export const normalizarCliente = (s: string | null) => normalize(s).replace(/\s+/g, ' ').toUpperCase();
const dataLanc = (l: { data_pagamento: string | null; data_vencimento: string | null }) => (l.data_pagamento || l.data_vencimento)?.slice(0, 10) || null;
const valor = (l: { valor: number | null }) => Math.round(Math.abs(Number(l.valor || 0)) * 100);
export const valorFixo = (c: Pick<Contrato, 'valor_total' | 'tipo_honorario'>) => c.tipo_honorario === 'percentual' ? 0 : Number(c.valor_total || 0);
export function isCancelado(l: { status: string | null; deleted_at?: string | null }) {
  return !!l.deleted_at || ['cancelado', 'estornado', 'cancelled', 'canceled', 'deleted', 'refunded'].includes(normalize(l.status));
}
export function isRecebido(l: { status: string | null; data_pagamento: string | null; deleted_at?: string | null }) {
  return !isCancelado(l) && (!!l.data_pagamento || ['pago','recebido','received','confirmed','received_in_cash'].includes(normalize(l.status)));
}
/** One assignment, before filtering any report period. Manual overrides always win. */
export function atribuirLancamentos(rows: Array<Omit<LancVinculado, 'id'> & { id: string | null }>, contratos: Contrato[], vinculos: Vinculo[]): Map<string, Atribuicao> {
  const result = new Map<string, Atribuicao>();
  const links = new Map(vinculos.map(v => [v.lancamento_id, v]));
  const candidatos = contratos.filter(c => c.status !== 'cancelado' && !c.deleted_at)
    .sort((a,b) => b.data_contrato.localeCompare(a.data_contrato) || a.id.localeCompare(b.id));
  for (const l of rows) {
    if (!l.id || (l.tipo && l.tipo !== 'receita') || isCancelado(l)) continue;
    const link = links.get(l.id);
    if (link) {
      if (link.modo !== 'excluido' && link.contrato_id) result.set(l.id, { contrato_id: link.contrato_id, origem: 'manual' });
      continue;
    }
    const d = dataLanc(l), nome = normalizarCliente(l.cliente_nome);
    if (!d || !nome) continue;
    const c = candidatos.find(c => { const lim = limiteContrato(c.data_contrato); return !!lim && normalizarCliente(c.cliente_nome) === nome && lim <= d; });
    if (c) result.set(l.id, { contrato_id: c.id, origem: 'automatico' });
  }
  return result;
}
export type ResumoContrato = { contratado: number; recebido: number; saldo: number; emAtraso: number; somaVinculados: number; qtd: number };
export function resumoContrato(c: Pick<Contrato, 'valor_total' | 'tipo_honorario' | 'status' | 'deleted_at'>, lancs: LancVinculado[], hoje = todayISO()): ResumoContrato {
  const ativos = lancs.filter(l => !isCancelado(l) && !isRepasseReceita({ tipo: 'receita', categoria: l.categoria ?? null, subtipo_receita: l.subtipo_receita ?? null } as any));
  const somaVinculados = ativos.reduce((a,l) => a + valor(l), 0) / 100;
  const recebido = ativos.filter(isRecebido).reduce((a,l) => a + valor(l), 0) / 100;
  const emAtraso = ativos.filter(l => !isRecebido(l) && l.data_vencimento && l.data_vencimento < hoje).reduce((a,l) => a + valor(l), 0) / 100;
  if (c.deleted_at || c.status === 'cancelado') return { contratado: 0, recebido: 0, saldo: 0, emAtraso: 0, somaVinculados, qtd: ativos.length };
  const contratado = Math.max(valorFixo(c), somaVinculados);
  return { contratado, recebido, saldo: Math.max(contratado - recebido, 0), emAtraso, somaVinculados, qtd: ativos.length };
}
export function contarExitoIndefinido(contratos: Contrato[], rows: Array<Omit<LancVinculado, 'id'> & { id: string | null }>, vinculos: Vinculo[]) {
  const atribuicoes = atribuirLancamentos(rows, contratos, vinculos);
  const definidos = new Set(Array.from(atribuicoes.values()).map(a => a.contrato_id));
  return contratos.filter(c => !c.deleted_at && c.status !== 'cancelado' && c.tipo_honorario === 'percentual' && !definidos.has(c.id)).length;
}
export type KPIsContratos = { contratado: number; recebido: number; saldo: number; emAtraso: number };
export type EventoContratado = { cliente: string; data: string; centavos: number };
export function eventosContratados(rows: FinRow[], contratos: Contrato[], vinculos: Vinculo[]): EventoContratado[] {
  const atribuicoes = atribuirLancamentos(rows, contratos, vinculos);
  const eventos: EventoContratado[] = [];
  const acumulados = new Map<string, number>();
  const contratosMap = new Map(contratos.map(c => [c.id, c]));
  for (const c of contratos) {
    if (c.deleted_at || c.status === 'cancelado') continue;
    const fixo = Math.round(valorFixo(c) * 100);
    if (fixo) eventos.push({ cliente: c.cliente_nome, data: c.data_contrato, centavos: fixo });
  }
  const receitas = rows.filter(r => r.tipo === 'receita' && !isCancelado(r) && !isRepasseReceita(r)).slice()
    .sort((a,b) => (dataLanc(a) || '').localeCompare(dataLanc(b) || '') || (a.id || '').localeCompare(b.id || ''));
  for (const r of receitas) {
    const a = r.id ? atribuicoes.get(r.id) : undefined;
    const d = dataLanc(r);
    if (!a) { if (d) eventos.push({ cliente: r.cliente_nome || '', data: d, centavos: valor(r) }); continue; }
    const c = contratosMap.get(a.contrato_id);
    if (!c || c.deleted_at || c.status === 'cancelado') continue;
    const antes = acumulados.get(c.id) || 0, depois = antes + valor(r), fixo = Math.round(valorFixo(c) * 100);
    acumulados.set(c.id, depois);
    const excedente = Math.max(depois - fixo, 0) - Math.max(antes - fixo, 0);
    if (d && excedente) eventos.push({ cliente: c.cliente_nome, data: d, centavos: excedente });
  }
  return eventos;
}
export function aggregateComContratos(rows: FinRow[], centrosMap: Record<string,string>, contratos: Contrato[], vinculos: Vinculo[], opts: { start: Date; end: Date; search?: string; hoje?: string }): { linhas: ClienteFatRow[]; kpis: KPIsContratos } {
  const start = format(opts.start, 'yyyy-MM-dd'), end = format(opts.end, 'yyyy-MM-dd'), hoje = opts.hoje || todayISO();
  const inRange = (d: string | null) => !!d && d.slice(0,10) >= start && d.slice(0,10) <= end;
  const q = normalizarCliente(opts.search || '');
  const map = new Map<string, ClienteFatRow>();
  const get = (nome: string) => {
    const key = normalizarCliente(nome);
    let row = map.get(key);
    if (!row) { row = { cliente: nome.trim(), contratado: 0, recebido: 0, aReceber: 0, emAtraso: 0, despesas: 0, lucro: 0, parcelas: 0 }; map.set(key,row); }
    return row;
  };
  const aceita = (nome: string) => !!nome.trim() && (!q || normalizarCliente(nome).includes(q));
  for (const e of eventosContratados(rows, contratos, vinculos)) if (aceita(e.cliente) && inRange(e.data)) get(e.cliente).contratado += e.centavos / 100;
  const atribuicoes = atribuirLancamentos(rows, contratos, vinculos);
  const cm = new Map(contratos.map(c => [c.id,c]));
  for (const r of rows) {
    const a = r.id ? atribuicoes.get(r.id) : undefined;
    const nome = (a ? cm.get(a.contrato_id)?.cliente_nome : r.cliente_nome) || '';
    if (!aceita(nome) || valor(r) <= 0) continue;
    const v = valor(r) / 100;
    if (r.tipo === 'receita') {
      if (isCancelado(r)) continue;
      if (isRepasseReceita(r)) continue; // reembolso de cliente não é faturamento
      if (inRange(dataLanc(r))) get(nome).parcelas++;
      if (isRecebido(r)) { if (inRange(dataRecebimento(r))) get(nome).recebido += v; }
      else if (r.data_vencimento && r.data_vencimento < hoje && inRange(r.data_vencimento)) get(nome).emAtraso += v;
    } else if (r.tipo === 'despesa') {
      if (isRepasseDespesa(r)) continue; // repasse de cliente não é despesa do escritório
      const cc = (r.centro_custo_id && centrosMap[r.centro_custo_id]) || '';
      if (cc && normalize(cc) === normalize(nome) && inRange(dataLanc(r))) get(nome).despesas += v;
    }
  }
  const r2 = (x: number) => Math.round(x * 100) / 100;
  const linhas = Array.from(map.values()).map(c0 => { const c = { ...c0, contratado: r2(c0.contratado), recebido: r2(c0.recebido), emAtraso: r2(c0.emAtraso), despesas: r2(c0.despesas) }; return { ...c, aReceber: Math.max(r2(c.contratado - c.recebido), 0), lucro: r2(c.recebido - c.despesas) }; })
    .filter(c => c.contratado > 0 || c.recebido > 0 || c.emAtraso > 0).sort((a,b) => b.contratado - a.contratado);
  const contratado = linhas.reduce((a,c) => a+c.contratado,0), recebido = linhas.reduce((a,c) => a+c.recebido,0), emAtraso = linhas.reduce((a,c) => a+c.emAtraso,0);
  return { linhas, kpis: { contratado, recebido, saldo: Math.max(contratado-recebido,0), emAtraso } };
}
export async function fetchContratosEVinculos(): Promise<{ contratos: Contrato[]; vinculos: Vinculo[] }> {
  const [c,v] = await Promise.all([supabase.from('fin_contratos').select('*').is('deleted_at',null).order('data_contrato',{ascending:false}), supabase.from('fin_contrato_lancamentos').select('contrato_id,lancamento_id,modo')]);
  if (c.error) throw c.error; if (v.error) throw v.error;
  return { contratos: (c.data || []) as Contrato[], vinculos: (v.data || []) as Vinculo[] };
}
export async function fetchReceitasContratos(): Promise<LancVinculado[]> {
  const out: LancVinculado[] = [];
  for (let from = 0; ; from += 1000) {
    const {data,error} = await supabase.from('fin_lancamentos').select('id,tipo,descricao,valor,status,data_vencimento,data_pagamento,cliente_nome,deleted_at,categoria,subtipo_receita').eq('tipo','receita').is('deleted_at',null).order('id').range(from,from+999);
    if (error) throw error;
    out.push(...(data || [])); if ((data || []).length < 1000) break;
  }
  return out;
}
