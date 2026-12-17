import { describe, it, expect, vi } from "vitest";
// O cliente do Asaas lê segredos do servidor ao carregar: nos testes ele é substituído (nenhuma chamada real).
vi.mock("../../supabase/functions/_shared/asaas-client.ts", () => ({ asaasFetch: vi.fn(async () => ({ ok: false, status: 500, data: null })) }));
import {
  agruparPorCobranca, precisaDeAtencao, traduzirEvento, mensagemDoEvento, filtrarHistorico, nomeDoCliente, podeEmitirSubstituta,
  agenteEfetivo, decidirEnvio, proximoHorarioDeEnvio, montarMensagem, saudacaoSegura, podeConfigurarAgente, podeLiberarEnvio, podeEnviarAoCliente,
  MENSAGEM_PADRAO_NFSE, valorPorExtenso,
} from "../../supabase/functions/_shared/nfse-regras";
import { prepararEnvio, liberarEnvios, cancelarEnvioPendente, cancelarEnviosAutomaticos, conferirAntesDeEnviar, registrarResultadoDoEnvio } from "../../supabase/functions/_shared/nfse-envio";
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


/* ═════════════ Tela: agrupamento, atenção, histórico e nomes ═════════════ */
describe("NFS-e — lista agrupada por cobrança", () => {
  const n = (id: string, status: string, pay: string | null, created: string, extra: any = {}) => ({ id, status, asaas_payment_id: pay, created_at: created, ...extra });
  it("mostra só a nota autorizada e recolhe as tentativas com falha da mesma cobrança", () => {
    const g = agruparPorCobranca([
      n("a", "FALHA_ENVIO", "pay_1", "2026-12-01"), n("b", "ERROR", "pay_1", "2026-12-02"), n("c", "FALHA_ENVIO", "pay_1", "2026-12-03"),
      n("d", "AUTHORIZED", "pay_1", "2026-12-04"), n("e", "AUTHORIZED", null, "2026-12-05"), n("f", "ERROR", null, "2026-12-06"),
    ]);
    expect(g).toHaveLength(3); // 1 cobrança + 2 avulsas
    const cobranca = g.find((x) => x.chave === "pay_1")!;
    expect(cobranca.principal.id).toBe("d");
    expect(cobranca.falhas.map((x) => x.id).sort()).toEqual(["a", "b", "c"]);
  });
  it("sem nota válida, a principal é a mais recente", () => {
    const g = agruparPorCobranca([n("a", "FALHA_ENVIO", "pay_2", "2026-12-01"), n("b", "ERROR", "pay_2", "2026-12-09")]);
    expect(g[0].principal.id).toBe("b");
    expect(g[0].falhas.map((x) => x.id)).toEqual(["a"]);
  });
  it("'Precisam de atenção' não conta tentativa antiga já resolvida; conta erro sem nota depois, sem telefone e envio que falhou", () => {
    const g = agruparPorCobranca([
      n("a", "FALHA_ENVIO", "pay_1", "2026-12-01"), n("b", "AUTHORIZED", "pay_1", "2026-12-02"), // resolvida
      n("c", "ERROR", "pay_2", "2026-12-03"),                                                    // erro sem nota depois
      n("d", "AUTHORIZED", "pay_3", "2026-12-04", { envio_status: "sem_telefone" }),
      n("e", "AUTHORIZED", "pay_4", "2026-12-05", { envio_status: "falhou" }),
      n("f", "AUTHORIZED", "pay_5", "2026-12-06", { envio_status: "enviada" }),
      n("g", "CANCELLATION_DENIED", null, "2026-12-07"),
    ]);
    expect(g.filter(precisaDeAtencao).map((x) => x.principal.id).sort()).toEqual(["c", "d", "e", "g"]);
  });
  it("preenche o nome vazio com o cadastro de clientes do Asaas (pelo cliente da nota ou do payload)", () => {
    const clientes = { cus_1: "Maria da Silva", cus_2: "João Souza" };
    expect(nomeDoCliente({ customer_name: null, asaas_customer_id: "cus_1" }, clientes)).toBe("Maria da Silva");
    expect(nomeDoCliente({ customer_name: "  ", payload: { customer: "cus_2" } }, clientes)).toBe("João Souza");
    expect(nomeDoCliente({ customer_name: "Nome da Nota", asaas_customer_id: "cus_1" }, clientes)).toBe("Nome da Nota");
    expect(nomeDoCliente({ customer_name: null, asaas_customer_id: "cus_9" }, clientes)).toBeNull();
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
    expect(traduzirEvento("ALGO_NOVO")).toBe("Algo novo");
  });
  it("mensagem em JSON do Asaas mostra só o description", () => {
    expect(mensagemDoEvento('[{"code":"invalid_action","description":"Série inválida."}]')).toBe("Série inválida.");
    expect(mensagemDoEvento('{"errors":[{"code":"x","description":"A"},{"description":"B"}]}')).toBe("A; B");
    expect(mensagemDoEvento("Texto simples")).toBe("Texto simples");
    expect(mensagemDoEvento("")).toBeNull();
  });
  it("oculta as conferências repetidas que não mudaram o status", () => {
    const h = filtrarHistorico([
      { tipo: "CONSULTA", status_anterior: "SCHEDULED", status_novo: "SCHEDULED" },
      { tipo: "CONSULTA", status_anterior: "SCHEDULED", status_novo: "AUTHORIZED" },
      { tipo: "VARREDURA", status_anterior: "AUTHORIZED", status_novo: "AUTHORIZED" },
      { tipo: "AGENDADA", status_anterior: null, status_novo: "SCHEDULED" },
    ]);
    expect(h.map((e) => e.tipo)).toEqual(["CONSULTA", "AGENDADA"]);
  });
});

