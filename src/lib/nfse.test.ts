import { describe, it, expect } from "vitest";
import { podeEmitirParaCobranca, deveEmitirAutomatico, statusDoEvento } from "../../supabase/functions/_shared/nfse-regras";

const cfg = { emissao_automatica: true, descricao_padrao: "Honorários advocatícios", municipal_service_code: "17.14", municipal_service_id: null };

describe("NFS-e — duplicidade", () => {
  it("bloqueia nova nota quando já existe nota autorizada para a cobrança", () => {
    expect(podeEmitirParaCobranca([{ status: "AUTHORIZED" }])).toBe(false);
  });
  it("bloqueia enquanto a nota anterior ainda está sendo enviada", () => {
    expect(podeEmitirParaCobranca([{ status: "PENDENTE_ENVIO" }])).toBe(false);
  });
  it("permite nova nota quando a anterior foi cancelada ou deu erro", () => {
    expect(podeEmitirParaCobranca([{ status: "CANCELED" }, { status: "ERROR" }, { status: "FALHA_ENVIO" }])).toBe(true);
  });
});

describe("NFS-e — emissão automática", () => {
  it("não emite com a emissão automática desligada", () => {
    expect(deveEmitirAutomatico({ ...cfg, emissao_automatica: false }, "RECEIVED", []).emitir).toBe(false);
  });
  it("emite quando ligada e o pagamento foi recebido", () => {
    expect(deveEmitirAutomatico(cfg, "RECEIVED", []).emitir).toBe(true);
  });
  it("não emite para cobrança apenas pendente", () => {
    expect(deveEmitirAutomatico(cfg, "PENDING", []).emitir).toBe(false);
  });
  it("não emite sem código de serviço", () => {
    expect(deveEmitirAutomatico({ ...cfg, municipal_service_code: null }, "CONFIRMED", []).emitir).toBe(false);
  });
  it("não emite segunda nota para a mesma cobrança", () => {
    expect(deveEmitirAutomatico(cfg, "CONFIRMED", [{ status: "SCHEDULED" }]).emitir).toBe(false);
  });
});

describe("NFS-e — eventos", () => {
  it("INVOICE_AUTHORIZED vira autorizada e INVOICE_ERROR vira erro", () => {
    expect(statusDoEvento("INVOICE_AUTHORIZED")).toBe("AUTHORIZED");
    expect(statusDoEvento("INVOICE_ERROR")).toBe("ERROR");
  });
});

describe("NFS-e — série da DPS no Portal Nacional", () => {
  it("com certificado A1 aceita 00001 a 49999 e recusa 8xxxx", async () => {
    const { serieDpsValida } = await import("../../supabase/functions/_shared/nfse-regras");
    expect(serieDpsValida("1", true)).toBe(true);
    expect(serieDpsValida("49999", true)).toBe(true);
    expect(serieDpsValida("80000", true)).toBe(false);
    expect(serieDpsValida("70000", true)).toBe(false);
  });
  it("sem certificado aceita só 80000 a 89999", async () => {
    const { serieDpsValida } = await import("../../supabase/functions/_shared/nfse-regras");
    expect(serieDpsValida("80000", false)).toBe(true);
    expect(serieDpsValida("1", false)).toBe(false);
    expect(serieDpsValida("abc", false)).toBe(false);
  });
});

describe("NFS-e — nota com erro presa à cobrança", () => {
  it("escolhe a nota com erro mais recente e ignora as canceladas", async () => {
    const { notaComErroDaCobranca } = await import("../../supabase/functions/_shared/nfse-regras");
    const n = notaComErroDaCobranca([
      { id: "a", status: "ERROR", dateCreated: "2026-11-26" },
      { id: "b", status: "CANCELED", dateCreated: "2026-12-01" },
      { id: "c", status: "ERROR", dateCreated: "2026-12-10" },
    ] as any[]);
    expect((n as any)?.id).toBe("c");
    expect(notaComErroDaCobranca([{ status: "CANCELED" }])).toBeNull();
  });
  it("reconhece a recusa do Asaas por nota já ligada à cobrança", async () => {
    const { erroDeNotaJaVinculada } = await import("../../supabase/functions/_shared/nfse-regras");
    expect(erroDeNotaJaVinculada("Já existe uma nota fiscal agendada para essa cobrança.")).toBe(true);
    expect(erroDeNotaJaVinculada("Série inválida")).toBe(false);
  });
});

