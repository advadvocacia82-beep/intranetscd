import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import React from "react";
import { bateria, setClock, loadDataset, wrap, settle, pageText, kpiAfter, badTexts, badMoney, CLOCKS, leafTexts, db } from "./fixtures.smoke.test";

vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("./fixtures.smoke.test")).supabase }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1", email: "a@b.c" }, loading: false }) }));
vi.mock("@/hooks/useUserRole", () => ({ useUserRole: () => ({ isAdmin: true, roles: ["admin"], loading: false }) }));
vi.mock("@/hooks/useFinancialAccess", () => ({ useFinancialAccess: () => ({ canEdit: true, canDelete: true, canExport: true, canView: true, loading: false }) }));

import NotasFiscais from "@/pages/financeiro/NotasFiscais";

const nf = (o: any) => ({
  id: `nf_${o.n}`, numero: String(1000 + o.n), customer_name: "CLIENTE NF", valor: 1500, status: "AUTHORIZED", asaas_payment_id: "pay_rec", asaas_invoice_id: `inv_${o.n}`,
  data_efetiva: "2026-11-10", created_at: "2026-11-10T13:00:00+00:00", origem: "manual", descricao_servico: "Serviços advocatícios", erro: null, pdf_url: null, xml_url: null, ...o,
});
const NOTAS = [
  nf({ n: 1, customer_name: "AUTORIZADA UM" }),
  nf({ n: 2, customer_name: "PENDENTE ENVIO", status: "PENDENTE_ENVIO", data_efetiva: null }),
  nf({ n: 3, customer_name: "AGENDADA", status: "SCHEDULED" }),
  nf({ n: 4, customer_name: "NA PREFEITURA", status: "SYNCHRONIZED" }),
  nf({ n: 5, customer_name: "CANCELANDO", status: "PROCESSING_CANCELLATION" }),
  nf({ n: 6, customer_name: "CANCELADA", status: "CANCELED" }),
  nf({ n: 7, customer_name: "CANC NEGADO", status: "CANCELLATION_DENIED", erro: "Prefeitura recusou" }),
  nf({ n: 8, customer_name: "ERRO NF", status: "ERROR", erro: "Município fora do ar" }),
  nf({ n: 9, customer_name: "FALHA ENVIO", status: "FALHA_ENVIO" }),
  nf({ n: 10, customer_name: null, numero: null, valor: null, asaas_payment_id: null, origem: null, descricao_servico: null }),
  nf({ n: 11, customer_name: "VALOR STRING", valor: "2500.75", origem: "automatica" }),
  nf({ n: 12, customer_name: "VALOR ENORME", valor: 123456789012.34 }),
  nf({ n: 13, customer_name: "ZERO", valor: 0 }),
  nf({ n: 14, customer_name: "STATUS NOVO", status: "NOVO_STATUS_ASAAS" }),
  nf({ n: 15, customer_name: "BORDA UTC", status: "SCHEDULED", data_efetiva: null, created_at: "2026-12-01T02:30:00+00:00" }), // 30/11 23:30 em Fortaleza
];
const extra = {
  fin_notas_fiscais: NOTAS,
  fin_notas_fiscais_eventos: [{ id: "e1", nota_id: "nf_1", tipo: "status", status_novo: "AUTHORIZED", mensagem: null, created_at: "2026-12-01T02:30:00+00:00" }],
  fin_notas_config: [{ id: 1, descricao_padrao: null, observacoes_padrao: null, municipal_service_code: null, municipal_service_name: null }],
};

bateria("Notas Fiscais", NotasFiscais, { settleMs: 450, extra });

