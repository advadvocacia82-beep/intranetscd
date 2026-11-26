/**
 * ROUND 2 / TAREFA 1 — ROBUSTEZ COM DADOS SUJEITOS A CAOS.
 *
 * Alimenta as calculadoras REAIS com milhares de linhas aleatórias (PRNG com semente) cheias de lixo e exige:
 *   (1) nunca lançar exceção;  (2) nunca devolver NaN/Infinity em número algum;  (3) invariantes (partição, idempotência,
 *   aditividade) no subconjunto "saneável".
 *
 * Duas camadas (ver chaos.helpers.ts):
 *   "banco"  = sujeira que o Postgres/PostgREST/formulário realmente entrega (null, '', datas '2026-13-45'/'infinity'/ano de 5 dígitos…).
 *   "hostil" = banco + violação de tipo (NaN, Infinity, objeto, array, número onde se espera texto, linha nula).
 *
 * `it.fails('BUG: …')` = bug CONFIRMADO: o teste passa enquanto o bug existir; quando for corrigido ele passa a FALHAR e deve virar `it`.
 * Cada bug traz o contraexemplo mínimo e a correção sugerida (como texto no comentário; NADA foi aplicado ao código).
 *
 * Para ver os contraexemplos mínimos achados pela sonda:  AUDIT_DUMP=1 npx vitest run src/lib/__audit__/round2/chaos.test.ts
 *
 * Observação: rodado contra a árvore de trabalho com alterações NÃO commitadas em unified-transacoes.ts/inadimplencia.ts.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { format, subDays } from "date-fns";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { buildUnifiedTransacoes, computeGroups, computeKpisFromGroups, dedupeCrossSource, normalizeStatus, mapAsaasStatus } from "@/lib/unified-transacoes";
import { dedupeFinRows, janelasFaturamento, repassesPendentes, resumirPeriodo, unifiedToFinRow } from "@/lib/faturamentoPeriodos";
import { aggregateByCliente, calcKPIs, computeDRE, projetar6Meses } from "@/lib/faturamentoCliente";
import { aggregateComContratos, atribuirLancamentos, contarExitoIndefinido, resumoContrato } from "@/lib/faturamentoContratos";
import { aggregateComContratosFast, atribuirLancamentosFast, contarExitoIndefinidoFast, prepararAgregacao } from "@/lib/faturamentoContratosRapido";
import { agruparPorCliente, resumoFaixas } from "@/lib/inadimplenciaView";
import { ASAAS_MORTOS, ASAAS_PAGOS, classificarCobrancaAsaas, diasDeAtraso, isInadimplente, totalInadimplencia } from "@/lib/inadimplencia";
import { addMonthsISO, dividirCentavos, montarPlano } from "@/lib/parcelas";
import * as H from "./chaos.helpers";

const HOJE = "2026-11-26";
const DUMP = !!process.env.AUDIT_DUMP;

beforeAll(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-11-26T15:00:00-03:00")); });
afterAll(() => { vi.useRealTimers(); });

/* ===================================================================================== */
/*  A. SONDA GENÉRICA: cada calculadora x 2 camadas de sujeira x ~100 lotes (~6-13 mil linhas) */
/* ===================================================================================== */
const N = (g: H.G, lo = 20, hi = 120) => H.int(g, lo, hi);
const entries = (g: H.G, kind: string, n: number): [any, any][] => Array.from({ length: n }, (_, i) => [kind === "adv" ? i + 1 : `${kind}_${i + 1}`, H.fText(g)]);
/** nº de parcelas: banco = o que alguém digita; hostil = lixo. (Sem 1e9: o teste não pode derrubar o processo — ver BUG-2.) */
const parcelasGen = (g: H.G): any => {
  if (H.chance(g, 0.7)) return H.int(g, 1, 36);
  return g.tier === "banco" ? H.pick(g, [0, -3, 2.5, "12", null, "", 5000]) : H.pick(g, [0, -3, 2.5, "12", null, "", 5000, NaN, Infinity, -Infinity, {}, [], 1e15, true, "abc"]);
};
const unifiedCase = (g: H.G) => ({ u: Array.from({ length: N(g) }, () => H.genUnified(g)) });
const finCase = (g: H.G) => ({ f: Array.from({ length: N(g) }, () => H.genFinRow(g)) });
const contratosCase = (g: H.G) => {
  const f = Array.from({ length: N(g) }, () => H.genFinRow(g));
  const cs = Array.from({ length: N(g, 3, 25) }, (_, i) => H.genContrato(g, i));
  return { f, cs, vs: Array.from({ length: N(g, 0, 15) }, () => H.genVinculo(g, f.map((x) => x.id), cs.map((x) => x.id))), w: [H.genWindow(g)] };
};
const CENTROS = { cc_0: "ANA SILVA", cc_1: "BIA" };

