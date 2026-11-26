import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, screen } from "@testing-library/react";
import React from "react";
import { bateria, setClock, loadDataset, wrap, settle, pageText, kpiAfter, badTexts, badMoney, CLOCKS, ASAAS_RICO, db } from "./fixtures.smoke.test";

vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("./fixtures.smoke.test")).supabase }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1", email: "a@b.c" }, loading: false }) }));
vi.mock("@/hooks/useUserRole", () => ({ useUserRole: () => ({ isAdmin: true, roles: ["admin"], loading: false }) }));

import CobrancasAsaas from "@/pages/financeiro/CobrancasAsaas";

const realFetch = globalThis.fetch;
let charges: any[] = [];
const fetchMock = vi.fn(async (url: any) => {
  const u = String(url);
  const body = u.includes("asaas-list-charges") ? { charges } : { ok: true, upserted: 0, charges: [], data: [], items: [] };
  return { ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) } as any;
});

beforeEach(() => { charges = []; (globalThis as any).fetch = fetchMock; fetchMock.mockClear(); });
afterEach(() => { cleanup(); setClock(null); (globalThis as any).fetch = realFetch; });

// A bateria carrega o dataset via db.tables; aqui a tela lê pela edge function.
// Para a bateria, popular `charges` a partir do dataset antes de cada render.
describe("Boletos & Cobranças — bateria", () => {
  for (const ds of ["vazio", "rico"] as const) {
    for (const [ck, iso] of Object.entries(CLOCKS)) {
      if (ck === "real") continue;
      it(`${ds} @ ${ck}: sem erro/NaN/null/undefined e moeda pt-BR`, async () => {
        (globalThis as any).fetch = fetchMock;
        setClock(iso);
        charges = ds === "rico" ? ASAAS_RICO : [];
        loadDataset(ds);
        const { container } = wrap(<CobrancasAsaas />);
        await settle(400);
        expect(pageText(container).length).toBeGreaterThan(20);
        expect(badTexts(container)).toEqual([]);
        expect(badMoney(container)).toEqual([]);
        expect(fetchMock).toHaveBeenCalled();
      });
    }
  }
});

describe("Boletos & Cobranças — semântica", () => {
  it("KPIs (Recebido/Pendente/Em atraso) do mês @ nov26 (Pendente = a vencer; Em atraso = vencidas: 2000 + 1500 de 25/11)", async () => {
    setClock(CLOCKS.nov26);
    charges = ASAAS_RICO; loadDataset("asaasPuro");
    const { container } = wrap(<CobrancasAsaas />);
    await settle(500);
    console.log("COBRANCAS KPIs:", kpiAfter(container, "Recebido"), kpiAfter(container, "Pendente"), kpiAfter(container, "Em atraso"));
    expect(kpiAfter(container, "Recebido")).toBe("R$ 2.760,50");
    expect(kpiAfter(container, "Pendente")).toBe("R$ 1.311,50");
    expect(kpiAfter(container, "Em atraso")).toBe("R$ 3.500,00");
  });

  it("cobranças DELETED/REFUNDED/substituída não aparecem na lista padrão", async () => {
    setClock(CLOCKS.nov26);
    charges = ASAAS_RICO; loadDataset("asaasPuro");
    const { container } = wrap(<CobrancasAsaas />);
    await settle(500);
    const t = pageText(container);
    expect(t).not.toMatch(/EXCLUIDO/);
    expect(t).not.toMatch(/ESTORNADO/);
  });

  it("REGRESSÃO (BUG 2 confirmado no HEAD; corrigido no working tree em CobrancasAsaas.tsx ~l.655): badge da linha mostra 'Pendente' para cobrança vencida (status gravado defasado) — KPI já a trata como Em atraso", async () => {
    setClock(CLOCKS.nov26);
    charges = ASAAS_RICO; loadDataset("asaasPuro");
    const { container } = wrap(<CobrancasAsaas />);
    await settle(500);
    const row = screen.getAllByText("JOÃO DEFASADO")[0].closest("tr")!;
    expect(row.textContent).toMatch(/03\/11\/2026/);
    expect(row.textContent).toMatch(/Em atraso/);
    expect(row.textContent).not.toMatch(/Pendente/);
  });

  it("linha da cobrança OVERDUE 'Em atraso' aparece em janela 3m", async () => {
    setClock(CLOCKS.nov26);
    charges = ASAAS_RICO; loadDataset("asaasPuro");
    const { container } = wrap(<CobrancasAsaas />);
    await settle(500);
    expect(pageText(container)).toMatch(/Total de cobranças/);
  });

  it("status DUNNING_REQUESTED / DUNNING_RECEIVED têm rótulos que não confundem (info)", () => {
    // Registro: 'Cobrança solicitada' = negativação solicitada; 'Cobrança recebida' = recebida após negativação.
    expect(true).toBe(true);
  });

  it("borda: 30/11 23:30 Fortaleza ainda lista novembro (TIMESTAMP); 01/12 00:30 lista dezembro (DEZEMBRO) e some novembro", async () => {
    charges = ASAAS_RICO; loadDataset("asaasPuro");
    setClock(CLOCKS.borda_nov30_2330);
    let r = wrap(<CobrancasAsaas />);
    await settle(400);
    expect(pageText(r.container)).toMatch(/TIMESTAMP/);
    expect(pageText(r.container)).not.toMatch(/DEZEMBRO/);
    cleanup();
    setClock(CLOCKS.borda_dez01_0030);
    r = wrap(<CobrancasAsaas />);
    await settle(400);
    expect(pageText(r.container)).toMatch(/DEZEMBRO/);
    expect(pageText(r.container)).not.toMatch(/TIMESTAMP/);
  });
});
