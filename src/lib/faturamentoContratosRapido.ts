/**
 * Versões RÁPIDAS de funções de src/lib/faturamentoContratos.ts (O(L+C) em vez de O(L·C)).
 * A tela Faturamento por Cliente chamava a agregação 13 vezes por render e cada chamada refazia a
 * atribuição de contratos: 10 mil linhas levavam ~20 s. Aqui o que não depende do período/busca é
 * preparado UMA vez. Mesmas entradas/saídas das originais (que continuam em faturamentoContratos.ts como
 * referência); a equivalência exata é provada em src/lib/__audit__/equivalencia.test.ts.
 */
import { format, subDays } from "date-fns";
import { normalize, type FinRow, type ClienteFatRow } from "@/lib/faturamentoCliente";
import { dataRecebimento, isRepasseDespesa, isRepasseReceita } from "@/lib/faturamentoPeriodos";
import {
  isCancelado, isRecebido, normalizarCliente, todayISO, valorFixo,
  type Atribuicao, type Contrato, type EventoContratado, type KPIsContratos, type LancVinculado, type Vinculo,
} from "@/lib/faturamentoContratos";

const dataLanc = (l: { data_pagamento: string | null; data_vencimento: string | null }) => (l.data_pagamento || l.data_vencimento)?.slice(0, 10) || null;
const valor = (l: { valor: number | null }) => Math.round(Math.abs(Number(l.valor || 0)) * 100);
const COL = new Intl.Collator(); // == String.prototype.localeCompare sem argumentos (locale padrão), sem recriar o Collator a cada comparação

/** Cache de normalizarCliente: poucos nomes distintos para centenas de milhares de linhas. */
function memoNorm() {
  const m = new Map<string, string>();
  return (s: string | null): string => {
    const k = s ?? "";
    let v = m.get(k);
    if (v === undefined) { v = normalizarCliente(s); m.set(k, v); }
    return v;
  };
}

/** O(L + C) em vez de O(L*C): índice por cliente normalizado + limiar (data_contrato - 30d) calculado 1x por contrato. */
export function atribuirLancamentosFast(rows: Array<Omit<LancVinculado, "id"> & { id: string | null }>, contratos: Contrato[], vinculos: Vinculo[], norm = memoNorm()): Map<string, Atribuicao> {
  const result = new Map<string, Atribuicao>();
  const links = new Map(vinculos.map((v) => [v.lancamento_id, v]));
  const candidatos = contratos.filter((c) => c.status !== "cancelado" && !c.deleted_at)
    .sort((a, b) => b.data_contrato.localeCompare(a.data_contrato) || a.id.localeCompare(b.id));
  const porNome = new Map<string, Array<{ id: string; lim: string }>>();
  for (const c of candidatos) {
    const k = norm(c.cliente_nome);
    let arr = porNome.get(k);
    if (!arr) porNome.set(k, (arr = []));
    arr.push({ id: c.id, lim: format(subDays(new Date(`${String(c.data_contrato).slice(0, 10)}T12:00:00`), 30), "yyyy-MM-dd") }); // mantém a ordem de prioridade
  }
  for (const l of rows) {
    if (!l.id || (l.tipo && l.tipo !== "receita") || isCancelado(l)) continue;
    const link = links.get(l.id);
    if (link) {
      if (link.modo !== "excluido" && link.contrato_id) result.set(l.id, { contrato_id: link.contrato_id, origem: "manual" });
      continue;
    }
    const d = dataLanc(l), nome = norm(l.cliente_nome);
    if (!d || !nome) continue;
    const lista = porNome.get(nome);
    const c = lista?.find((x) => x.lim <= d);
    if (c) result.set(l.id, { contrato_id: c.id, origem: "automatico" });
  }
  return result;
}

export function eventosContratadosFast(rows: FinRow[], contratos: Contrato[], vinculos: Vinculo[], atribuicoes?: Map<string, Atribuicao>): EventoContratado[] {
  atribuicoes ??= atribuirLancamentosFast(rows, contratos, vinculos);
  const eventos: EventoContratado[] = [];
  const acumulados = new Map<string, number>();
  const contratosMap = new Map(contratos.map((c) => [c.id, c]));
  for (const c of contratos) {
    if (c.deleted_at || c.status === "cancelado") continue;
    const fixo = Math.round(valorFixo(c) * 100);
    if (fixo) eventos.push({ cliente: c.cliente_nome, data: c.data_contrato, centavos: fixo });
  }
  const receitas = rows.filter((r) => r.tipo === "receita" && !isCancelado(r) && !isRepasseReceita(r)).slice()
    .sort((a, b) => COL.compare(dataLanc(a) || "", dataLanc(b) || "") || COL.compare(a.id || "", b.id || ""));
  for (const r of receitas) {
    const a = r.id ? atribuicoes.get(r.id) : undefined;
    const d = dataLanc(r);
    if (!a) { if (d) eventos.push({ cliente: r.cliente_nome || "", data: d, centavos: valor(r) }); continue; }
    const c = contratosMap.get(a.contrato_id);
    if (!c || c.deleted_at || c.status === "cancelado") continue;
    const antes = acumulados.get(c.id) || 0, depois = antes + valor(r), fixo = Math.round(valorFixo(c) * 100);
    acumulados.set(c.id, depois);
    const excedente = Math.max(depois - fixo, 0) - Math.max(antes - fixo, 0);
    if (d && excedente) eventos.push({ cliente: c.cliente_nome, data: d, centavos: excedente });
  }
  return eventos;
}