interface Target { gen: (g: H.G) => any; run: (c: any) => any; check?: (c: any, out: any) => string | null }
const TARGETS: Record<string, Target> = {
  buildUnified: {
    gen: (g) => { const asaas = Array.from({ length: N(g) }, () => H.genAsaas(g)); const ids = asaas.map((a) => a.asaas_id).filter((x) => typeof x === "string");
      return { internals: Array.from({ length: N(g) }, () => H.genInternal(g, ids)), asaas, am: entries(g, "cus", 8), cm: entries(g, "pay", 8), vm: entries(g, "adv", 8) }; },
    run: (c) => buildUnifiedTransacoes({ internals: c.internals, asaas: c.asaas, asaasMap: new Map(c.am), asaasChargeMap: new Map(c.cm), advboxMap: new Map(c.vm) }),
    check: (c, out) => {
      if (out.length > c.internals.length + c.asaas.length) return "build devolveu mais linhas do que recebeu";
      const bad = out.find((t: any) => !["recebido", "pago", "pendente", "atrasado", "cancelado"].includes(t.status) || typeof t.id !== "string" || typeof t.cliente_nome !== "string" || !["receita", "despesa"].includes(t.tipo) && c.internals.every((l: any) => l.tipo !== t.raw?.tipo));
      return bad ? `linha unificada inválida: status=${String(bad.status)} tipo=${String(bad.tipo)}` : null;
    },
  },
  dedupeCrossSource: { gen: unifiedCase, run: (c) => dedupeCrossSource(c.u), check: (c, out) => (out.length > c.u.length ? "dedupe aumentou a lista" : out.some((o: any) => !c.u.includes(o)) ? "dedupe inventou linha" : null) },
  computeGroups_mes: { gen: unifiedCase, run: (c) => computeGroups(c.u, "2026-11-01", "2026-11-30") },
  computeGroups_tudo: {
    gen: unifiedCase, run: (c) => computeGroups(c.u, "1900-01-01", "2999-12-31"),
    check: (c, g) => {
      const mesIn = (a: any[], b: any[]) => a.every((x) => b.includes(x));
      if (!mesIn(g.pendentesMes, g.pendentesHist) || !mesIn(g.despesasPendentesMes, g.despesasPendentesHist)) return "pendentesMes não é subconjunto de pendentesHist";
      if (g.recebidos.some((t: any) => t.tipo !== "receita" || t.status !== "recebido")) return "recebidos com tipo/status errado";
      if (g.despesasPagas.some((t: any) => t.tipo !== "despesa" || t.status !== "pago")) return "despesasPagas com tipo/status errado";
      return null;
    },
  },
  computeKpis: {
    gen: unifiedCase, run: (c) => computeKpisFromGroups(computeGroups(c.u, "1900-01-01", "2999-12-31"), HOJE),
    check: (c, k) => {
      const g = computeGroups(c.u, "1900-01-01", "2999-12-31");
      if (k.qtdLancamentos !== g.recebidos.length + g.pendentesMes.length + g.despesasPagas.length + g.despesasPendentesMes.length) return "qtdLancamentos != soma dos grupos";
      return Math.abs(k.saldo - (k.totalRecebido - k.totalDespesasPagas)) > 1e-6 * Math.max(1, Math.abs(k.totalRecebido)) ? "saldo != recebido - despesas" : null;
    },
  },
  unifiedToFinRow: { gen: unifiedCase, run: (c) => c.u.map(unifiedToFinRow) },
  dedupeFinRows: { gen: finCase, run: (c) => dedupeFinRows(c.f), check: (c, out) => (out.length > c.f.length ? "dedupe aumentou a lista" : null) },
  resumirPeriodo_repasses: { gen: finCase, run: (c) => [resumirPeriodo(c.f, "2026-01-01", "2026-12-31"), repassesPendentes(c.f)] },
  computeDRE: { gen: (g) => ({ ...finCase(g), w: [H.genWindow(g)] }), run: (c) => computeDRE(c.f, c.w[0]) },
  aggregateByCliente: { gen: (g) => ({ ...finCase(g), w: [H.genWindow(g)] }), run: (c) => aggregateByCliente(c.f, CENTROS, c.w[0]) },
  projetar6Meses_calcKPIs: { gen: finCase, run: (c) => { const p = projetar6Meses(c.f); return [p, calcKPIs(aggregateByCliente(c.f, {}, { start: new Date(2026, 0, 1), end: new Date(2026, 11, 31) }), p)]; } },
  aggregateComContratos: { gen: contratosCase, run: (c) => aggregateComContratos(c.f, CENTROS, c.cs, c.vs, { start: c.w[0].start, end: c.w[0].end, hoje: HOJE }) },
  aggregateComContratosFast: {
    gen: contratosCase, run: (c) => aggregateComContratosFast(prepararAgregacao(c.f, CENTROS, c.cs, c.vs), { start: c.w[0].start, end: c.w[0].end, hoje: HOJE }),
    // Original e Fast precisam concordar (ou ambos lançam). Divergência de comportamento = risco em 6 meses.
    check: (c, fast) => {
      let orig: any; try { orig = aggregateComContratos(c.f, CENTROS, c.cs, c.vs, { start: c.w[0].start, end: c.w[0].end, hoje: HOJE }); } catch { return "Fast respondeu mas a versão original lançou"; }
      return JSON.stringify(orig) === JSON.stringify(fast) ? null : "Fast != original com dados sujos";
    },
  },
  contarExito_resumoContrato: { gen: contratosCase, run: (c) => [contarExitoIndefinido(c.cs, c.f, c.vs), contarExitoIndefinidoFast(c.cs, c.f, c.vs), c.cs.map((x: any) => resumoContrato(x, c.f))] },
  inadimplencia_agrupar_faixas: {
    gen: unifiedCase,
    run: (c) => {
      const ab = c.u.filter((t: any) => isInadimplente(t, HOJE)).map((t: any) => ({ id: t.id, cliente_nome: t.cliente_nome, cpf: t.raw?.cpf ?? null, phone: null, email: null, valor: t.valor, diasAtraso: diasDeAtraso(t.data_vencimento, HOJE), data_vencimento: t.data_vencimento }));
      return [totalInadimplencia(c.u, HOJE), agruparPorCliente(ab, "valor_desc"), agruparPorCliente(ab, "atraso_desc"), agruparPorCliente(ab, "venc_asc"), resumoFaixas(ab)];
    },
  },
  classificarCobrancaAsaas: { gen: (g) => ({ x: Array.from({ length: 60 }, () => [H.fStatusA(g), H.fDate(g)]) }), run: (c) => c.x.map(([s, d]: any) => classificarCobrancaAsaas(s, d, HOJE)) },
  montarPlano: {
    gen: (g) => ({ x: Array.from({ length: 40 }, () => ({ total: H.fMoney(g), parcelas: parcelasGen(g), primeiroVencimento: H.fDate(g), competencia: H.fDate(g), entrada: H.chance(g, 0.5) ? { valor: H.fMoney(g), vencimento: H.fDate(g) } : null })) }),
    run: (c) => c.x.map((i: any) => montarPlano(i)),
    // Plano "ok" tem de ter datas ISO válidas e a soma em centavos fechando no total.
    check: (c, out) => {
      for (let k = 0; k < out.length; k++) {
        const p = out[k]; if (!p.ok) continue;
        if (p.itens.some((i: any) => !/^\d{4,}-\d{2}-\d{2}$/.test(String(i.vencimento)) || !/^\d{4,}-\d{2}-\d{2}$/.test(String(i.competencia)))) return "plano ok com vencimento/competência que não é data ISO";
        const soma = p.itens.reduce((a: number, i: any) => a + Math.round(i.valor * 100), 0);
        const tot = Math.round(Number(c.x[k].total) * 100);
        if (Number.isSafeInteger(tot) && soma !== tot) return "plano ok cuja soma de parcelas não fecha no total";
      }
      return null;
    },
  },
  addMonthsISO: { gen: (g) => ({ x: Array.from({ length: 80 }, () => [H.fDate(g), H.fMoney(g)]) }), run: (c) => c.x.map(([d, n]: any) => addMonthsISO(d, n)) },
  dividirCentavos: { gen: (g) => ({ x: Array.from({ length: 80 }, () => [H.fMoney(g), parcelasGen(g)]) }), run: (c) => c.x.map(([t, n]: any) => dividirCentavos(t, n)) },
  janelasFaturamento: { gen: (g) => ({ x: Array.from({ length: 40 }, () => { const d = H.fDate(g, false); return g.tier === "banco" && typeof d !== "string" ? "2026-11-26" : d; }) }), run: (c) => c.x.map((h: any) => janelasFaturamento(h)) },
};

/**
 * BUGS CONFIRMADOS pela sonda. `sigs` = assinaturas de falha conhecidas (o teste "assinaturas" reprova se aparecer uma NOVA).
 * O it.fails do alvo passa enquanto houver ao menos uma falha; quando todas forem corrigidas ele passa a falhar -> vire `it` e remova a entrada.
 */
