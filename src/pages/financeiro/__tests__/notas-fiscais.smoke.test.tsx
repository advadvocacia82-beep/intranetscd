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
  id: `nf_${o.n}`, numero: String(1000 + o.n), customer_name: "CLIENTE NF", valor: 1500, status: "AUTHORIZED", asaas_payment_id: `pay_${o.n}`, asaas_invoice_id: `inv_${o.n}`,
  asaas_customer_id: null, data_efetiva: "2026-11-10", created_at: "2026-11-10T13:00:00+00:00", origem: "manual", descricao_servico: "Serviços advocatícios", erro: null, pdf_url: null, xml_url: null,
  envio_status: null, enviada_em: null, impressa_em: null, pdf_storage_path: null, substitui_nota_id: null, motivo_cancelamento: null, cancelada_em: null, impostos: null, payload: null, ...o,
});
const NOTAS = [
  nf({ n: 1, customer_name: "AUTORIZADA UM" }),
  nf({ n: 2, customer_name: "PENDENTE ENVIO", status: "PENDENTE_ENVIO", data_efetiva: null }),
  nf({ n: 3, customer_name: "AGENDADA", status: "SCHEDULED" }),
  nf({ n: 4, customer_name: "NA PREFEITURA", status: "SYNCHRONIZED" }),
  nf({ n: 5, customer_name: "CANCELANDO", status: "PROCESSING_CANCELLATION" }),
  nf({ n: 6, customer_name: "CANCELADA", status: "CANCELED" }),
  nf({ n: 7, customer_name: "CANC NEGADO", status: "CANCELLATION_DENIED", erro: "Prefeitura recusou" }),
  nf({ n: 8, customer_name: "ERRO NF", status: "ERROR", erro: '[{"code":"invalid_action","description":"Município fora do ar"}]' }),
  nf({ n: 9, customer_name: "FALHA ENVIO", status: "FALHA_ENVIO" }),
  nf({ n: 10, customer_name: null, numero: null, valor: null, asaas_payment_id: null, asaas_customer_id: "cus_importada", origem: "asaas", descricao_servico: null }),
  nf({ n: 11, customer_name: "VALOR STRING", valor: "2500.75", origem: "automatica" }),
  nf({ n: 12, customer_name: "VALOR ENORME", valor: 123456789012.34 }),
  nf({ n: 13, customer_name: "ZERO", valor: 0 }),
  nf({ n: 14, customer_name: "STATUS NOVO", status: "NOVO_STATUS_ASAAS" }),
  nf({ n: 15, customer_name: "BORDA UTC", status: "SCHEDULED", data_efetiva: null, created_at: "2026-12-01T02:30:00+00:00" }), // 30/11 23:30 em Fortaleza
  // Mesma cobrança: 1 autorizada + 3 tentativas antigas com falha (já resolvidas)
  nf({ n: 20, customer_name: "COBRANCA AGRUPADA", asaas_payment_id: "pay_grupo", created_at: "2026-11-12T13:00:00+00:00", envio_status: "enviada", enviada_em: "2026-11-12T14:00:00+00:00", pdf_storage_path: "2026/11/a.pdf" }),
  nf({ n: 21, customer_name: "COBRANCA AGRUPADA", asaas_payment_id: "pay_grupo", status: "ERROR", erro: "Série inválida", created_at: "2026-11-11T13:00:00+00:00" }),
  nf({ n: 22, customer_name: "COBRANCA AGRUPADA", asaas_payment_id: "pay_grupo", status: "FALHA_ENVIO", created_at: "2026-11-10T15:00:00+00:00" }),
  nf({ n: 23, customer_name: "COBRANCA AGRUPADA", asaas_payment_id: "pay_grupo", status: "FALHA_ENVIO", created_at: "2026-11-10T14:00:00+00:00" }),
  nf({ n: 24, customer_name: "SEM TELEFONE", envio_status: "sem_telefone" }),
  nf({ n: 25, customer_name: "AGUARDA LIBERACAO", envio_status: "aguardando_liberacao", pdf_storage_path: "2026/11/b.pdf" }),
];
const extra = {
  fin_notas_fiscais: NOTAS,
  fin_notas_fiscais_eventos: [
    { id: "e1", nota_id: "nf_1", tipo: "EMISSAO_IMEDIATA_SOLICITADA", status_anterior: "SCHEDULED", status_novo: "AUTHORIZED", mensagem: null, created_at: "2026-12-01T02:30:00+00:00" },
    { id: "e2", nota_id: "nf_1", tipo: "CONSULTA", status_anterior: "AUTHORIZED", status_novo: "AUTHORIZED", mensagem: null, created_at: "2026-12-01T02:31:00+00:00" },
    { id: "e3", nota_id: "nf_1", tipo: "EMISSAO_IMEDIATA_RECUSADA", status_anterior: null, status_novo: null, mensagem: '[{"code":"x","description":"Aguarde a prefeitura."}]', created_at: "2026-12-01T02:29:00+00:00" },
  ],
  fin_notas_config: [{ id: 1, descricao_padrao: null, observacoes_padrao: null, municipal_service_code: null, municipal_service_name: null }],
  asaas_customers: [{ asaas_id: "cus_importada", name: "NOME DO CADASTRO ASAAS", cpf_cnpj: "123.456.789-01", mobile_phone: "85999991234", phone: null, raw_payload: { address: "Rua A", addressNumber: "10", province: "Centro", cityName: "Fortaleza", state: "CE", postalCode: "60000-000" }, nf_envio_bloqueado: false }],
};
/** Cartão do topo → [rótulo, número, detalhe?] */
const cartao = (rotulo: string) => screen.getAllByRole("button", { pressed: false }).find((b) => (b.textContent || "").startsWith(rotulo)) as HTMLElement;
const textos = (b: HTMLElement) => [...b.querySelectorAll(":scope > span")].map((x) => (x.textContent || "").trim());

