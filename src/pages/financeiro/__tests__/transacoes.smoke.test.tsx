import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup } from "@testing-library/react";
import React from "react";
import { bateria, itBugUTC, setClock, loadDataset, wrap, settle, pageText, kpiAfter, CLOCKS, leafTexts } from "./fixtures.smoke.test";

vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("./fixtures.smoke.test")).supabase }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1", email: "a@b.c" }, loading: false }) }));
vi.mock("@/hooks/useUserRole", () => ({ useUserRole: () => ({ isAdmin: true, roles: ["admin"], loading: false }) }));
vi.mock("@/hooks/useFinancialAccess", () => ({ useFinancialAccess: () => ({ canEdit: true, canDelete: true, canExport: true, canView: true, loading: false }) }));

import TransacoesPage from "@/pages/financeiro/TransacoesPage";

bateria("Transações", TransacoesPage, { settleMs: 400 });

describe("Transações — semântica", () => {
  afterEach(() => { cleanup(); setClock(null); });
  it("mostra KPIs e rótulos, rico @ nov26", async () => {
    setClock(CLOCKS.nov26);
    loadDataset("rico");
    const { container } = wrap(<TransacoesPage />);
    await settle(500);
    console.log("TRANSACOES leaves:", leafTexts(container).filter((t) => /^R\$/.test(t) || /^(Recebido|Pendente|Despesa|Saldo|Receita|Vencid|Inadimpl|A receber)/i.test(t)).slice(0, 40).join(" | "));
    expect(pageText(container)).toMatch(/Transações/);
  });

  itBugUTC("na borda 30/11 23:30 (Fortaleza) o período padrão ainda é novembro — TransacoesPage.tsx:116-118 usa new Date() local (mes/ano)", async () => {
    setClock(CLOCKS.borda_nov30_2330);
    loadDataset("rico");
    const { container } = wrap(<TransacoesPage />);
    await settle(500);
    // em novembro a página lista o recebimento de 30/11 (TIMESTAMP); em dezembro (UTC) a lista do mês não o traz
    expect(pageText(container)).toMatch(/TIMESTAMP|TS PAGO/);
  });
});