const KNOWN: Record<string, { bug: string; sigs: string[] }> = {};
/*KNOWN-BEGIN*/
Object.assign(KNOWN, {
  "montarPlano@banco": { bug: "BUG-2: montarPlano devolve ok:true com vencimento/competência vazios ou não-ISO (sem validar primeiroVencimento/competência)", sigs: ["invariante:plano ok com vencimento/competência que não é data ISO"] },
  "buildUnified@hostil": { bug: "defesa em profundidade: cliente/descrição/status não-string => TypeError (resolveCustomerName.trim) em buildUnifiedTransacoes", sigs: ["throw:TypeError: value.trim is not a function"] },
  "dedupeCrossSource@hostil": { bug: "defesa em profundidade: descricao não-string => TypeError (.slice/.toLowerCase) em dedupeCrossSource", sigs: ["throw:TypeError: (t.descricao || \"…\").slice is not a function", "throw:TypeError: (t.descricao || \"…\").slice(...).toLowerCase is not a function", "nonfinite:$[].data_vencimento:NaN", "nonfinite:$[].status:NaN"] },
  "computeGroups_mes@hostil": { bug: "defesa em profundidade: data/nome não-string => TypeError (d.slice/.localeCompare) em computeGroups", sigs: ["throw:TypeError: d.slice is not a function", "throw:TypeError: dueKey(...).localeCompare is not a function", "nonfinite:$.pendentesHist[].descricao:NaN", "nonfinite:$.pendentesHist[].cliente_nome:NaN", "nonfinite:$.despesasPendentesMes[].valor:NaN"] },
  "computeGroups_tudo@hostil": { bug: "defesa em profundidade: data/nome não-string => TypeError (d.slice/.localeCompare) em computeGroups", sigs: ["throw:TypeError: d.slice is not a function", "throw:TypeError: dueKey(...).localeCompare is not a function", "nonfinite:$.pendentesMes[].descricao:NaN", "nonfinite:$.pendentesMes[].cliente_nome:NaN", "nonfinite:$.despesasPendentesMes[].data_lancamento:Infinity"] },
  "computeKpis@hostil": { bug: "defesa em profundidade: data/nome não-string => TypeError e valor Infinity => totais não finitos nos KPIs", sigs: ["throw:TypeError: d.slice is not a function", "throw:TypeError: dueKey(...).localeCompare is not a function", "throw:TypeError: payKey(...).localeCompare is not a function", "throw:TypeError: (t.cliente_nome || \"…\").toLocaleLowerCase is not a function", "nonfinite:$.totalRecebido:-Infinity"] },
  "unifiedToFinRow@hostil": { bug: "eco de NaN/Infinity em campos da linha (sem sanear na borda)", sigs: ["nonfinite:$[].descricao:NaN", "nonfinite:$[].data_pagamento:NaN", "nonfinite:$[].status:NaN", "nonfinite:$[].data_vencimento:NaN", "nonfinite:$[].data_vencimento:Infinity"] },
  "dedupeFinRows@hostil": { bug: "defesa em profundidade: data_vencimento não-string => TypeError (.slice) em dedupeFinRows", sigs: ["throw:TypeError: (r.data_vencimento || \"…\").slice is not a function", "nonfinite:$[].cliente_nome:NaN", "nonfinite:$[].status:NaN", "nonfinite:$[].descricao:NaN"] },
  "resumirPeriodo_repasses@hostil": { bug: "BUG-4: valor não numérico/Infinity => receita/despesa NaN/Infinity (guarda `v <= 0` é falso para NaN)", sigs: ["nonfinite:$[].repasseDespesa:Infinity", "nonfinite:$[].receita:NaN", "nonfinite:$[].despesaEscritorio:Infinity", "nonfinite:$[].receita:Infinity", "nonfinite:$[].valor:NaN"] },
  "computeDRE@hostil": { bug: "defesa em profundidade: status não-string => TypeError (.toLowerCase) e valor Infinity => receitaTotal Infinity", sigs: ["throw:TypeError: (s || \"…\").toLowerCase is not a function", "nonfinite:$.receitaTotal:Infinity"] },
  "aggregateByCliente@hostil": { bug: "defesa em profundidade: nome/status/data não-string => TypeError em aggregateByCliente", sigs: ["throw:TypeError: (r.cliente_nome || \"…\").trim is not a function", "throw:TypeError: (s || \"…\").toLowerCase is not a function", "throw:TypeError: (r.data_pagamento || r.data_vencimento || \"…\").slice is not a function", "throw:TypeError: (s || \"…\").normalize is not a function"] },
  "projetar6Meses_calcKPIs@hostil": { bug: "defesa em profundidade: status/data/nome não-string => TypeError em projetar6Meses/aggregateByCliente", sigs: ["throw:TypeError: (s || \"…\").toLowerCase is not a function", "throw:TypeError: (r.cliente_nome || \"…\").trim is not a function", "throw:TypeError: r.data_vencimento.slice is not a function", "throw:TypeError: r.cliente_nome.trim is not a function"] },
  "aggregateComContratos@hostil": { bug: "defesa em profundidade: data_contrato/ids/status/datas não-string => TypeError em aggregateComContratos (+ BUG-6 centro_custo_id)", sigs: ["throw:TypeError: Cannot read properties of null (reading 'localeCompare')", "throw:TypeError: b.data_contrato.localeCompare is not a function", "throw:TypeError: (l.data_pagamento || l.data_vencimento)?.slice is not a function", "throw:TypeError: (s || \"…\").normalize is not a function", "throw:TypeError: a.id.localeCompare is not a function"] },
  "aggregateComContratosFast@hostil": { bug: "defesa em profundidade: idem versão Fast (+ RangeError de data_contrato)", sigs: ["throw:TypeError: a.id.localeCompare is not a function", "throw:TypeError: Cannot read properties of null (reading 'localeCompare')", "throw:TypeError: b.data_contrato.localeCompare is not a function", "throw:TypeError: (l.data_pagamento || l.data_vencimento)?.slice is not a function", "throw:TypeError: (s || \"…\").normalize is not a function", "throw:RangeError: Invalid time value"] },
  "contarExito_resumoContrato@hostil": { bug: "defesa em profundidade: data_contrato/ids/datas não-string => TypeError em contarExito/resumoContrato", sigs: ["throw:TypeError: Cannot read properties of null (reading 'localeCompare')", "throw:TypeError: b.data_contrato.localeCompare is not a function", "throw:TypeError: (l.data_pagamento || l.data_vencimento)?.slice is not a function", "throw:TypeError: (s || \"…\").normalize is not a function", "throw:TypeError: a.id.localeCompare is not a function"] },
  "inadimplencia_agrupar_faixas@hostil": { bug: "BUG-4: valor Infinity/NaN-string vaza para agruparPorCliente/resumoFaixas/totalInadimplencia", sigs: ["nonfinite:$[].valor:Infinity", "nonfinite:$[].valor:NaN", "nonfinite:$[][].titulos[].cliente_nome:NaN"] },
  "montarPlano@hostil": { bug: "BUG-2: montarPlano aceita parcelas/total/datas inválidos (NaN/Infinity/vazio) e devolve ok:true ou lança RangeError", sigs: ["invariante:plano ok com vencimento/competência que não é data ISO", "nonfinite:$[].itens[].vencimento:NaN", "invariante:plano ok cuja soma de parcelas não fecha no total", "nonfinite:$[].itens[].competencia:NaN", "nonfinite:$[].itens[].competencia:Infinity"] },
  "addMonthsISO@hostil": { bug: "BUG-2: addMonthsISO devolve NaN/Infinity quando a data de entrada não é string ISO", sigs: ["nonfinite:$[]:NaN", "nonfinite:$[]:Infinity"] },
  "dividirCentavos@hostil": { bug: "BUG-2: dividirCentavos(n=Infinity) lança RangeError; n/total NaN devolvem NaN", sigs: ["nonfinite:$[][]:NaN", "throw:RangeError: Invalid array length"] },
  "janelasFaturamento@hostil": { bug: "defesa em profundidade: hoje não-string => TypeError (.slice)", sigs: ["throw:TypeError: hoje.slice is not a function", "throw:TypeError: Cannot read properties of undefined (reading 'slice')", "throw:TypeError: Cannot read properties of null (reading 'slice')"] },
});
/*KNOWN-END*/

const cache = new Map<string, H.ProbeResult>();
afterAll(() => {
  if (!process.env.AUDIT_SIGS) return;
  const out: Record<string, any> = {};
  for (const [k, v] of cache) if (v.found.length) out[k] = v.found.map((f) => ({ sig: f.sig, msg: f.msg, n: f.n }));
  require("node:fs").writeFileSync(process.env.AUDIT_SIGS, JSON.stringify(out, null, 1));
});
const probeOf = (name: string, tier: H.Tier) => {
  const k = `${name}@${tier}`;
  if (!cache.has(k)) cache.set(k, H.probe(TARGETS[name].gen, TARGETS[name].run, tier, { iters: 100, check: TARGETS[name].check }));
  return cache.get(k)!;
};

