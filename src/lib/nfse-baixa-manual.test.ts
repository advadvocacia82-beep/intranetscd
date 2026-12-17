import { describe, it, expect, vi, beforeEach } from "vitest";
// Nenhuma chamada real: o cliente do Asaas é substituído e o banco é uma tabela em memória.
vi.mock("../../supabase/functions/_shared/asaas-client.ts", () => ({ asaasFetch: vi.fn() }));
import { asaasFetch } from "../../supabase/functions/_shared/asaas-client.ts";
import { emitirNota } from "../../supabase/functions/_shared/asaas-nfse";
import {
  NF_STATUS_EM_ANDAMENTO, baixaDesfeitaAposEmissao, agruparPorCobranca, baixasManuaisLigadas, conferirBaixa, deveEmitirAutomatico, notaAtiva,
  podeDarBaixaComNota, podeEmitirParaCobranca, podeTentarDeNovo, precisaDeAtencao, rotuloOrigem, rotuloStatus, traduzirErroNota, traduzirEvento,
} from "../../supabase/functions/_shared/nfse-regras";
import { MAX_TENTATIVAS_BAIXA, processarFila, processarNota, type Deps, type NotaNaFila } from "../../supabase/functions/_shared/nfse-baixa-manual";

const cfgLigada = { emissao_automatica: true, incluir_baixas_manuais: true, descricao_padrao: "Honorários advocatícios", municipal_service_code: "171401", municipal_service_id: null };
const nota = (extra: Partial<NotaNaFila> = {}): NotaNaFila => ({
  id: "n1", status: "AGENDADA_BAIXA", lancamento_id: "l1", asaas_payment_id: null, asaas_customer_id: null, customer_name: "Maria da Silva",
  valor: 850, descricao_servico: "Honorários advocatícios", observacoes: null, municipal_service_code: "171401", municipal_service_id: null,
  municipal_service_name: null, impostos: { iss: 5, nbsCode: "1.1301.20.00" }, baixa_por: "u1", tentativas: 0, ...extra,
});
const lancPago = { id: "l1", tipo: "receita", status: "recebido", deleted_at: null, valor: 850, data_pagamento: "2026-12-17", cliente_nome: "Maria da Silva", cliente_advbox_id: 77, advbox_customer_id: null };

function cenario(opc: { cfg?: any; lanc?: any; cliente?: any; clienteAsaas?: string | null; asaas?: (path: string, init?: any) => any; emitir?: any } = {}) {
  const linha: Record<string, any> = { status: "AGENDADA_BAIXA", tentativas: 0 };
  const eventos: any[] = [];
  const chamadas: { path: string; method: string; body: any }[] = [];
  const emitir = vi.fn(opc.emitir ?? (async (_i: any, notaId: string) => { linha.status = "SCHEDULED"; return { ok: true, nota_id: notaId, status: "SCHEDULED" }; }));
  const d: Deps = {
    asaas: async (path, init) => {
      chamadas.push({ path, method: init?.method ?? "GET", body: init?.body ? JSON.parse(init.body) : null });
      const r = opc.asaas?.(path, init);
      if (r instanceof Error) throw r;
      return r ?? { ok: false, status: 500, data: null };
    },
    emitir, hoje: () => "2026-12-17",
    repo: {
      config: async () => (opc.cfg === undefined ? cfgLigada : opc.cfg),
      lancamento: async () => (opc.lanc === undefined ? lancPago : opc.lanc),
      clienteDoLancamento: async () => (opc.cliente === undefined ? { nome: "Maria da Silva", documento: "123.456.789-09", email: "maria@exemplo.com", telefone: "(98) 99111-2222" } : opc.cliente),
      clienteAsaasPorDocumento: async () => opc.clienteAsaas ?? null,
      mudarSeNaFila: async (_id, campos) => { if (linha.status !== "AGENDADA_BAIXA") return false; Object.assign(linha, campos); return true; },
      evento: async (e) => { eventos.push(e); },
    },
  };
  return { d, linha, eventos, chamadas, emitir };
}

