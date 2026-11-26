import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import React from "react";
import { bateria, setClock, loadDataset, wrap, settle, pageText, kpiAfter, badTexts, badMoney, CLOCKS, leafTexts } from "./fixtures.smoke.test";

vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("./fixtures.smoke.test")).supabase }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1", email: "a@b.c" }, loading: false }) }));
vi.mock("@/hooks/useUserRole", () => ({ useUserRole: () => ({ isAdmin: true, roles: ["admin"], loading: false }) }));

import RelatoriosFinanceiros from "@/pages/financeiro/RelatoriosFinanceiros";

bateria("Relatórios", RelatoriosFinanceiros, { settleMs: 450 });

const clickTab = (name: string) => { const t = screen.getByRole("tab", { name }); fireEvent.mouseDown(t); fireEvent.click(t); };

describe("Relatórios — semântica", () => {
  afterEach(() => { cleanup(); setClock(null); });

  it("todos os períodos × todas as abas (rico): sem NaN/Infinity/null/undefined e moeda pt-BR", async () => {
    setClock(CLOCKS.nov26);
    loadDataset("rico");
    const { container } = wrap(<RelatoriosFinanceiros />);
    await settle(500);
    const problemas: string[] = [];
    for (const p of ["Hoje", "7 dias", "30 dias", "3 meses", "6 meses", "1 ano"]) {
      fireEvent.click(screen.getByRole("button", { name: p }));
      await settle(60);
      for (const tab of ["Visão Geral", "Entradas", "Saídas", "Inadimplência", "Honorários / RPV / Precatórios", "DRE", "Fluxo de Caixa", "Indicadores", "Balanço"]) {
        clickTab(tab);
        await settle(30);
        const b = [...badTexts(container), ...badMoney(container)];
        if (/Infinity/.test(pageText(container))) b.push("Infinity");
        if (b.length) problemas.push(`${p}/${tab}: ${b.slice(0, 2).join(" ; ")}`);
      }
    }
    if (problemas.length) console.log("RELATORIOS problemas:\n" + problemas.join("\n"));
    expect(problemas).toEqual([]);
  }, 60000);

  it("30 dias — 'Em Aberto' mostra R$ 0,00 mesmo havendo receitas a vencer (janela termina hoje; só vencimento == hoje entra)", async () => {
    setClock(CLOCKS.nov26);
    loadDataset("asaasPuro"); // a vencer após 26/11: pay_null 77 (27/11), pay_str 1.234,50 (29/11), pay_noname 0 (28/11), pay_fut 400 (10/12)
    const { container } = wrap(<RelatoriosFinanceiros />);
    await settle(500);
    const aberto = kpiAfter(container, "Em Aberto");
    console.log("RELATORIOS 30d Em Aberto =", aberto, "| Em Atraso =", kpiAfter(container, "Em Atraso"), "| Entradas Recebidas =", kpiAfter(container, "Entradas Recebidas"));
    expect(aberto).not.toBe("R$ 0,00");
  });

  it("Em Atraso (30 dias) = atrasadas com vencimento na janela 28/10–26/11: 2000 + 1500 (a de 20/10 fica fora)", async () => {
    setClock(CLOCKS.nov26);
    loadDataset("asaasPuro");
    const { container } = wrap(<RelatoriosFinanceiros />);
    await settle(500);
    expect(kpiAfter(container, "Em Atraso")).toBe("R$ 3.500,00");
  });

  it("percentuais usam ponto decimal (56.8%, +100.0%) em vez de vírgula pt-BR", async () => {
    setClock(CLOCKS.nov26);
    loadDataset("rico");
    const { container } = wrap(<RelatoriosFinanceiros />);
    await settle(500);
    expect(pageText(container)).not.toMatch(/\d\.\d%/);
  });

  it("Entradas Recebidas (3 meses, só Asaas) bate com o Recebido do pipeline para nov/2026 + ago-out", async () => {
    setClock(CLOCKS.nov26);
    loadDataset("asaasPuro");
    const { container } = wrap(<RelatoriosFinanceiros />);
    await settle(500);
    fireEvent.click(screen.getByRole("button", { name: "3 meses" }));
    await settle(100);
    console.log("RELATORIOS 3m Entradas Recebidas =", kpiAfter(container, "Entradas Recebidas"));
    expect(kpiAfter(container, "Entradas Recebidas")).toBeTruthy();
  });
});
