/**
 * Consistência entre telas: o mesmo pipeline mockado deve produzir os mesmos números nos KPIs equivalentes.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import React from "react";
import { setClock, loadDataset, wrap, settle, kpiAfter, CLOCKS, ASAAS_RICO } from "./fixtures.smoke.test";

vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("./fixtures.smoke.test")).supabase }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1", email: "a@b.c" }, loading: false }) }));
vi.mock("@/hooks/useUserRole", () => ({ useUserRole: () => ({ isAdmin: true, roles: ["admin"], loading: false }) }));
vi.mock("@/hooks/useFinancialAccess", () => ({ useFinancialAccess: () => ({ canEdit: true, canDelete: true, canExport: true, canView: true, loading: false }) }));

import Financeiro from "@/pages/financeiro/Financeiro";
import TransacoesPage from "@/pages/financeiro/TransacoesPage";
import VisaoPorClientePage from "@/pages/financeiro/VisaoPorClientePage";
import RelatorioGerencial from "@/pages/financeiro/RelatorioGerencial";
import FaturamentoPorCliente from "@/pages/financeiro/FaturamentoPorCliente";
import CobrancasAsaas from "@/pages/financeiro/CobrancasAsaas";

const extra = { fin_contratos: [], fin_contrato_lancamentos: [], centros_custo: [] };
const realFetch = globalThis.fetch;

async function leitura(ds: "rico" | "asaasPuro", clock: string) {
  const r: Record<string, Record<string, string | null>> = {};
  const rodar = async (nome: string, el: React.ReactElement, fn: (c: HTMLElement) => Record<string, string | null> | Promise<Record<string, string | null>>) => {
    setClock(clock); loadDataset(ds, extra);
    (globalThis as any).fetch = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ charges: ASAAS_RICO }) }));
    const { container } = wrap(el);
    await settle(600);
    r[nome] = await fn(container);
    cleanup();
  };
  await rodar("painel", <Financeiro />, (c) => ({ recebido: kpiAfter(c, "Recebido"), pendente: kpiAfter(c, "Pendente"), inad: kpiAfter(c, "Inadimplência"), despesas: kpiAfter(c, "Despesas") }));
  await rodar("transacoes", <TransacoesPage />, (c) => ({ recebido: kpiAfter(c, "Recebido no período"), pendente: kpiAfter(c, "Pendente"), despesas: kpiAfter(c, "Despesas pagas") }));
  await rodar("visao", <VisaoPorClientePage />, (c) => ({ recebido: kpiAfter(c, /^Recebido no mês/), pendente: kpiAfter(c, /^Pendente no mês/) }));
  await rodar("gerencial", <RelatorioGerencial />, (c) => ({ recebido: kpiAfter(c, "Receita recebida"), caixaPagou: null }));
  await rodar("faturamento", <FaturamentoPorCliente />, (c) => { fireEvent.click(screen.getByText("Mês/ano específico")); return {}; });
  await rodar("faturamentoMes", <FaturamentoPorCliente />, async (c) => { fireEvent.click(screen.getByText("Mês/ano específico")); await settle(150); return { recebido: kpiAfter(c, "Total recebido"), dre: kpiAfter(c, "Receita Total"), despesas: kpiAfter(c, "Despesas do escritório") }; });
  await rodar("cobrancas", <CobrancasAsaas />, (c) => ({ recebido: kpiAfter(c, "Recebido"), pendente: kpiAfter(c, "Pendente"), atraso: kpiAfter(c, "Em atraso") }));
  return r;
}

describe("Consistência entre telas (mesmo pipeline, mês corrente)", () => {
  afterEach(() => { cleanup(); setClock(null); (globalThis as any).fetch = realFetch; });

  for (const ds of ["asaasPuro", "rico"] as const) {
    it(`${ds} @ 26/11: 'Recebido' igual em Painel, Transações, Visão por Cliente, Relatório Gerencial e Faturamento (mês)`, async () => {
      const r = await leitura(ds, CLOCKS.nov26);
      console.log(`CONSISTENCIA ${ds}:`, JSON.stringify(r));
      const alvo = r.painel.recebido;
      expect(alvo).toBeTruthy();
      expect(r.transacoes.recebido).toBe(alvo);
      expect(r.visao.recebido).toBe(alvo);
      expect(r.gerencial.recebido).toBe(alvo);
      expect(r.faturamentoMes.recebido).toBe(alvo);
      expect(r.faturamentoMes.dre).toBe(alvo);
    }, 30000);

    it(`${ds} @ 26/11: 'Pendente' do mês igual no Painel, Transações e Visão por Cliente; Despesas iguais`, async () => {
      const r = await leitura(ds, CLOCKS.nov26);
      expect(r.transacoes.pendente).toBe(r.painel.pendente);
      expect(r.visao.pendente).toBe(r.painel.pendente);
      expect(r.transacoes.despesas).toBe(r.painel.despesas);
      expect(r.faturamentoMes.despesas).toBe(r.painel.despesas);
    }, 30000);
  }

  it("asaasPuro: Boletos & Cobranças (Recebido; Pendente + Em atraso) fecha com Painel (Recebido; Pendente)", async () => {
    const r = await leitura("asaasPuro", CLOCKS.nov26);
    const n = (s: string | null) => Number((s || "").replace(/[^\d,]/g, "").replace(",", "."));
    expect(r.cobrancas.recebido).toBe(r.painel.recebido);
    expect(Math.round((n(r.cobrancas.pendente) + n(r.cobrancas.atraso)) * 100)).toBe(Math.round(n(r.painel.pendente) * 100));
  }, 30000);

  it("LABEL: 'Pendente' do Painel/Transações (= a vencer + atrasados do mês) ≠ 'Pendente' de Boletos & Cobranças (só a vencer)", async () => {
    const r = await leitura("asaasPuro", CLOCKS.nov26);
    console.log("LABEL Pendente painel =", r.painel.pendente, "| cobrancas =", r.cobrancas.pendente, "| cobrancas Em atraso =", r.cobrancas.atraso);
    expect(r.cobrancas.pendente).not.toBe(r.painel.pendente); // documenta a divergência de semântica sob o mesmo rótulo
  }, 30000);
});