bateria("Notas Fiscais", NotasFiscais, { settleMs: 450, extra });

describe("Notas Fiscais — semântica", () => {
  afterEach(() => { cleanup(); setClock(null); db.fnResult = { data: {}, error: null }; });

  it("abre o detalhe de todas as notas do dataset rico e o diálogo Emitir nota sem NaN/null/undefined", async () => {
    setClock(CLOCKS.nov26);
    loadDataset("rico", extra);
    const { container } = wrap(<NotasFiscais />);
    await settle(500);
    console.log("NOTAS KPIs:", leafTexts(container).slice(0, 18).join(" | "));
    const problemas: string[] = [];
    const principais = NOTAS.filter((n) => ![21, 22, 23].includes(n.n));
    for (const n of principais) {
      const alvo = n.customer_name ?? "NOME DO CADASTRO ASAAS";
      const el = screen.queryAllByText(alvo)[0];
      if (!el) { problemas.push("não listada: " + alvo); continue; }
      fireEvent.click(el);
      await settle(60);
      if (!document.querySelector('[role="dialog"]')) problemas.push("detalhe não abriu: " + alvo);
      const b = [...badTexts(document.body), ...badMoney(document.body)];
      if (b.length) problemas.push(`${alvo}: ${b[0]}`);
      fireEvent.keyDown(document.activeElement || document.body, { key: "Escape" });
      await settle(40);
    }
    fireEvent.click(screen.getByRole("button", { name: /Emitir nota/ }));
    await settle(200);
    const b = [...badTexts(document.body), ...badMoney(document.body)];
    if (b.length) problemas.push("Emitir nota: " + b[0]);
    expect(document.body.textContent).toContain("Escolher");
    expect(screen.getByRole("button", { name: "Fechar" })).toBeTruthy(); // o rodapé não tem mais "Cancelar"
    expect(problemas).toEqual([]);
  }, 30_000);

  it("uma linha por cobrança: as tentativas com falha ficam recolhidas e expandem", async () => {
    setClock(CLOCKS.nov26);
    loadDataset("rico", extra);
    wrap(<NotasFiscais />);
    await settle(500);
    expect(screen.getAllByText("COBRANCA AGRUPADA")).toHaveLength(1);
    const recolhida = screen.getByRole("button", { name: /3 tentativas com falha/ });
    expect(recolhida.getAttribute("aria-expanded")).toBe("false");
    expect(document.body.textContent).not.toContain("Série inválida");
    fireEvent.click(recolhida);
    await settle(60);
    expect(recolhida.getAttribute("aria-expanded")).toBe("true");
    expect(document.body.textContent).toContain("Série inválida");
  });

  it("cartões: 'Precisam de atenção' ignora tentativas já resolvidas; 'Autorizadas' soma só as do período", async () => {
    setClock(CLOCKS.nov26);
    loadDataset("rico", extra);
    wrap(<NotasFiscais />);
    await settle(500);
    // CANC NEGADO + ERRO NF + FALHA ENVIO + SEM TELEFONE (as 3 falhas da cobrança agrupada NÃO contam)
    expect(textos(cartao("Precisam de atenção"))[1]).toBe("4");
    expect(textos(cartao("Em andamento"))[1]).toBe("5");
    expect(textos(cartao("Aguardando liberação"))[1]).toBe("1");
    expect(textos(cartao("Para imprimir"))[1]).toBe("2");
    const aut = textos(cartao("Autorizadas no período"));
    expect(aut[1]).toBe("8");
    expect(aut[2]).toMatch(/^R\$\s/);

    fireEvent.click(cartao("Precisam de atenção"));
    await settle(80);
    const linhas = [...document.querySelectorAll("tbody tr")].map((tr) => tr.textContent || "");
    expect(linhas).toHaveLength(4);
    expect(linhas.join(" ")).toContain("SEM TELEFONE");
    expect(linhas.join(" ")).not.toContain("COBRANCA AGRUPADA");
  });

  it("nota importada sem nome mostra o nome do cadastro do cliente e a etiqueta 'Avulsa'", async () => {
    setClock(CLOCKS.nov26);
    loadDataset("rico", extra);
    wrap(<NotasFiscais />);
    await settle(500);
    const linha = screen.getAllByText("NOME DO CADASTRO ASAAS")[0].closest("tr")!;
    expect(linha.textContent).toContain("Avulsa");
    expect(document.body.textContent).not.toContain("Vínculo");
  });

  it("imprimir e baixar só ficam ativos em nota autorizada", async () => {
    setClock(CLOCKS.nov26);
    loadDataset("rico", extra);
    wrap(<NotasFiscais />);
    await settle(500);
    const botao = (cliente: string, rotulo: string) => screen.getAllByText(cliente)[0].closest("tr")!.querySelector(`button[aria-label="${rotulo}"]`) as HTMLButtonElement;
    expect(botao("AUTORIZADA UM", "Imprimir").disabled).toBe(false);
    expect(botao("AUTORIZADA UM", "Baixar PDF").disabled).toBe(false);
    expect(botao("AGENDADA", "Imprimir").disabled).toBe(true);
    expect(botao("CANCELADA", "Baixar PDF").disabled).toBe(true);
  });

  it("detalhe: histórico traduzido, mensagem JSON vira só a descrição e conferência repetida some", async () => {
    setClock(CLOCKS.nov26);
    loadDataset("rico", extra);
    wrap(<NotasFiscais />);
    await settle(500);
    fireEvent.click(screen.getAllByText("AUTORIZADA UM")[0]);
    await settle(150);
    const dlg = document.querySelector('[role="dialog"]')!;
    expect(dlg.textContent).toContain("NFS-e nº 1001");
    expect(dlg.textContent).toContain("Enviada à prefeitura");
    expect(dlg.textContent).toContain("Prefeitura recusou");
    expect(dlg.textContent).toContain("Aguarde a prefeitura.");
    expect(dlg.textContent).not.toContain("invalid_action");
    expect(dlg.textContent).not.toContain("EMISSAO_IMEDIATA");
    expect(dlg.textContent).not.toContain("Status conferido");
    expect(dlg.textContent).not.toContain("pay_1");
    expect(dlg.textContent).not.toContain("Origem");
  });

  it("erro da prefeitura aparece em linguagem simples, dizendo o que fazer", async () => {
    setClock(CLOCKS.nov26);
    loadDataset("rico", extra);
    wrap(<NotasFiscais />);
    await settle(500);
    fireEvent.click(screen.getAllByText("CANC NEGADO")[0]);
    await settle(150);
    const dlg = document.querySelector('[role="dialog"]')!;
    expect(dlg.textContent).toContain("A prefeitura não aceitou o cancelamento.");
    expect(dlg.textContent).toContain("Portal Nacional da NFS-e");
  });

  it("nota substituta: enquanto a antiga está em cancelamento, não deixa avançar para emitir", async () => {
    setClock(CLOCKS.nov26);
    loadDataset("rico", extra);
    wrap(<NotasFiscais />);
    await settle(500);
    fireEvent.click(screen.getAllByText("CANCELANDO")[0]);
    await settle(150);
    fireEvent.click(screen.getByRole("button", { name: /Preparar a nota substituta/ }));
    await settle(200);
    expect(document.body.textContent).toContain("Esta nota substitui a NFS-e nº 1005.");
    expect(document.body.textContent).toContain("Aguardando a prefeitura confirmar o cancelamento");
    // os dados da nota antiga já vêm preenchidos
    expect((document.getElementById("nf-valor") as HTMLInputElement).value).toBe("1500");
    expect((document.getElementById("nf-desc") as HTMLTextAreaElement).value).toBe("Serviços advocatícios");
    expect(screen.queryByRole("button", { name: /^Emitir nota$/ })).toBeNull();
  });

  it("preenche automaticamente os dados fiscais e o CNPJ do Asaas, sem exibir a senha; agente de envio começa desligado", async () => {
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
    expect(document.body.textContent).toContain("Agente de envio automático");
    expect(document.getElementById("ag-ligado")!.getAttribute("aria-checked")).toBe("false");
    expect(document.body.textContent).toContain("Olá, Maria! Recebemos o seu pagamento de R$ 1.500,00.");
    db.fnResult = { data: {}, error: null };
  });

  it("nota sem data_efetiva usa a data de criação em Fortaleza → criada 30/11 23:30 aparece como 30/11/2026", async () => {
    setClock(CLOCKS.nov26);
    loadDataset("rico", extra);
    wrap(<NotasFiscais />);
    await settle(500);
    const row = screen.getAllByText("BORDA UTC")[0].closest("tr")!;
    expect(row.textContent).toMatch(/30\/11\/2026/);
  });

  it("o detalhe mostra a mesma data da lista para nota sem data_efetiva", async () => {
    setClock(CLOCKS.nov26);
    loadDataset("rico", extra);
    wrap(<NotasFiscais />);
    await settle(500);
    const rowTxt = screen.getAllByText("PENDENTE ENVIO")[0].closest("tr")!.textContent || "";
    const dataLista = rowTxt.match(/\d{2}\/\d{2}\/\d{4}/)?.[0];
    fireEvent.click(screen.getAllByText("PENDENTE ENVIO")[0]);
    await settle(80);
    const dlg = document.querySelector('[role="dialog"]')!;
    expect(dlg.textContent).toContain(dataLista!);
  });
});