describe("NFS-e — nota substituta", () => {
  it("só libera a emissão quando a antiga está CANCELED", () => {
    expect(podeEmitirSubstituta("CANCELED")).toEqual({ pode: true, motivo: null });
    expect(podeEmitirSubstituta("PROCESSING_CANCELLATION")).toEqual({ pode: false, motivo: "Aguardando a prefeitura confirmar o cancelamento" });
    expect(podeEmitirSubstituta("CANCELLATION_DENIED").pode).toBe(false);
    expect(podeEmitirSubstituta("AUTHORIZED").pode).toBe(false);
  });
});

/* ═════════════ Agente de envio ═════════════ */
describe("NFS-e — permissões do agente", () => {
  it("só o gestor liga o agente e libera envios; operador pode enviar manualmente", () => {
    expect(podeConfigurarAgente("manager")).toBe(true);
    expect(podeConfigurarAgente("operator")).toBe(false);
    expect(podeConfigurarAgente("viewer")).toBe(false);
    expect(podeLiberarEnvio("manager")).toBe(true);
    expect(podeLiberarEnvio("operator")).toBe(false);
    expect(podeEnviarAoCliente("operator")).toBe(true);
    expect(podeEnviarAoCliente("viewer")).toBe(false);
  });
});

describe("NFS-e — decisão e horário do envio", () => {
  const base = { status: "AUTHORIZED", envioStatusAtual: null, clienteBloqueado: false, agenteLigado: true, modo: "automatico", telefoneValido: true };
  it("agente desligado não envia", () => { expect(decidirEnvio({ ...base, agenteLigado: false }).acao).toBe("nao_enviar"); });
  it("nota cancelada (ou não autorizada) não envia", () => {
    expect(decidirEnvio({ ...base, status: "CANCELED" }).acao).toBe("parar");
    expect(decidirEnvio({ ...base, status: "PROCESSING_CANCELLATION" }).acao).toBe("parar");
  });
  it("nota que já teve envio não envia de novo", () => { expect(decidirEnvio({ ...base, envioStatusAtual: "enviada" }).acao).toBe("parar"); });
  it("sem telefone vira 'sem_telefone'; cliente bloqueado não recebe", () => {
    expect(decidirEnvio({ ...base, telefoneValido: false }).acao).toBe("sem_telefone");
    expect(decidirEnvio({ ...base, clienteBloqueado: true }).acao).toBe("nao_enviar");
  });
  it("modo com aprovação aguarda liberação; automático enfileira", () => {
    expect(decidirEnvio({ ...base, modo: "aprovacao" }).acao).toBe("aguardando_liberacao");
    expect(decidirEnvio(base).acao).toBe("enfileirar");
  });
  const cfg = { inicio: "08:00", fim: "18:00", diasUteis: true };
  it("dentro do expediente envia agora", () => {
    const agora = new Date("2026-12-15T17:00:00Z"); // terça, 14h em Fortaleza
    expect(proximoHorarioDeEnvio(agora, cfg).toISOString()).toBe(agora.toISOString());
  });
  it("fora do expediente agenda para o próximo dia útil às 8h de Fortaleza", () => {
    expect(proximoHorarioDeEnvio(new Date("2026-12-15T23:30:00Z"), cfg).toISOString()).toBe("2026-12-16T11:00:00.000Z"); // terça 20h30 → quarta 8h
    expect(proximoHorarioDeEnvio(new Date("2026-12-18T22:00:00Z"), cfg).toISOString()).toBe("2026-12-21T11:00:00.000Z"); // sexta 19h → segunda 8h
    expect(proximoHorarioDeEnvio(new Date("2026-12-19T15:00:00Z"), cfg).toISOString()).toBe("2026-12-21T11:00:00.000Z"); // sábado → segunda 8h
    expect(proximoHorarioDeEnvio(new Date("2026-12-16T09:00:00Z"), cfg).toISOString()).toBe("2026-12-16T11:00:00.000Z"); // quarta 6h → mesmo dia 8h
    expect(proximoHorarioDeEnvio(new Date("2026-12-19T15:00:00Z"), { ...cfg, diasUteis: false }).toISOString()).toBe("2026-12-19T15:00:00.000Z");
  });
});