/** Tudo que NÃO depende do período/busca: calculado 1x por (rows, contratos, vinculos, centrosMap) e reutilizado pelas 13 chamadas. */
export interface PrepAgregacao {
  eventos: Array<EventoContratado & { key: string }>;
  linhas: Array<{ idx: number; key: string; nome: string; v: number; tipo: "receita" | "despesa"; dl: string | null; dr: string | null; venc: string | null; cancelado: boolean; repasse: boolean; recebido: boolean; ccMatch: boolean }>;
  norm: (s: string | null) => string;
}

export function prepararAgregacao(rows: FinRow[], centrosMap: Record<string, string>, contratos: Contrato[], vinculos: Vinculo[]): PrepAgregacao {
  const norm = memoNorm();
  const atribuicoes = atribuirLancamentosFast(rows, contratos, vinculos, norm);
  const eventos = eventosContratadosFast(rows, contratos, vinculos, atribuicoes).map((e) => ({ ...e, key: norm(e.cliente) }));
  const cm = new Map(contratos.map((c) => [c.id, c]));
  const linhas: PrepAgregacao["linhas"] = [];
  rows.forEach((r, idx) => {
    const a = r.id ? atribuicoes.get(r.id) : undefined;
    const nome = (a ? cm.get(a.contrato_id)?.cliente_nome : r.cliente_nome) || "";
    const v = valor(r);
    if (!nome.trim() || v <= 0) return; // nunca contribui, qualquer que seja a busca
    if (r.tipo === "receita") {
      linhas.push({ idx, key: norm(nome), nome, v, tipo: "receita", dl: dataLanc(r), dr: dataRecebimento(r), venc: r.data_vencimento, cancelado: isCancelado(r), repasse: isRepasseReceita(r), recebido: isRecebido(r), ccMatch: false });
    } else if (r.tipo === "despesa") {
      const cc = (r.centro_custo_id && centrosMap[r.centro_custo_id]) || "";
      linhas.push({ idx, key: norm(nome), nome, v, tipo: "despesa", dl: dataLanc(r), dr: null, venc: null, cancelado: false, repasse: isRepasseDespesa(r), recebido: false, ccMatch: !!cc && normalize(cc) === normalize(nome) });
    }
  });
  return { eventos, linhas, norm };
}

export function aggregateComContratosFast(prep: PrepAgregacao, opts: { start: Date; end: Date; search?: string; hoje?: string }): { linhas: ClienteFatRow[]; kpis: KPIsContratos } {
  const start = format(opts.start, "yyyy-MM-dd"), end = format(opts.end, "yyyy-MM-dd"), hoje = opts.hoje || todayISO();
  const inRange = (d: string | null) => !!d && d.slice(0, 10) >= start && d.slice(0, 10) <= end;
  const q = normalizarCliente(opts.search || "");
  const map = new Map<string, ClienteFatRow>();
  const get = (key: string, nome: string) => {
    let row = map.get(key);
    if (!row) { row = { cliente: nome.trim(), contratado: 0, recebido: 0, aReceber: 0, emAtraso: 0, despesas: 0, lucro: 0, parcelas: 0 }; map.set(key, row); }
    return row;
  };
  const aceita = (nome: string, key: string) => !!nome.trim() && (!q || key.includes(q));
  for (const e of prep.eventos) if (aceita(e.cliente, e.key) && inRange(e.data)) get(e.key, e.cliente).contratado += e.centavos / 100;
  for (const r of prep.linhas) {
    if (!aceita(r.nome, r.key)) continue;
    const v = r.v / 100;
    if (r.tipo === "receita") {
      if (r.cancelado || r.repasse) continue;
      if (inRange(r.dl)) get(r.key, r.nome).parcelas++;
      if (r.recebido) { if (inRange(r.dr)) get(r.key, r.nome).recebido += v; }
      else if (r.venc && r.venc < hoje && inRange(r.venc)) get(r.key, r.nome).emAtraso += v;
    } else if (!r.repasse && r.ccMatch && inRange(r.dl)) get(r.key, r.nome).despesas += v;
  }
  const r2 = (x: number) => Math.round(x * 100) / 100;
  const linhas = Array.from(map.values()).map((c0) => { const c = { ...c0, contratado: r2(c0.contratado), recebido: r2(c0.recebido), emAtraso: r2(c0.emAtraso), despesas: r2(c0.despesas) }; return { ...c, aReceber: Math.max(r2(c.contratado - c.recebido), 0), lucro: r2(c.recebido - c.despesas) }; })
    .filter((c) => c.contratado > 0 || c.recebido > 0 || c.emAtraso > 0).sort((a, b) => b.contratado - a.contratado);
  const contratado = linhas.reduce((a, c) => a + c.contratado, 0), recebido = linhas.reduce((a, c) => a + c.recebido, 0), emAtraso = linhas.reduce((a, c) => a + c.emAtraso, 0);
  return { linhas, kpis: { contratado, recebido, saldo: Math.max(contratado - recebido, 0), emAtraso } };
}

export function contarExitoIndefinidoFast(contratos: Contrato[], rows: Array<Omit<LancVinculado, "id"> & { id: string | null }>, vinculos: Vinculo[]) {
  const atribuicoes = atribuirLancamentosFast(rows, contratos, vinculos);
  const definidos = new Set(Array.from(atribuicoes.values()).map((a) => a.contrato_id));
  return contratos.filter((c) => !c.deleted_at && c.status !== "cancelado" && c.tipo_honorario === "percentual" && !definidos.has(c.id)).length;
}