describe("A. sonda de caos — calculadoras reais x sujeira aleatória (nunca lança, nunca NaN/Infinity, invariantes)", () => {
  for (const tier of ["banco", "hostil"] as const) {
    describe(`camada ${tier}`, () => {
      for (const name of Object.keys(TARGETS)) {
        const key = `${name}@${tier}`;
        const known = KNOWN[key];
        const titulo = `${name}: sem exceção, sem NaN/Infinity, invariantes`;
        const body = () => {
          const r = probeOf(name, tier);
          if (DUMP && r.found.length) for (const f of r.found) console.log(`### ${key} [${f.n}x] ${f.sig}\n  msg=${f.msg}\n  mínimo=${H.show(f.minimal)}`);
          expect(r.rows, "a sonda precisa ter exercitado milhares de linhas").toBeGreaterThan(name === "classificarCobrancaAsaas" || name === "janelasFaturamento" ? 1000 : 3000);
          expect(r.found.map((f) => `${f.sig} (${f.n}x) ${f.msg}`)).toEqual([]);
        };
        if (known) {
          it.fails(`BUG[${tier}]: ${known.bug}`, body);
          it(`${name}: assinaturas de falha são só as conhecidas (nenhum modo de falha NOVO)`, () => {
            const novas = probeOf(name, tier).found.map((f) => f.sig).filter((s) => !known.sigs.includes(s));
            expect(novas, "novo modo de falha — investigue e registre em KNOWN").toEqual([]);
          });
        } else it(titulo, body);
      }
    });
  }
});

/* ===================================================================================== */
/*  B. LOTE GRANDE E TEXTOS GIGANTES: tempo e finitude                                      */
/* ===================================================================================== */
describe("B. lote grande (5 mil linhas sujas, camada banco) pelo pipeline completo", () => {
  it("build → dedupe → grupos → KPIs → FinRow → resumo → DRE → por cliente: sem exceção, tudo finito, < 4 s", () => {
    const g = H.mkG(777, "banco", 0.3);
    const asaas = Array.from({ length: 2000 }, () => H.genAsaas(g));
    const ids = asaas.map((a) => a.asaas_id).filter((x: any) => typeof x === "string");
    const internals = Array.from({ length: 3000 }, () => H.genInternal(g, ids));
    const t0 = performance.now();
    const u = buildUnifiedTransacoes({ internals, asaas, asaasMap: new Map(entries(g, "cus", 8)), asaasChargeMap: new Map(entries(g, "pay", 8)), advboxMap: new Map(entries(g, "adv", 8)) });
    const grp = computeGroups(u, "2026-01-01", "2026-12-31");
    const k = computeKpisFromGroups(grp, HOJE);
    const rows = u.map(unifiedToFinRow);
    const res = resumirPeriodo(dedupeFinRows(rows), "2026-01-01", "2026-12-31");
    const dre = computeDRE(rows, { start: new Date(2026, 0, 1), end: new Date(2026, 11, 31) });
    const ag = aggregateByCliente(rows, CENTROS, { start: new Date(2026, 0, 1), end: new Date(2026, 11, 31) });
    const ms = performance.now() - t0;
    for (const [nome, o] of Object.entries({ k, res, dre, ag })) expect(H.scan(o), nome).toBeNull();
    expect(u.length).toBeGreaterThan(1500);
    expect(ms, `levou ${ms.toFixed(0)} ms`).toBeLessThan(4000);
    if (DUMP) console.log(`lote 5k sujo: ${ms.toFixed(0)} ms, unificadas=${u.length}`);
  });

  it("textos gigantes/patológicos (20 mil caracteres, 'parcela' + 5 mil espaços, '9/'x3000...) em nome/descrição não causam ReDoS", () => {
    const patologicos = ["x".repeat(20000), "parcela " + " ".repeat(30000), " 1" + " ".repeat(30000), "9/".repeat(20000), "parcela " + "1".repeat(30000), "1 ".repeat(15000) + "/", "(" + " ".repeat(30000) + "1/2", "é".repeat(20000) + "́".repeat(2000)];
    const rows = patologicos.flatMap((s, i) => [0, 1, 2].map((j) => ({
      id: `f${i}_${j}`, tipo: "receita", valor: 10, data_vencimento: "2026-11-10", data_pagamento: j ? "2026-11-11" : null, status: j ? "pago" : "pendente",
      categoria: s, cliente_nome: s, descricao: s, origem: "advbox", fonte: "lancamento", centro_custo_id: null, asaas_charge_id: null, advbox_transaction_id: i * 10 + j,
    })));
    const t0 = performance.now();
    const out = dedupeFinRows(rows as any);
    const u = buildUnifiedTransacoes({ internals: rows.map((r) => ({ ...r, id: r.id })), asaas: [], asaasMap: new Map(), advboxMap: new Map() });
    aggregateByCliente(rows as any, {}, { start: new Date(2026, 0, 1), end: new Date(2026, 11, 31) });
    agruparPorCliente(rows.map((r) => ({ id: r.id, cliente_nome: r.cliente_nome, cpf: null, phone: null, email: null, valor: 1, diasAtraso: 10, data_vencimento: "2026-11-01" })));
    const ms = performance.now() - t0;
    expect(out.length).toBeGreaterThan(0); expect(u.length).toBeGreaterThan(0);
    expect(ms, `levou ${ms.toFixed(0)} ms`).toBeLessThan(3000);
  });
});

/* ===================================================================================== */
/*  C. INVARIANTES NO SUBCONJUNTO SANEÁVEL (sujeira "banco" filtrada por isSane)             */
/* ===================================================================================== */
const ISO = /^\d{4}-\d{2}-\d{2}/;
const anoOk = (d: any) => d == null || (typeof d === "string" && ISO.test(d) && +d.slice(0, 4) >= 1900 && +d.slice(0, 4) <= 2999);
/** Linha unificada "saneável": tipo/status coerentes, valor finito, datas ISO plausíveis. */
const isSaneU = (t: any) =>
  (t.tipo === "receita" ? ["recebido", "pendente", "atrasado", "cancelado"] : t.tipo === "despesa" ? ["pago", "pendente", "atrasado", "cancelado"] : []).includes(t.status) &&
  typeof t.valor === "number" && Number.isFinite(t.valor) && Math.abs(t.valor) <= 1e12 /* numeric(14,2): acima disso o centavo não é exato em float */ && [t.data_vencimento, t.data_pagamento, t.data_lancamento, t.competencia].every(anoOk) && typeof t.cliente_nome === "string";
const cents = (x: number) => Math.round(x * 100);
const sumC = (a: any[]) => a.reduce((s, t) => s + cents(t.valor), 0);
function saneUnified(seed: number, n = 400) {
  const g = H.mkG(seed, "banco", 0.3);
  return Array.from({ length: n }, () => H.genUnified(g)).filter(isSaneU);
}