describe("Baixa manual — regras", () => {
  it("a segunda chave só vale com a emissão automática ligada", () => {
    expect(baixasManuaisLigadas({ emissao_automatica: true, incluir_baixas_manuais: true })).toBe(true);
    expect(baixasManuaisLigadas({ emissao_automatica: false, incluir_baixas_manuais: true })).toBe(false);
    expect(baixasManuaisLigadas({ emissao_automatica: true, incluir_baixas_manuais: false })).toBe(false);
    expect(baixasManuaisLigadas(null)).toBe(false);
  });
  it("só operador ou gestor financeiro dá baixa que gera nota", () => {
    expect(podeDarBaixaComNota("operator")).toBe(true);
    expect(podeDarBaixaComNota("manager")).toBe(true);
    expect(podeDarBaixaComNota("viewer")).toBe(false);
    expect(podeDarBaixaComNota("none")).toBe(false);
  });
  it("a nota sai na hora (sem espera): aparece como Emitindo, com a origem Baixa manual", () => {
    expect(rotuloStatus("AGENDADA_BAIXA")).toBe("Emitindo");
    expect(NF_STATUS_EM_ANDAMENTO).toContain("AGENDADA_BAIXA");
    expect(rotuloOrigem("baixa_manual")).toBe("Baixa manual");
    expect(rotuloOrigem("automatica")).toBe("Asaas");
    expect(rotuloOrigem("manual")).toBe("Asaas");
  });
  it("cancelamento, estorno, reabertura ou exclusão do lançamento não geram nota", () => {
    expect(conferirBaixa({ tipo: "receita", status: "pago" }).ok).toBe(true);
    expect(conferirBaixa({ tipo: "receita", status: "recebido" }).ok).toBe(true);
    expect(conferirBaixa({ tipo: "receita", status: "cancelado" }).ok).toBe(false);
    expect(conferirBaixa({ tipo: "receita", status: "pendente" }).ok).toBe(false);
    expect(conferirBaixa({ tipo: "receita", status: "pago", deleted_at: "2026-12-17T10:00:00Z" }).ok).toBe(false);
    expect(conferirBaixa({ tipo: "despesa", status: "pago" }).ok).toBe(false);
    expect(conferirBaixa(null).ok).toBe(false);
  });
  it("se o Asaas confirmar depois o mesmo pagamento, a nota agendada impede uma segunda nota", () => {
    expect(notaAtiva("AGENDADA_BAIXA")).toBe(true);
    expect(deveEmitirAutomatico(cfgLigada, "RECEIVED_IN_CASH", [{ status: "AGENDADA_BAIXA" }])).toEqual({ emitir: false, motivo: "cobrança já possui nota" });
    expect(deveEmitirAutomatico(cfgLigada, "RECEIVED", [{ status: "AUTHORIZED" }]).emitir).toBe(false);
  });
  it("nota que saiu da fila não bloqueia uma nova baixa do mesmo recebimento", () => {
    expect(podeEmitirParaCobranca([{ status: "REMOVIDA_DA_FILA" }])).toBe(true);
    expect(rotuloStatus("REMOVIDA_DA_FILA")).toBe("Saiu da fila");
  });
  it("falha de nota de baixa manual aparece em Precisam de atenção, com Tentar de novo", () => {
    const [g] = agruparPorCobranca([{ id: "n1", status: "FALHA_ENVIO", asaas_payment_id: null, origem: "baixa_manual" }] as any[]);
    expect(precisaDeAtencao(g)).toBe(true);
    expect(podeTentarDeNovo({ origem: "baixa_manual", status: "FALHA_ENVIO" })).toBe(true);
    expect(podeTentarDeNovo({ origem: "baixa_manual", status: "ERROR" })).toBe(true);
    expect(podeTentarDeNovo({ origem: "baixa_manual", status: "AGENDADA_BAIXA" })).toBe(false);
    expect(podeTentarDeNovo({ origem: "manual", status: "FALHA_ENVIO" })).toBe(false);
  });
  it("erros técnicos viram português e a recusa do Asaas é mantida", () => {
    expect(traduzirErroNota("TypeError: fetch failed")).toBe("O Asaas não respondeu. Tente de novo em alguns minutos.");
    expect(traduzirErroNota('{"errors":[{"code":"invalid_customer","description":"O CPF informado é inválido."}]}')).toBe("O CPF informado é inválido.");
    expect(traduzirErroNota("")).toMatch(/não informou o motivo/);
    expect(traduzirEvento("BAIXA_MANUAL_REGISTRADA")).toBe("Baixa manual registrada");
    expect(traduzirEvento("BAIXA_DESFEITA")).toBe("Saiu da fila de emissão");
  });
});