/* ───────────── Regras da tela (src/lib/nfse.ts) ───────────── */
import {
  agruparPorCobranca, eventosRelevantes, explicarErro, falhaResolvida, impostosComValor, mensagemLegivel, nomeDoCliente, paraImprimir,
  periodoAtalho, podeEmitirSubstituta, precisaDeAtencao, situacaoEnvio, situacaoSubstituta, traduzirEvento,
} from "./nfse";

const n = (id: string, o: any = {}) => ({ id, status: "AUTHORIZED", asaas_payment_id: "pay_1", created_at: `2026-12-${id.padStart(2, "0")}T12:00:00Z`, ...o });

describe("NFS-e — lista agrupada por cobrança", () => {
  const notas = [
    n("05", { status: "AUTHORIZED" }),
    n("04", { status: "ERROR" }),
    n("03", { status: "FALHA_ENVIO" }),
    n("02", { status: "FALHA_ENVIO" }),
    n("01", { status: "CANCELED" }),
    n("09", { asaas_payment_id: "pay_2", status: "FALHA_ENVIO" }),
    n("08", { asaas_payment_id: "pay_2", status: "ERROR" }),
    n("07", { asaas_payment_id: null, status: "AUTHORIZED" }),
    n("06", { asaas_payment_id: null, status: "ERROR" }),
  ];
  const grupos = agruparPorCobranca(notas);
  const g = (id: string) => grupos.find((x) => x.principal.id === id)!;

  it("a principal é a autorizada e as 3 tentativas com falha ficam recolhidas nela", () => {
    expect(g("05").falhas.map((f) => f.id)).toEqual(["04", "03", "02"]);
    expect(grupos.filter((x) => ["02", "03", "04"].includes(x.principal.id))).toHaveLength(0);
  });
  it("nota cancelada da mesma cobrança continua com linha própria (é documento fiscal)", () => {
    expect(g("01").falhas).toEqual([]);
  });
  it("sem nota ativa, a principal é a tentativa mais recente", () => {
    expect(g("09").falhas.map((f) => f.id)).toEqual(["08"]);
  });
  it("notas avulsas aparecem uma a uma, mesmo com erro", () => {
    expect(g("07").falhas).toEqual([]);
    expect(g("06").falhas).toEqual([]);
    expect(grupos).toHaveLength(5);
  });

  it("'Precisam de atenção' não conta tentativa antiga já resolvida por nota autorizada depois", () => {
    expect(falhaResolvida(notas[1], notas)).toBe(true);
    expect(precisaDeAtencao(notas[1], notas)).toBe(false); // erro da pay_1: resolvido pela 05
    expect(precisaDeAtencao(notas[5], notas)).toBe(true); //  falha da pay_2: ninguém autorizou depois
    expect(precisaDeAtencao(notas[8], notas)).toBe(true); //  avulsa com erro
    const principais = grupos.map((x) => x.principal);
    expect(principais.filter((x) => precisaDeAtencao(x, notas)).map((x) => x.id)).toEqual(["09", "06"]);
  });
  it("falha só é resolvida por nota autorizada DEPOIS dela, e cancelamento negado nunca se resolve sozinho", () => {
    const antes = [n("02", { status: "ERROR" }), n("01", { status: "AUTHORIZED" })];
    expect(falhaResolvida(antes[0], antes)).toBe(false);
    expect(precisaDeAtencao(n("03", { status: "CANCELLATION_DENIED" }), [n("04")])).toBe(true);
  });
  it("nota autorizada sem telefone ou com envio que falhou também precisa de atenção", () => {
    expect(precisaDeAtencao(n("01", { envio_status: "sem_telefone" }), [])).toBe(true);
    expect(precisaDeAtencao(n("01", { envio_status: "falhou" }), [])).toBe(true);
    expect(precisaDeAtencao(n("01", { envio_status: "enviada" }), [])).toBe(false);
    expect(precisaDeAtencao(n("01", { status: "CANCELED", envio_status: "falhou" }), [])).toBe(false);
  });
  it("'Para imprimir' = autorizada, com PDF guardado e ainda não impressa", () => {
    expect(paraImprimir(n("01", { pdf_storage_path: "2026/12/a.pdf" }))).toBe(true);
    expect(paraImprimir(n("01", { pdf_storage_path: "2026/12/a.pdf", impressa_em: "2026-12-11T10:00:00Z" }))).toBe(false);
    expect(paraImprimir(n("01"))).toBe(false);
    expect(paraImprimir(n("01", { status: "CANCELED", pdf_storage_path: "x" }))).toBe(false);
  });
});

