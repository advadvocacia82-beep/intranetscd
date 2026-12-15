// Agente de envio da NFS-e ao cliente — tudo com MOCKS do banco, do Asaas e da Z-API.
// Nenhuma nota é emitida, cancelada ou enviada de verdade nestes testes.
import { describe, it, expect, vi } from "vitest";
import {
  aplicarSaudacaoIa, caminhoPdfNota, montarMensagem, normalizarTelefone, nomeArquivoNota, proximoHorarioEnvio, recusaAcaoAgente,
  saudacaoIaValida, valorExtenso, MENSAGEM_PADRAO,
} from "../../supabase/functions/_shared/nfse-envio-regras";
import {
  cancelarEnvioPendente, enviarAoCliente, notaPodeSerEnviada, prepararEnvioCore, registrarResultadoEnvio, type EnvioDeps,
} from "../../supabase/functions/_shared/nfse-envio-core";

/* ───── Banco de mentira (só o que o agente usa) ───── */
function bancoFake(inicial: Record<string, any[]>) {
  const t: Record<string, any[]> = JSON.parse(JSON.stringify(inicial));
  for (const k of ["whatsapp_send_queue", "fin_notas_fiscais_eventos"]) t[k] ??= [];
  const arquivos = new Map<string, Uint8Array>();
  const tabela = (nome: string) => (t[nome] ??= []);
  function consulta(nome: string) {
    const filtros: ((r: any) => boolean)[] = [];
    let op: "select" | "update" | "insert" = "select";
    let dados: any = null;
    const linhas = () => tabela(nome).filter((r) => filtros.every((f) => f(r)));
    const executar = () => {
      if (op === "insert") {
        const novas = (Array.isArray(dados) ? dados : [dados]).map((d: any) => ({ id: `${nome}_${tabela(nome).length + 1}`, ...d }));
        for (const n of novas) {
          // índice único da fila: dedupe_key entre os itens não cancelados
          if (nome === "whatsapp_send_queue" && n.dedupe_key && tabela(nome).some((r) => r.dedupe_key === n.dedupe_key && r.status !== "cancelled"))
            return { data: null, error: { code: "23505", message: "duplicate key" } };
          tabela(nome).push(n);
        }
        return { data: novas, error: null };
      }
      const alvo = linhas();
      if (op === "update") alvo.forEach((r) => Object.assign(r, dados));
      return { data: alvo, error: null };
    };
    const b: any = {
      select: () => b,
      insert: (d: any) => { op = "insert"; dados = d; return b; },
      update: (d: any) => { op = "update"; dados = d; return b; },
      eq: (c: string, v: any) => { filtros.push((r) => r[c] === v); return b; },
      in: (c: string, v: any[]) => { filtros.push((r) => v.includes(r[c])); return b; },
      maybeSingle: async () => { const r = executar(); return { data: r.data?.[0] ?? null, error: r.error }; },
      single: async () => { const r = executar(); return { data: r.data?.[0] ?? null, error: r.error }; },
      then: (ok: any, falha: any) => Promise.resolve(executar()).then(ok, falha),
    };
    return b;
  }
  const sb: any = {
    from: consulta,
    storage: { from: () => ({
      upload: async (caminho: string, bytes: Uint8Array) => { arquivos.set(caminho, bytes); return { error: null }; },
      createSignedUrl: async (caminho: string, segundos: number) => ({ data: { signedUrl: `https://storage.test/${caminho}?exp=${segundos}` }, error: null }),
    }) },
  };
  return { sb, t, arquivos };
}

const PDF = new TextEncoder().encode("%PDF-1.7 nota oficial");
const SEGUNDA_10H = new Date("2026-12-14T13:00:00Z"); // 10:00 em Fortaleza, segunda-feira
const SEXTA_20H = new Date("2026-12-18T23:00:00Z"); //   20:00 em Fortaleza, sexta-feira

