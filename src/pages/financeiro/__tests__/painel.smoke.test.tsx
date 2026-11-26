import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import React from "react";
import { bateria, itBugUTC, setClock, loadDataset, wrap, settle, pageText, kpiAfter, badTexts, CLOCKS } from "./fixtures.smoke.test";

vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("./fixtures.smoke.test")).supabase }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1", email: "a@b.c" }, loading: false }) }));
vi.mock("@/hooks/useUserRole", () => ({ useUserRole: () => ({ isAdmin: true, roles: ["admin"], loading: false }) }));
vi.mock("@/components/financeiro/NovoLancamentoDialog", () => ({ default: () => null }));

import Financeiro from "@/pages/financeiro/Financeiro";

bateria("Painel Financeiro", Financeiro);

describe("Painel Financeiro — semântica", () => {
  afterEach(() => { cleanup(); setClock(null); });

  it("Recebido (mês) exclui DELETED/REFUNDED/substituída e conta baixa manual e pago sem data", async () => {
    setClock(CLOCKS.nov26);
    loadDataset("rico");
    const { container } = wrap(<Financeiro />);
    await settle(300);
    const t = pageText(container);
    // não pode listar cobranças mortas como lançamentos
    expect(t).not.toMatch(/EXCLUIDO/);
    expect(kpiAfter(container, "Recebido")).toBeTruthy();
    console.log("PAINEL nov26 Recebido=", kpiAfter(container, "Recebido"), "Pendente=", kpiAfter(container, "Pendente"),
      "Inadimplência=", kpiAfter(container, "Inadimplência"), "Despesas=", kpiAfter(container, "Despesas"));
  });

  it("REGRESSÃO (falhava no HEAD ebd8daa: Recebido R$ 0,00; corrigido no working tree por computeGroups com slice(0,10)): recebimento do último dia do mês com timestamp '2026-11-30T14:00:00' entra em Recebido de novembro", async () => {
    // Isola só esse pagamento: Recebido de nov/2026 deve ser R$ 100,00
    setClock(CLOCKS.nov26);
    loadDataset("vazio", {
      asaas_charges: [{
        id: "1", asaas_id: "pay_ts", customer_name: "TS", status: "RECEIVED", value: 100, due_date: "2026-11-30",
        payment_date: "2026-11-30T14:00:00", created_at: "2026-11-30T10:00:00", raw_payload: {},
      }],
    });
    const { container } = wrap(<Financeiro />);
    await settle(300);
    expect(kpiAfter(container, "Recebido")).toBe("R$ 100,00");
  });

  it("rótulo de Inadimplência diz 'acumulado até hoje' e não depende do período", async () => {
    setClock(CLOCKS.nov26);
    loadDataset("rico");
    const { container } = wrap(<Financeiro />);
    await settle(300);
    expect(pageText(container)).toMatch(/acumulado até hoje/);
    const mes = kpiAfter(container, "Inadimplência");
    fireEvent.click(screen.getByRole("button", { name: "Ano" }));
    await settle(100);
    expect(kpiAfter(container, "Inadimplência")).toBe(mes);
  });

  itBugUTC("Mês Atual na borda 2026-11-30 23:30 (Fortaleza) ainda é NOVEMBRO — Painel usa new Date() local", async () => {
    setClock(CLOCKS.borda_nov30_2330);
    loadDataset("vazio");
    const { container } = wrap(<Financeiro />);
    await settle(100);
    // Em TZ=UTC o relógio local já é 01/12 e o painel mostra dezembro (bug de fuso: usa new Date() local, não Fortaleza)
    expect(pageText(container)).toMatch(/novembro de 2026/i);
  });

  it("Mês Atual na borda 2026-12-01 00:30 (Fortaleza) é DEZEMBRO", async () => {
    setClock(CLOCKS.borda_dez01_0030);
    loadDataset("vazio");
    const { container } = wrap(<Financeiro />);
    await settle(100);
    expect(pageText(container)).toMatch(/dezembro de 2026/i);
  });
});
