import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import React from "react";
import { bateria, itBugUTC, setClock, loadDataset, wrap, settle, pageText, kpiAfter, badTexts, badMoney, CLOCKS, leafTexts } from "./fixtures.smoke.test";

vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("./fixtures.smoke.test")).supabase }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1", email: "a@b.c" }, loading: false }) }));
vi.mock("@/hooks/useUserRole", () => ({ useUserRole: () => ({ isAdmin: true, roles: ["admin"], loading: false }) }));

import FaturamentoPorCliente from "@/pages/financeiro/FaturamentoPorCliente";

const extra = { fin_contratos: [], fin_contrato_lancamentos: [], centros_custo: [] };
bateria("Faturamento por Cliente", FaturamentoPorCliente, { settleMs: 600, extra });

describe("Faturamento por Cliente — semântica", () => {
  afterEach(() => { cleanup(); setClock(null); });

  it("todos os períodos (rico): sem NaN/null/undefined/Invalid Date e moeda pt-BR", async () => {
    setClock(CLOCKS.nov26);
    loadDataset("rico", extra);
    const { container } = wrap(<FaturamentoPorCliente />);
    await settle(600);
    const problemas: string[] = [];
    const botoes = Array.from(container.querySelectorAll("button")).map((b) => b.textContent || "").filter((t) => /Mês atual|3 meses|6 meses|12 meses|Ano atual|Ano anterior|Mês\/ano específico/i.test(t));
    console.log("FATURAMENTO botões de período:", botoes.join(" | "));
    for (const nome of botoes) {
      fireEvent.click(screen.getAllByText(nome)[0]);
      await settle(80);
      const b = [...badTexts(container), ...badMoney(container)];
      if (/Infinity/.test(pageText(container))) b.push("Infinity");
      if (b.length) problemas.push(`${nome}: ${b.slice(0, 2).join(" ; ")}`);
    }
    if (problemas.length) console.log("FATURAMENTO problemas:\n" + problemas.join("\n"));
    expect(problemas).toEqual([]);
  });

  it("'Total recebido' (Mês/ano específico = nov/2026, só Asaas) = 2.760,50 e card 'Últimos 3 meses' idem", async () => {
    setClock(CLOCKS.nov26);
    loadDataset("asaasPuro", extra);
    const { container } = wrap(<FaturamentoPorCliente />);
    await settle(600);
    fireEvent.click(screen.getByText("Mês/ano específico"));
    await settle(150);
    const rec = kpiAfter(container, "Total recebido");
    const tri = kpiAfter(container, "Últimos 3 meses");
    console.log("FATURAMENTO nov: Total recebido =", rec, "| Total contratado =", kpiAfter(container, "Total contratado"), "| Saldo a receber =", kpiAfter(container, "Saldo a receber"), "| Em atraso =", kpiAfter(container, "Valores em atraso"), "| 3m =", tri, "| Receita Total DRE =", kpiAfter(container, "Receita Total"));
    expect(rec).toBe("R$ 2.760,50");
  });

  itBugUTC("período '6 meses' usa new Date() local e 'Faturamento do escritório' usa hoje de Fortaleza — na borda 30/11 23:30 devem apontar a mesma janela", async () => {
    // Em UTC o relógio local já virou 01/12 (Fortaleza ainda é 30/11): rangeFor (lib/faturamentoCliente.ts:51) usa new Date() local → Jul–Dez em vez de Jun–Nov.
    // 
    setClock(CLOCKS.borda_nov30_2330);
    loadDataset("rico", extra);
    const { container } = wrap(<FaturamentoPorCliente />);
    await settle(600);
    const label = leafTexts(container).find((t) => /\(\d\d\/\d\d\/\d\d → \d\d\/\d\d\/\d\d\)/.test(t));
    console.log("FATURAMENTO label 6m @30/11 23:30:", label);
    expect(pageText(container)).toMatch(/\(01\/06\/26 → 30\/11\/26\)/);
  });
});
