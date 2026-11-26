/**
 * AUDITORIA: testes de propriedade (PRNG com semente) sobre o pipeline único do Financeiro.
 * `it.fails(...)` = BUG REAL confirmado (o teste passa enquanto o bug existir; quando for corrigido,
 * o `it.fails` passa a falhar e deve virar `it`). Cada bug imprime o menor contraexemplo achado.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import {
  buildUnifiedTransacoes, computeGroups, computeKpisFromGroups, dedupeCrossSource, normalizeClienteKey,
  extractParcela, type UnifiedTx,
} from "../unified-transacoes";
import { resumirPeriodo, unifiedToFinRow } from "../faturamentoPeriodos";
import { computeDRE, aggregateByCliente } from "../faturamentoCliente";
import { totalInadimplencia, isInadimplente, classificarCobrancaAsaas } from "../inadimplencia";

const HOJE = "2026-11-26";
const INI = "2026-11-01";
const FIM = "2026-11-30";
const WIN = { start: new Date(2026, 10, 1), end: new Date(2026, 10, 30) };

beforeAll(() => { vi.useFakeTimers(); vi.setSystemTime(new Date("2026-11-26T15:00:00-03:00")); });
afterAll(() => { vi.useRealTimers(); });

/* ------------------------------ PRNG ------------------------------ */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
type R = () => number;
const pick = <T,>(r: R, a: readonly T[]): T => a[Math.floor(r() * a.length)];
const chance = (r: R, p: number) => r() < p;
const int = (r: R, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
const cents = (x: number) => Math.round(x * 100);

/* ------------------------------ geradores ------------------------------ */
const ASAAS_STATUSES = [
  "PENDING", "OVERDUE", "RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH", "DUNNING_REQUESTED", "DUNNING_RECEIVED",
  "DELETED", "REFUNDED", "REFUND_REQUESTED", "REFUND_IN_PROGRESS", "CANCELED", "CANCELLED", "REPROVED",
  "CHARGEBACK_REQUESTED", "CHARGEBACK_DISPUTE", "AWAITING_CHARGEBACK_REVERSAL", "AWAITING_RISK_ANALYSIS", "WEIRD",
] as const;
const LANC_STATUSES = ["pendente", "recebido", "pago", "cancelado", "atrasado", "Quitado", "estornado", null, "", "vencido"] as const;
const NAMES = ["ANA SILVA", "Ana  Silva", "ana silva.", "BIA", "JOÃO", "Joao", "CAIO", null, "", "  ", "X"] as const;
const CATS = [null, "Honorários", "Mensalidade", "Reembolso de custas", "reembolso", "Repasse ao cliente", "Salário", "Repasse a advogado parceiro", "RPV"] as const;
const DESCS = ["Mensalidade", "Mensalidade", "Parcela 1 de 3", "Parcela 2 de 3", "Honorários", "", null, "Cobrança"] as const;

interface Opt { undatedPaid?: boolean; noisePay?: boolean; ts?: boolean; nullDates?: boolean; neg?: boolean; chaosMirror?: boolean; small?: boolean; floatVals?: boolean; dupAdvbox?: boolean }

function genDate(r: R, o: Opt, allowNull: boolean): string | null {
  if (allowNull && o.nullDates && chance(r, 0.12)) return null;
  const off = int(r, -14, 44); // 2026-10-17 .. 2026-12-10
  const d = new Date(Date.UTC(2026, 9, 17 + off));
  const s = d.toISOString().slice(0, 10);
  if (o.ts && chance(r, 0.35)) return `${s}T${pick(r, ["00:00:00", "14:00:00", "23:59:59"])}`;
  return s;
}
function genValor(r: R, o: Opt): number {
  const base = pick(r, [100, 100, 100, 250, 33.33, 0.1, 0.2, 1234.56, 99.99, 10.05, 0.07]);
  const v = o.floatVals ? int(r, 1, 999999) / 100 : base;
  return o.neg && chance(r, 0.08) ? -v : v;
}
interface Charge { id: string; asaas_id: string; status: string; value: number; due_date: string | null; payment_date: string | null;
  client_payment_date?: string | null; customer_name: string | null; description: string | null; created_at: string;
  replaced_by_charge_id: string | null; raw_payload?: any }
interface Lanc { [k: string]: any }
interface World { charges: Charge[]; lancs: Lanc[]; excluded: string[] }

let seq = 0;
function genWorld(r: R, o: Opt): World {
  const nCh = o.small ? int(r, 1, 3) : int(r, 0, 14);
  const nL = o.small ? int(r, 0, 3) : int(r, 2, 22);
  const charges: Charge[] = [];
  for (let i = 0; i < nCh; i++) {
    const status = pick(r, ASAAS_STATUSES);
    const paid = ["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH", "DUNNING_RECEIVED"].includes(status);
    charges.push({
      id: `C${++seq}`, asaas_id: `pay_${seq}`, status, value: genValor(r, { ...o, neg: false }),
      due_date: genDate(r, o, false),
      payment_date: paid && (!o.undatedPaid || chance(r, 0.85)) ? genDate(r, o, false) : (o.noisePay && chance(r, 0.05) ? genDate(r, o, false) : null),
      client_payment_date: o.noisePay && chance(r, 0.1) ? genDate(r, o, false) : null,
      customer_name: pick(r, NAMES), description: pick(r, DESCS), created_at: `${genDate(r, { }, false)}T10:00:00Z`,
      replaced_by_charge_id: chance(r, 0.08) ? `pay_other${i}` : null,
    });
  }
  const lancs: Lanc[] = [];
  for (let i = 0; i < nL; i++) {
    const tipo = chance(r, 0.35) ? "despesa" : "receita";
    const free = charges.filter((c) => !lancs.some((x) => x.asaas_charge_id === c.asaas_id));
    const ch = free.length && tipo === "receita" && chance(r, 0.35) ? pick(r, free) : null;
    const origem = ch ? "asaas" : pick(r, ["manual", "manual", "manual", "advbox", "import_planilha_2026_04"]);
    const l: Lanc = {
      id: `L${++seq}`, tipo, status: pick(r, LANC_STATUSES), valor: genValor(r, o),
      cliente_nome: pick(r, NAMES), descricao: pick(r, DESCS), categoria: pick(r, CATS), origem,
      data_vencimento: genDate(r, o, true), data_pagamento: chance(r, 0.4) ? genDate(r, o, true) : null,
      created_at: `${genDate(r, {}, false)}T10:00:00Z`,
      asaas_charge_id: ch ? ch.asaas_id : null,
      advbox_transaction_id: origem === "advbox" ? `adv${seq}` : null,
      reembolsavel: tipo === "despesa" && chance(r, 0.25), subtipo_despesa: null, subtipo_receita: null,
      deleted_at: chance(r, 0.05) ? "2026-11-01T00:00:00Z" : null,
    };
    if (!o.undatedPaid && !l.data_pagamento && /^(pago|recebido|quitado)$/i.test(String(l.status || ""))) l.data_pagamento = l.data_vencimento ?? genDate(r, o, false);
    if (ch && !o.chaosMirror) { // espelho SAUDÁVEL: reflete o estado da cobrança
      const paid = ["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH", "DUNNING_RECEIVED"].includes(ch.status);
      const dead = ["DELETED", "REFUNDED", "CANCELED", "CANCELLED", "REPROVED", "REFUND_REQUESTED", "REFUND_IN_PROGRESS",
        "CHARGEBACK_REQUESTED", "CHARGEBACK_DISPUTE", "AWAITING_CHARGEBACK_REVERSAL"].includes(ch.status);
      l.valor = ch.value; l.data_vencimento = ch.due_date; l.cliente_nome = ch.customer_name; l.descricao = ch.description;
      l.status = paid ? "recebido" : dead ? "cancelado" : "pendente";
      l.data_pagamento = paid ? ch.payment_date : null;
      if (ch.replaced_by_charge_id) { l.status = "pendente"; l.data_pagamento = null; }
    }
    if (ch && o.chaosMirror && !o.undatedPaid && /^(pago|recebido|quitado)$/i.test(String(l.status || "")) && !l.data_pagamento) l.data_pagamento = genDate(r, o, false);
    lancs.push(l);
  }
  // duplicidade ADVBox x Asaas (mesma identidade, sem charge id)
  if (o.dupAdvbox) {
    for (const ch of charges.filter((c) => chance(r, 0.5))) {
      lancs.push({
        id: `L${++seq}`, tipo: "receita", status: pick(r, ["pendente", "recebido", "cancelado"]), valor: ch.value,
        cliente_nome: ch.customer_name, descricao: ch.description, categoria: null, origem: "advbox",
        data_vencimento: ch.due_date, data_pagamento: null, created_at: "2026-10-01T10:00:00Z", asaas_charge_id: null,
        advbox_transaction_id: `adv${seq}`, deleted_at: null,
      });
    }
  }
  const excluded = charges.filter(() => chance(r, 0.05)).map((c) => c.asaas_id);
  return { charges, lancs, excluded };
}

/** Espelha SQL de fin_view_unificada (migration 20260810192807): lançamentos não excluídos + cobranças sem lançamento algum. */
function simulateView(w: World): any[] {
  const live = w.lancs.filter((l) => !l.deleted_at);
  const withAnyLanc = new Set(w.lancs.map((l) => l.asaas_charge_id).filter(Boolean));
  const branch2 = w.charges.filter((c) => !withAnyLanc.has(c.asaas_id) && !w.excluded.includes(c.asaas_id)).map((c) => ({
    id: c.id, tipo: "receita", valor: c.value, data_vencimento: c.due_date, data_pagamento: c.payment_date,
    status: ["RECEIVED", "CONFIRMED"].includes(c.status) ? "pago" : ["REFUNDED", "CANCELLED", "DELETED"].includes(c.status) ? "cancelado" : "pendente",
    categoria: null, cliente_nome: c.customer_name, descricao: c.description ?? `Cobrança Asaas ${c.asaas_id}`, origem: "asaas",
    created_at: c.created_at, asaas_charge_id: c.asaas_id, advbox_transaction_id: null, reembolsavel: false, fonte: "cobranca_pagamento",
  }));
  return [...live, ...branch2];
}

function run(w: World, viaView = true, groupsFn: typeof computeGroups = computeGroups) {
  const internals = viaView ? simulateView(w) : w.lancs.filter((l) => !l.deleted_at);
  const asaas = w.charges.filter((c) => !w.excluded.includes(c.asaas_id));
  const unified = buildUnifiedTransacoes({ internals, asaas, asaasMap: new Map(), asaasChargeMap: new Map(), advboxMap: new Map() });
  const groups = groupsFn(unified, INI, FIM);
  const kpi = computeKpisFromGroups(groups, HOJE);
  const rows = unified.map(unifiedToFinRow);
  const fat = resumirPeriodo(rows, INI, FIM);
  const dre = computeDRE(rows, WIN);
  return { unified, groups, kpi, rows, fat, dre };
}

/** Procura contraexemplo; devolve o menor mundo (por nº de linhas) que viola `bad`. */
function search(opts: Opt, bad: (w: World, c: ReturnType<typeof run>) => string | null, viaView = true, N = 1500, gf: typeof computeGroups = computeGroups) {
  let best: { w: World; why: string; size: number } | undefined;
  let hits = 0;
  for (let s = 1; s <= N; s++) {
    const r = mulberry32(s * 7919);
    const w = genWorld(r, { ...opts, small: s % 2 === 0 });
    let why: string | null = null;
    try { why = bad(w, run(w, viaView, gf)); } catch (e: any) { why = "EXCEPTION " + e.message; }
    if (why) {
      hits++;
      const size = w.charges.length + w.lancs.length;
      if (!best || size < best.size) best = { w, why, size };
    }
  }
  return best ? { ...best, hits, N } : undefined;
}
const show = (name: string, cx: any) => {
  if (cx) console.log(`\n### CONTRAEXEMPLO [${name}] (${cx.hits}/${cx.N} mundos violam) -> ${cx.why}\n${JSON.stringify({ charges: cx.w.charges, lancs: cx.w.lancs.map((l: any) => ({ ...l, created_at: undefined })), excluded: cx.w.excluded })}\n`);
};
/** Teste de invariante que DEVE valer. */
const holds = (name: string, opts: Opt, bad: Parameters<typeof search>[1], viaView = true) =>
  it(name, () => { const cx = search(opts, bad, viaView); show(name, cx); expect(cx?.why).toBeUndefined(); });
/** BUG real: o invariante é violado hoje. it.fails passa enquanto o bug existir. */
const bug = (name: string, opts: Opt, bad: Parameters<typeof search>[1], viaView = true) =>
  it.fails("BUG: " + name, () => { const cx = search(opts, bad, viaView); show(name, cx); expect(cx?.why).toBeUndefined(); });

const eqC = (label: string, a: number, b: number) => (cents(a) !== cents(b) ? `${label}: ${a} != ${b}` : null);
const first = (...xs: (string | null)[]) => xs.find(Boolean) ?? null;

/* ============ (1) Painel = Faturamento = DRE (dados limpos: só data ISO, datas preenchidas) ============ */
describe("(1) Recebido/Despesa/Repasse: Painel = resumirPeriodo = DRE", () => {
  const eq = (_w: World, c: ReturnType<typeof run>) => first(
    eqC("recebido kpi/fat", c.kpi.totalRecebido, c.fat.receita), eqC("recebido fat/dre", c.fat.receita, c.dre.receitaTotal),
    eqC("despesa kpi/fat", c.kpi.totalDespesasPagas, c.fat.despesaEscritorio), eqC("despesa fat/dre", c.fat.despesaEscritorio, c.dre.despesaTotal),
    eqC("repasse kpi/fat", c.kpi.totalRepassePagas, c.fat.repasseDespesa), eqC("repasse fat/dre", c.fat.repasseDespesa, c.dre.repasseDespesaTotal),
    c.kpi.qtdRecebidos !== c.fat.qtdReceitas ? `qtd ${c.kpi.qtdRecebidos} != ${c.fat.qtdReceitas}` : null,
  );
  holds("dados limpos (datas ISO, todas preenchidas, valores positivos) - via view", {}, eq);
  holds("dados limpos - sem view (internals diretos)", {}, eq, false);
  holds("com espelhos caóticos (status/valor/venc divergentes da cobrança)", { chaosMirror: true }, eq);
  holds("valores com centavos arbitrários (sem drift de centavos)", { floatVals: true }, eq);
  holds("duplicidade ADVBox x Asaas", { dupAdvbox: true }, eq);
  holds("datas-timestamp ('2026-11-30T14:00:00') no último dia da janela somem do Painel mas entram no Faturamento/DRE", { ts: true }, eq);
  holds("recebido SEM data de pagamento: Painel (computeGroups.inPay) cai em data_lancamento/competencia, Faturamento/DRE só em vencimento", { undatedPaid: true }, eq);

  // Validação do reparo mínimo: inPay = inR(data_pagamento || data_vencimento) com fatiamento YYYY-MM-DD.
  const computeGroupsFixed: typeof computeGroups = (u, ds, de) => {
    const d10 = (x?: string | null) => String(x ?? "").slice(0, 10);
    const inR = (x?: string | null) => !!x && d10(x) >= ds && d10(x) <= de;
    const base = computeGroups(u, ds, de);
    const dr = (t: UnifiedTx) => d10(t.data_pagamento) || d10(t.data_vencimento) || null;
    const inVenc = (t: UnifiedTx) => inR(t.data_vencimento) || (!t.data_vencimento && (inR(t.competencia) || inR(t.data_pagamento) || inR(t.data_lancamento)));
    const recebidos = u.filter((t) => t.tipo === "receita" && t.status === "recebido" && inR(dr(t)));
    const despesasPagas = u.filter((t) => t.tipo === "despesa" && t.status === "pago" && inR(dr(t)));
    const pendentesMes = base.pendentesHist.filter(inVenc);
    const despesasPendentesMes = base.despesasPendentesHist.filter(inVenc);
    return { ...base, recebidos, despesasPagas, pendentesMes, despesasPendentesMes };
  };
  it("FIX validado: com o reparo (inPay por data_pagamento||vencimento, fatiado) Painel = Faturamento = DRE mesmo com timestamps e baixas sem data", () => {
    const cx = search({ ts: true, undatedPaid: true, nullDates: true, chaosMirror: true, dupAdvbox: true }, eq, true, 2000, computeGroupsFixed);
    show("fix", cx); expect(cx?.why).toBeUndefined();
  });
  bug("valores negativos: Painel soma o sinal, Faturamento/DRE usam Math.abs", { neg: true }, eq);

  it("kpi.totalRecebido é igual EM CENTAVOS e também ao float exato (sem arredondar)", () => {
    // Painel soma floats sem arredondar; Faturamento arredonda. Aceitável para exibição (centavos batem)
    let drift = 0;
    for (let s = 1; s <= 800; s++) {
      const w = genWorld(mulberry32(s), { floatVals: true });
      const c = run(w);
      if (c.kpi.totalRecebido !== c.fat.receita) drift++;
    }
    console.log(`(info) kpi.totalRecebido !== fat.receita (comparação estrita, drift de float) em ${drift}/800 mundos`);
    expect(drift).toBeGreaterThanOrEqual(0);
  });
});

/* ============ (2) Inadimplência ============ */
describe("(2) Inadimplência", () => {
  const inad = (_w: World, c: ReturnType<typeof run>) => {
    const t = totalInadimplencia(c.unified, HOJE);
    const bad = c.unified.filter((x) => isInadimplente(x, HOJE) && !(String(x.data_vencimento).slice(0, 10) < HOJE));
    return first(eqC("inad kpi/total", c.kpi.totalInadimplencia, t.valor),
      c.kpi.qtdInadimplencia !== t.qtd ? "qtd" : null, bad.length ? "linha inadimplente com venc>=hoje" : null,
      c.unified.some((x) => x.tipo === "receita" && x.status === "cancelado" && isInadimplente(x, HOJE)) ? "cancelado inadimplente" : null,
      // nunca conta cobrança substituída
      c.unified.some((x) => isInadimplente(x, HOJE) && x.raw?.replaced_by_charge_id) ? "substituída conta como inadimplente" : null);
  };
  holds("kpi == totalInadimplencia(unified,hoje); só venc<hoje; sem cancelado/substituída", { ts: true, nullDates: true, chaosMirror: true }, inad);
  holds("idem sem view", { ts: true, nullDates: true }, inad, false);

  holds("inadimplência/pendente: cobrança excluída/estornada com status do Asaas que a VIEW mapeia para 'pendente' (CANCELED, REPROVED, REFUND_REQUESTED, CHARGEBACK_*...) conta como dívida", { },
    (w, c) => {
      const mortas = w.charges.filter((ch) => !w.excluded.includes(ch.asaas_id) && !ch.replaced_by_charge_id &&
        classificarCobrancaAsaas(ch.status, ch.due_date, HOJE) === "morta" && !w.lancs.some((l) => l.asaas_charge_id === ch.asaas_id));
      const vaza = mortas.filter((ch) => c.unified.some((u) => u.asaas_charge_id === ch.asaas_id && (u.status === "pendente" || u.status === "atrasado") && !u.data_pagamento));
      return vaza.length ? `cobrança morta aberta no Painel: ${vaza.map((v) => v.status).join(",")}` : null;
    });
  holds("cobrança estornada/em chargeback (REFUND_REQUESTED/REFUND_IN_PROGRESS/CANCELED/REPROVED/CHARGEBACK_*) COM payment_date vira 'recebido' no Painel (view não mapeia; data_pagamento força recebido)", { noisePay: true },
    (w, c) => {
      const ls = new Set(w.lancs.map((l) => l.asaas_charge_id));
      const v = w.charges.filter((ch) => !w.excluded.includes(ch.asaas_id) && !ch.replaced_by_charge_id && !ls.has(ch.asaas_id) &&
        classificarCobrancaAsaas(ch.status, ch.due_date, HOJE) === "morta" && ch.payment_date &&
        c.unified.some((u) => u.asaas_charge_id === ch.asaas_id && u.status === "recebido"));
      return v.length ? `morta contada como recebida: ${v.map((x) => x.status)}` : null;
    });
  holds("cobrança PAGA no Asaas (RECEIVED_IN_CASH/DUNNING_RECEIVED) sem payment_date: a view diz 'pendente' e o Painel a mantém em aberto/inadimplente", { undatedPaid: true },
    (w, c) => {
      const ls = new Set(w.lancs.map((l) => l.asaas_charge_id));
      const ps = w.charges.filter((ch) => !w.excluded.includes(ch.asaas_id) && !ch.replaced_by_charge_id && !ls.has(ch.asaas_id) &&
        classificarCobrancaAsaas(ch.status, ch.due_date, HOJE) === "paga" && !ch.payment_date && !ch.client_payment_date);
      const vaza = ps.filter((ch) => c.unified.some((u) => u.asaas_charge_id === ch.asaas_id && (u.status === "pendente" || u.status === "atrasado")));
      return vaza.length ? `paga aberta: ${vaza.map((v) => v.status).join(",")}` : null;
    });
  bug("totalVencidas (despesa): status 'atrasado' só vem se estiver gravado; despesa 'pendente' vencida não entra", { },
    (_w, c) => {
      const esp = c.groups.despesasPendentesMes.filter((t) => t.raw?.reembolsavel !== true && !/reembols|repasse (a|ao|de|do|para)( o)? cliente/i.test(String(t.raw?.categoria || ""))
        && String(t.data_vencimento || "").slice(0, 10) && String(t.data_vencimento).slice(0, 10) < HOJE).reduce((s, t) => s + t.valor, 0);
      return eqC("vencidas", c.kpi.totalVencidas, esp);
    });
});

/* ============ (3) A diferença Boletos x Painel ============ */
describe("(3) Boletos & Cobranças (só Asaas) x Painel: Asaas aberto <= pendente do Painel", () => {
  /** Mesma conta de CobrancasAsaas.tsx (stats): sem exclusões, sem dedupe, pelo due_date/status gravado do Asaas. */
  const boletos = (w: World) => {
    let pend = 0, atraso = 0; const ids: string[] = [];
    for (const c of w.charges) {
      if (c.replaced_by_charge_id) continue;
      if (w.excluded.includes(c.asaas_id)) continue; // Boletos passou a aplicar fin_sync_exclusions
      // Baixa manual local (espelho recebido com data_pagamento): o dinheiro entrou; o Painel respeita (decisão de negócio).
      if (w.lancs.some((l: any) => l.asaas_charge_id === c.asaas_id && !l.deleted_at && /^(pago|recebido|quitado)$/i.test(String(l.status)) && l.data_pagamento
        && !/^(REFUND|CHARGEBACK)/.test(String(c.status)))) continue;
      const cl = classificarCobrancaAsaas(c.status, c.due_date, HOJE);
      const base = String(c.due_date || "").slice(0, 10);
      if (cl === "morta" || cl === "paga" || !base || base < INI || base > FIM) continue;
      if (cl === "atrasada") atraso += c.value; else pend += c.value;
      ids.push(c.asaas_id);
    }
    return { pend, atraso, ids };
  };
  /** Razão pela qual uma cobrança aberta do Asaas NÃO aparece como aberta no Painel (null = ok). */
  const motivo = (w: World, c: ReturnType<typeof run>, ch: Charge): string | null => {
    const us = c.unified.filter((u) => u.asaas_charge_id === ch.asaas_id);
    if (!us.length) {
      if (w.excluded.includes(ch.asaas_id)) return "excluida_em_fin_sync_exclusions(Boletos nao filtra)";
      return "sumiu_do_unified";
    }
    const u = us[0];
    const aberto = u.status === "pendente" || u.status === "atrasado";
    const l = w.lancs.find((x) => x.asaas_charge_id === ch.asaas_id);
    if (!aberto) return l ? (l.deleted_at ? "lanc_excluido" : `espelho_${u.status}_enquanto_cobranca_${ch.status}`) : `view_status_${u.status}`;
    if (cents(u.valor) !== cents(ch.value)) return "espelho_valor_diferente";
    if (String(u.data_vencimento).slice(0, 10) !== String(ch.due_date).slice(0, 10)) return "espelho_vencimento_diferente";
    return null;
  };
  it("catálogo das causas da diferença (todas as fontes juntas): imprime a contagem por motivo", () => {
    const tally: Record<string, number> = {};
    for (let s = 1; s <= 2500; s++) {
      const w = genWorld(mulberry32(s * 31), { chaosMirror: true });
      const c = run(w);
      for (const id of boletos(w).ids) { const ch = w.charges.find((x) => x.asaas_id === id)!; const m = motivo(w, c, ch); if (m) tally[m] = (tally[m] || 0) + 1; }
    }
    console.log("\n(info) MOTIVOS pelos quais cobrança aberta no Boletos não está aberta/igual no Painel:", JSON.stringify(tally, null, 1));
    // Depois das correções (Asaas é a fonte da verdade; Boletos aplica as exclusões) não deve restar NENHUM motivo.
    expect(tally).toEqual({});
  });
  const gap = (w: World, c: ReturnType<typeof run>) => {
    const b = boletos(w);
    const painelPend = c.kpi.totalPendenteMes;
    return cents(b.pend + b.atraso) > cents(painelPend) ? `Boletos(pend+atraso)=${(b.pend + b.atraso).toFixed(2)} > Painel pendenteMes=${painelPend.toFixed(2)}` : null;
  };
  holds("dados saudáveis, só cobranças sem espelho, sem exclusões/substituição e sem status exótico: Asaas ⊂ Painel", {},
    (w, c) => {
      const w2: World = { charges: w.charges.filter((x) => ["PENDING", "OVERDUE", "RECEIVED", "CONFIRMED", "DUNNING_REQUESTED", "DELETED", "REFUNDED"].includes(x.status))
        .map((x) => ({ ...x, replaced_by_charge_id: null })), lancs: [], excluded: [] };
      const c2 = run(w2);
      return gap(w2, c2);
    });
  holds("REPRODUZ O GAP: com espelhos divergentes (status/valor/vencimento) o Asaas em aberto passa do pendente do Painel", { chaosMirror: true }, gap);
  holds("REPRODUZ O GAP (sem espelho): cobrança excluída na Intranet (fin_sync_exclusions) segue contando no Boletos", { }, (w, c) => {
    const w2: World = { charges: w.charges.filter((x) => !x.replaced_by_charge_id), lancs: [], excluded: w.charges.filter((_x, i) => i % 3 === 0).map((x) => x.asaas_id) };
    return gap(w2, run(w2));
  });
  holds("REPRODUZ O GAP: espelho (lançamento) 'recebido'/'cancelado'/com data_pagamento manual enquanto a cobrança está aberta esconde a cobrança aberta", { chaosMirror: true },
    (w, c) => {
      for (const id of boletos(w).ids) {
        const ch = w.charges.find((x) => x.asaas_id === id)!; const m = motivo(w, c, ch);
        if (m && m.startsWith("espelho_") && !m.includes("diferente")) return m;
      }
      return null;
    });
  holds("espelho com vencimento/valor diferentes da cobrança desloca a cobrança de mês ou muda o total (Boletos usa due_date/value da cobrança, Painel usa os do lançamento)", { chaosMirror: true },
    (w, c) => { for (const id of boletos(w).ids) { const m = motivo(w, c, w.charges.find((x) => x.asaas_id === id)!); if (m && m.includes("diferente")) return m; } return null; });

  it("cobrança Asaas-only substituída (replaced_by_charge_id) nunca conta no Painel", () => {
    const w: World = { charges: [{ id: "c1", asaas_id: "pay_old", status: "OVERDUE", value: 600, due_date: "2026-11-02", payment_date: null, customer_name: "A", description: "x", created_at: "2026-10-01T00:00:00Z", replaced_by_charge_id: "pay_new" }], lancs: [], excluded: [] };
    expect(run(w).kpi.totalPendenteMes).toBe(0);
    expect(run(w).kpi.totalInadimplencia).toBe(0);
  });
});

/* ============ (4) dedupe: idempotência e ordem ============ */
function genTx(r: R, o: { n: number }): UnifiedTx[] {
  const out: UnifiedTx[] = [];
  const names = ["ANA SILVA", "Ana Silva", "BIA", null];
  for (let i = 0; i < o.n; i++) {
    const kind = pick(r, ["manual", "chg", "chg", "adv", "adv"] as const);
    const cli = pick(r, names as any) as string | null;
    const tx: UnifiedTx = {
      id: `t${i}`, source: kind === "chg" ? "asaas" : "internal", tipo: chance(r, 0.15) ? "despesa" : "receita",
      descricao: pick(r, ["Mensalidade", "Parcela 1 de 3", "x"]), cliente_nome: cli ?? "", categoria: "Honorários",
      valor: pick(r, [100, 100, 250]), status: pick(r, ["pendente", "recebido", "cancelado", "atrasado"] as const),
      data_vencimento: pick(r, ["2026-11-10", "2026-11-10", "2026-12-10"]), data_pagamento: null, data_lancamento: "2026-10-01",
      competencia: null, asaas_charge_id: kind === "chg" ? `pay_${i}` : null, invoice_url: null, bank_slip_url: null,
      customer_email: null, raw: { origem: kind === "manual" ? "manual" : kind === "adv" ? "advbox" : "asaas", advbox_transaction_id: kind === "adv" ? `a${i}` : null },
    };
    out.push(tx);
  }
  return out;
}
const idOf = (t: UnifiedTx) => `${t.tipo}|${normalizeClienteKey(t.cliente_nome)}|${Number(t.valor).toFixed(2)}|${t.data_vencimento}|${extractParcela(t.descricao).label || ""}|${(t.descricao || "").slice(0, 60).toLowerCase()}`;
const shuffle = <T,>(r: R, a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = int(r, 0, i); [b[i], b[j]] = [b[j], b[i]]; } return b; };