describe("Baixa manual — emissão na hora (Asaas simulado)", () => {
  it("cobrança em aberto no Asaas: primeiro recebe em dinheiro, depois emite a nota ligada à cobrança, com o valor recebido", async () => {
    const c = cenario({ asaas: (p) => p.endsWith("/receiveInCash") ? { ok: true, status: 200, data: { status: "RECEIVED_IN_CASH" } } : { ok: true, status: 200, data: { id: "pay_1", status: "PENDING", value: 900, customer: "cus_9" } } });
    const r = await processarNota(nota({ asaas_payment_id: "pay_1" }), c.d);
    expect(r.acao).toBe("emitida");
    expect(c.chamadas.map((x) => `${x.method} ${x.path}`)).toEqual(["GET /payments/pay_1", "POST /payments/pay_1/receiveInCash"]);
    expect(c.chamadas[1].body).toEqual({ paymentDate: "2026-12-17", value: 850, notifyCustomer: false });
    expect(c.emitir).toHaveBeenCalledTimes(1);
    expect(c.emitir.mock.calls[0][0]).toMatchObject({ payment: "pay_1", customer: "cus_9", valor: 850, descricao: "Honorários advocatícios", municipal_service_code: "171401", impostos: { iss: 5, nbsCode: "1.1301.20.00" } });
    expect(c.emitir.mock.calls[0].slice(1)).toEqual(["n1", "u1"]);
    expect(c.eventos.map((e) => e.tipo)).toContain("BAIXA_RECEBIDA_NO_ASAAS");
  });
  it("cobrança que já consta recebida no Asaas não é recebida de novo", async () => {
    const c = cenario({ asaas: () => ({ ok: true, status: 200, data: { id: "pay_1", status: "RECEIVED_IN_CASH", value: 850, customer: "cus_9" } }) });
    expect((await processarNota(nota({ asaas_payment_id: "pay_1" }), c.d)).acao).toBe("emitida");
    expect(c.chamadas).toHaveLength(1);
  });
  it("sem cobrança no Asaas: nota avulsa para o cliente já cadastrado com o mesmo CPF", async () => {
    const c = cenario({ clienteAsaas: "cus_local" });
    expect((await processarNota(nota(), c.d)).acao).toBe("emitida");
    expect(c.chamadas).toHaveLength(0);
    expect(c.emitir.mock.calls[0][0]).toMatchObject({ payment: null, customer: "cus_local", valor: 850 });
  });
  it("sem cobrança: procura o cliente no Asaas pelo CPF antes de cadastrar", async () => {
    const c = cenario({ asaas: () => ({ ok: true, status: 200, data: { data: [{ id: "cus_asaas", cpfCnpj: "12345678909" }] } }) });
    expect((await processarNota(nota(), c.d)).acao).toBe("emitida");
    expect(c.chamadas.map((x) => `${x.method} ${x.path}`)).toEqual(["GET /customers?cpfCnpj=12345678909&limit=10"]);
    expect((c.emitir.mock.calls[0][0] as any).customer).toBe("cus_asaas");
  });
  it("sem cobrança e sem cadastro: cria o cliente no Asaas (sem avisos automáticos) e emite", async () => {
    const c = cenario({ asaas: (p, i) => i?.method === "POST" ? { ok: true, status: 200, data: { id: "cus_novo" } } : { ok: true, status: 200, data: { data: [] } } });
    expect((await processarNota(nota(), c.d)).acao).toBe("emitida");
    expect(c.chamadas[1]).toMatchObject({ method: "POST", path: "/customers", body: { name: "Maria da Silva", cpfCnpj: "12345678909", notificationDisabled: true } });
    expect((c.emitir.mock.calls[0][0] as any).customer).toBe("cus_novo");
  });
  it("cliente sem CPF/CNPJ: nada é emitido e o motivo aparece em português", async () => {
    const c = cenario({ cliente: { nome: "Maria", documento: null, email: null, telefone: null } });
    const r = await processarNota(nota(), c.d);
    expect(r.acao).toBe("falhou");
    expect(r.motivo).toMatch(/não tem CPF\/CNPJ/);
    expect(c.linha).toMatchObject({ status: "FALHA_ENVIO" });
    expect(c.emitir).not.toHaveBeenCalled();
    expect(c.chamadas).toHaveLength(0);
  });
  it("baixa desfeita DEPOIS da emissão: só avisa em Precisam de atenção, nunca cancela sozinha", () => {
    const emitida = { id: "n1", status: "AUTHORIZED", asaas_payment_id: "pay_1", baixa_desfeita_em: "2026-12-18T12:00:00Z" };
    expect(baixaDesfeitaAposEmissao(emitida)).toBe(true);
    expect(precisaDeAtencao(agruparPorCobranca([emitida])[0])).toBe(true);
    expect(precisaDeAtencao(agruparPorCobranca([{ ...emitida, baixa_desfeita_em: null }])[0])).toBe(false);
    // Depois que a pessoa cancela a nota, o aviso some.
    expect(baixaDesfeitaAposEmissao({ ...emitida, status: "CANCELED" })).toBe(false);
    expect(baixaDesfeitaAposEmissao({ ...emitida, status: "PROCESSING_CANCELLATION" })).toBe(false);
  });
  it("baixa recém-recebida no Asaas: o lançamento ainda em aberto não derruba a nota; lançamento excluído, sim", async () => {
    const pago = { ok: true, status: 200, data: { id: "pay_1", status: "RECEIVED_IN_CASH", customer: "cus_1" } };
    const aberto = cenario({ lanc: { ...lancPago, status: "pendente" }, asaas: () => pago });
    expect((await processarNota(nota({ asaas_payment_id: "pay_1" }), aberto.d, { confiarNoAsaas: true })).acao).toBe("emitida");
    expect(aberto.emitir).toHaveBeenCalledTimes(1);
    const excluido = cenario({ lanc: { ...lancPago, deleted_at: "2026-12-17T10:00:00Z" }, asaas: () => pago });
    expect((await processarNota(nota({ asaas_payment_id: "pay_1" }), excluido.d, { confiarNoAsaas: true })).acao).toBe("removida");
    expect(excluido.emitir).not.toHaveBeenCalled();
  });
  it("baixa desfeita antes de a nota sair: a nota sai da fila sem falar com o Asaas", async () => {
    const c = cenario({ lanc: { ...lancPago, status: "pendente" } });
    const r = await processarNota(nota({ asaas_payment_id: "pay_1" }), c.d);
    expect(r).toEqual({ acao: "removida", motivo: "A baixa foi desfeita antes do envio da nota." });
    expect(c.linha.status).toBe("REMOVIDA_DA_FILA");
    expect(c.chamadas).toHaveLength(0);
    expect(c.emitir).not.toHaveBeenCalled();
    expect(c.eventos[0]).toMatchObject({ tipo: "BAIXA_DESFEITA", status_novo: "REMOVIDA_DA_FILA" });
  });
  it("opção desligada antes do envio: a nota sai da fila", async () => {
    const c = cenario({ cfg: { emissao_automatica: true, incluir_baixas_manuais: false } });
    expect((await processarNota(nota(), c.d)).acao).toBe("removida");
    expect(c.emitir).not.toHaveBeenCalled();
  });
  it("cobrança estornada ou cancelada no Asaas não gera nota", async () => {
    for (const status of ["REFUNDED", "DELETED"]) {
      const c = cenario({ asaas: () => ({ ok: true, status: 200, data: { id: "pay_1", status, value: 850 } }) });
      expect((await processarNota(nota({ asaas_payment_id: "pay_1" }), c.d)).acao).toBe("removida");
      expect(c.emitir).not.toHaveBeenCalled();
    }
  });
  it("o Asaas recusa o recebimento em dinheiro: vai para atenção com o motivo e não emite", async () => {
    const c = cenario({ asaas: (p) => p.endsWith("/receiveInCash") ? { ok: false, status: 400, data: { errors: [{ description: "A data de pagamento não pode ser futura." }] } } : { ok: true, status: 200, data: { id: "pay_1", status: "OVERDUE", value: 850 } } });
    const r = await processarNota(nota({ asaas_payment_id: "pay_1" }), c.d);
    expect(r.acao).toBe("falhou");
    expect(c.linha.erro).toBe("O Asaas não aceitou marcar a cobrança como recebida em dinheiro: A data de pagamento não pode ser futura.");
    expect(c.emitir).not.toHaveBeenCalled();
  });
  it("Asaas fora do ar: a nota continua na fila e só depois de várias tentativas pede atenção", async () => {
    const c = cenario({ asaas: () => new Error("fetch failed") });
    expect((await processarNota(nota({ asaas_payment_id: "pay_1" }), c.d)).acao).toBe("adiada");
    expect(c.linha).toMatchObject({ status: "AGENDADA_BAIXA", tentativas: 1 });
    const r = await processarNota(nota({ asaas_payment_id: "pay_1", tentativas: MAX_TENTATIVAS_BAIXA - 1 }), c.d);
    expect(r).toEqual({ acao: "falhou", motivo: "O Asaas não respondeu. Tente de novo em alguns minutos." });
    expect(c.linha.status).toBe("FALHA_ENVIO");
    expect(c.emitir).not.toHaveBeenCalled();
  });
  it("o Asaas já tinha nota para a cobrança: a agendada sai da fila em vez de virar segunda nota", async () => {
    const c = cenario({
      asaas: () => ({ ok: true, status: 200, data: { id: "pay_1", status: "RECEIVED", value: 850, customer: "cus_9" } }),
      emitir: async () => ({ ok: false, duplicada: true, nota_id: "outra", erro: "O Asaas já possui nota ativa para esta cobrança; ela foi registrada aqui." }),
    });
    expect((await processarNota(nota({ asaas_payment_id: "pay_1" }), c.d)).acao).toBe("removida");
    expect(c.linha.status).toBe("REMOVIDA_DA_FILA");
  });
  it("nota que já não está agendada é ignorada (nunca reprocessa)", async () => {
    const c = cenario();
    expect((await processarNota(nota({ status: "AUTHORIZED" }), c.d)).acao).toBe("ignorada");
    expect(c.emitir).not.toHaveBeenCalled();
  });
  it("a fila processa cada nota e conta os desfechos", async () => {
    const c = cenario({ clienteAsaas: "cus_local" });
    expect(await processarFila([nota(), nota({ id: "n2", status: "CANCELED" })], c.d)).toEqual({ emitida: 1, removida: 0, falhou: 0, adiada: 0, ignorada: 1 });
  });
});