describe("NFS-e — mensagem ao cliente", () => {
  const dados = { nome: "Maria", numero: "80", valor: 1500, data: "2026-12-15", descricao: "Honorários" };
  it("preenche as variáveis com os dados do banco", () => {
    const t = montarMensagem(MENSAGEM_PADRAO_NFSE, dados);
    expect(t).toContain("Olá, Maria!");
    expect(t).toContain("R$ 1.500,00");
    expect(t).toContain("nº 80");
    expect(montarMensagem("{valor_extenso} em {data}", dados)).toBe("mil e quinhentos reais em 15/12/2026");
    expect(valorPorExtenso(2345.67)).toBe("dois mil trezentos e quarenta e cinco reais e sessenta e sete centavos");
  });
  it("nota substituta acrescenta o aviso da nota cancelada", () => {
    expect(montarMensagem(MENSAGEM_PADRAO_NFSE, dados, { substituiNumero: "79" })).toContain("Esta nota substitui a NFS-e nº 79, que foi cancelada.");
  });
  it("a IA só troca a saudação; saudação com número, valor ou link é descartada", () => {
    const t = montarMensagem(MENSAGEM_PADRAO_NFSE, dados, { saudacaoIA: "Boa tarde, Maria, tudo bem?" });
    expect(t.startsWith("Boa tarde, Maria, tudo bem? Recebemos o seu pagamento de R$ 1.500,00.")).toBe(true);
    expect(saudacaoSegura("Olá! Sua nota 999 de R$ 5,00")).toBeNull();
    expect(montarMensagem(MENSAGEM_PADRAO_NFSE, dados, { saudacaoIA: "Pague 300 reais em http://x" })).toContain("Olá, Maria!");
  });
});

