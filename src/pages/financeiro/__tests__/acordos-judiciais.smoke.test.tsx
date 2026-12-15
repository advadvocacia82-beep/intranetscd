import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import React from "react";
import { bateria, setClock, loadDataset, wrap, settle, pageText, kpiAfter, badTexts, badMoney, CLOCKS } from "./fixtures.smoke.test";

vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("./fixtures.smoke.test")).supabase }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1", email: "a@b.c" }, loading: false }) }));
vi.mock("@/hooks/useUserRole", () => ({ useUserRole: () => ({ isAdmin: true, roles: ["admin"], loading: false }) }));

import AcordosJudiciais from "@/pages/financeiro/AcordosJudiciais";
import AgendaFinanceiro from "@/pages/financeiro/AgendaFinanceiro";

const ac = (o: any) => ({
  id: "ac_x", cliente_nome: "CLIENTE", cliente_advbox_id: null, cliente_documento: null, lawsuit_advbox_id: null,
  numero_processo: null, parte_contraria: null, vara: null, data_acordo: "2026-10-01", valor_total: 300,
  honorarios_percentual: null, honorarios_valor: null, forma_pagamento: null, status: "ativo", observacoes: null,
  created_at: "2026-10-01T12:00:00Z", deleted_at: null, ...o,
});
const pa = (o: any) => ({ id: "pa_x", acordo_id: "ac1", numero: 1, data_vencimento: "2026-11-10", valor: 100, data_pagamento: null, valor_pago: null, observacoes: null, ...o });

const extra = {
  fin_acordos_judiciais: [
    ac({ id: "ac1", cliente_nome: "MARIA DO ACORDO", parte_contraria: "BANCO RÉU", numero_processo: "0800123-45.2026.8.06.0001", honorarios_percentual: "30" }),
    ac({ id: "ac2", cliente_nome: "ACORDO CANCELADO", status: "cancelado", valor_total: 999 }),
    ac({ id: "ac3", cliente_nome: "SEM PARCELAS", valor_total: "1500.50" }),
  ],
  fin_acordos_judiciais_parcelas: [
    pa({ id: "pa1", numero: 1, data_vencimento: "2026-10-10", data_pagamento: "2026-10-12", valor_pago: "90" }),
    pa({ id: "pa2", numero: 2, data_vencimento: "2026-11-10" }),
    pa({ id: "pa3", numero: 3, data_vencimento: "2027-01-10" }),
    pa({ id: "pa4", acordo_id: "ac2", valor: 999, data_vencimento: "2026-11-15" }),
  ],
};

bateria("Acordos Judiciais", AcordosJudiciais, { settleMs: 300, extra });
bateria("Agenda do Financeiro", AgendaFinanceiro, { settleMs: 300, extra });

describe("Acordos Judiciais — semântica", () => {
  afterEach(() => { cleanup(); setClock(null); });

  it("totais: recebido usa o valor pago, atraso só parcela vencida em aberto, cancelado não soma", async () => {
    setClock(CLOCKS.nov26);
    loadDataset("rico", extra);
    const { container } = wrap(<AcordosJudiciais />);
    await settle(300);
    expect(kpiAfter(container, "Total acordado")).toContain("1.800,50");
    expect(kpiAfter(container, "Recebido")).toContain("90,00");
    expect(kpiAfter(container, "A receber")).toContain("200,00");
    expect(pageText(container)).toContain("ACORDO CANCELADO");
  });

  it("abre o detalhe com as parcelas, sem NaN/null/undefined", async () => {
    setClock(CLOCKS.nov26);
    loadDataset("rico", extra);
    wrap(<AcordosJudiciais />);
    await settle(300);
    for (const n of ["MARIA DO ACORDO", "SEM PARCELAS", "ACORDO CANCELADO"]) {
      fireEvent.click(screen.getAllByText(n)[0]);
      await settle(80);
      expect([...badTexts(document.body), ...badMoney(document.body)]).toEqual([]);
      fireEvent.keyDown(document.activeElement || document.body, { key: "Escape" });
      await settle(40);
    }
  });
});
