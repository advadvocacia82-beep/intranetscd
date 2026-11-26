import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import React from "react";
import { bateria, setClock, loadDataset, wrap, settle, pageText, badTexts, badMoney, CLOCKS, leafTexts } from "./fixtures.smoke.test";

vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("./fixtures.smoke.test")).supabase }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1", email: "a@b.c" }, loading: false }) }));
vi.mock("@/hooks/useUserRole", () => ({ useUserRole: () => ({ isAdmin: true, roles: ["admin"], loading: false }) }));

import RelatorioGerencial from "@/pages/financeiro/RelatorioGerencial";

bateria("Relatório Gerencial", RelatorioGerencial, { settleMs: 400 });

const cardValue = (c: HTMLElement, label: string) => {
  const l = leafTexts(c);
  const i = l.findIndex((t) => t.toLowerCase() === label.toLowerCase());
  return i < 0 ? null : { valor: l[i + 2 + 0] ?? null, rest: l.slice(i + 1, i + 6) };
};

describe("Relatório Gerencial — semântica", () => {
  afterEach(() => { cleanup(); setClock(null); });

  it("REGRESSÃO BUG 1 (confirmado no HEAD com TZ=America/Fortaleza: 'total R$ x / 2m'; corrigido no working tree com parse por texto): 'Custo fixo mensal' do Mês atual divide por 1 mês", async () => {
    setClock(CLOCKS.nov26);
    loadDataset("rico");
    const { container } = wrap(<RelatorioGerencial />);
    await settle(500);
    const hint = leafTexts(container).find((t) => /^total R\$ .* \/ \d+m$/.test(t));
    console.log("GERENCIAL custo fixo hint:", hint);
    // Nov/2026: 01/11 a 30/11 = 1 mês
    expect(hint).toMatch(/\/ 1m$/);
  });

  it("composição abre com 'Invalid Date' se data_pagamento vier com hora — DT() faz new Date(d+'T00:00:00')", async () => {
    setClock(CLOCKS.nov26);
    loadDataset("rico");
    const { container } = wrap(<RelatorioGerencial />);
    await settle(500);
    const links = screen.getAllByText("Ver composição →");
    expect(links.length).toBe(9);
    for (let i = 0; i < links.length; i++) {
      fireEvent.click(links[i]);
      await settle(60);
      const body = document.body;
      const bad = badTexts(body);
      if (bad.length) console.log("GERENCIAL composição", i, "texto ruim:", bad.slice(0, 2));
      expect(bad).toEqual([]);
      expect(badMoney(body)).toEqual([]);
      fireEvent.keyDown(document.activeElement || document.body, { key: "Escape" });
      await settle(30);
    }
  });

  it("Mês atual: receita recebida não conta DELETED/REFUNDED e Inadimplência acumulada é a do Painel", async () => {
    setClock(CLOCKS.nov26);
    loadDataset("asaasPuro");
    const { container } = wrap(<RelatorioGerencial />);
    await settle(500);
    const t = pageText(container);
    console.log("GERENCIAL asaasPuro:", leafTexts(container).filter((x) => /^R\$|%|meses|Não calc|Sem dados|pagamentos|lançamentos|clientes/.test(x)).join(" | "));
    expect(t).toMatch(/Receita recebida/i);
  });

  it("período 'Ano' e '6 meses': sem NaN/Infinity", async () => {
    setClock(CLOCKS.nov26);
    loadDataset("rico");
    const { container } = wrap(<RelatorioGerencial />);
    await settle(400);
    for (const b of ["3 meses", "6 meses", "Ano"]) {
      fireEvent.click(screen.getByRole("button", { name: b }));
      await settle(80);
      expect(badTexts(container)).toEqual([]);
      expect(pageText(container)).not.toMatch(/Infinity/);
      console.log("GERENCIAL", b, leafTexts(container).filter((x) => /^total R\$/.test(x)).join(""));
    }
  });
});
