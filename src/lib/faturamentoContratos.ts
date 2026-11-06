/**
 * Faturamento baseado em CONTRATOS (fin_contratos + fin_contrato_lancamentos).
 * Somente leitura sobre os lançamentos: nada aqui altera fin_lancamentos.
 *
 * Contratado = contratos cadastrados + receitas avulsas sem contrato.
 */
import { supabase } from "@/integrations/supabase/client";
import { format } from "date-fns";
import { normalize, type FinRow, type ClienteFatRow } from "@/lib/faturamentoCliente";

export type Contrato = {
  id: string;
  cliente_nome: string;
  cliente_advbox_id: number | null;
  descricao: string | null;
  valor_total: number;
  data_contrato: string;
  status: "ativo" | "encerrado" | "cancelado";
  observacoes: string | null;
  deleted_at: string | null;
};

export type LancVinculado = {
  id: string;
  descricao: string | null;
  valor: number | null;
  status: string | null;
  data_vencimento: string | null;
  data_pagamento: string | null;
  cliente_nome: string | null;
  deleted_at?: string | null;
};

export type Vinculo = { contrato_id: string; lancamento_id: string };

const todayISO = () => format(new Date(), "yyyy-MM-dd");

export function isCancelado(l: { status: string | null; deleted_at?: string | null }) {
  if (l.deleted_at) return true;
  const s = normalize(l.status);
  return s === "cancelado" || s === "estornado" || s === "cancelled" || s === "canceled" || s === "deleted" || s === "refunded";
}

export function isRecebido(l: { status: string | null; data_pagamento: string | null; deleted_at?: string | null }) {
  if (isCancelado(l)) return false;
  if (l.data_pagamento) return true;
  const s = normalize(l.status);
  return ["pago", "recebido", "received", "confirmed", "received_in_cash"].includes(s);
}

export type ResumoContrato = {
  contratado: number; recebido: number; saldo: number; emAtraso: number;
  somaVinculados: number; qtd: number;
};

export function resumoContrato(c: Pick<Contrato, "valor_total" | "status" | "deleted_at">, lancs: LancVinculado[], hoje = todayISO()): ResumoContrato {
  const ativos = lancs.filter((l) => !isCancelado(l));
  const recebido = ativos.filter(isRecebido).reduce((a, l) => a + Math.abs(Number(l.valor || 0)), 0);
  const emAtraso = ativos
    .filter((l) => !isRecebido(l) && l.data_vencimento && l.data_vencimento < hoje)
    .reduce((a, l) => a + Math.abs(Number(l.valor || 0)), 0);
  const somaVinculados = ativos.reduce((a, l) => a + Math.abs(Number(l.valor || 0)), 0);
  if (c.status === "cancelado" || c.deleted_at) {
    return { contratado: 0, recebido: 0, saldo: 0, emAtraso: 0, somaVinculados, qtd: lancs.length };
  }
  const contratado = Number(c.valor_total || 0);
  return { contratado, recebido, saldo: Math.max(contratado - recebido, 0), emAtraso, somaVinculados, qtd: lancs.length };
}

/* ------------------------- Faturamento por cliente ------------------------- */

export type KPIsContratos = { contratado: number; recebido: number; saldo: number; emAtraso: number };

export function aggregateComContratos(
  rows: FinRow[],
  centrosMap: Record<string, string>,
  contratos: Contrato[],
  vinculos: Vinculo[],
  opts: { start: Date; end: Date; search?: string; hoje?: string },
): { linhas: ClienteFatRow[]; kpis: KPIsContratos } {
  const startStr = format(opts.start, "yyyy-MM-dd");
  const endStr = format(opts.end, "yyyy-MM-dd");
  const hoje = opts.hoje || todayISO();
  const q = normalize(opts.search || "");
  const vinculados = new Set(vinculos.map((v) => v.lancamento_id));
  const inRange = (d: string | null) => !d || (d >= startStr && d <= endStr);
  const map = new Map<string, ClienteFatRow>();
  const get = (nome: string) => {
    const key = normalize(nome);
    if (!map.has(key)) map.set(key, { cliente: nome, contratado: 0, recebido: 0, aReceber: 0, emAtraso: 0, despesas: 0, lucro: 0, parcelas: 0 });
    return map.get(key)!;
  };

  for (const c of contratos) {
    if (c.deleted_at || c.status === "cancelado") continue;
    const nome = (c.cliente_nome || "").trim();
    if (!nome || (q && !normalize(nome).includes(q))) continue;
    if (!inRange(c.data_contrato)) continue;
    get(nome).contratado += Number(c.valor_total || 0);
  }

  for (const r of rows) {
    const nome = (r.cliente_nome || "").trim();
    if (!nome || (q && !normalize(nome).includes(q))) continue;
    const v = Math.abs(Number(r.valor || 0));
    if (v <= 0) continue;
    if (r.tipo === "receita") {
      if (isCancelado(r)) continue;
      const recebido = isRecebido(r);
      const linked = !!r.id && vinculados.has(r.id);
      if (!linked && inRange(r.data_pagamento || r.data_vencimento)) {
        const agg = get(nome);
        agg.contratado += v;
        agg.parcelas += 1;
      }
      if (recebido) {
        if (r.data_pagamento ? inRange(r.data_pagamento) : inRange(r.data_vencimento)) get(nome).recebido += v;
      } else if (r.data_vencimento && r.data_vencimento < hoje && inRange(r.data_vencimento)) {
        get(nome).emAtraso += v;
      }
    } else if (r.tipo === "despesa") {
      const ccNome = (r.centro_custo_id && centrosMap[r.centro_custo_id]) || "";
      if (!ccNome || normalize(ccNome) !== normalize(nome)) continue;
      if (!inRange(r.data_pagamento || r.data_vencimento)) continue;
      get(nome).despesas += v;
    }
  }

  const linhas = Array.from(map.values())
    .map((c) => ({ ...c, aReceber: Math.max(c.contratado - c.recebido, 0), lucro: c.recebido - c.despesas }))
    .filter((c) => c.contratado > 0 || c.recebido > 0)
    .sort((a, b) => b.contratado - a.contratado);

  const contratado = linhas.reduce((a, b) => a + b.contratado, 0);
  const recebido = linhas.reduce((a, b) => a + b.recebido, 0);
  const emAtraso = linhas.reduce((a, b) => a + b.emAtraso, 0);
  return { linhas, kpis: { contratado, recebido, saldo: Math.max(contratado - recebido, 0), emAtraso } };
}

/* --------------------------------- Fetch --------------------------------- */

export async function fetchContratosEVinculos(): Promise<{ contratos: Contrato[]; vinculos: Vinculo[] }> {
  const [c, v] = await Promise.all([
    (supabase as any).from("fin_contratos").select("*").is("deleted_at", null).order("data_contrato", { ascending: false }),
    (supabase as any).from("fin_contrato_lancamentos").select("contrato_id,lancamento_id"),
  ]);
  if (c.error) throw c.error;
  if (v.error) throw v.error;
  return { contratos: (c.data || []) as Contrato[], vinculos: (v.data || []) as Vinculo[] };
}

export async function fetchLancamentosPorIds(ids: string[]): Promise<LancVinculado[]> {
  const out: LancVinculado[] = [];
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await (supabase as any)
      .from("fin_lancamentos")
      .select("id,descricao,valor,status,data_vencimento,data_pagamento,cliente_nome,deleted_at")
      .in("id", ids.slice(i, i + 200));
    if (error) throw error;
    out.push(...(data || []));
  }
  return out;
}