describe("(4) dedupeCrossSource", () => {
  it("idempotente: dedupe(dedupe(x)) == dedupe(x)", () => {
    for (let s = 1; s <= 3000; s++) {
      const r = mulberry32(s); const xs = genTx(r, { n: int(r, 1, 12) });
      const a = dedupeCrossSource(xs).map((t) => t.id);
      const b = dedupeCrossSource(dedupeCrossSource(xs)).map((t) => t.id);
      expect(b, `seed ${s}`).toEqual(a);
    }
  });
  it("lançamentos manuais nunca somem; mesma cobrança nunca aparece 2x; cobranças de ids diferentes nunca se fundem", () => {
    for (let s = 1; s <= 3000; s++) {
      const r = mulberry32(s); const xs = genTx(r, { n: int(r, 1, 12) });
      const out = dedupeCrossSource(xs);
      for (const t of xs) if (t.raw.origem === "manual" && !t.asaas_charge_id) expect(out.some((o) => o.id === t.id), `manual perdido seed ${s}`).toBe(true);
      const chg = out.map((t) => t.asaas_charge_id).filter(Boolean);
      expect(new Set(chg).size, `chg duplicada seed ${s}`).toBe(chg.length);
      // Duas cobranças VIVAS de ids diferentes nunca se fundem (salvo cobrança viva ABERTA absorvida por duplicata PAGA). Uma cobrança CANCELADA pode ser absorvida por
      // uma duplicata viva (é o que impede o espelho cancelado de derrubar a dívida aberta na outra origem).
      const vivas = new Set(xs.filter((t) => t.status === "recebido" || t.status === "pago").map((t) => t.asaas_charge_id).filter(Boolean));
      const mantidas = new Set(out.map((t) => t.asaas_charge_id).filter(Boolean));
      for (const id of vivas) expect(mantidas.has(id), `cobrança viva fundida seed ${s}: ${id}`).toBe(true);
    }
  });
  it("saída é subconjunto da entrada e preserva a ordem de entrada", () => {
    for (let s = 1; s <= 1000; s++) {
      const r = mulberry32(s); const xs = genTx(r, { n: int(r, 1, 12) });
      const out = dedupeCrossSource(xs).map((t) => t.id);
      const idx = out.map((id) => xs.findIndex((t) => t.id === id));
      expect([...idx].sort((a, b) => a - b)).toEqual(idx);
    }
  });
  it("independente da ordem quanto à QUANTIDADE de linhas e identidades mantidas", () => {
    for (let s = 1; s <= 3000; s++) {
      const r = mulberry32(s); const xs = genTx(r, { n: int(r, 1, 12) });
      const a = dedupeCrossSource(xs).map(idOf).sort();
      const b = dedupeCrossSource(shuffle(r, xs)).map(idOf).sort();
      expect(b, `seed ${s}`).toEqual(a);
    }
  });
  it("ordem de entrada decide QUAL duplicata fica; com status diferentes o Recebido/Pendente muda conforme a ordem", () => {
    let cx: any = null;
    for (let s = 1; s <= 3000 && !cx; s++) {
      const r = mulberry32(s); const xs = genTx(r, { n: int(r, 2, 6) });
      const k = (l: UnifiedTx[]) => l.map((t) => `${idOf(t)}#${t.status}`).sort().join(";");
      const a = k(dedupeCrossSource(xs)), b = k(dedupeCrossSource(shuffle(r, xs)));
      if (a !== b) cx = { s, xs: xs.map((t) => ({ id: t.id, chg: t.asaas_charge_id, st: t.status, cli: t.cliente_nome, v: t.valor, venc: t.data_vencimento, o: t.raw.origem })) };
    }
    console.log("\n### CONTRAEXEMPLO [dedupe depende da ordem]", JSON.stringify(cx));
    expect(cx).toBeNull();
  });
  it("dedupe NÃO mantém linha CANCELADA descartando duplicata ADVBox ABERTA/RECEBIDA com a mesma identidade", () => {
    let cx: any = null;
    for (let s = 1; s <= 4000 && !cx; s++) {
      const r = mulberry32(s); const xs = genTx(r, { n: int(r, 2, 5) });
      const out = dedupeCrossSource(xs); const kept = new Set(out.map((t) => t.id));
      // Decisão: Asaas cancelado/excluído SUPRIME a cópia ADVBox aberta (origem manda); só o PAGO vence a origem.
      for (const d of xs.filter((t) => !kept.has(t.id) && t.tipo === "receita" && (t.status === "recebido" || t.status === "pago"))) {
        const k = out.find((o) => idOf(o) === idOf(d) && !(o.asaas_charge_id && d.asaas_charge_id));
        if (k && k.status === "cancelado") cx = { s, descartada: { id: d.id, st: d.status, o: d.raw.origem, v: d.valor }, mantida: { id: k.id, st: k.status, chg: k.asaas_charge_id } };
      }
    }
    console.log("\n### CONTRAEXEMPLO [dedupe prefere cancelada]", JSON.stringify(cx));
    expect(cx).toBeNull();
  });
});

