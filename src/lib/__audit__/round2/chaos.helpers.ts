/**
 * Infra do teste de caos (round 2): PRNG com semente, geradores de SUJEIRA, varredura de saída (NaN/Infinity),
 * sonda (probe) e minimizador (shrinker) de contraexemplos.
 *
 * Duas camadas de sujeira:
 *   "banco"  = o que o Postgres/PostgREST/formulários REALMENTE podem entregar: null, '', strings numéricas,
 *              datas inválidas como texto ('2026-13-45', 'infinity', ano de 5 dígitos), timestamps, negativos, 1e15,
 *              ids repetidos/ausentes, textos gigantes, emoji/unicode, status desconhecidos.
 *   "hostil" = tudo isso MAIS violação de tipo: NaN, Infinity, objetos, arrays, números onde se espera texto, linhas nulas.
 * Bug na camada "banco" = tela quebra com dado que existe de verdade. Bug só em "hostil" = falta de defesa em profundidade.
 */
import { inspect } from "node:util";
import { mulberry32 } from "../synth";

export type R = () => number;
export type Tier = "banco" | "hostil";
export interface G { r: R; tier: Tier; p: number; seq: number }
export const mkG = (seed: number, tier: Tier, p = 0.25): G => ({ r: mulberry32(seed), tier, p, seq: 0 });

export const chance = (g: G, p: number) => g.r() < p;
export const pick = <T,>(g: G, a: readonly T[]): T => a[Math.floor(g.r() * a.length)];
export const int = (g: G, lo: number, hi: number) => lo + Math.floor(g.r() * (hi - lo + 1));
const pad = (n: number, w = 2) => String(n).padStart(w, "0");

/* --------------------------- pools de sujeira --------------------------- */
export const BIG = "x".repeat(20_000);
const TEXT_BANCO: any[] = [
  null, "", " ", "   ", "\t\n", "null", "undefined", "NaN", "Infinity", "José da Conceição Ñandú", "ÀÉÎÕÜ ççÇ", "😀 Maria 🧑‍⚖️",
  "Ａｎａ Ｓｉｌｖａ", "é combinante", "a\u0000b", "\ud83d", "<b>x</b>", "constructor", "__proto__", "toString", "ANA   SILVA",
  "ana silva.", "'; DROP TABLE x;--", BIG, "parcela " + " ".repeat(5000), " 1" + " ".repeat(5000), "9/".repeat(3000),
  "Parcela 1 de 3", "1/2", "999/999", "0/0", "(1/2)", "R$ 100,00", "cus_123", "pay_abc", "Escritório Sueli Pereira Dias",
];
const TEXT_HOSTIL: any[] = [0, 1, 123, NaN, {}, { a: 1 }, [], ["ANA"], [1, 2], true, false, new Date("2026-11-05"), undefined];
const DATE_BANCO: any[] = [
  null, "", " ", "2026-13-45", "0000-00-00", "2026-02-30", "2026-00-10", "2026-11-00", "infinity", "-infinity", "20266-11-05",
  "0001-01-01 BC", "2026-11-05T14:00:00", "2026-11-05 14:00:00+00", "2026-11-05T14:00:00.123456-03:00", "2026-11-05T25:61:61",
  "26-11-05", "05/11/2026", "2026-11-5", " 2026-11-05", "abc", "9999-12-31", "1900-01-01", "1970-01-01", "T00:00", "2026", "2026-11", BIG,
];
const DATE_HOSTIL: any[] = [1.7e12, 0, -1, NaN, Infinity, {}, [], ["2026-11-05"], new Date("2026-11-05"), new Date(NaN), true, false, undefined];
const MONEY_BANCO: any[] = [
  null, 0, -0, -50, -0.01, 1e15, -1e15, 99999999999999.99, "123.45", "0", "-10", "1e3", 0.1 + 0.2, 1e-9, 12.345, 12.355,
  123456789.987654321, 1e21, 5e-324,
];
const MONEY_HOSTIL: any[] = [NaN, Infinity, -Infinity, "abc", "1.234,56", "R$ 100,00", "", " ", {}, [], [5], [1, 2], true, undefined, "0x10"];
export const STATUS_LANC: any[] = [
  "pendente", "recebido", "pago", "cancelado", "atrasado", "Quitado", "estornado", "vencido", "Pago ", "PAGO", "Recebido", "paga",
  "liquidada", "concluída", "overdue", "refunded", "excluido", "aberto", "parcial", "em análise", "WEIRD", "1", "true", null, "", "  ", BIG,
];
const STATUS_ASAAS_ALL: any[] = [
  "PENDING", "OVERDUE", "RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH", "DUNNING_REQUESTED", "DUNNING_RECEIVED", "DELETED", "REFUNDED",
  "REFUND_REQUESTED", "REFUND_IN_PROGRESS", "CANCELED", "CANCELLED", "REPROVED", "CHARGEBACK_REQUESTED", "CHARGEBACK_DISPUTE",
  "AWAITING_CHARGEBACK_REVERSAL", "AWAITING_RISK_ANALYSIS", "received", "Received ", "NEW_STATUS_2027", null, "", "PENDING\u0000",
];
const STATUS_HOSTIL: any[] = [0, 1, {}, [], ["PAID"], true, NaN, undefined];
const OBJ_JUNK: any[] = [null, undefined, "str", 5, [], {}, ["a"], true, NaN];

