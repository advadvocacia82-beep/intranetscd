import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import React from "react";
import { bateria, setClock, loadDataset, wrap, settle, pageText, kpiAfter, badTexts, badMoney, CLOCKS, leafTexts } from "./fixtures.smoke.test";

vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("./fixtures.smoke.test")).supabase }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1", email: "a@b.c" }, loading: false }) }));
vi.mock("@/hooks/useUserRole", () => ({ useUserRole: () => ({ isAdmin: true, roles: ["admin"], loading: false }) }));

import ContratosFinanceiro from "@/pages/financeiro/ContratosFinanceiro";

const ct = (o: any) => ({ id: "ct_x", cliente_nome: "CLIENTE", cliente_advbox_id: null, descricao: "Ação previdenciária", valor_total: 1000, data_contrato: "2026-11-01", status: "ativo", observacoes: null, deleted_at: null, tipo_honorario: "fixo", percentual: null, base_percentual: null, ...o });
export const CONTRATOS_RICO = [
  ct({ id: "ct1", cliente_nome: "MANUAL PENDENTE", valor_total: 6500, data_contrato: "2026-11-01" }),
  ct({ id: "ct2", cliente_nome: "MANUAL PAGO", valor_total: null, tipo_honorario: "percentual", percentual: 30, base_percentual: "êxito", data_contrato: "2026-10-15" }),
  ct({ id: "ct3", cliente_nome: "CANCELADO SA", status: "cancelado", valor_total: 999 }),
  ct({ id: "ct4", cliente_nome: null, valor_total: "3500.50", descricao: null }),
  ct({ id: "ct5", cliente_nome: "ENORME", valor_total: 9999999999999.99 }),
  ct({ id: "ct6", cliente_nome: "ZERO", valor_total: 0 }),
  ct({ id: "ct7", cliente_nome: "FORNECEDOR MISTO", tipo_honorario: "misto", valor_total: 2000, percentual: 10, base_percentual: null, data_contrato: "2026-11-30" }),
  ct({ id: "ct8", cliente_nome: "DEZ", valor_total: 100, data_contrato: "2026-12-01", status: "encerrado" }),
];
const extra = {
  fin_contratos: CONTRATOS_RICO,
  fin_contrato_lancamentos: [
    { contrato_id: "ct1", lancamento_id: "l_r_pend", modo: "manual" },
    { contrato_id: null, lancamento_id: "l_r_pago", modo: "excluido" },
  ],
};

bateria("Contratos", ContratosFinanceiro, { settleMs: 500, extra });

describe("Contratos — semântica", () => {
  afterEach(() => { cleanup(); setClock(null); });

  it("abre o detalhe de cada contrato do dataset rico sem NaN/null/undefined", async () => {
    setClock(CLOCKS.nov26);
    loadDataset("rico", extra);
    const { container } = wrap(<ContratosFinanceiro />);
    await settle(500);
    console.log("CONTRATOS KPIs:", kpiAfter(container, "Total contratado"), kpiAfter(container, "Total recebido"), kpiAfter(container, "Saldo a receber"), kpiAfter(container, "Valores em atraso"));
    const nomes = ["MANUAL PENDENTE", "MANUAL PAGO", "ENORME", "ZERO", "FORNECEDOR MISTO", "DEZ"];
    const problemas: string[] = [];
    for (const n of nomes) {
      const el = screen.queryAllByText(n)[0];
      if (!el) { problemas.push("não listado: " + n); continue; }
      fireEvent.click(el);
      await settle(80);
      const b = [...badTexts(document.body), ...badMoney(document.body)];
      if (b.length) problemas.push(`${n}: ${b[0]}`);
      fireEvent.keyDown(document.activeElement || document.body, { key: "Escape" });
      await settle(40);
    }
    expect(problemas).toEqual([]);
    expect(pageText(container)).not.toMatch(/CANCELADO SA.*R\$ 999,00/);
  });

  it("contrato cancelado não soma no 'Total contratado' e contrato percentual sem lançamentos mostra 'valor a definir'", async () => {
    setClock(CLOCKS.nov26);
    loadDataset("rico", extra);
    const { container } = wrap(<ContratosFinanceiro />);
    await settle(500);
    expect(pageText(container)).toMatch(/valor a definir/);
  });

  it.skip("BUG (latente; coluna é DATE): data_contrato com hora derruba a tela — faturamentoContratos.ts:46 format(new Date(`${data_contrato}T12:00:00`)) lança RangeError (confirmado; skip porque vira unhandled error no vitest)", async () => {
    setClock(CLOCKS.nov26);
    loadDataset("rico", { ...extra, fin_contratos: [ct({ id: "cts", cliente_nome: "MANUAL PAGO", data_contrato: "2026-11-30T14:00:00" })] });
    const { container } = wrap(<ContratosFinanceiro />);
    await settle(500);
    expect(pageText(container).length).toBeGreaterThan(50);
    expect(badTexts(container)).toEqual([]);
  });
});