describe("C. invariantes no subconjunto saneável (sujeira de banco filtrada)", () => {
  const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];

  it("computeGroups: PARTIÇÃO — cada receita/despesa cai em exatamente um dos grupos (ou em nenhum só por falta total de data)", () => {
    for (const seed of SEEDS) {
      const u = saneUnified(seed);
      const g = computeGroups(u, "1900-01-01", "2999-12-31");
      const dated = (t: any) => !!(t.data_pagamento || t.data_vencimento);
      expect(g.recebidos.length, `seed ${seed}`).toBe(u.filter((t) => t.tipo === "receita" && t.status === "recebido" && dated(t)).length);
      expect(g.pendentesHist.length).toBe(u.filter((t) => t.tipo === "receita" && (t.status === "pendente" || t.status === "atrasado")).length);
      expect(g.despesasPagas.length).toBe(u.filter((t) => t.tipo === "despesa" && t.status === "pago" && dated(t)).length);
      expect(g.despesasPendentesHist.length).toBe(u.filter((t) => t.tipo === "despesa" && (t.status === "pendente" || t.status === "atrasado")).length);
      const all = [...g.recebidos, ...g.pendentesHist, ...g.despesasPagas, ...g.despesasPendentesHist];
      expect(new Set(all).size, "disjuntos por identidade").toBe(all.length);
      // cancelados nunca entram em nenhum grupo de dinheiro
      expect(all.some((t) => t.status === "cancelado")).toBe(false);
    }
  });

  it("computeGroups: ADITIVIDADE de janelas — [ini,mid] ∪ [mid+1,fim] = [ini,fim] para recebidos (em centavos)", () => {
    for (const seed of SEEDS) {
      const u = saneUnified(seed).filter((t) => t.status === "recebido" || t.status === "pago");
      const whole = computeGroups(u, "2025-01-01", "2027-12-31");
      const a = computeGroups(u, "2025-01-01", "2026-06-30"), b = computeGroups(u, "2026-07-01", "2027-12-31");
      expect(sumC(a.recebidos) + sumC(b.recebidos), `seed ${seed}`).toBe(sumC(whole.recebidos));
      expect(a.recebidos.length + b.recebidos.length).toBe(whole.recebidos.length);
    }
  });

  it("KPIs: finitos; qtd = soma dos grupos; inadimplência <= pendente histórico (valores >= 0); determinísticos", () => {
    for (const seed of SEEDS) {
      const u = saneUnified(seed).filter((t) => t.valor >= 0);
      const g = computeGroups(u, "1900-01-01", "2999-12-31");
      const k = computeKpisFromGroups(g, HOJE), k2 = computeKpisFromGroups(computeGroups(u, "1900-01-01", "2999-12-31"), HOJE);
      expect(H.scan(k)).toBeNull();
      expect(k2).toEqual(k);
      expect(k.totalInadimplencia).toBeLessThanOrEqual(k.totalPendenteHist + 0.005);
      expect(k.qtdInadimplencia).toBeLessThanOrEqual(g.pendentesHist.length);
      expect(k.qtdLancamentos).toBe(g.recebidos.length + g.pendentesMes.length + g.despesasPagas.length + g.despesasPendentesMes.length);
    }
  });

  it("IDEMPOTÊNCIA: dedupeCrossSource(dedupeCrossSource(x)) = dedupeCrossSource(x); dedupeFinRows idem; resumo não muda ao deduplicar de novo", () => {
    for (const seed of SEEDS) {
      const u = saneUnified(seed);
      const d1 = dedupeCrossSource(u), d2 = dedupeCrossSource(d1);
      expect(d2.map((t) => t.id), `seed ${seed}`).toEqual(d1.map((t) => t.id));
      const f = d1.map(unifiedToFinRow), f1 = dedupeFinRows(f), f2 = dedupeFinRows(f1);
      expect(f2).toEqual(f1);
      expect(resumirPeriodo(f1, "2025-01-01", "2027-12-31")).toEqual(resumirPeriodo(f2, "2025-01-01", "2027-12-31"));
    }
  });

  it("resumirPeriodo: ADITIVIDADE por janelas e igualdade com computeDRE (em centavos) — Faturamento = DRE", () => {
    for (const seed of SEEDS) {
      const f = saneUnified(seed).map(unifiedToFinRow);
      const whole = resumirPeriodo(f, "2025-01-01", "2027-12-31");
      const a = resumirPeriodo(f, "2025-01-01", "2026-03-15"), b = resumirPeriodo(f, "2026-03-16", "2027-12-31");
      expect(cents(a.receita) + cents(b.receita), `seed ${seed} receita`).toBe(cents(whole.receita));
      expect(cents(a.despesaEscritorio) + cents(b.despesaEscritorio)).toBe(cents(whole.despesaEscritorio));
      expect(a.qtdReceitas + b.qtdReceitas).toBe(whole.qtdReceitas);
      const dre = computeDRE(f, { start: new Date(2025, 0, 1), end: new Date(2027, 11, 31) });
      expect(cents(dre.receitaTotal), `seed ${seed} DRE`).toBe(cents(whole.receita));
      expect(cents(dre.despesaTotal)).toBe(cents(whole.despesaEscritorio));
      expect(cents(dre.repasseDespesaTotal)).toBe(cents(whole.repasseDespesa));
    }
  });

  it("agruparPorCliente / resumoFaixas: conservação (nº de títulos e total em centavos) e 'Todos' = tudo; faixas 1..∞ particionam", () => {
    for (const seed of SEEDS) {
      const g = H.mkG(seed, "banco", 0.3);
      const rows = Array.from({ length: 300 }, (_, i) => ({
        id: `t${i}`, cliente_nome: H.pick(g, ["ANA SILVA", "Ana  Silva", "ana silva.", "João", "JOAO", "", "😀 Zé"]) as string, cpf: H.chance(g, 0.3) ? H.pick(g, ["123.456.789-00", "12345678900", "abc", ""]) : null,
        phone: null, email: null, valor: H.pick(g, [100, 33.33, 0.1, 1500.5, 1e9]), diasAtraso: H.int(g, 1, 400), data_vencimento: H.pick(g, ["2026-01-01", "2025-12-31", null]) as string | null,
      }));
      for (const ordem of ["valor_desc", "atraso_desc", "venc_asc"] as const) {
        const gr = agruparPorCliente(rows, ordem);
        expect(gr.reduce((s, x) => s + x.titulos.length, 0), `seed ${seed} ${ordem}`).toBe(rows.length);
        expect(gr.reduce((s, x) => s + cents(x.total), 0)).toBeLessThanOrEqual(sumC(rows) + gr.length);
        expect(gr.reduce((s, x) => s + cents(x.total), 0)).toBeGreaterThanOrEqual(sumC(rows) - gr.length); // arredondamento por grupo: no máximo 1 centavo por grupo
        expect(new Set(gr.map((x) => x.key)).size, "chaves únicas").toBe(gr.length);
        // idempotência: reagrupar os títulos já agrupados dá os mesmos grupos
        const re = agruparPorCliente(gr.flatMap((x) => x.titulos), ordem);
        expect(re.map((x) => [x.key, x.titulos.length])).toEqual(gr.map((x) => [x.key, x.titulos.length]));
      }
      const fx = resumoFaixas(rows);
      expect(fx[0].qtd).toBe(rows.length);
      expect(fx.slice(1).reduce((s, x) => s + x.qtd, 0)).toBe(rows.length);
    }
  });

  it("status do Asaas: classificarCobrancaAsaas é partição total (paga/morta/atrasada/pendente), sem sobreposição PAGOS×MORTOS, e concorda com mapAsaasStatus", () => {
    expect(ASAAS_PAGOS.filter((s) => ASAAS_MORTOS.includes(s))).toEqual([]);
    const vocab = [...ASAAS_PAGOS, ...ASAAS_MORTOS, "PENDING", "OVERDUE", "DUNNING_REQUESTED", "AWAITING_RISK_ANALYSIS", "NOVO_STATUS_2027", "", "pending", "received "];
    for (const s of vocab) for (const venc of ["2026-11-01", "2026-12-31", null, "", "2026-13-45"]) {
      const c = classificarCobrancaAsaas(s, venc, HOJE);
      expect(["paga", "morta", "atrasada", "pendente"]).toContain(c);
      const up = s.toUpperCase();
      const overdueFuturo = s === "OVERDUE" && !(venc && venc.slice(0, 10) < HOJE); // divergência conhecida: ver BUG-8
      if (up === s && !overdueFuturo) { // mapAsaasStatus só entende MAIÚSCULAS (a UI já faz toUpperCase)
        const m = mapAsaasStatus(s, venc);
        const esperado = { paga: "recebido", morta: "cancelado", atrasada: "atrasado", pendente: "pendente" }[c];
        // mapAsaasStatus usa hojeFortaleza() (relógio falso 26/11) — mesma data de HOJE
        expect(m, `status ${s} venc ${venc}: classificar=${c}`).toBe(esperado);
      }
    }
  });

  it("addMonthsISO: n=0 é identidade; dia nunca aumenta; ida e volta fecha quando o dia <= 28; resultado sempre ISO", () => {
    const g = H.mkG(11, "banco", 0);
    for (let i = 0; i < 2000; i++) {
      const y = H.int(g, 1990, 2090), m = H.int(g, 1, 12), d = H.int(g, 1, new Date(Date.UTC(y, m, 0)).getUTCDate());
      const iso = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      const n = H.int(g, -60, 120);
      const r = addMonthsISO(iso, n);
      expect(r).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(addMonthsISO(iso, 0)).toBe(iso);
      expect(+r.slice(8, 10)).toBeLessThanOrEqual(d);
      if (d <= 28) expect(addMonthsISO(r, -n)).toBe(iso);
    }
  });

  it("montarPlano (entrada válida): soma EXATA em centavos, vencimentos não decrescentes, nº de itens = parcelas (+ entrada)", () => {
    const g = H.mkG(12, "banco", 0);
    for (let i = 0; i < 1500; i++) {
      const total = H.int(g, 1, 5_000_000) / 100, n = H.int(g, 1, 60);
      const entrada = H.chance(g, 0.4) ? { valor: Math.round(total * H.int(g, 1, 90)) / 100, vencimento: "2026-01-05" } : null;
      const r = montarPlano({ total, parcelas: n, primeiroVencimento: `20${H.int(g, 20, 30)}-${String(H.int(g, 1, 12)).padStart(2, "0")}-${String(H.int(g, 1, 31)).padStart(2, "0")}`, competencia: "2026-01-31", entrada });
      if (!r.ok) continue;
      expect(r.itens.reduce((s, x) => s + cents(x.valor), 0)).toBe(cents(total));
      expect(r.itens.length).toBe(n + (entrada ? 1 : 0));
      const venc = r.itens.filter((x) => !x.ehEntrada).map((x) => x.vencimento);
      expect([...venc].sort()).toEqual(venc);
    }
  });
});

