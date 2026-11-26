import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import React from "react";
import { Routes, Route } from "react-router-dom";
import { bateria, setClock, loadDataset, wrap, settle, pageText, kpiAfter, badTexts, badMoney, CLOCKS, leafTexts, db } from "./fixtures.smoke.test";

vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("./fixtures.smoke.test")).supabase }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1", email: "a@b.c" }, loading: false }) }));
vi.mock("@/hooks/useUserRole", () => ({ useUserRole: () => ({ isAdmin: true, roles: ["admin"], loading: false }) }));
vi.mock("@/hooks/useFinancialAccess", () => ({ useFinancialAccess: () => ({ canEdit: true, canDelete: true, canExport: true, canView: true, loading: false }) }));

import PrecatoriosRpv from "@/pages/financeiro/PrecatoriosRpv";

const Page = () => (
  <Routes>
    <Route path="/financeiro/precatorios-rpv/:categoria" element={<PrecatoriosRpv />} />
  </Routes>
);

const reg = (o: any) => ({
  id: `r_${o.n}`, categoria: "RPV", origem: "planilha", aba: "PAGAS", linha: o.n, numero_processo: `0001234-56.2024.8.06.000${o.n}`,
  beneficiario: "BENEF", cliente: "CLIENTE", numero_documento: `DOC${o.n}`, orgao_julgador: "TRF5", cpf: "12345678900", tipo_beneficio: "BPC",
  valor_bruto: 1000, honorarios: 300, valor_liquido: 700, data_vencimento: "2026-11-10", data_pagamento: null, data_pagamento_texto: null,
  status: "pendente", situacao: null, observacoes: null, dados_bancarios: null, chave_pix: null, synced_at: "2026-11-26T10:00:00",
  overrides: {}, edited_at: null, edited_by: null, excluido_em: null, client_name_source: "sheet", ...o,
});
export const REGS = [
  reg({ n: 1, cliente: "RECEBIDO UM", status: "recebido", valor_bruto: 10000, honorarios: 3000, valor_liquido: 7000, data_pagamento: "2026-11-20" }),
  reg({ n: 2, cliente: "PENDENTE STRING", valor_bruto: "5000.5", honorarios: null, valor_liquido: null }),
  reg({ n: 3, cliente: "CANCELADO", status: "cancelado", valor_bruto: 999, valor_liquido: 999, honorarios: 0 }),
  reg({ n: 4, cliente: null, beneficiario: null, client_name_source: "unidentified", status: "aguardando_pagamento" }),
  reg({ n: 5, cliente: "ENORME", valor_bruto: 1e12, honorarios: 3e11, valor_liquido: 7e11, status: "pago", data_pagamento: "2026-11-21" }),
  reg({ n: 6, cliente: "ZERO", valor_bruto: 0, honorarios: 0, valor_liquido: 0 }),
  reg({ n: 7, cliente: "SEM VALOR", valor_bruto: null, honorarios: null, valor_liquido: null }),
  reg({ n: 8, cliente: "TIMESTAMP", status: "recebido", data_pagamento: "2026-11-30T14:00:00", data_vencimento: "2026-11-30T14:00:00" }),
  reg({ n: 9, cliente: "TEXTO PGTO", data_pagamento_texto: "em análise", data_vencimento: null }),
  reg({ n: 10, cliente: "ESTRANHO", status: "status_novo_qualquer" }),
];
const extra = {
  precat_sheet_registros: REGS,
  precat_sheet_sync_state: [{ file_name: "base.xlsx", file_modified_time: "2026-11-25T10:00:00", last_sync_at: "2026-11-26T10:00:00", total_registros: 10, por_categoria: { RPV: 10 }, ultimo_erro: null }],
};
const ROTA = "/financeiro/precatorios-rpv/rpv";

bateria("Precatórios & RPV (rpv)", Page, { route: ROTA, settleMs: 450, extra });

describe("Precatórios & RPV — semântica", () => {
  afterEach(() => { cleanup(); setClock(null); });

  it("vazio: mostra estado vazio sem NaN e KPIs em '—'/0", async () => {
    setClock(CLOCKS.nov26);
    loadDataset("vazio", { precat_sheet_registros: [] });
    const { container } = wrap(<Page />, ROTA);
    await settle(400);
    console.log("PRECATORIOS vazio KPIs:", leafTexts(container).filter((t) => /^(R\$|—|\d+$|registros)/.test(t)).slice(0, 12).join(" | "));
    expect(badTexts(container)).toEqual([]);
  });

  const num = (v: string | null) => (v ? Number(v.replace(/[^\d,-]/g, "").replace(",", ".")) : NaN);

  it("'Valor Líquido' e 'Quantidade' incluem registros CANCELADOS, mas Recebido/Pendente os excluem → Líquido ≠ Recebido + Pendente (PrecatoriosSheetPanel.tsx kpis)", async () => {
    setClock(CLOCKS.nov26);
    loadDataset("rico", extra);
    const { container } = wrap(<Page />, ROTA);
    await settle(500);
    const l = num(kpiAfter(container, "Valor Líquido")), r = num(kpiAfter(container, "Recebido")), p = num(kpiAfter(container, "Pendente"));
    console.log("PRECATORIOS Líquido", l, "Recebido", r, "Pendente", p, "diferença", l - r - p);
    expect(Math.round((l - r - p) * 100) / 100).toBe(0);
  });

  it("aba Precatórios e Alvarás também renderizam (rota)", async () => {
    for (const rota of ["precatorios", "alvaras", "inexistente"]) {
      setClock(CLOCKS.nov26);
      loadDataset("rico", extra);
      const { container } = wrap(<Page />, `/financeiro/precatorios-rpv/${rota}`);
      await settle(400);
      expect(badTexts(container)).toEqual([]);
      cleanup();
    }
  });

  it("linha com status desconhecido e sem cliente mostra rótulos legíveis (sem 'null')", async () => {
    setClock(CLOCKS.nov26);
    loadDataset("rico", extra);
    const { container } = wrap(<Page />, ROTA);
    await settle(500);
    const t = pageText(container);
    expect(t).toMatch(/Cliente não identificado/);
    console.log("PRECATORIOS status cru visível:", /status_novo_qualquer/.test(t));
    expect(badTexts(container)).toEqual([]);
  });
});