const NOMES_OK = ["ANA SILVA", "Ana  Silva", "ana silva.", "BIA", "JOÃO", "Joao", "CAIO", "Maria da Conceição", "MARIA DA CONCEICAO", "Zé"];
const DESC_OK = ["Mensalidade", "Parcela 1 de 3", "Parcela 2 de 3", "Honorários", "Cobrança", "Entrada", "3/12", "Acordo judicial"];
const CAT_OK = [null, "Honorários", "Mensalidade", "Reembolso de custas", "reembolso", "Repasse ao cliente", "Salário", "Repasse a advogado parceiro", "RPV", "Precatório", "Internet", "Impostos"];

/* --------------------------- campos --------------------------- */
function dirty(g: G, valid: () => any, banco: any[], hostil: any[], p = g.p): any {
  if (!chance(g, p)) return valid();
  const pool = g.tier === "hostil" && (chance(g, 0.5) || !banco.length) ? hostil : banco;
  return pool.length ? pick(g, pool) : valid();
}
export const validDate = (g: G): string => {
  const d = new Date(Date.UTC(2025, 9, 1 + int(g, 0, 520)));
  const s = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  return chance(g, 0.3) ? `${s}T${pick(g, ["00:00:00", "14:00:00", "23:59:59", "03:00:00.000Z"])}` : s;
};
export const fDate = (g: G, nullable = true) => dirty(g, () => (nullable && chance(g, 0.15) ? null : validDate(g)), DATE_BANCO, DATE_HOSTIL);
export const fMoney = (g: G) => dirty(g, () => pick(g, [100, 100, 250, 33.33, 0.1, 0.2, 1234.56, 99.99, 10.05, 0.07, 1500, 40000, -20]), MONEY_BANCO, MONEY_HOSTIL);
export const fText = (g: G, ok: readonly any[] = NOMES_OK) => dirty(g, () => pick(g, ok), TEXT_BANCO, TEXT_HOSTIL);
export const fStatusL = (g: G) => dirty(g, () => pick(g, ["pendente", "pendente", "recebido", "pago", "cancelado", "atrasado"]), STATUS_LANC, STATUS_HOSTIL);
export const fStatusA = (g: G) => dirty(g, () => pick(g, ["PENDING", "PENDING", "RECEIVED", "OVERDUE", "CONFIRMED", "DELETED", "REFUNDED", "DUNNING_REQUESTED", "RECEIVED_IN_CASH"]), STATUS_ASAAS_ALL, STATUS_HOSTIL);
export const fObj = (g: G, valid: () => any) => dirty(g, valid, [null, undefined, {}], OBJ_JUNK);
/** id: normalmente único; às vezes repetido ou ausente. */
export function fId(g: G, prefix: string, pool = 60): any {
  g.seq++;
  if (chance(g, g.p * 0.4)) return chance(g, 0.5) ? null : undefined;
  if (chance(g, g.p * 0.4)) return `${prefix}dup${int(g, 0, 3)}`;
  if (g.tier === "hostil" && chance(g, g.p * 0.1)) return pick(g, [0, 1, 5, "", {}, [], "constructor", "__proto__"]);
  return `${prefix}${g.seq % (pool * 1000)}`;
}