function deps(o: Partial<EnvioDeps> = {}): EnvioDeps & { telefoneExiste: ReturnType<typeof vi.fn>; baixarPdf: ReturnType<typeof vi.fn> } {
  return {
    buscarInvoice: vi.fn(async () => ({ pdfUrl: "https://asaas.test/nota.pdf" })),
    baixarPdf: vi.fn(async () => PDF),
    telefoneExiste: vi.fn(async () => true),
    agora: () => SEGUNDA_10H,
    ...o,
  } as any;
}
const nota = (o: any = {}) => ({
  id: "n1", status: "AUTHORIZED", numero: "80", valor: 1500, data_efetiva: "2026-12-10", created_at: "2026-12-10T12:00:00Z",
  customer_name: "MARIA DAS GRAÇAS OLIVEIRA", descricao_servico: "Honorários advocatícios", asaas_customer_id: "cus_1", asaas_invoice_id: "inv_1",
  pdf_url: "https://asaas.test/nota.pdf", pdf_storage_path: null, envio_status: null, envio_telefone: null, substitui_nota_id: null, payload: null, ...o,
});
const cliente = (o: any = {}) => ({ asaas_id: "cus_1", name: "Maria das Graças Oliveira", cpf_cnpj: "12345678901", mobile_phone: "(85) 99999-1234", phone: null, nf_envio_bloqueado: false, ...o });
const config = (o: any = {}) => ({ id: 1, envio_whatsapp_automatico: true, envio_modo: "automatico", envio_mensagem_modelo: MENSAGEM_PADRAO, envio_horario_inicio: "08:00:00", envio_horario_fim: "18:00:00", envio_dias_uteis: true, impressao_automatica: false, envio_ia_personalizar: false, ...o });
const mundo = (o: { nota?: any; cliente?: any; config?: any } = {}) =>
  bancoFake({ fin_notas_fiscais: [nota(o.nota)], asaas_customers: [cliente(o.cliente)], fin_notas_config: [config(o.config)] });