/* ═════════════ Fluxo no servidor (banco, Asaas e Z-API simulados: nada real é enviado) ═════════════ */
function bancoFalso(inicial: Record<string, any[]>) {
  const t: Record<string, any[]> = JSON.parse(JSON.stringify(inicial));
  const uploads: string[] = [];
  const from = (tabela: string) => {
    const filtros: ((r: any) => boolean)[] = [];
    let modo: "select" | "update" | "insert" = "select"; let valores: any = null;
    const linhas = () => (t[tabela] ??= []).filter((r) => filtros.every((f) => f(r)));
    const executar = () => {
      if (modo === "insert") {
        const novas = (Array.isArray(valores) ? valores : [valores]).map((v: any) => ({ id: `${tabela}_${(t[tabela] ??= []).length + 1}`, status: "pending", ...v }));
        if (tabela === "whatsapp_send_queue" && novas.some((n: any) => t[tabela].some((r) => r.dedupe_key === n.dedupe_key && r.status !== "cancelled")))
          return { data: null, error: { code: "23505", message: "duplicate key" } };
        t[tabela].push(...novas); return { data: novas, error: null };
      }
      if (modo === "update") { const l = linhas(); l.forEach((r) => Object.assign(r, valores)); return { data: l, error: null }; }
      return { data: linhas(), error: null };
    };
    const q: any = {
      select: () => q, order: () => q, limit: () => q,
      eq: (c: string, v: any) => { filtros.push((r) => r[c] === v); return q; },
      neq: (c: string, v: any) => { filtros.push((r) => r[c] !== v); return q; },
      in: (c: string, v: any[]) => { filtros.push((r) => v.includes(r[c])); return q; },
      update: (v: any) => { modo = "update"; valores = v; return q; },
      insert: (v: any) => { modo = "insert"; valores = v; return q; },
      maybeSingle: async () => { const r = executar(); return { data: (r.data ?? [])[0] ?? null, error: r.error }; },
      then: (ok: any, erro: any) => Promise.resolve(executar()).then(ok, erro),
    };
    return q;
  };
  const storage = { from: () => ({
    upload: async (caminho: string) => { uploads.push(caminho); return { error: null }; },
    createSignedUrl: async (caminho: string) => ({ data: { signedUrl: `https://assinada.test/${caminho}` }, error: null }),
    download: async () => ({ data: null }),
  }) };
  return { sb: { from, storage } as any, t, uploads };
}
const PDF = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]);
const deps = (o: any = {}) => ({
  baixarPdf: vi.fn(async () => ({ bytes: PDF })), validarTelefone: vi.fn(async () => true as boolean | null),
  saudacaoIA: vi.fn(async () => null), agora: () => new Date("2026-12-15T17:00:00Z"),
  telefonesDoAdvbox: vi.fn(async () => [] as string[]), gravarCelularNoAsaas: vi.fn(async () => true), ...o,
});
const cenario = (cfg: any = {}, nota: any = {}, cliente: any = {}) => bancoFalso({
  fin_notas_fiscais: [{ id: "n1", status: "AUTHORIZED", numero: "80", valor: 1500, data_efetiva: "2026-12-15", descricao_servico: "Honorários",
    customer_name: "MARIA DA SILVA", asaas_customer_id: "cus_1", asaas_invoice_id: "inv_1", pdf_url: "https://asaas.test/nota.pdf",
    pdf_storage_path: null, envio_status: null, substitui_nota_id: null, impressa_em: null, ...nota }],
  fin_notas_config: [{ id: 1, envio_whatsapp_automatico: true, envio_modo: "automatico", envio_mensagem_modelo: MENSAGEM_PADRAO_NFSE,
    envio_horario_inicio: "08:00:00", envio_horario_fim: "18:00:00", envio_dias_uteis: true, impressao_automatica: false, envio_ia_personalizar: false, ...cfg }],
  asaas_customers: [{ asaas_id: "cus_1", name: "Maria da Silva", cpf_cnpj: "123.456.789-09", phone: null, mobile_phone: "98991112222", nf_envio_bloqueado: false, ...cliente }],
  whatsapp_send_queue: [], fin_notas_fiscais_eventos: [],
});