/* --------------------------- linhas --------------------------- */
export function genInternal(g: G, asaasIds: string[]): any {
  const tipo = chance(g, 0.3) ? "despesa" : "receita";
  const link = asaasIds.length && chance(g, 0.35) ? pick(g, asaasIds) : null;
  return {
    id: fId(g, "l_"), tipo: dirty(g, () => tipo, [null, "", "RECEITA", "saida", "expense", "outro"], [1, {}, []]),
    valor: fMoney(g), status: fStatusL(g),
    data_vencimento: fDate(g), data_pagamento: chance(g, 0.4) ? fDate(g) : null, created_at: fDate(g),
    cliente_nome: fText(g), descricao: fText(g, DESC_OK), categoria: fText(g, CAT_OK),
    origem: dirty(g, () => pick(g, ["manual", "manual", "advbox", "asaas", "import_planilha"]), [null, "", "MANUAL", " manual "], [1, {}]),
    fonte: pick(g, ["lancamento", "cobranca_pagamento"]), centro_custo_id: dirty(g, () => (chance(g, 0.3) ? `cc_${int(g, 0, 5)}` : null), ["", "cc_999"], ["constructor", "__proto__", "toString", 1, {}]),
    asaas_charge_id: dirty(g, () => link, ["", " ", "pay_inexistente", "pay_dup"], [0, {}, []], g.p * 0.5),
    advbox_transaction_id: chance(g, 0.15) ? int(g, 1, 99999) : null,
    reembolsavel: dirty(g, () => (tipo === "despesa" && chance(g, 0.3) ? true : null), ["", "true", 1, 0], [{}, []], g.p * 0.5),
    reembolsado_em: null, subtipo_despesa: null, subtipo_receita: null,
    asaas_customer_id: dirty(g, () => (chance(g, 0.3) ? `cus_${int(g, 1, 8)}` : null), ["", "cus_"], [1, {}]),
    cliente_advbox_id: dirty(g, () => (chance(g, 0.3) ? int(g, 1, 8) : null), ["", "abc", "12", 0, -1, 1e15], [NaN, Infinity, {}, []]),
    deleted_at: chance(g, 0.04) ? "2026-11-01T00:00:00Z" : null,
  };
}
export function genAsaas(g: G): any {
  const n = ++g.seq;
  return {
    id: fId(g, "ac_"), asaas_id: dirty(g, () => `pay_${n % 40}`, ["", " ", "pay_dup"], [0, {}, []], g.p * 0.4), status: fStatusA(g), value: fMoney(g),
    due_date: fDate(g), payment_date: chance(g, 0.4) ? fDate(g) : null, client_payment_date: chance(g, 0.1) ? fDate(g) : null,
    customer_name: fText(g), asaas_customer_id: dirty(g, () => `cus_${int(g, 1, 8)}`, ["", null], [1, {}]),
    description: fText(g, DESC_OK), created_at: fDate(g),
    replaced_by_charge_id: dirty(g, () => (chance(g, 0.08) ? `pay_${int(g, 0, 39)}` : null), ["", "pay_dup"], [0, {}]),
    invoice_url: null, bank_slip_url: null,
    raw_payload: fObj(g, () => ({ customerEmail: "a@b.c", paymentDate: chance(g, 0.2) ? validDate(g) : null })),
  };
}
export function genUnified(g: G): any {
  const tipo = dirty(g, () => (chance(g, 0.3) ? "despesa" : "receita"), [null, "", "RECEITA"], [1, {}]);
  const status = g.tier === "banco"
    ? pick(g, ["recebido", "pago", "pendente", "atrasado", "cancelado"] as const)
    : dirty(g, () => pick(g, ["recebido", "pago", "pendente", "atrasado", "cancelado"]), STATUS_LANC, STATUS_HOSTIL, g.p);
  const valor = g.tier === "banco" ? pick(g, [100, 250, 33.33, 0.1, 1234.56, -20, 0, 1e15, 99999999999999.99, 1e-9]) : fMoney(g);
  return {
    id: fId(g, "i_"), source: dirty(g, () => pick(g, ["internal", "asaas"]), [], [1, {}, null]), tipo,
    descricao: g.tier === "banco" ? pick(g, DESC_OK.concat(["", BIG])) : fText(g, DESC_OK),
    cliente_nome: g.tier === "banco" ? pick(g, NOMES_OK.concat(["", "⚠️ Cliente não sincronizado", "😀 Zé"])) : fText(g),
    categoria: g.tier === "banco" ? pick(g, ["Honorários", "Outros", "Reembolso de custas", ""]) : fText(g, CAT_OK),
    valor, status, data_vencimento: fDate(g), data_pagamento: fDate(g), data_lancamento: fDate(g), competencia: fDate(g),
    asaas_charge_id: dirty(g, () => (chance(g, 0.3) ? `pay_${int(g, 0, 20)}` : null), ["", "pay_dup"], [0, {}]),
    invoice_url: null, bank_slip_url: null, customer_email: null,
    raw: fObj(g, () => ({ id: `r${g.seq}`, categoria: pick(g, CAT_OK), reembolsavel: chance(g, 0.2) ? true : null, origem: pick(g, ["manual", "advbox", "asaas"]),
      advbox_transaction_id: chance(g, 0.2) ? 7 : null, subtipo_receita: null, subtipo_despesa: null, centro_custo_id: null })),
  };
}
export function genFinRow(g: G): any {
  return {
    id: fId(g, "f_"), tipo: dirty(g, () => (chance(g, 0.3) ? "despesa" : "receita"), [null, "", "RECEITA", "saida"], [1, {}]),
    valor: fMoney(g), data_vencimento: fDate(g), data_pagamento: chance(g, 0.45) ? fDate(g) : null, status: fStatusL(g),
    categoria: fText(g, CAT_OK), cliente_nome: fText(g), descricao: fText(g, DESC_OK),
    origem: dirty(g, () => pick(g, ["manual", "advbox", "asaas"]), [null, "", "MANUAL"], [1, {}]),
    fonte: pick(g, ["lancamento", "cobranca_pagamento"]),
    centro_custo_id: dirty(g, () => (chance(g, 0.3) ? `cc_${int(g, 0, 5)}` : null), ["", "cc_999"], ["constructor", "__proto__", "toString", 1, {}]),
    asaas_charge_id: dirty(g, () => (chance(g, 0.3) ? `pay_${int(g, 0, 20)}` : null), ["", "pay_dup"], [0, {}]),
    advbox_transaction_id: chance(g, 0.15) ? int(g, 1, 99999) : null,
    reembolsavel: dirty(g, () => (chance(g, 0.15) ? true : null), ["", "true", 1, 0], [{}, []]),
    reembolsado_em: chance(g, 0.1) ? validDate(g) : null, subtipo_despesa: null, subtipo_receita: null,
  };
}
const DATA_CONTRATO_BANCO = ["2026-03-05T10:20:00", "2026-03-05 10:20:00+00", "20266-03-05", "infinity", "0001-01-01", "9999-12-31", "2026-03-05T23:59:59.999Z"];
const DATA_CONTRATO_HOSTIL: any[] = [null, "", " ", "2026-13-45", "0000-00-00", "abc", 1.7e12, NaN, {}, undefined, 0];
export function genContrato(g: G, i: number): any {
  return {
    id: dirty(g, () => `c_${i}`, [], ["c_dup", "", null, 0, {}, undefined], g.p * 0.4), cliente_nome: g.tier === "banco" ? pick(g, NOMES_OK.concat(["", "😀 Zé", BIG])) : fText(g), cliente_advbox_id: null, descricao: null,
    valor_total: g.tier === "banco" ? pick(g, [1000, 50.5, 0.01, 1e12, null]) : fMoney(g),
    data_contrato: dirty(g, () => (chance(g, 0.3) ? `${validDate(g).slice(0, 10)}T${pick(g, ["10:20:00", "23:59:59", "00:00:00"])}` : validDate(g).slice(0, 10)), DATA_CONTRATO_BANCO, DATA_CONTRATO_HOSTIL),
    status: dirty(g, () => pick(g, ["ativo", "ativo", "encerrado", "cancelado"]), ["ATIVO", "", null, "pausado"], [1, {}]),
    observacoes: null, deleted_at: chance(g, 0.05) ? "2026-01-01" : null,
    tipo_honorario: dirty(g, () => pick(g, ["fixo", "percentual", "misto"]), [null, "", "outro"], [1, {}]),
  };
}
export function genVinculo(g: G, lancIds: any[], contratoIds: any[]): any {
  return {
    contrato_id: dirty(g, () => (contratoIds.length ? pick(g, contratoIds) : null), [null, "c_inexistente", ""], [0, {}]),
    lancamento_id: dirty(g, () => (lancIds.length ? pick(g, lancIds) : "x"), [null, "", "inexistente"], [0, {}]),
    modo: dirty(g, () => pick(g, ["manual", "excluido"]), [null, "", "outro"], [1, {}]),
  };
}
export const genWindow = (g: G): { start: Date; end: Date } => {
  const k = pick(g, ["mes", "ano", "tudo", "mesmo-dia", "invertida", "mes", "ano"] as const);
  const d = (y: number, m: number, dd: number) => new Date(y, m, dd);
  switch (k) {
    case "mes": return { start: d(2026, 10, 1), end: d(2026, 10, 30) };
    case "ano": return { start: d(2026, 0, 1), end: d(2026, 11, 31) };
    case "tudo": return { start: d(1900, 0, 1), end: d(2999, 11, 31) };
    case "mesmo-dia": return { start: d(2026, 10, 15), end: d(2026, 10, 15) };
    case "invertida": return { start: d(2026, 11, 31), end: d(2026, 0, 1) };
  }
};