describe("NFS-e — histórico em português", () => {
  it("traduz os códigos de evento", () => {
    expect(traduzirEvento("ENVIO_SOLICITADO")).toBe("Enviada ao Asaas");
    expect(traduzirEvento("AGENDADA")).toBe("Agendada");
    expect(traduzirEvento("EMISSAO_IMEDIATA_SOLICITADA")).toBe("Enviada à prefeitura");
    expect(traduzirEvento("EMISSAO_IMEDIATA_RECUSADA")).toBe("Prefeitura recusou");
    expect(traduzirEvento("VARREDURA")).toBe("Status conferido");
    expect(traduzirEvento("CONSULTA")).toBe("Status conferido");
    expect(traduzirEvento("CANCELAMENTO_SOLICITADO")).toBe("Cancelamento pedido");
    expect(traduzirEvento("INVOICE_AUTHORIZED")).toBe("Autorizada pela prefeitura");
    expect(traduzirEvento("ENVIO_CLIENTE_OK")).toBe("Enviada ao cliente pelo WhatsApp");
  });
  it("código desconhecido vira texto legível, nunca o código cru", () => {
    expect(traduzirEvento("INVOICE_ALGO_NOVO")).toBe("Algo novo");
    expect(traduzirEvento(null)).toBe("Registro");
  });
  it("mensagem em JSON do Asaas mostra só o description", () => {
    expect(mensagemLegivel('[{"code":"invalid_action","description":"A série informada é inválida."}]')).toBe("A série informada é inválida.");
    expect(mensagemLegivel('{"errors":[{"code":"x","description":"CEP inválido."},{"description":"CPF inválido."}]}')).toBe("CEP inválido. CPF inválido.");
    expect(mensagemLegivel("Texto simples")).toBe("Texto simples");
    expect(mensagemLegivel('{"sem":"descricao"}')).toBeNull();
    expect(mensagemLegivel(null)).toBeNull();
  });
  it("oculta conferências repetidas que não mudaram o status", () => {
    const ev = [
      { id: "1", tipo: "CONSULTA", status_anterior: "SCHEDULED", status_novo: "SCHEDULED", created_at: "" },
      { id: "2", tipo: "VARREDURA", status_anterior: "SCHEDULED", status_novo: "AUTHORIZED", created_at: "" },
      { id: "3", tipo: "CONSULTA", status_anterior: null, status_novo: null, created_at: "" },
      { id: "4", tipo: "AGENDADA", status_anterior: "SCHEDULED", status_novo: "SCHEDULED", created_at: "" },
    ];
    expect(eventosRelevantes(ev).map((e) => e.id)).toEqual(["2", "4"]);
  });
  it("erros em linguagem simples, dizendo o que fazer", () => {
    expect(explicarErro({ status: "CANCELLATION_DENIED", erro: "Prazo expirado" })?.oQueFazer).toContain("Portal Nacional da NFS-e");
    expect(explicarErro({ status: "ERROR", erro: '[{"description":"Série inválida"}]' })?.detalhe).toBe("Série inválida");
    expect(explicarErro({ status: "AUTHORIZED", erro: null })).toBeNull();
  });
});