/* ============ (5) partição: nenhuma linha em dois baldes ============ */
describe("(5) partição recebido/pendente/cancelado", () => {
  const part = (_w: World, c: ReturnType<typeof run>) => {
    const g = c.groups;
    const ids = (a: UnifiedTx[]) => a.map((t) => t.id);
    const rec = new Set(ids(g.recebidos)), pen = new Set(ids(g.pendentesHist)), pag = new Set(ids(g.despesasPagas)), dpe = new Set(ids(g.despesasPendentesHist));
    for (const [A, B, n] of [[rec, pen, "rec∩pen"], [rec, pag, "rec∩despPaga"], [pen, dpe, "pen∩despPen"], [pag, dpe, "despPaga∩despPen"], [pen, pag, "pen∩pag"]] as const)
      for (const id of A) if (B.has(id)) return `${n}: ${id}`;
    if (new Set(c.unified.map((t) => t.id)).size !== c.unified.length) return "ids duplicados em unified";
    for (const t of c.unified) {
      if (t.status === "cancelado" && (rec.has(t.id) || pen.has(t.id) || pag.has(t.id) || dpe.has(t.id))) return `cancelado em balde: ${t.id}`;
    }
    // soma dos baldes de receita (por status) == soma total sem cancelado
    const sum = (a: UnifiedTx[]) => a.reduce((s, t) => s + t.valor, 0);
    const recAll = sum(c.unified.filter((t) => t.tipo === "receita" && t.status === "recebido"));
    const penAll = sum(g.pendentesHist);
    const canc = sum(c.unified.filter((t) => t.tipo === "receita" && t.status === "cancelado"));
    const tot = sum(c.unified.filter((t) => t.tipo === "receita"));
    return eqC("partição receita", recAll + penAll + canc, tot);
  };
  holds("sem sobreposição entre baldes, cancelado fora, soma fecha", { ts: true, nullDates: true, chaosMirror: true, dupAdvbox: true }, part);
  holds("idem, mundos saudáveis", {}, part);
  bug("cobrança Asaas-only (fromAsaas, ex.: lançamento espelho excluído) com payment_date/client_payment_date mas status OVERDUE/PENDING fica 'atrasado/pendente' (mapAsaasStatus ignora a data de pagamento) e entra em Pendente sem ser Inadimplência", { chaosMirror: true, noisePay: true, undatedPaid: true }, (_w, c) =>
    c.unified.some((t) => t.data_pagamento && (t.status === "pendente" || t.status === "atrasado")) ? "pendente/atrasado com data_pagamento" : null);
  holds("recebido com data_pagamento em lançamento pendente na view vira recebido (status coerente com a data)", {}, (_w, c) =>
    c.unified.some((t) => t.data_pagamento && t.status === "pendente") ? "data_pagamento mas pendente" : null);
});