/* Banco em memória só com o que emitirNota usa. */
function bancoFalso(linhas: any[]) {
  const t: Record<string, any[]> = { fin_notas_fiscais: linhas, fin_notas_fiscais_eventos: [], asaas_customers: [], fin_notas_config: [{ id: 1 }] };
  const sb = {
    from(tabela: string) {
      const filtros: [string, any][] = [];
      let op: "select" | "update" | "insert" = "select"; let dados: any = null;
      const alvo = () => (t[tabela] ??= []).filter((r) => filtros.every(([k, v]) => r[k] === v));
      const fim = (um: boolean) => {
        if (op === "insert") { const novo = { id: `novo${t[tabela].length + 1}`, ...dados }; t[tabela].push(novo); return { data: um ? novo : [novo], error: null }; }
        const achadas = alvo();
        if (op === "update") achadas.forEach((r) => Object.assign(r, dados));
        return { data: um ? achadas[0] ?? null : achadas, error: null };
      };
      const q: any = {
        select: () => q, eq: (k: string, v: any) => { filtros.push([k, v]); return q; },
        update: (d: any) => { op = "update"; dados = d; return q; }, insert: (d: any) => { op = "insert"; dados = d; return q; },
        single: async () => fim(true), maybeSingle: async () => fim(true), then: (res: any) => res(fim(false)),
      };
      return q;
    },
    storage: { from: () => ({ upload: async () => ({ error: null }) }) },
  };
  return { sb, t };
}