describe("NFS-e — agente de envio ao cliente", () => {
  it("agente DESLIGADO: guarda o PDF mas não envia nada nem consulta a Z-API", async () => {
    const { sb, t, arquivos } = mundo({ config: { envio_whatsapp_automatico: false } });
    const d = deps();
    const r = await prepararEnvioCore(sb, "n1", d);
    expect(r.acao).toBe("nao_enviar");
    expect(t.whatsapp_send_queue).toHaveLength(0);
    expect(d.telefoneExiste).not.toHaveBeenCalled();
    expect(t.fin_notas_fiscais[0].envio_status).toBe("nao_enviar");
    expect(t.fin_notas_fiscais[0].pdf_storage_path).toBe("2026/12/NFSe_80_MARIA_DAS_GRACAS_OLIVEIRA.pdf");
    expect(arquivos.size).toBe(1);
  });

  it("modo automático: enfileira o PDF no WhatsApp do escritório com a mensagem montada a partir do banco", async () => {
    const { sb, t } = mundo();
    expect((await prepararEnvioCore(sb, "n1", deps())).acao).toBe("enfileirar");
    const item = t.whatsapp_send_queue[0];
    expect(item).toMatchObject({
      phone: "5585999991234", message_type: "document", sector: "atendimento", category: "nfse", origin_table: "fin_notas_fiscais",
      origin_id: "n1", dedupe_key: "nfse:n1", file_name: "NFSe_80.pdf", status: "pending", vary_text: false,
    });
    expect(item.media_url).toContain("exp=604800"); // URL assinada por 7 dias
    expect(item.caption).toBe("Olá, Maria! Recebemos o seu pagamento de R$ 1.500,00. Segue a Nota Fiscal de Serviço nº 80. Qualquer dúvida, estamos à disposição. ScD Advocacia & Consultoria Jurídica.");
    expect(new Date(item.scheduled_at).getTime()).toBe(SEGUNDA_10H.getTime());
    expect(t.fin_notas_fiscais[0]).toMatchObject({ envio_status: "na_fila", envio_telefone: "5585999991234" });
    expect(t.fin_notas_fiscais_eventos.map((e: any) => e.tipo)).toContain("ENVIO_CLIENTE_ENFILEIRADO");
  });

  it("o dedupe impede envio duplo: chamar de novo (webhook + varredura) não cria segundo item", async () => {
    const { sb, t } = mundo();
    const d = deps();
    await prepararEnvioCore(sb, "n1", d);
    const segunda = await prepararEnvioCore(sb, "n1", d);
    expect(segunda.acao).toBe("ignorar");
    expect(t.whatsapp_send_queue).toHaveLength(1);
    // mesmo forçando um novo registro com a mesma chave, o índice único da fila recusa
    const { error } = await sb.from("whatsapp_send_queue").insert({ dedupe_key: "nfse:n1", status: "pending" });
    expect(error?.code).toBe("23505");
  });

  it("nota cancelada (ou em cancelamento) não é enviada e sai da fila se ainda não saiu", async () => {
    const cancelada = mundo({ nota: { status: "CANCELED" } });
    expect((await prepararEnvioCore(cancelada.sb, "n1", deps())).acao).toBe("ignorar");
    expect(cancelada.t.whatsapp_send_queue).toHaveLength(0);
    expect((await enviarAoCliente(cancelada.sb, "n1", deps(), { userId: "u1" })).ok).toBe(false);

    const { sb, t } = mundo();
    await prepararEnvioCore(sb, "n1", deps());
    t.fin_notas_fiscais[0].status = "PROCESSING_CANCELLATION";
    expect(await cancelarEnvioPendente(sb, "n1")).toBe(1);
    expect(t.whatsapp_send_queue[0].status).toBe("cancelled");
    expect(t.fin_notas_fiscais[0].envio_status).toBe("nao_enviar");
    expect((await notaPodeSerEnviada(sb, "n1")).ok).toBe(false); // trava do worker no instante do disparo
  });

  it("fora do expediente agenda para o próximo dia útil (sexta 20h → segunda 08h)", async () => {
    const { sb, t } = mundo();
    await prepararEnvioCore(sb, "n1", deps({ agora: () => SEXTA_20H }));
    expect(t.whatsapp_send_queue[0].scheduled_at).toBe("2026-12-21T11:00:00.000Z"); // segunda 08:00 em Fortaleza
    expect(proximoHorarioEnvio(new Date("2026-12-14T10:00:00Z"), config()).toISOString()).toBe("2026-12-14T11:00:00.000Z"); // 07h → 08h do mesmo dia
    expect(proximoHorarioEnvio(new Date("2026-12-19T15:00:00Z"), config()).toISOString()).toBe("2026-12-21T11:00:00.000Z"); // sábado → segunda
    expect(proximoHorarioEnvio(new Date("2026-12-19T15:00:00Z"), config({ envio_dias_uteis: false })).toISOString()).toBe("2026-12-19T15:00:00.000Z");
  });

  it("sem telefone (ou número sem WhatsApp) vira 'sem_telefone' e nada entra na fila", async () => {
    const semNumero = mundo({ cliente: { mobile_phone: null, phone: null } });
    expect((await prepararEnvioCore(semNumero.sb, "n1", deps())).acao).toBe("sem_telefone");
    expect(semNumero.t.fin_notas_fiscais[0].envio_status).toBe("sem_telefone");
    expect(semNumero.t.whatsapp_send_queue).toHaveLength(0);

    const semWhats = mundo();
    await prepararEnvioCore(semWhats.sb, "n1", deps({ telefoneExiste: vi.fn(async () => false) }));
    expect(semWhats.t.fin_notas_fiscais[0].envio_status).toBe("sem_telefone");
    expect(semWhats.t.whatsapp_send_queue).toHaveLength(0);
  });

  it("modo com aprovação: fica aguardando liberação; só entra na fila quando o gestor libera", async () => {
    const { sb, t } = mundo({ config: { envio_modo: "aprovacao" } });
    expect((await prepararEnvioCore(sb, "n1", deps())).acao).toBe("aguardando_liberacao");
    expect(t.whatsapp_send_queue).toHaveLength(0);
    const r = await enviarAoCliente(sb, "n1", deps(), { userId: "gestor", liberacao: true });
    expect(r.ok).toBe(true);
    expect(t.whatsapp_send_queue[0].dedupe_key).toBe("nfse:n1");
    expect(t.fin_notas_fiscais[0]).toMatchObject({ envio_status: "na_fila", liberada_por: "gestor" });
    expect(t.fin_notas_fiscais_eventos.map((e: any) => e.tipo)).toContain("ENVIO_LIBERADO");
  });

  it("número que a Z-API não conseguiu conferir nunca é enviado sozinho, mesmo no modo automático", async () => {
    const { sb, t } = mundo();
    expect((await prepararEnvioCore(sb, "n1", deps({ telefoneExiste: vi.fn(async () => null) }))).acao).toBe("aguardando_liberacao");
    expect(t.whatsapp_send_queue).toHaveLength(0);
  });

  it("cliente marcado para não receber: não envia", async () => {
    const { sb, t } = mundo({ cliente: { nf_envio_bloqueado: true } });
    expect((await prepararEnvioCore(sb, "n1", deps())).acao).toBe("nao_enviar");
    expect(t.whatsapp_send_queue).toHaveLength(0);
  });

  it("falha ao baixar o PDF não derruba nada (webhook e emissão seguem)", async () => {
    const { sb, t } = mundo();
    const r = await prepararEnvioCore(sb, "n1", deps({ baixarPdf: vi.fn(async () => { throw new Error("Asaas fora do ar"); }) }));
    expect(r.acao).toBe("falhou");
    expect(t.whatsapp_send_queue).toHaveLength(0);
    expect(t.fin_notas_fiscais[0].envio_status).toBe("falhou");
  });

  it("nota substituta avisa o cliente de que substitui a anterior", async () => {
    const w = bancoFake({
      fin_notas_fiscais: [nota({ substitui_nota_id: "antiga" }), nota({ id: "antiga", numero: "79", status: "CANCELED" })],
      asaas_customers: [cliente()], fin_notas_config: [config()],
    });
    await prepararEnvioCore(w.sb, "n1", deps());
    expect(w.t.whatsapp_send_queue[0].caption).toContain("Esta nota substitui a NFS-e nº 79, que foi cancelada.");
  });

  it("resultado do worker atualiza a situação do envio", async () => {
    const { sb, t } = mundo();
    await prepararEnvioCore(sb, "n1", deps());
    await registrarResultadoEnvio(sb, "n1", { ok: false, definitivo: false, erro: "tentar de novo", quando: SEGUNDA_10H });
    expect(t.fin_notas_fiscais[0].envio_status).toBe("na_fila"); // tentativa intermediária não muda nada
    await registrarResultadoEnvio(sb, "n1", { ok: true, definitivo: true, quando: SEGUNDA_10H });
    expect(t.fin_notas_fiscais[0]).toMatchObject({ envio_status: "enviada", enviada_em: SEGUNDA_10H.toISOString() });
  });

  it("reenvio manual aceita telefone alternativo e recusa número inválido", async () => {
    const { sb, t } = mundo({ nota: { envio_status: "enviada", pdf_storage_path: "2026/12/x.pdf" } });
    expect((await enviarAoCliente(sb, "n1", deps(), { userId: "op", telefone: "123" })).ok).toBe(false);
    const r = await enviarAoCliente(sb, "n1", deps(), { userId: "op", telefone: "85 98888-7777" });
    expect(r.ok).toBe(true);
    expect(t.whatsapp_send_queue[0].phone).toBe("5585988887777");
    expect(t.whatsapp_send_queue[0].dedupe_key).toMatch(/^nfse:n1:m\d+$/);
  });
});

