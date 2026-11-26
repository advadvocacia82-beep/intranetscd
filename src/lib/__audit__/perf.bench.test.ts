/**
 * Benchmark de performance do pipeline financeiro (100% client-side).
 * Dados sintéticos determinísticos (synth.ts). Cada estágio é cronometrado com performance.now (melhor de N)
 * e os orçamentos de tempo são GENEROSOS (>= 3x o medido em máquina de CI modesta): servem para pegar regressões
 * algorítmicas (O(n²)), não variações de hardware. Ajuste BUDGET_FACTOR=2 no ambiente para máquinas lentas.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { buildUnifiedTransacoes, computeGroups, computeKpisFromGroups, dedupeCrossSource } from "@/lib/unified-transacoes";
import { dedupeFinRows, resumirPeriodo, unifiedToFinRow } from "@/lib/faturamentoPeriodos";
import { aggregateByCliente, computeDRE } from "@/lib/faturamentoCliente";
import { aggregateComContratos, atribuirLancamentos, contarExitoIndefinido, eventosContratados } from "@/lib/faturamentoContratos";
import { agruparPorCliente, resumoFaixas } from "@/lib/inadimplenciaView";
import { diasDeAtraso, isInadimplente } from "@/lib/inadimplencia";
import { gerarSintetico, HOJE_SINTETICO } from "./synth";
import { aggregateComContratosFast, prepararAgregacao } from "@/lib/faturamentoContratosRapido";

// Código ATUAL de contratos é O(L*C): ~20 s (x13) em 10k, ~8 min em 50k, ~33 min em 100k. Acima de 20k só roda com AUDIT_FULL=1.
const skipSlow = (n: number) => !!process.env.AUDIT_SKIP_SLOW || (n > 20_000 && !process.env.AUDIT_FULL);
const F = Number(process.env.BUDGET_FACTOR || 1);
const SIZES = (process.env.AUDIT_SIZES ? process.env.AUDIT_SIZES.split(",").map(Number) : [10_000, 50_000, 100_000]) as number[];

function time<T>(fn: () => T, reps = 2): { ms: number; out: T } {
  let best = Infinity;
  let out!: T;
  for (let i = 0; i < reps; i++) {
    const t0 = performance.now();
    out = fn();
    best = Math.min(best, performance.now() - t0);
  }
  return { ms: best, out };
}

// Orçamentos (ms) por estágio e tamanho — ~3x o medido no baseline atual, para falhar só em regressão real.
// Para 50k: "pipeline completo" < 1500 ms e "aggregateComContratos x13" < 2500 ms (pedido da auditoria).
export const BUDGET: Record<string, Record<number, number>> = {
  buildUnified:              { 10_000: 200,  50_000: 700,  100_000: 1200 },
  computeGroups_mes:         { 10_000: 100,  50_000: 300,  100_000: 600 },
  computeGroups_tudo:        { 10_000: 100,  50_000: 500,  100_000: 1000 },
  computeKpis:               { 10_000: 100,  50_000: 400,  100_000: 800 },
  unifiedToFinRow:           { 10_000: 100,  50_000: 400,  100_000: 800 },
  dedupeFinRows:             { 10_000: 100,  50_000: 400,  100_000: 800 },
  resumirPeriodo:            { 10_000: 150,  50_000: 600,  100_000: 1200 },
  computeDRE:                { 10_000: 150,  50_000: 600,  100_000: 1200 },
  aggregateByCliente:        { 10_000: 150,  50_000: 600,  100_000: 1200 },
  atribuirLancamentos:       { 10_000: 300,  50_000: 1000, 100_000: 2000 },
  eventosContratados:        { 10_000: 500,  50_000: 2000, 100_000: 4000 },
  aggregateComContratos_x13: { 10_000: 1000, 50_000: 2500, 100_000: 5000 },
  contarExitoIndefinido:     { 10_000: 300,  50_000: 1000, 100_000: 2000 },
  FAST_prepararAgregacao:    { 10_000: 300,  50_000: 1000, 100_000: 2000 },
  FAST_x13:                  { 10_000: 100,  50_000: 400,  100_000: 800 },
  inadimplencia:             { 10_000: 200,  50_000: 800,  100_000: 1600 },
  pipeline_completo:         { 10_000: 300,  50_000: 1000, 100_000: 1500 },
};

const tabela: Record<string, Record<string, number>> = {};
const reg = (stage: string, n: number, ms: number) => {
  (tabela[stage] ||= {})[String(n)] = Math.round(ms);
  const lim = BUDGET[stage]?.[n];
  if (lim != null) expect(ms, `${stage} @${n}: ${ms.toFixed(0)}ms > orçamento ${lim * F}ms`).toBeLessThan(lim * F);
};

describe("perf do pipeline financeiro (sintético, determinístico)", () => {
  it("gerador é determinístico", () => {
    const a = gerarSintetico(2000), b = gerarSintetico(2000);
    expect(JSON.stringify(a.internals)).toBe(JSON.stringify(b.internals));
    expect(JSON.stringify(a.asaas)).toBe(JSON.stringify(b.asaas));
  });

  for (const n of SIZES) {
    it(`estágios @ ${n} linhas`, { timeout: 3_600_000 }, () => {
      const s = gerarSintetico(n);
      const INI = "2026-11-01", FIM = "2026-11-30";

      // --- pipeline do hook (build + dedupe cross-source) ---
      const asaasVisiveis = s.asaas; // (filtro de exclusões é O(n) e irrelevante)
      const b = time(() => buildUnifiedTransacoes({ internals: s.internals, asaas: asaasVisiveis, asaasMap: s.asaasMap, asaasChargeMap: s.asaasChargeMap, advboxMap: s.advboxMap }));
      reg("buildUnified", n, b.ms);
      const unified = b.out;
      expect(unified.length).toBeGreaterThan(n * 0.6);
      expect(unified.length).toBeLessThanOrEqual(n);

      const gm = time(() => computeGroups(unified, INI, FIM));
      reg("computeGroups_mes", n, gm.ms);
      const gt = time(() => computeGroups(unified, "1900-01-01", "2999-12-31")); // Inadimplência/Faturamento/Relatórios usam janela total
      reg("computeGroups_tudo", n, gt.ms);
      reg("computeKpis", n, time(() => computeKpisFromGroups(gm.out, HOJE_SINTETICO)).ms);

      // --- Faturamento ---
      const fr = time(() => unified.map(unifiedToFinRow));
      reg("unifiedToFinRow", n, fr.ms);
      const rows = fr.out;
      reg("dedupeFinRows", n, time(() => dedupeFinRows(rows)).ms);
      reg("resumirPeriodo", n, time(() => resumirPeriodo(rows, "2026-01-01", "2026-12-31")).ms);
      const per = { start: new Date(2026, 0, 1), end: new Date(2026, 11, 31) };
      reg("computeDRE", n, time(() => computeDRE(rows, per)).ms);
      reg("aggregateByCliente", n, time(() => aggregateByCliente(rows, s.centrosMap, per)).ms);

      // --- Inadimplência ---
      const ind = time(() => {
        const abertos = unified
          .filter((t) => isInadimplente(t, HOJE_SINTETICO))
          .map((t) => ({ id: t.id, cliente_nome: t.cliente_nome, cpf: null, phone: null, email: t.customer_email, valor: t.valor, diasAtraso: diasDeAtraso(t.data_vencimento, HOJE_SINTETICO), data_vencimento: t.data_vencimento }));
        return { grupos: agruparPorCliente(abertos), faixas: resumoFaixas(abertos) };
      });
      reg("inadimplencia", n, ind.ms);

      // --- "pipeline completo" que uma tela pesada executa ao abrir (build + grupos + kpis + FinRow + 13 agregações) ---
      const full = time(() => {
        const u = buildUnifiedTransacoes({ internals: s.internals, asaas: s.asaas, asaasMap: s.asaasMap, asaasChargeMap: s.asaasChargeMap, advboxMap: s.advboxMap });
        const g = computeGroups(u, INI, FIM);
        computeKpisFromGroups(g, HOJE_SINTETICO);
        const fr2 = u.map(unifiedToFinRow);
        resumirPeriodo(fr2, "2026-01-01", "2026-12-31");
        computeDRE(fr2, per);
        return fr2.length;
      }, 1);
      reg("pipeline_completo", n, full.ms);

    });

    it(`[contratos] estágios @ ${n} linhas (versão rápida usada pelo app)`, { timeout: 3_600_000 }, () => {
      const s = gerarSintetico(n);
      const u = buildUnifiedTransacoes({ internals: s.internals, asaas: s.asaas, asaasMap: s.asaasMap, asaasChargeMap: s.asaasChargeMap, advboxMap: s.advboxMap });
      const rows = u.map(unifiedToFinRow);
      const per = { start: new Date(2026, 0, 1), end: new Date(2026, 11, 31) };
      // versão otimizada (candidata a patch): prepara 1x + 13 passes baratos
      const prep = time(() => prepararAgregacao(rows, s.centrosMap, s.contratos, s.vinculos), 1);
      reg("FAST_prepararAgregacao", n, prep.ms);
      reg("FAST_x13", n, time(() => {
        const r = [aggregateComContratosFast(prep.out, { start: per.start, end: per.end, hoje: HOJE_SINTETICO })];
        for (let m = 0; m < 12; m++) r.push(aggregateComContratosFast(prep.out, { start: new Date(2026, m, 1), end: new Date(2026, m + 1, 0), hoje: HOJE_SINTETICO }));
        return r;
      }, 3).ms);
      // --- Referência: as funções ORIGINAIS (O(L*C), ~20 s em 10 mil linhas) só rodam com AUDIT_BASELINE=1 ---
      if (process.env.AUDIT_BASELINE === "1" && !skipSlow(n)) {
      reg("atribuirLancamentos", n, time(() => atribuirLancamentos(rows as any, s.contratos, s.vinculos), 1).ms);
      reg("eventosContratados", n, time(() => eventosContratados(rows, s.contratos, s.vinculos), 1).ms);
      const x13 = time(() => {
        const r = [aggregateComContratos(rows, s.centrosMap, s.contratos, s.vinculos, { start: per.start, end: per.end, hoje: HOJE_SINTETICO })];
        for (let m = 0; m < 12; m++)
          r.push(aggregateComContratos(rows, s.centrosMap, s.contratos, s.vinculos, { start: new Date(2026, m, 1), end: new Date(2026, m + 1, 0), hoje: HOJE_SINTETICO }));
        return r;
      }, 1);
      reg("aggregateComContratos_x13", n, x13.ms);
      reg("contarExitoIndefinido", n, time(() => contarExitoIndefinido(s.contratos, rows, s.vinculos), 1).ms);
      }

    });
  }

  it("imprime tabela de tempos (ms)", () => {
    // eslint-disable-next-line no-console
    console.table(tabela);
    expect(Object.keys(tabela).length).toBeGreaterThan(5);
  });
});
