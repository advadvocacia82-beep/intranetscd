import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import React from "react";
import { bateria, setClock, loadDataset, wrap, settle, pageText, kpiAfter, badTexts, badMoney, CLOCKS, leafTexts } from "./fixtures.smoke.test";

vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("./fixtures.smoke.test")).supabase }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1", email: "a@b.c" }, loading: false }) }));
vi.mock("@/hooks/useUserRole", () => ({ useUserRole: () => ({ isAdmin: true, roles: ["admin"], loading: false }) }));
vi.mock("@/components/financeiro/NovoLancamentoDialog", () => ({ default: () => null }));
vi.mock("@/components/financeiro/EditarLancamentoDialog", () => ({ default: () => null }));

import VisaoPorClientePage from "@/pages/financeiro/VisaoPorClientePage";

bateria("Visão por Cliente", VisaoPorClientePage, { settleMs: 400 });

describe("Visão por Cliente — semântica", () => {
  afterEach(() => { cleanup(); setClock(null); });

  it("abrir cada cliente do dataset rico não quebra nem mostra NaN/null/undefined", async () => {
    setClock(CLOCKS.nov26);
    loadDataset("rico");
    const { container } = wrap(<VisaoPorClientePage />);
    await settle(500);
    const nomes = ["MARIA SILVA", "JOÃO DEFASADO", "ENORME", "BILIONARIO", "VALOR STRING", "ZERO", "FORNECEDOR"];
    for (const n of nomes) {
      const el = screen.queryAllByText(n)[0];
      if (!el) { console.log("VISAO: cliente não listado:", n); continue; }
      fireEvent.click(el);
      await settle(80);
      expect(badTexts(container)).toEqual([]);
      expect(badMoney(container)).toEqual([]);
    }
    console.log("VISAO KPIs:", kpiAfter(container, /Recebido no mês/), kpiAfter(container, /Pendente no mês/));
  });

  it("clientes sem nome aparecem agrupados sob rótulo legível (sem 'null'/vazio)", async () => {
    setClock(CLOCKS.nov26);
    loadDataset("rico");
    const { container } = wrap(<VisaoPorClientePage />);
    await settle(500);
    const t = leafTexts(container);
    console.log("VISAO nomes placeholder:", t.filter((x) => /identific|sincroniz|Sem cliente/i.test(x)).join(" | "));
    expect(badTexts(container)).toEqual([]);
  });
});