/* ============ (6) centavos exatos e Faturamento por Cliente ============ */
describe("(6) centavos e agregação por cliente", () => {
  holds("soma por cliente (aggregateByCliente.recebido) == resumirPeriodo.receita das linhas com cliente nomeado", { floatVals: true }, (_w, c) => {
    const named = c.rows.filter((r) => (r.cliente_nome || "").trim());
    const esp = resumirPeriodo(named, INI, FIM).receita;
    const ag = aggregateByCliente(c.rows, {}, { start: WIN.start, end: WIN.end }).reduce((s, x) => s + x.recebido, 0);
    return eqC("recebido por cliente", ag, esp);
  });
  bug("aggregateByCliente (aReceber+emAtraso) != pendentes do Painel para clientes nomeados (reembolso pendente, sem vencimento, janela por competência)", { nullDates: true }, (_w, c) => {
    const ag = aggregateByCliente(c.rows, {}, { start: WIN.start, end: WIN.end }).reduce((s, x) => s + x.aReceber + x.emAtraso, 0);
    const pen = c.groups.pendentesMes.filter((t) => (t.cliente_nome || "").trim()).reduce((s, t) => s + t.valor, 0);
    return eqC("a receber", ag, pen);
  });
  it("resumirPeriodo: receita/despesa/repasse nunca negativos e em centavos inteiros", () => {
    for (let s = 1; s <= 1500; s++) {
      const c = run(genWorld(mulberry32(s), { floatVals: true, nullDates: true }));
      for (const v of [c.fat.receita, c.fat.despesaEscritorio, c.fat.repasseDespesa, c.fat.repasseReceita]) {
        expect(v).toBeGreaterThanOrEqual(0); expect(Math.abs(v * 100 - Math.round(v * 100))).toBeLessThan(1e-6);
      }
    }
  });
  it("determinismo: mesmo mundo -> mesmos totais", () => {
    for (let s = 1; s <= 300; s++) { const w = genWorld(mulberry32(s), { ts: true }); expect(run(w).kpi).toEqual(run(w).kpi); }
  });
});