describe("Baixa manual — emissão assume a nota agendada (sem criar outra)", () => {
  const entrada = { payment: null, customer: "cus_9", customer_name: "Maria da Silva", valor: 850, data_efetiva: "2026-12-17", descricao: "Honorários advocatícios", municipal_service_code: "171401", impostos: {} };
  beforeEach(() => {
    vi.mocked(asaasFetch).mockReset();
    vi.mocked(asaasFetch).mockImplementation(async (path: string, init?: any) =>
      path === "/invoices" && init?.method === "POST" ? { ok: true, status: 200, data: { id: "inv_1", status: "SCHEDULED", customer: "cus_9" } }
        : { ok: false, status: 500, data: null });
  });
  it("usa a mesma linha, manda uma única nota ao Asaas e uma segunda chamada não emite de novo", async () => {
    const { sb, t } = bancoFalso([{ id: "n1", status: "AGENDADA_BAIXA", origem: "baixa_manual", lancamento_id: "l1" }]);
    const r1 = await emitirNota(sb, entrada, "baixa_manual", "u1", { notaId: "n1" });
    expect(r1).toMatchObject({ ok: true, nota_id: "n1" });
    expect(t.fin_notas_fiscais).toHaveLength(1);
    expect(t.fin_notas_fiscais[0]).toMatchObject({ id: "n1", origem: "baixa_manual", asaas_invoice_id: "inv_1", lancamento_id: "l1" });
    const r2 = await emitirNota(sb, entrada, "baixa_manual", "u1", { notaId: "n1" });
    expect(r2).toMatchObject({ ok: false, ja_processada: true });
    const envios = vi.mocked(asaasFetch).mock.calls.filter(([p, i]) => p === "/invoices" && (i as any)?.method === "POST");
    expect(envios).toHaveLength(1);
    expect(JSON.parse((envios[0][1] as any).body)).toMatchObject({ customer: "cus_9", value: 850, externalReference: "n1", municipalServiceCode: "171401" });
  });
  it("nota ativa de outra origem para a mesma cobrança bloqueia a nota da baixa manual", async () => {
    const { sb } = bancoFalso([{ id: "n1", status: "AGENDADA_BAIXA", asaas_payment_id: "pay_1" }, { id: "n0", status: "AUTHORIZED", asaas_payment_id: "pay_1" }]);
    const r = await emitirNota(sb, { ...entrada, payment: "pay_1" }, "baixa_manual", "u1", { notaId: "n1" });
    expect(r).toMatchObject({ ok: false, duplicada: true });
    expect(vi.mocked(asaasFetch)).not.toHaveBeenCalled();
  });
});