describe("Notas Fiscais — semântica", () => {
  afterEach(() => { cleanup(); setClock(null); db.fnResult = { data: {}, error: null }; });

  it("abre o detalhe de todas as notas do dataset rico e o diálogo Emitir nota sem NaN/null/undefined", async () => {
    setClock(CLOCKS.nov26);
    loadDataset("rico", extra);
    const { container } = wrap(<NotasFiscais />);
    await settle(500);
    console.log("NOTAS KPIs:", leafTexts(container).slice(0, 14).join(" | "));
    const problemas: string[] = [];
    for (const n of NOTAS) {
      const alvo = n.customer_name ?? "Avulsa";
      const el = n.customer_name ? screen.queryAllByText(n.customer_name)[0] : screen.queryAllByText("—")[0];
      if (!el) { problemas.push("não listada: " + alvo); continue; }
      fireEvent.click(el);
      await settle(60);
      const b = [...badTexts(document.body), ...badMoney(document.body)];
      if (b.length) problemas.push(`${alvo}: ${b[0]}`);
      fireEvent.keyDown(document.activeElement || document.body, { key: "Escape" });
      await settle(40);
    }
    fireEvent.click(screen.getByRole("button", { name: /Emitir nota/ }));
    await settle(200);
    const b = [...badTexts(document.body), ...badMoney(document.body)];
    if (b.length) problemas.push("Emitir nota: " + b[0]);
    expect(problemas).toEqual([]);
  });

  it("KPI 'Autorizadas' soma só AUTHORIZED e 'Com erro' conta ERROR/FALHA_ENVIO/CANCELLATION_DENIED", async () => {
    setClock(CLOCKS.nov26);
    loadDataset("rico", extra);
    const { container } = wrap(<NotasFiscais />);
    await settle(500);
    const t = leafTexts(container);
    const i = t.indexOf("Com erro");
    expect(t[i + 1]).toBe("3");
    const j = t.indexOf("Autorizadas");
    console.log("NOTAS Autorizadas:", t[j + 1]);
    expect(t[j + 1]).toMatch(/^\d+ · R\$ /);
  });

  it("preenche automaticamente os dados fiscais e o CNPJ do Asaas, sem exibir a senha", async () => {
    setClock(CLOCKS.nov26);
    loadDataset("rico", extra);
    db.fnResult = { data: {
      info: {
        email: "fiscal@empresa.test", simplesNacional: true, municipalInscription: "00.04.71",
        cnae: "6911-7/01", nbsCode: "1.1301.20.00", specialTaxRegime: "0", serviceListItem: null,
        rpsSerie: "80000", rpsNumber: 1, loteNumber: null, nationalPortalTaxCalculationRegime: "1",
        serviceProvisionCityDefaultType: "MY_ACCOUNT_CITY", username: "58386869000104",
        passwordSent: true, certificateSent: true,
      },
      opcoes: { authenticationType: "USER_AND_PASSWORD", usesSpecialTaxRegimes: true, specialTaxRegimesList: [{ value: "0", label: "Nenhum" }] },
      servicos: [],
    }, error: null };
    wrap(<NotasFiscais />);
    await settle(500);
    const aba = screen.getByRole("tab", { name: /Configuração fiscal/ });
    fireEvent.mouseDown(aba);
    fireEvent.click(aba);
    await settle(500);
    expect((screen.getByDisplayValue("fiscal@empresa.test") as HTMLInputElement).value).toBe("fiscal@empresa.test");
    expect((screen.getByDisplayValue("58386869000104") as HTMLInputElement).value).toBe("58386869000104");
    expect((screen.getByDisplayValue("00.04.71") as HTMLInputElement).value).toBe("00.04.71");
    expect((document.querySelector('input[type="password"]') as HTMLInputElement).value).toBe("");
    expect(document.body.textContent).toContain("Senha já cadastrada no Asaas");
    expect(document.body.textContent).toContain("Certificado A1 já cadastrado no Asaas");
    db.fnResult = { data: {}, error: null };
  });

  it("nota sem data_efetiva usa created_at em UTC (slice(0,10)) → nota criada 30/11 23:30 (Fortaleza) aparece como 01/12/2026", async () => {
    setClock(CLOCKS.nov26);
    loadDataset("rico", extra);
    const { container } = wrap(<NotasFiscais />);
    await settle(500);
    const row = screen.getAllByText("BORDA UTC")[0].closest("tr")!;
    expect(row.textContent).toMatch(/30\/11\/2026/);
  });

  it("detalhe mostra 'Data' = '—' para nota sem data_efetiva, enquanto a lista mostra a data de criação (inconsistência lista × detalhe)", async () => {
    setClock(CLOCKS.nov26);
    loadDataset("rico", extra);
    const { container } = wrap(<NotasFiscais />);
    await settle(500);
    const rowTxt = screen.getAllByText("PENDENTE ENVIO")[0].closest("tr")!.textContent || "";
    const dataLista = rowTxt.match(/\d{2}\/\d{2}\/\d{4}/)?.[0];
    fireEvent.click(screen.getAllByText("PENDENTE ENVIO")[0]);
    await settle(80);
    const dlg = document.querySelector('[role="dialog"]')!;
    expect(dlg.textContent).toContain(dataLista!);
  });
});