/* ===================================================================================== */
/*  D. BUGS COM CONTRAEXEMPLO MÍNIMO E CORREÇÃO (it.fails até corrigir)                      */
/* ===================================================================================== */
const contratoOk = (o: any = {}) => ({ id: "c1", cliente_nome: "ANA SILVA", cliente_advbox_id: null, descricao: null, valor_total: 1000, data_contrato: "2026-03-05", status: "ativo", observacoes: null, deleted_at: null, tipo_honorario: "fixo", ...o });
const lancOk = (o: any = {}) => ({ id: "l1", tipo: "receita", valor: 100, data_vencimento: "2026-11-10", data_pagamento: null, status: "pendente", cliente_nome: "ANA SILVA", categoria: null, descricao: "x", origem: "manual", fonte: "lancamento", centro_custo_id: null, ...o });

describe("D1. BUG-1 (ALTO, dado real): data_contrato fora do padrão derruba o Faturamento por Cliente inteiro", () => {
  /*
   * Contraexemplo mínimo: UM contrato com data_contrato '20266-03-05' (o <input type="date"> do Chrome aceita ano de 6 dígitos e
   * ContratosFinanceiro.tsx:127 só checa `!form.data_contrato`) ou 'infinity' (Postgres aceita).
   *   prepararAgregacao([], {}, [contrato], [])  ->  RangeError: Invalid time value   (faturamentoContratosRapido.ts:~46: format(subDays(new Date(`${d}T12:00:00`),30)))
   * A versão ORIGINAL só quebra quando algum lançamento do mesmo cliente é avaliado (find curto-circuita) — comportamento diferente, mesma causa.
   * Efeito: a query da tela falha => tela inteira em erro, por causa de uma linha.
   *
   * CORREÇÃO SUGERIDA (helper único em faturamentoContratos.ts, usado pela original e pela Fast; aritmética em UTC, sem Date local/DST):
   *   export function limiteAtribuicao(dataContrato: unknown): string | null {
   *     const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dataContrato ?? ""));
   *     if (!m) return null;
   *     const t = Date.UTC(+m[1], +m[2] - 1, +m[3]) - 30 * 86_400_000;
   *     const d = new Date(t);
   *     return Number.isNaN(t) || d.getUTCMonth() !== +m[2] - 1 - (+m[3] > 30 ? 0 : 0) && false ? null : d.toISOString().slice(0, 10);
   *   }
   *   // Rapido: const lim = limiteAtribuicao(c.data_contrato); if (lim) arr.push({ id: c.id, lim });   (contrato sem data válida não atribui automático)
   *   // E validar no formulário: ano entre 1990 e 2100.
   */
  const DATAS_RUINS = ["20266-03-05", "infinity", "-infinity"];
  for (const d of DATAS_RUINS) {
    it(`FIX: prepararAgregacao (versão usada pela tela) lança RangeError com data_contrato '${d}'`, () => {
      expect(() => prepararAgregacao([lancOk() as any], {}, [contratoOk({ data_contrato: d }) as any], [])).not.toThrow();
    });
    it(`FIX: atribuirLancamentos (original) lança RangeError com data_contrato '${d}' quando há lançamento do mesmo cliente`, () => {
      expect(() => atribuirLancamentos([lancOk() as any], [contratoOk({ data_contrato: d }) as any], [])).not.toThrow();
    });
    it(`FIX: contarExitoIndefinidoFast lança com data_contrato '${d}' (contagem do cartão de êxito)`, () => {
      expect(() => contarExitoIndefinidoFast([contratoOk({ data_contrato: d, tipo_honorario: "percentual" }) as any], [], [])).not.toThrow();
    });
  }

  it("data_contrato COM HORA ('2026-03-05T10:20:00') e com espaço não quebra e atribui como a data pura (regressão positiva)", () => {
    for (const d of ["2026-03-05T10:20:00", "2026-03-05 10:20:00+00", "2026-03-05T23:59:59.999Z"]) {
      const puro = atribuirLancamentosFast([lancOk() as any], [contratoOk() as any], []);
      const hora = atribuirLancamentosFast([lancOk() as any], [contratoOk({ data_contrato: d }) as any], []);
      expect([...hora.entries()], d).toEqual([...puro.entries()]);
      expect(() => aggregateComContratos([lancOk() as any], {}, [contratoOk({ data_contrato: d }) as any], [], { start: new Date(2026, 0, 1), end: new Date(2026, 11, 31), hoje: HOJE })).not.toThrow();
    }
  });

  it("FIX validado: limiteAtribuicao() (UTC puro) dá o mesmo resultado que format(subDays(new Date(`${d}T12:00:00`),30)) em datas válidas e null nas inválidas", () => {
    const limite = (dc: unknown): string | null => {
      const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dc ?? ""));
      if (!m) return null;
      const t = Date.UTC(+m[1], +m[2] - 1, +m[3]) - 30 * 86_400_000;
      return Number.isNaN(t) ? null : new Date(t).toISOString().slice(0, 10);
    };
    const g = H.mkG(5, "banco", 0);
    for (let i = 0; i < 3000; i++) {
      const d = `${H.int(g, 1990, 2090)}-${String(H.int(g, 1, 12)).padStart(2, "0")}-${String(H.int(g, 1, 28)).padStart(2, "0")}`;
      expect(limite(d)).toBe(format(subDays(new Date(`${d}T12:00:00`), 30), "yyyy-MM-dd"));
    }
    for (const ruim of ["20266-03-05", "infinity", "-infinity", "", null, undefined, "abc", 12345]) expect(limite(ruim)).toBeNull();
  });
});