describe("NFS-e — permissões do agente", () => {
  it("só o gestor liga/altera o agente, libera envios e bloqueia cliente", () => {
    for (const acao of ["salvar_agente", "liberar_envio", "bloquear_envio_cliente"] as const) {
      expect(recusaAcaoAgente(acao, "manager")).toBeNull();
      expect(recusaAcaoAgente(acao, "operator")).toMatch(/gestor financeiro/);
      expect(recusaAcaoAgente(acao, "viewer")).toMatch(/gestor financeiro/);
    }
  });
  it("operador pode enviar/reenviar uma nota e marcar como impressa; quem só lê não", () => {
    expect(recusaAcaoAgente("enviar_cliente", "operator")).toBeNull();
    expect(recusaAcaoAgente("marcar_impressa", "operator")).toBeNull();
    expect(recusaAcaoAgente("enviar_cliente", "viewer")).not.toBeNull();
    expect(recusaAcaoAgente("enviar_cliente", "none")).not.toBeNull();
  });
});

describe("NFS-e — mensagem e arquivos", () => {
  it("valor por extenso", () => {
    expect(valorExtenso(1500)).toBe("mil e quinhentos reais");
    expect(valorExtenso(1)).toBe("um real");
    expect(valorExtenso(0.5)).toBe("cinquenta centavos");
    expect(valorExtenso(2350.75)).toBe("dois mil, trezentos e cinquenta reais e setenta e cinco centavos");
    expect(valorExtenso(1000000)).toBe("um milhão de reais");
    expect(valorExtenso(100)).toBe("cem reais");
    expect(valorExtenso(1001.01)).toBe("mil e um reais e um centavo");
  });
  it("todas as variáveis vêm do registro; variável desconhecida nunca vai crua ao cliente", () => {
    const d = { nome: "JOÃO CARLOS", numero: "12", valor: 200, data: "2026-12-10", descricao: "Consultoria" };
    expect(montarMensagem("{nome}, nota {numero_nota} de {valor} ({valor_extenso}) em {data}: {descricao}. {inventada}", d))
      .toBe("João, nota 12 de R$ 200,00 (duzentos reais) em 10/12/2026: Consultoria.");
    expect(montarMensagem("", d)).toContain("Nota Fiscal de Serviço nº 12");
    expect(montarMensagem("Olá, {nome}!", { ...d, nome: "ACME LTDA", cpf_cnpj: "12.345.678/0001-90" })).toBe("Olá, ACME LTDA!");
  });
  it("a IA só troca a saudação: frase com número, valor ou link é descartada", () => {
    const msg = "Olá, Maria! Segue a nota nº 80 de R$ 1.500,00.";
    expect(aplicarSaudacaoIa(msg, "Bom dia, Maria, tudo bem?")).toBe("Bom dia, Maria, tudo bem? Segue a nota nº 80 de R$ 1.500,00.");
    expect(aplicarSaudacaoIa(msg, "Olá! Sua nota de R$ 9.999,00 chegou")).toBe(msg);
    expect(aplicarSaudacaoIa(msg, null)).toBe(msg);
    expect(saudacaoIaValida("Veja em https://golpe.test")).toBe(false);
    expect(saudacaoIaValida("Nota 81")).toBe(false);
  });
  it("telefone: normaliza com DDI e recusa número incompleto", () => {
    expect(normalizarTelefone("(85) 99999-1234")).toBe("5585999991234");
    expect(normalizarTelefone("5585999991234")).toBe("5585999991234");
    expect(normalizarTelefone("085 3222-1234")).toBe("558532221234");
    expect(normalizarTelefone("99999-1234")).toBeNull();
    expect(normalizarTelefone("")).toBeNull();
  });
  it("nomes de arquivo", () => {
    const n = { numero: "80", customer_name: "José d'Ávila & Cia.", data_efetiva: "2026-12-10" };
    expect(nomeArquivoNota(n)).toBe("NFSe_80_Jose_d_Avila_Cia_2026-12-10.pdf");
    expect(caminhoPdfNota(n)).toBe("2026/12/NFSe_80_Jose_d_Avila_Cia.pdf");
  });
});