describe("NFS-e — nome do cliente vazio", () => {
  const nomes = new Map([["cus_1", "Maria Oliveira"]]);
  it("usa o cadastro pelo asaas_customer_id ou pelo customer do payload", () => {
    expect(nomeDoCliente({ id: "a", status: "AUTHORIZED", customer_name: null, asaas_customer_id: "cus_1" }, nomes)).toBe("Maria Oliveira");
    expect(nomeDoCliente({ id: "a", status: "AUTHORIZED", customer_name: "  ", payload: { customer: "cus_1" } }, nomes)).toBe("Maria Oliveira");
    expect(nomeDoCliente({ id: "a", status: "AUTHORIZED", customer_name: "", asaas_customer_id: "cus_1" }, { cus_1: "Maria Oliveira" })).toBe("Maria Oliveira");
  });
  it("o nome gravado na nota tem prioridade; sem cadastro devolve null (a tela mostra 'não identificado')", () => {
    expect(nomeDoCliente({ id: "a", status: "AUTHORIZED", customer_name: "JOÃO", asaas_customer_id: "cus_1" }, nomes)).toBe("JOÃO");
    expect(nomeDoCliente({ id: "a", status: "AUTHORIZED", customer_name: null, asaas_customer_id: "cus_9" }, nomes)).toBeNull();
    expect(nomeDoCliente({ id: "a", status: "AUTHORIZED", customer_name: null }, undefined)).toBeNull();
  });
});

describe("NFS-e — nota substituta", () => {
  it("só libera a emissão quando a nota antiga está CANCELADA", () => {
    expect(podeEmitirSubstituta("CANCELED")).toBe(true);
    for (const s of ["PROCESSING_CANCELLATION", "CANCELLATION_DENIED", "AUTHORIZED", "SCHEDULED", null, undefined]) expect(podeEmitirSubstituta(s)).toBe(false);
  });
  it("distingue aguardando a prefeitura de cancelamento negado", () => {
    expect(situacaoSubstituta("PROCESSING_CANCELLATION")).toBe("aguardando");
    expect(situacaoSubstituta("CANCELLATION_DENIED")).toBe("negada");
    expect(situacaoSubstituta("AUTHORIZED")).toBe("bloqueada");
  });
});

describe("NFS-e — detalhes de exibição", () => {
  it("coluna Envio só existe para nota autorizada", () => {
    expect(situacaoEnvio({ status: "AUTHORIZED", envio_status: "enviada", enviada_em: "2026-12-10T13:00:00Z" })).toMatchObject({ label: "Enviada", quando: "2026-12-10T13:00:00Z" });
    expect(situacaoEnvio({ status: "AUTHORIZED", envio_status: "nao_enviar" }).label).toBe("—");
    expect(situacaoEnvio({ status: "CANCELED", envio_status: "enviada" }).label).toBe("—");
  });
  it("só mostra imposto com alíquota maior que zero", () => {
    expect(impostosComValor({ retainIss: false, iss: 2, pis: 0, cofins: "0.65", csll: 0, ir: 0, inss: 0 })).toEqual([{ nome: "ISS", aliquota: 2 }, { nome: "COFINS", aliquota: 0.65 }]);
    expect(impostosComValor(null)).toEqual([]);
  });
  it("atalhos de período viram o ano", () => {
    expect(periodoAtalho("este_mes", "2026-12-15")).toEqual({ de: "2026-12-01", ate: "2026-12-31" });
    expect(periodoAtalho("mes_passado", "2027-01-03")).toEqual({ de: "2026-12-01", ate: "2026-12-31" });
    expect(periodoAtalho("mes_passado", "2026-03-31")).toEqual({ de: "2026-02-01", ate: "2026-02-28" });
  });
});