/* --------------------------- varredura de saída --------------------------- */
const SKIP_KEYS = new Set(["raw", "max"]); // raw = eco da entrada; max = Infinity legítimo em FAIXAS
const TEXT_KEYS = new Set(["vencimento", "competencia", "mesISO", "mes", "key", "rotulo"]);
export function scan(out: any, path = "$", seen = new Set<any>(), depth = 0): string | null {
  if (typeof out === "number") return Number.isFinite(out) ? null : `${path}=${String(out)}`;
  if (out == null || typeof out !== "object") return null;
  if (seen.has(out) || depth > 7) return null;
  seen.add(out);
  if (out instanceof Map) { let i = 0; for (const [k, v] of out) { const f = scan(v, `${path}.get(${String(k)})`, seen, depth + 1); if (f) return f; if (++i > 50000) break; } return null; }
  if (out instanceof Set || out instanceof Date) return null;
  if (Array.isArray(out)) {
    const lim = Math.min(out.length, 50000);
    for (let i = 0; i < lim; i++) { const f = scan(out[i], `${path}[]`, seen, depth + 1); if (f) return f; }
    return null;
  }
  for (const k of Object.keys(out)) {
    if (SKIP_KEYS.has(k)) continue;
    const v = out[k];
    if (typeof v === "string" && TEXT_KEYS.has(k) && /NaN|Invalid Date|undefined/.test(v)) return `${path}.${k}="${v.slice(0, 40)}"`;
    const f = scan(v, `${path}.${k}`, seen, depth + 1);
    if (f) return f;
  }
  return null;
}