describe("D2. BUG-2 (MÉDIO): montarPlano/dividirCentavos sem validação — sem teto de parcelas, NaN vira 'ok', total Infinity, vencimento vazio", () => {
  /*
   * NovoLancamentoDialog.tsx:~305: numParcelas = Math.max(2, parseInt(parcelas)||2) SEM teto, e planoPreview (useMemo) chama montarPlano a cada tecla.
   * Digitar 99999999 no campo "parcelas" aloca 100 milhões de objetos (aba congela/OOM). Medido: 100 mil parcelas = ~100 ms, 1 milhão ~ 1 s, 10 milhões = OOM.
   * montarPlano({parcelas: NaN, entrada})            -> ok:true com SÓ a entrada (parcelas somem em silêncio; Array.from({length:NaN}) = [])
   * montarPlano({total: Infinity})                   -> ok:true, valor Infinity
   * montarPlano({primeiroVencimento: ''})            -> ok:true com vencimento '' em todas as parcelas
   *
   * CORREÇÃO SUGERIDA (src/lib/parcelas.ts, início de montarPlano):
   *   export const MAX_PARCELAS = 600;
   *   const nBruto = Math.floor(Number(inp.parcelas));
   *   if (!Number.isFinite(Number(inp.total))) return { ok: false, erro: "Valor total inválido.", itens: [] };
   *   if (!Number.isFinite(nBruto) || nBruto > MAX_PARCELAS) return { ok: false, erro: `Parcelas: de 1 a ${MAX_PARCELAS}.`, itens: [] };
   *   if (!ISO.test(inp.primeiroVencimento) || !ISO.test(inp.competencia)) return { ok: false, erro: "Informe vencimento e competência.", itens: [] };
   * e no dialog: numParcelas = Math.min(MAX_PARCELAS, Math.max(2, parseInt(parcelas) || 2)).
   * dividirCentavos: const qtd = Math.min(MAX_PARCELAS, Math.max(1, Math.floor(n) || 1)).
   */
  const base = { total: 1_000_000, parcelas: 10, primeiroVencimento: "2026-01-31", competencia: "2026-01-31", entrada: null as any };
  it("FIX: sem teto — 100 mil parcelas devolve ok:true com 100 mil itens (esperado: recusar > 600)", () => {
    const r = montarPlano({ ...base, parcelas: 100_000 });
    expect(r.ok === false || r.itens.length <= 600).toBe(true);
  });
  it("FIX: parcelas=NaN com entrada devolve ok:true e SÓ a entrada (parcelas somem em silêncio)", () => {
    const r = montarPlano({ ...base, parcelas: NaN, entrada: { valor: 100, vencimento: "2026-01-01" } });
    expect(r.ok === false || r.itens.length > 1).toBe(true);
  });
  it("FIX: total=Infinity devolve ok:true com valores Infinity", () => {
    const r = montarPlano({ ...base, total: Infinity });
    expect(r.ok === false || r.itens.every((i) => Number.isFinite(i.valor))).toBe(true);
  });
  it("FIX: primeiroVencimento vazio devolve ok:true com vencimento '' nas parcelas", () => {
    const r = montarPlano({ ...base, primeiroVencimento: "", competencia: "" });
    expect(r.ok === false || r.itens.every((i) => /^\d{4}-\d{2}-\d{2}$/.test(i.vencimento))).toBe(true);
  });
  it.fails("BUG: dividirCentavos(100, NaN) devolve [] (perde o total) e (100, Infinity) lança", () => {
    expect(dividirCentavos(100, NaN).reduce((a, b) => a + b, 0)).toBe(100);
    expect(() => dividirCentavos(100, Infinity)).not.toThrow();
  });
  it.fails("BUG: addMonthsISO com n não finito devolve 'NaN-NaN-NaN'", () => {
    expect(addMonthsISO("2026-01-31", NaN)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
  it("FIX validado: com os guardas propostos o domínio SÃO continua idêntico e o hostil é recusado", () => {
    const MAX = 600, ISO_ = /^(\d{4})-(\d{2})-(\d{2})/;
    const seguro = (inp: any) => {
      const n = Math.floor(Number(inp.parcelas));
      if (!Number.isFinite(Number(inp.total)) || !Number.isFinite(n) || n > MAX || !ISO_.test(String(inp.primeiroVencimento)) || !ISO_.test(String(inp.competencia))) return { ok: false, erro: "x", itens: [] as any[] };
      return montarPlano(inp);
    };
    const g = H.mkG(21, "banco", 0);
    for (let i = 0; i < 500; i++) {
      const inp = { total: H.int(g, 100, 900_000) / 100, parcelas: H.int(g, 1, 120), primeiroVencimento: "2026-01-31", competencia: "2026-01-31", entrada: null };
      expect(seguro(inp)).toEqual(montarPlano(inp));
    }
    for (const ruim of [{ parcelas: NaN }, { parcelas: Infinity }, { parcelas: 1e9 }, { total: Infinity }, { primeiroVencimento: "" }, { competencia: null }]) {
      expect(seguro({ ...base, ...ruim }).ok).toBe(false);
    }
  });
});

describe("D3. BUG-3 (MÉDIO, importações): alias de status 'concluída' é código morto — vira PENDENTE e entra na inadimplência", () => {
  /*
   * unified-transacoes.ts: PAID_ALIASES contém "concluída" (com acento), mas normalizeStatus remove acentos ANTES do lookup, então o alias nunca casa;
   * "Concluída"/"concluida" -> "pendente". Idem: "Cancelada." (ponto), "paga." -> pendente.
   * CORREÇÃO: escrever os aliases já normalizados (sem acento/ponto) e tirar pontuação final:  .replace(/[.\s]+$/g, "");  "concluida" no set.
   */
  it("FIX: normalizeStatus('receita','Concluída') deveria ser 'recebido'", () => {
    expect(normalizeStatus("receita", "Concluída")).toBe("recebido");
    expect(normalizeStatus("receita", "concluida")).toBe("recebido");
  });
  it("FIX: normalizeStatus com ponto final ('Cancelada.', 'paga.') deveria normalizar como 'Cancelada'/'paga'", () => {
    expect(normalizeStatus("receita", "Cancelada.")).toBe("cancelado");
    expect(normalizeStatus("receita", "paga.")).toBe("recebido");
  });
  it("vocabulário conhecido continua correto (regressão positiva)", () => {
    for (const s of ["pago", "Pago ", "PAGO", "Paga", "Quitado", "Liquidada", "Recebido", "Concluido"]) expect(normalizeStatus("receita", s), s).toBe("recebido");
    for (const s of ["Cancelado", "estornada", "Excluído", "refunded"]) expect(normalizeStatus("despesa", s), s).toBe("cancelado");
    for (const s of ["atrasado", "VENCIDO", "overdue"]) expect(normalizeStatus("receita", s), s).toBe("atrasado");
    for (const s of ["", null, undefined, "xyz", "em análise"]) expect(normalizeStatus("receita", s as any)).toBe("pendente");
    expect(normalizeStatus("despesa", "Quitado")).toBe("pago");
  });
});

describe("D4. BUG-4 (BAIXO/defesa em profundidade): valor não numérico vira NaN em TODOS os totais (e some a linha do cliente)", () => {
  /*
   * `const v = Math.abs(Number(r.valor || 0)); if (v <= 0) continue;`  — com valor 'abc' (ou '1.234,56', {} , [1,2]) v=NaN e `NaN <= 0` é false,
   * então a linha PASSA pelo guarda e envenena a soma: resumirPeriodo/computeDRE/kpis => NaN; aggregateByCliente => contratado NaN e o cliente
   * é silenciosamente descartado pelo filtro `contratado > 0`. Infinity idem (receitaTotal Infinity).
   * CORREÇÃO (1 linha em cada, ou 1 helper): trocar `if (v <= 0) continue` por `if (!(v > 0) || !Number.isFinite(v)) continue`
   * e, na borda, em buildUnifiedTransacoes/unifiedToFinRow:  const num = (x: unknown) => { const n = Number(x); return Number.isFinite(n) ? n : 0; };
   */
  const rec = (valor: any) => ({ id: "r", tipo: "receita", valor, data_vencimento: "2026-11-10", data_pagamento: "2026-11-10", status: "pago", categoria: null, cliente_nome: "ANA", descricao: "x", origem: "manual", fonte: "lancamento", centro_custo_id: null });
  for (const v of ["abc", "1.234,56", "R$ 100,00", Infinity, {}, [1, 2]]) { // (NaN é inofensivo: `NaN || 0` = 0)
    it.fails(`BUG: resumirPeriodo/computeDRE com valor=${JSON.stringify(v) ?? String(v)} devolvem total não finito`, () => {
      const f = [rec(100), rec(v)] as any;
      expect(Number.isFinite(resumirPeriodo(f, "2026-01-01", "2026-12-31").receita)).toBe(true);
      expect(Number.isFinite(computeDRE(f, { start: new Date(2026, 0, 1), end: new Date(2026, 11, 31) }).receitaTotal)).toBe(true);
    });
  }
  it.fails("BUG: computeKpisFromGroups com UMA linha de valor NaN envenena totalPendenteMes/Hist/Recebido", () => {
    const u = [{ ...H.genUnified(H.mkG(1, "banco", 0)), tipo: "receita", status: "pendente", valor: NaN, data_vencimento: "2026-11-30", data_pagamento: null }] as any;
    const k = computeKpisFromGroups(computeGroups(u, "2026-11-01", "2026-11-30"), HOJE);
    expect(H.scan(k)).toBeNull();
  });
  it.fails("BUG: buildUnifiedTransacoes propaga valor NaN/Infinity (Number('abc')) para a linha unificada", () => {
    const u = buildUnifiedTransacoes({ internals: [{ id: "a", tipo: "receita", valor: "abc", status: "pendente", data_vencimento: "2026-11-10" }, { id: "b", tipo: "receita", valor: Infinity, status: "pendente", data_vencimento: "2026-11-10" }], asaas: [], asaasMap: new Map(), advboxMap: new Map() });
    expect(u.every((t) => Number.isFinite(t.valor))).toBe(true);
  });
});

describe("D5. BUG-5 (BAIXO): dedupe usa o vencimento CRU (com hora) no Painel e fatiado (10 chars) no Faturamento — contagens divergem", () => {
  /*
   * dedupeCrossSource: `v:${t.data_vencimento || ""}`   |   dedupeFinRows: `v:${(r.data_vencimento || "").slice(0, 10)}`
   * Duas linhas ADVBox iguais, vencimentos '2026-11-30' e '2026-11-30T00:00:00' (a view as entrega assim quando a origem é timestamp):
   * Painel mantém 2 (soma dobrada), Faturamento (que re-deduplica) mantém 1.
   * CORREÇÃO: unified-transacoes.ts -> `v:${String(t.data_vencimento || "").slice(0, 10)}`.
   */
  it.fails("BUG: mesma identidade com vencimento '2026-11-30' vs '2026-11-30T00:00:00' — dedupeCrossSource e dedupeFinRows discordam", () => {
    const mk = (id: string, venc: string, adv: number) => ({
      id, source: "internal", tipo: "receita", descricao: "Honorários", cliente_nome: "ANA SILVA", categoria: "Honorários", valor: 500, status: "pendente",
      data_vencimento: venc, data_pagamento: null, data_lancamento: null, competencia: venc, asaas_charge_id: null, invoice_url: null, bank_slip_url: null, customer_email: null,
      raw: { id, origem: "advbox", advbox_transaction_id: adv },
    }) as any;
    const u = [mk("i_1", "2026-11-30", 1), mk("i_2", "2026-11-30T00:00:00", 2)];
    expect(dedupeCrossSource(u).length).toBe(dedupeFinRows(u.map(unifiedToFinRow)).length);
  });
});

describe("D5b. BUG-8 (BAIXO): OVERDUE com vencimento FUTURO — mapAsaasStatus diz 'atrasado', classificarCobrancaAsaas diz 'pendente'", () => {
  /*
   * Duas funções, dois critérios para o mesmo status: mapAsaasStatus('OVERDUE') é sempre "atrasado" (confia no status); classificarCobrancaAsaas confia na DATA.
   * Quando o Asaas devolve OVERDUE com due_date no futuro (vencimento renegociado antes do webhook), o Painel rotula "Em atraso" e a tela de Cobranças "Pendente".
   * Dinheiro não diverge (pendente+atrasado somam juntos; inadimplência exige vencimento < hoje), só o rótulo/contagem por classe.
   * CORREÇÃO: mapAsaasStatus('OVERDUE') -> `venceuAntesDeHoje ? "atrasado" : "pendente"` (igual ao ramo PENDING), ou derivar uma da outra.
   */
  it.fails("BUG: OVERDUE com vencimento futuro tem classificação diferente nas duas funções", () => {
    const m = mapAsaasStatus("OVERDUE", "2026-12-31"), c = classificarCobrancaAsaas("OVERDUE", "2026-12-31", HOJE); // idem com vencimento nulo/vazio
    expect({ atrasado: "atrasada", pendente: "pendente" }[m as "atrasado" | "pendente"]).toBe(c);
  });
});

describe("D6. BUG-6 (BAIXO/hostil): centro_custo_id com nome de propriedade do Object ('constructor','__proto__') derruba aggregateByCliente/aggregateComContratos", () => {
  /*
   * `(r.centro_custo_id && centrosMap[r.centro_custo_id]) || ""` — centrosMap é um objeto literal: centrosMap['constructor'] é a função Object (truthy)
   * e normalize(fn) lança "(s || '').normalize is not a function". CORREÇÃO: construir centrosMap com Object.create(null) ou usar Object.hasOwn(centrosMap, id).
   */
  it.fails("BUG: aggregateByCliente/projetar6Meses/aggregateComContratos lançam TypeError com centro_custo_id='constructor'", () => {
    const d = { id: "d", tipo: "despesa", valor: 10, data_vencimento: "2026-11-10", data_pagamento: "2026-11-10", status: "pago", categoria: null, cliente_nome: "BIA", descricao: "x", origem: "manual", fonte: "lancamento", centro_custo_id: "constructor" } as any;
    expect(() => aggregateByCliente([d], { cc_0: "BIA" }, { start: new Date(2026, 0, 1), end: new Date(2026, 11, 31) })).not.toThrow();
    expect(() => aggregateComContratos([d], { cc_0: "BIA" }, [], [], { start: new Date(2026, 0, 1), end: new Date(2026, 11, 31), hoje: HOJE })).not.toThrow();
  });
});

describe("D7. período personalizado: janelas invertidas / de 1 dia / gigantes não quebram nem geram NaN (regressão positiva)", () => {
  const f = Array.from({ length: 200 }, (_, i) => H.genFinRow(H.mkG(i, "banco", 0.2)));
  it("invertida (start > end), mesmo dia e 1900-2999", () => {
    for (const w of [{ start: new Date(2026, 11, 31), end: new Date(2026, 0, 1) }, { start: new Date(2026, 10, 15), end: new Date(2026, 10, 15) }, { start: new Date(1900, 0, 1), end: new Date(2999, 11, 31) }]) {
      expect(H.scan(computeDRE(f, w))).toBeNull();
      expect(H.scan(aggregateByCliente(f, CENTROS, w))).toBeNull();
    }
  });
  it("janela inválida (Invalid Date) — hoje LANÇA RangeError (o seletor de datas custom pode entregar isso ao limpar o campo)", () => {
    const w = { start: new Date(NaN), end: new Date(2026, 11, 31) };
    // documenta o comportamento atual: se virar "não lança", ótimo — troque por .not.toThrow()
    expect(() => computeDRE(f, w)).toThrow();
  });
});