describe("NFS-e — prepararEnvio (servidor simulado)", () => {
  it("agente desligado: guarda o PDF no Storage privado e NÃO coloca nada na fila", async () => {
    const { sb, t, uploads } = cenario({ envio_whatsapp_automatico: false });
    const d = deps();
    const r = await prepararEnvio(sb, "n1", d);
    expect(r.acao).toBe("nao_enviar");
    expect(uploads).toHaveLength(1);
    expect(uploads[0]).toMatch(/^2026\/12\/NFSe_80_MARIA_DA_SILVA_/);
    expect(t.fin_notas_fiscais[0].envio_status).toBe("nao_enviar");
    expect(t.whatsapp_send_queue).toHaveLength(0);
    expect(d.validarTelefone).not.toHaveBeenCalled();
  });
  it("modo automático: enfileira o PDF no WhatsApp do escritório com a chave única da nota", async () => {
    const { sb, t } = cenario();
    await prepararEnvio(sb, "n1", deps());
    expect(t.whatsapp_send_queue).toHaveLength(1);
    const item = t.whatsapp_send_queue[0];
    expect(item).toMatchObject({ message_type: "document", sector: "atendimento", category: "nfse", origin_table: "fin_notas_fiscais", origin_id: "n1", dedupe_key: "nfse:n1", file_name: "NFSe_80.pdf", phone: "5598991112222" });
    expect(item.caption).toContain("Olá, Maria!");
    expect(item.caption).toContain("R$ 1.500,00");
    expect(t.fin_notas_fiscais[0].envio_status).toBe("na_fila");
  });
  it("dedupe: chamar de novo (ou o aviso repetido do Asaas) não envia duas vezes", async () => {
    const { sb, t } = cenario();
    await prepararEnvio(sb, "n1", deps());
    await prepararEnvio(sb, "n1", deps());
    t.fin_notas_fiscais[0].envio_status = null; // mesmo que a marca da nota se perca, a chave única da fila segura
    await prepararEnvio(sb, "n1", deps());
    expect(t.whatsapp_send_queue).toHaveLength(1);
  });
  it("nota cancelada não envia, e a que estava na fila é retirada", async () => {
    const cancelada = cenario({}, { status: "CANCELED" });
    expect((await prepararEnvio(cancelada.sb, "n1", deps())).acao).toBe("parar");
    expect(cancelada.t.whatsapp_send_queue).toHaveLength(0);

    const { sb, t } = cenario();
    await prepararEnvio(sb, "n1", deps());
    t.fin_notas_fiscais[0].status = "PROCESSING_CANCELLATION";
    await cancelarEnvioPendente(sb, "n1");
    expect(t.whatsapp_send_queue[0].status).toBe("cancelled");
    expect(t.fin_notas_fiscais[0].envio_status).toBe("nao_enviar");
    // e, se algo ainda estivesse na fila, a conferência do instante do envio barra
    expect((await conferirAntesDeEnviar(sb, { origin_id: "n1" })).ok).toBe(false);
  });
  it("fora do expediente agenda para o próximo dia útil", async () => {
    const { sb, t } = cenario();
    await prepararEnvio(sb, "n1", deps({ agora: () => new Date("2026-12-18T22:00:00Z") })); // sexta 19h
    expect(t.whatsapp_send_queue[0].scheduled_at).toBe("2026-12-21T11:00:00.000Z");
  });
  it("sem telefone válido vira 'sem_telefone' e nada entra na fila", async () => {
    const semNumero = cenario({}, {}, { mobile_phone: null, phone: null });
    expect((await prepararEnvio(semNumero.sb, "n1", deps())).acao).toBe("sem_telefone");
    const semWhats = cenario();
    await prepararEnvio(semWhats.sb, "n1", deps({ validarTelefone: vi.fn(async () => false) }));
    expect(semWhats.t.fin_notas_fiscais[0].envio_status).toBe("sem_telefone");
    expect(semWhats.t.whatsapp_send_queue).toHaveLength(0);
  });
  it("emissão automática ligada: envia sozinho, sem aprovação, mesmo com o agente desligado ou no modo com aprovação", async () => {
    expect(agenteEfetivo({ emissao_automatica: true, envio_whatsapp_automatico: false, envio_modo: "aprovacao" })).toEqual({ ligado: true, modo: "automatico" });
    expect(agenteEfetivo({ emissao_automatica: false, envio_whatsapp_automatico: false, envio_modo: "automatico" }).ligado).toBe(false);
    expect(agenteEfetivo({ emissao_automatica: false, envio_whatsapp_automatico: true, envio_modo: "aprovacao" })).toEqual({ ligado: true, modo: "aprovacao" });
    const { sb, t } = cenario({ emissao_automatica: true, envio_whatsapp_automatico: false, envio_modo: "aprovacao" });
    expect((await prepararEnvio(sb, "n1", deps())).acao).toBe("enfileirar");
    expect(t.whatsapp_send_queue).toHaveLength(1);
    expect(t.whatsapp_send_queue[0]).toMatchObject({ dedupe_key: "nfse:n1", sector: "atendimento", phone: "5598991112222" });
    expect(t.whatsapp_send_queue[0].caption).toContain("Maria"); expect(t.whatsapp_send_queue[0].caption).toContain("nº 80"); expect(t.whatsapp_send_queue[0].caption).toContain("R$ 1.500,00");
    expect(t.fin_notas_fiscais[0].envio_status).toBe("na_fila");
  });
  it("sem celular no Asaas: busca no ADVBox pelo CPF/CNPJ, grava no Asaas e envia", async () => {
    const { sb, t } = cenario({ emissao_automatica: true }, {}, { mobile_phone: null, phone: null });
    const d = deps({ telefonesDoAdvbox: vi.fn(async () => ["(98) 98877-6655"]) });
    expect((await prepararEnvio(sb, "n1", d)).acao).toBe("enfileirar");
    expect(d.telefonesDoAdvbox).toHaveBeenCalledWith("12345678909");
    expect(d.gravarCelularNoAsaas).toHaveBeenCalledWith("cus_1", "5598988776655");
    expect(t.whatsapp_send_queue[0].phone).toBe("5598988776655");
    expect(t.fin_notas_fiscais_eventos.some((e: any) => e.tipo === "TELEFONE_DO_ADVBOX")).toBe(true);
  });
  it("celular do Asaas válido: o ADVBox nem é consultado", async () => {
    const { sb } = cenario({ emissao_automatica: true });
    const d = deps(); await prepararEnvio(sb, "n1", d);
    expect(d.telefonesDoAdvbox).not.toHaveBeenCalled(); expect(d.gravarCelularNoAsaas).not.toHaveBeenCalled();
  });
  it("sem telefone no Asaas nem no ADVBox: nada é enviado e a nota vai para Precisam de atenção", async () => {
    const { sb, t } = cenario({ emissao_automatica: true }, {}, { mobile_phone: null, phone: null });
    expect((await prepararEnvio(sb, "n1", deps())).acao).toBe("sem_telefone");
    expect(t.whatsapp_send_queue).toHaveLength(0);
    expect(precisaDeAtencao(agruparPorCobranca(t.fin_notas_fiscais as any)[0])).toBe(true);
  });
  it("envio que falha na fila do WhatsApp também vai para Precisam de atenção", async () => {
    const { sb, t } = cenario({ emissao_automatica: true });
    await prepararEnvio(sb, "n1", deps());
    await registrarResultadoDoEnvio(sb, { origin_id: "n1" }, { ok: false, erro: "Número sem WhatsApp", definitivo: true });
    expect(t.fin_notas_fiscais[0].envio_status).toBe("falhou");
    expect(precisaDeAtencao(agruparPorCobranca(t.fin_notas_fiscais as any)[0])).toBe(true);
  });
  it("cliente marcado para não receber fica fora, mesmo com o agente ligado", async () => {
    const { sb, t } = cenario({}, {}, { nf_envio_bloqueado: true });
    await prepararEnvio(sb, "n1", deps());
    expect(t.fin_notas_fiscais[0].envio_status).toBe("nao_enviar");
    expect(t.whatsapp_send_queue).toHaveLength(0);
  });
  it("modo com aprovação: aguarda; a liberação enfileira e registra quem liberou; o resultado da fila volta para a nota", async () => {
    const { sb, t } = cenario({ envio_modo: "aprovacao" });
    await prepararEnvio(sb, "n1", deps());
    expect(t.fin_notas_fiscais[0].envio_status).toBe("aguardando_liberacao");
    expect(t.whatsapp_send_queue).toHaveLength(0);
    const r = await liberarEnvios(sb, ["n1"], "gestor-1", deps());
    expect(r.liberadas).toEqual(["n1"]);
    expect(t.whatsapp_send_queue).toHaveLength(1);
    expect(t.fin_notas_fiscais[0].liberada_por).toBe("gestor-1");
    expect(t.fin_notas_fiscais_eventos.map((e) => e.tipo)).toEqual(expect.arrayContaining(["ENVIO_CLIENTE_ENFILEIRADO", "ENVIO_LIBERADO"]));
    await registrarResultadoDoEnvio(sb, { origin_id: "n1" }, { ok: true });
    expect(t.fin_notas_fiscais[0].envio_status).toBe("enviada");
    expect(t.fin_notas_fiscais_eventos.map((e) => e.tipo)).toContain("ENVIO_CLIENTE_OK");
  });
  it("envio automático já agendado não sai se o gestor desligar o agente ou bloquear o cliente; o liberado por uma pessoa continua", async () => {
    const { sb, t } = cenario();
    await prepararEnvio(sb, "n1", deps({ agora: () => new Date("2026-12-18T22:00:00Z") })); // agendado para segunda
    t.fin_notas_config[0].envio_whatsapp_automatico = false;
    expect((await conferirAntesDeEnviar(sb, t.whatsapp_send_queue[0])).ok).toBe(false);
    expect(t.fin_notas_fiscais[0].envio_status).toBe("nao_enviar");

    const b = cenario();
    await prepararEnvio(b.sb, "n1", deps());
    b.t.asaas_customers[0].nf_envio_bloqueado = true;
    expect((await cancelarEnviosAutomaticos(b.sb, { customer: "cus_1", motivo: "Cliente bloqueado" })).removidos).toBe(1);
    expect(b.t.whatsapp_send_queue[0].status).toBe("cancelled");

    const m = cenario({ envio_modo: "aprovacao" });
    await prepararEnvio(m.sb, "n1", deps());
    await liberarEnvios(m.sb, ["n1"], "gestor-1", deps());
    m.t.fin_notas_config[0].envio_whatsapp_automatico = false;
    expect((await cancelarEnviosAutomaticos(m.sb, { motivo: "Agente desligado" })).removidos).toBe(0);
    expect((await conferirAntesDeEnviar(m.sb, m.t.whatsapp_send_queue[0])).ok).toBe(true);
  });
  it("nota substituta avisa qual nota foi cancelada", async () => {
    const { sb, t } = cenario({}, { substitui_nota_id: "n0" });
    t.fin_notas_fiscais.push({ id: "n0", status: "CANCELED", numero: "79" });
    await prepararEnvio(sb, "n1", deps());
    expect(t.whatsapp_send_queue[0].caption).toContain("Esta nota substitui a NFS-e nº 79, que foi cancelada.");
  });
});