/* --------------------------- sonda + shrinker --------------------------- */
export interface Failure { kind: "throw" | "nonfinite" | "invariante"; sig: string; msg: string }
export function failureOf(run: () => any, check?: (out: any) => string | null): Failure | null {
  let out: any;
  try { out = run(); } catch (e: any) {
    const msg = `${e?.name ?? "Error"}: ${String(e?.message ?? e).slice(0, 120)}`;
    return { kind: "throw", msg, sig: `throw:${msg.replace(/\d+/g, "N").replace(/"[^"]*"/g, '"…"').slice(0, 90)}` };
  }
  const nf = scan(out);
  if (nf) return { kind: "nonfinite", msg: nf, sig: `nonfinite:${nf.replace(/=.*$/, "").replace(/\[\d+\]/g, "[]")}:${nf.replace(/^.*=/, "").slice(0, 10)}` };
  const inv = check?.(out);
  if (inv) return { kind: "invariante", msg: inv, sig: `invariante:${inv.replace(/\d+/g, "N").slice(0, 70)}` };
  return null;
}

type Case = Record<string, any>;
export function shrinkCase<C extends Case>(c: C, bad: (c: C) => boolean): C {
  let cur = c;
  const withKey = (k: string, v: any) => ({ ...cur, [k]: v }) as C;
  const arrKeys = () => Object.keys(cur).filter((k) => Array.isArray(cur[k]));
  for (let pass = 0; pass < 3; pass++) {
    let changed = false;
    for (const k of arrKeys()) {
      if (cur[k].length && bad(withKey(k, []))) { cur = withKey(k, []); changed = true; continue; }
      let arr: any[] = cur[k]; let n = 2;
      while (arr.length >= 2) {
        const chunk = Math.ceil(arr.length / n); let removed = false;
        for (let i = 0; i < arr.length; i += chunk) {
          const cand = arr.slice(0, i).concat(arr.slice(i + chunk));
          if (bad(withKey(k, cand))) { arr = cand; n = Math.max(n - 1, 2); removed = true; changed = true; break; }
        }
        if (!removed) { if (chunk === 1) break; n = Math.min(n * 2, arr.length); }
      }
      cur = withKey(k, arr);
    }
    for (const k of arrKeys()) {
      if (k === "w") continue; // janelas de período (Date) não são linhas de dados
      const arr = cur[k].slice();
      for (let i = 0; i < arr.length; i++) {
        const row = arr[i];
        if (row == null || typeof row !== "object" || Array.isArray(row)) continue;
        let r = { ...row };
        for (const f of Object.keys(r)) {
          for (const repl of [Symbol.for("delete"), null]) {
            const cand = { ...r };
            if (repl === Symbol.for("delete")) delete cand[f]; else { if (cand[f] === null) continue; cand[f] = null; }
            const a2 = arr.slice(); a2[i] = cand;
            if (bad(withKey(k, a2))) { r = cand; arr[i] = cand; changed = true; break; }
          }
        }
      }
      cur = withKey(k, arr);
    }
    if (!changed) break;
  }
  return cur;
}

