/** Prova de equivalência: implementações originais x otimizadas (optimized.ts) em dados sintéticos — resultados IDÊNTICOS (toEqual exato, inclusive ordem e ponto flutuante). */
import { describe, expect, it, vi } from "vitest";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import { buildUnifiedTransacoes } from "@/lib/unified-transacoes";
import { unifiedToFinRow } from "@/lib/faturamentoPeriodos";
import { aggregateComContratos, atribuirLancamentos, contarExitoIndefinido, eventosContratados } from "@/lib/faturamentoContratos";
import { aggregateComContratosFast, atribuirLancamentosFast, contarExitoIndefinidoFast, eventosContratadosFast, prepararAgregacao } from "@/lib/faturamentoContratosRapido";
import { gerarSintetico, HOJE_SINTETICO } from "./synth";

describe.each([800, 3000])("equivalência original x otimizado @ %i linhas", (n) => {
  const s = gerarSintetico(n);
  const u = buildUnifiedTransacoes({ internals: s.internals, asaas: s.asaas, asaasMap: s.asaasMap, asaasChargeMap: s.asaasChargeMap, advboxMap: s.advboxMap });
  const rows = u.map(unifiedToFinRow);

  it("atribuirLancamentos", () => {
    const a = atribuirLancamentos(rows as any, s.contratos, s.vinculos), b = atribuirLancamentosFast(rows as any, s.contratos, s.vinculos);
    expect(a.size).toBeGreaterThan(0);
    expect([...b.entries()]).toEqual([...a.entries()]); // mesma ordem de inserção também
  });
  it("eventosContratados", () => {
    expect(eventosContratadosFast(rows, s.contratos, s.vinculos)).toEqual(eventosContratados(rows, s.contratos, s.vinculos));
  });
  it("contarExitoIndefinido", () => {
    expect(contarExitoIndefinidoFast(s.contratos, rows, s.vinculos)).toBe(contarExitoIndefinido(s.contratos, rows, s.vinculos));
  });
  it("aggregateComContratos: período + 12 meses, com e sem busca", { timeout: 900_000 }, () => {
    const prep = prepararAgregacao(rows, s.centrosMap, s.contratos, s.vinculos);
    const buscas = ["", "silva", "JOSÉ", "  maria da  "];
    let linhasTotal = 0;
    for (const search of buscas) {
      const periodos = [{ start: new Date(2026, 0, 1), end: new Date(2026, 11, 31) }, { start: new Date(2024, 0, 1), end: new Date(2026, 11, 31) }];
      for (let m = 0; m < 12; m++) periodos.push({ start: new Date(2025, m, 1), end: new Date(2025, m + 1, 0) });
      for (const p of periodos) {
        const a = aggregateComContratos(rows, s.centrosMap, s.contratos, s.vinculos, { ...p, search, hoje: HOJE_SINTETICO });
        const b = aggregateComContratosFast(prep, { ...p, search, hoje: HOJE_SINTETICO });
        expect(b).toEqual(a);
        linhasTotal += a.linhas.length;
      }
    }
    expect(linhasTotal).toBeGreaterThan(50); // o teste não é vácuo
  });
});