describe("NFS-e — ajustes na mensagem, no telefone e na atenção", () => {
  it("variável que não existe nunca vai crua ao cliente e é apontada antes de salvar", async () => {
    const { montarMensagem, variaveisDesconhecidas } = await import("../../supabase/functions/_shared/nfse-regras");
    const d = { nome: "Maria", numero: "80", valor: 1500, data: "2026-12-15", descricao: "Honorários" };
    expect(montarMensagem("Olá, {nome}! Nota {numero_nota} {desconto}. Veja {link} aqui.", d as any)).toBe("Olá, Maria! Nota 80. Veja aqui.");
    expect(variaveisDesconhecidas("Olá, {nome}! {desconto} {link} {desconto} {valor}")).toEqual(["{desconto}", "{link}"]);
    expect(variaveisDesconhecidas("Olá, {nome}! Nota {numero_nota} de {valor} ({valor_extenso}) em {data}: {descricao}")).toEqual([]);
    expect(variaveisDesconhecidas(null)).toEqual([]);
  });
  it("telefone: tira o zero de discagem, exige DDD válido e 8 ou 9 dígitos", async () => {
    const { normalizarTelefone } = await import("../../supabase/functions/_shared/nfse-regras");
    expect(normalizarTelefone("085 3222-1234")).toBe("558532221234");
    expect(normalizarTelefone("(85) 99999-1234")).toBe("5585999991234");
    expect(normalizarTelefone("5585999991234")).toBe("5585999991234");
    expect(normalizarTelefone("+55 (85) 3222-1234")).toBe("558532221234");
    expect(normalizarTelefone("(55) 99999-1234")).toBe("5555999991234"); // DDD 55 (RS) não é confundido com o DDI
    expect(normalizarTelefone("99999-1234")).toBeNull();
    expect(normalizarTelefone("(10) 99999-1234")).toBeNull(); // não existe DDD 10
    expect(normalizarTelefone("")).toBeNull();
  });
  it("nota cancelada com envio que falhou não entra em 'Precisam de atenção'", async () => {
    const { precisaDeAtencao } = await import("../../supabase/functions/_shared/nfse-regras");
    const g = (principal: any) => ({ chave: "x", principal: { id: "a", ...principal }, falhas: [], anteriores: [] }) as any;
    expect(precisaDeAtencao(g({ status: "CANCELED", envio_status: "falhou" }))).toBe(false);
    expect(precisaDeAtencao(g({ status: "PROCESSING_CANCELLATION", envio_status: "sem_telefone" }))).toBe(false);
    expect(precisaDeAtencao(g({ status: "AUTHORIZED", envio_status: "falhou" }))).toBe(true);
    expect(precisaDeAtencao(g({ status: "AUTHORIZED", envio_status: "sem_telefone" }))).toBe(true);
    expect(precisaDeAtencao(g({ status: "ERROR", envio_status: null }))).toBe(true);
  });
});