export interface Found { sig: string; kind: Failure["kind"]; msg: string; n: number; minimal: any }
export interface ProbeResult { iters: number; rows: number; found: Found[] }
export function probe<C extends Case>(
  gen: (g: G) => C, run: (c: C) => any, tier: Tier, opts: { iters?: number; seed?: number; check?: (c: C, out: any) => string | null; p?: number } = {},
): ProbeResult {
  const iters = opts.iters ?? 60;
  const g = mkG((opts.seed ?? 4242) + (tier === "hostil" ? 999 : 0), tier, opts.p ?? 0.25);
  const found = new Map<string, Found>();
  let rows = 0;
  for (let i = 0; i < iters; i++) {
    const c = gen(g);
    for (const v of Object.values(c)) if (Array.isArray(v)) rows += v.length;
    const f = failureOf(() => run(c), opts.check ? (o) => opts.check!(c, o) : undefined);
    if (!f) continue;
    const ex = found.get(f.sig);
    if (ex) { ex.n++; continue; }
    if (found.size >= 5) continue;
    const minimal = shrinkCase(c, (cc) => failureOf(() => run(cc), opts.check ? (o) => opts.check!(cc, o) : undefined)?.sig === f.sig);
    found.set(f.sig, { sig: f.sig, kind: f.kind, msg: f.msg, n: 1, minimal });
  }
  return { iters, rows, found: [...found.values()] };
}
export const show = (x: any) => inspect(x, { depth: 6, breakLength: 140, maxStringLength: 70, maxArrayLength: 12 });
