// Agente de envio da NFS-e ao cliente — núcleo com dependências injetadas (Asaas, Z-API, IA),
// para rodar igual no servidor e nos testes (que usam mocks: nenhum envio real em teste).
//
// Fluxo, quando a nota passa para AUTHORIZED:
//   1) guarda o PDF oficial no bucket PRIVADO "notas-fiscais" (sempre, mesmo com o agente desligado);
//   2) decide o envio: desligado → nao_enviar; sem número → sem_telefone;
//      modo aprovação → aguardando_liberacao; modo automático → fila do WhatsApp.
// A fila (whatsapp_send_queue) usa dedupe_key "nfse:<nota_id>": a mesma nota nunca é enviada duas vezes sozinha.
import {
  aplicarSaudacaoIa, caminhoPdfNota, configEnvio, decidirEnvio, montarMensagem, normalizarTelefone,
  proximoHorarioEnvio, slugArquivo, telefoneDoCliente, type ConfigEnvio,
} from "./nfse-envio-regras.ts";

export const BUCKET_NOTAS = "notas-fiscais";
const SETE_DIAS_S = 7 * 24 * 3600;

export interface EnvioDeps {
  /** GET /invoices/{id} no Asaas (para descobrir o pdfUrl quando ele ainda não chegou). */
  buscarInvoice(asaasInvoiceId: string): Promise<any | null>;
  /** Baixa o PDF; devolve null se não vier um PDF de verdade. */
  baixarPdf(url: string): Promise<Uint8Array | null>;
  /** true = tem WhatsApp; false = não tem; null = não foi possível conferir. */
  telefoneExiste(telefone: string): Promise<boolean | null>;
  /** Saudação escrita por IA (opcional). Qualquer falha → null e segue o modelo fixo. */
  saudacaoIa?(nome: string): Promise<string | null>;
  /** Impressão direta (conector opcional, desligado por padrão). */
  imprimirDireto?(pdf: Uint8Array, titulo: string): Promise<{ ok: boolean; erro?: string } | null>;
  agora(): Date;
}

const COLUNAS_NOTA =
  "id, status, numero, valor, data_efetiva, created_at, customer_name, descricao_servico, asaas_customer_id, asaas_invoice_id, " +
  "pdf_url, pdf_storage_path, envio_status, envio_telefone, substitui_nota_id, payload";

async function evento(sb: any, notaId: string, tipo: string, mensagem: string | null, detalhes: unknown = null, userId: string | null = null) {
  const { error } = await sb.from("fin_notas_fiscais_eventos").insert({ nota_id: notaId, tipo, mensagem, detalhes, user_id: userId });
  if (error) console.error("[nfse-envio] evento:", error.message);
}

async function carregarConfig(sb: any): Promise<ConfigEnvio> {
  const { data } = await sb.from("fin_notas_config").select("*").eq("id", 1).maybeSingle();
  return configEnvio(data);
}

async function carregarCliente(sb: any, asaasCustomerId: string | null) {
  if (!asaasCustomerId) return null;
  const { data } = await sb.from("asaas_customers").select("asaas_id, name, cpf_cnpj, mobile_phone, phone, nf_envio_bloqueado")
    .eq("asaas_id", asaasCustomerId).maybeSingle();
  return data ?? null;
}

/** Guarda o PDF oficial (DANFSe) no Storage. Devolve o caminho, ou null se o PDF ainda não existe. */
export async function guardarPdf(sb: any, nota: any, deps: EnvioDeps): Promise<{ caminho: string | null; bytes: Uint8Array | null }> {
  if (nota.pdf_storage_path) return { caminho: nota.pdf_storage_path, bytes: null };
  let url: string | null = nota.pdf_url ?? null;
  if (!url && nota.asaas_invoice_id) {
    const inv = await deps.buscarInvoice(nota.asaas_invoice_id);
    url = inv?.pdfUrl ?? null;
    if (url) await sb.from("fin_notas_fiscais").update({ pdf_url: url, xml_url: inv?.xmlUrl ?? null }).eq("id", nota.id);
  }
  if (!url) return { caminho: null, bytes: null };
  const bytes = await deps.baixarPdf(url);
  if (!bytes) return { caminho: null, bytes: null };
  const caminho = caminhoPdfNota(nota);
  const { error } = await sb.storage.from(BUCKET_NOTAS).upload(caminho, bytes, { contentType: "application/pdf", upsert: true });
  if (error) { console.error("[nfse-envio] upload:", error.message); return { caminho: null, bytes }; }
  await sb.from("fin_notas_fiscais").update({ pdf_storage_path: caminho }).eq("id", nota.id);
  nota.pdf_storage_path = caminho;
  return { caminho, bytes };
}

async function numeroDaSubstituida(sb: any, nota: any): Promise<string | null> {
  if (!nota.substitui_nota_id) return null;
  const { data } = await sb.from("fin_notas_fiscais").select("numero").eq("id", nota.substitui_nota_id).maybeSingle();
  return data?.numero ?? null;
}

async function textoDaMensagem(sb: any, nota: any, cliente: any, cfg: ConfigEnvio, deps: EnvioDeps): Promise<string> {
  const nome = nota.customer_name || cliente?.name || null;
  let texto = montarMensagem(cfg.envio_mensagem_modelo, {
    nome, cpf_cnpj: cliente?.cpf_cnpj ?? null, numero: nota.numero, valor: nota.valor,
    data: nota.data_efetiva ?? nota.created_at, descricao: nota.descricao_servico,
    substitui_numero: await numeroDaSubstituida(sb, nota),
  });
  if (cfg.envio_ia_personalizar && deps.saudacaoIa && nome) {
    try { texto = aplicarSaudacaoIa(texto, await deps.saudacaoIa(nome)); }
    catch (e) { console.error("[nfse-envio] saudação IA:", (e as Error).message); }
  }
  return texto;
}

export interface OpcoesFila { telefone: string; userId?: string | null; manual?: boolean; evento?: string }

/** Coloca a nota na fila do WhatsApp do escritório. Nunca envia nota que não esteja autorizada. */
export async function enfileirarEnvio(sb: any, nota: any, cliente: any, cfg: ConfigEnvio, deps: EnvioDeps, op: OpcoesFila) {
  if (nota.status !== "AUTHORIZED") return { ok: false, erro: "Só nota autorizada pode ser enviada." };
  let pdf: { caminho: string | null; bytes: Uint8Array | null } = { caminho: null, bytes: null };
  try { pdf = await guardarPdf(sb, nota, deps); } catch (e) { console.error("[nfse-envio] pdf:", (e as Error).message); }
  if (!pdf.caminho) {
    await sb.from("fin_notas_fiscais").update({ envio_status: "falhou", envio_erro: "O PDF da nota ainda não está disponível no Asaas." }).eq("id", nota.id);
    await evento(sb, nota.id, "ENVIO_CLIENTE_FALHOU", "O PDF da nota ainda não está disponível no Asaas.", null, op.userId ?? null);
    return { ok: false, erro: "O PDF da nota ainda não está disponível no Asaas. Use \"Atualizar status\" e tente de novo." };
  }
  const { data: assinada, error: errUrl } = await sb.storage.from(BUCKET_NOTAS).createSignedUrl(pdf.caminho, SETE_DIAS_S);
  if (errUrl || !assinada?.signedUrl) return { ok: false, erro: "Não foi possível preparar o arquivo da nota." };

  const mensagem = await textoDaMensagem(sb, nota, cliente, cfg, deps);
  const agora = deps.agora();
  const quando = proximoHorarioEnvio(agora, cfg);
  // Reenvio pedido por uma pessoa ganha chave própria; o envio automático usa sempre a mesma (nunca duplica).
  const dedupe = op.manual ? `nfse:${nota.id}:m${agora.getTime()}` : `nfse:${nota.id}`;
  const { error } = await sb.from("whatsapp_send_queue").insert({
    phone: op.telefone, message: mensagem, message_type: "document", media_url: assinada.signedUrl,
    file_name: `NFSe_${slugArquivo(nota.numero, 30)}.pdf`, caption: mensagem, category: "nfse", sector: "atendimento",
    priority: 5, scheduled_at: quando.toISOString(), status: "pending", dedupe_key: dedupe,
    origin_table: "fin_notas_fiscais", origin_id: nota.id, vary_text: false, created_by: op.userId ?? null,
    metadata: { nota_numero: nota.numero ?? null, manual: !!op.manual },
  });
  if (error && error.code !== "23505") return { ok: false, erro: error.message };
  if (error?.code === "23505") return { ok: true, duplicada: true, agendada_para: null };

  await sb.from("fin_notas_fiscais").update({
    envio_status: "na_fila", envio_telefone: op.telefone, envio_mensagem: mensagem, envio_erro: null,
    ...(op.userId ? { liberada_por: op.userId } : {}),
  }).eq("id", nota.id);
  await evento(sb, nota.id, op.evento ?? "ENVIO_CLIENTE_ENFILEIRADO",
    quando.getTime() > agora.getTime() ? "Fora do horário de envio: agendada para o próximo horário permitido." : null,
    { telefone: op.telefone, agendada_para: quando.toISOString(), manual: !!op.manual }, op.userId ?? null);
  return { ok: true, agendada_para: quando.toISOString() };
}

/**
 * Chamada sempre que a nota passa para AUTHORIZED. Idempotente e à prova de falha:
 * nunca lança (um erro aqui não pode derrubar o webhook nem a emissão).
 */
export async function prepararEnvioCore(sb: any, notaId: string, deps: EnvioDeps): Promise<{ acao: string; motivo?: string }> {
  try {
    const { data: nota } = await sb.from("fin_notas_fiscais").select(COLUNAS_NOTA).eq("id", notaId).maybeSingle();
    if (!nota) return { acao: "ignorar", motivo: "nota não encontrada" };
    if (nota.status !== "AUTHORIZED") return { acao: "ignorar", motivo: "nota não está autorizada" };
    if (nota.envio_status && nota.pdf_storage_path) return { acao: "ignorar", motivo: "envio já tratado" };

    const cfg = await carregarConfig(sb);

    // PDF guardado sempre (base da fila "Para imprimir" e do download, mesmo com o agente desligado).
    let pdf: { caminho: string | null; bytes: Uint8Array | null } = { caminho: nota.pdf_storage_path ?? null, bytes: null };
    try { pdf = await guardarPdf(sb, nota, deps); } catch (e) { console.error("[nfse-envio] pdf:", (e as Error).message); }
    if (pdf.bytes && cfg.impressao_automatica && deps.imprimirDireto) {
      try {
        const r = await deps.imprimirDireto(pdf.bytes, `NFS-e ${nota.numero ?? ""}`.trim());
        if (r?.ok) {
          await sb.from("fin_notas_fiscais").update({ impressa_em: deps.agora().toISOString() }).eq("id", nota.id);
          await evento(sb, nota.id, "IMPRESSAO_DIRETA_OK", null);
        } else if (r && !r.ok) await evento(sb, nota.id, "IMPRESSAO_DIRETA_FALHOU", r.erro ?? null);
      } catch (e) { console.error("[nfse-envio] impressão:", (e as Error).message); }
    }
    if (nota.envio_status) return { acao: "ignorar", motivo: "envio já tratado" };

    const cliente = await carregarCliente(sb, nota.asaas_customer_id);
    const telefone = telefoneDoCliente(cliente);
    // Só consulta a Z-API quando o envio realmente pode acontecer.
    const vaiPrecisar = cfg.envio_whatsapp_automatico && !cliente?.nf_envio_bloqueado && !!telefone;
    let telefoneValido: boolean | null = null;
    if (vaiPrecisar) { try { telefoneValido = await deps.telefoneExiste(telefone!); } catch { telefoneValido = null; } }

    const d = decidirEnvio({
      statusNota: nota.status, envioStatusAtual: nota.envio_status, clienteBloqueado: !!cliente?.nf_envio_bloqueado,
      cfg, telefone, telefoneValido,
    });
    if (d.acao === "ignorar") return d;
    if (d.acao === "nao_enviar" || d.acao === "sem_telefone") {
      await sb.from("fin_notas_fiscais").update({ envio_status: d.acao, envio_telefone: telefone, envio_erro: d.acao === "sem_telefone" ? d.motivo : null }).eq("id", nota.id);
      if (d.acao === "sem_telefone") await evento(sb, nota.id, "ENVIO_CLIENTE_SEM_TELEFONE", d.motivo, { telefone });
      return d;
    }
    if (d.acao === "aguardando_liberacao") {
      await sb.from("fin_notas_fiscais").update({ envio_status: "aguardando_liberacao", envio_telefone: telefone }).eq("id", nota.id);
      await evento(sb, nota.id, "ENVIO_CLIENTE_AGUARDANDO", null, { telefone });
      return d;
    }
    const r = await enfileirarEnvio(sb, nota, cliente, cfg, deps, { telefone: telefone! });
    return r.ok ? { acao: "enfileirar" } : { acao: "falhou", motivo: r.erro };
  } catch (e) {
    console.error("[nfse-envio] prepararEnvio:", (e as Error).message);
    return { acao: "erro", motivo: (e as Error).message };
  }
}

/** Envio manual, reenvio ou liberação: uma pessoa mandou enviar (vale mesmo com o agente desligado). */
export async function enviarAoCliente(
  sb: any, notaId: string, deps: EnvioDeps,
  op: { userId: string; telefone?: string | null; liberacao?: boolean },
): Promise<{ ok: boolean; erro?: string; agendada_para?: string | null }> {
  const { data: nota } = await sb.from("fin_notas_fiscais").select(COLUNAS_NOTA).eq("id", notaId).maybeSingle();
  if (!nota) return { ok: false, erro: "Nota não encontrada." };
  if (nota.status !== "AUTHORIZED") return { ok: false, erro: "Só nota autorizada pode ser enviada ao cliente." };
  if (op.liberacao && nota.envio_status !== "aguardando_liberacao") return { ok: false, erro: "Esta nota não está aguardando liberação." };
  if (nota.envio_status === "na_fila") return { ok: false, erro: "Esta nota já está na fila de envio." };

  const cliente = await carregarCliente(sb, nota.asaas_customer_id);
  const informado = op.telefone ? normalizarTelefone(op.telefone) : null;
  if (op.telefone && !informado) return { ok: false, erro: "Telefone inválido. Informe DDD + número." };
  const telefone = informado ?? normalizarTelefone(nota.envio_telefone) ?? telefoneDoCliente(cliente);
  if (!telefone) {
    await sb.from("fin_notas_fiscais").update({ envio_status: "sem_telefone", envio_erro: "cliente sem telefone no cadastro" }).eq("id", nota.id);
    return { ok: false, erro: "O cliente não tem telefone no cadastro. Informe um número para enviar." };
  }
  let existe: boolean | null = null;
  try { existe = await deps.telefoneExiste(telefone); } catch { existe = null; }
  if (existe === false) {
    await sb.from("fin_notas_fiscais").update({ envio_status: "sem_telefone", envio_telefone: telefone, envio_erro: "o número não tem WhatsApp" }).eq("id", nota.id);
    return { ok: false, erro: "Este número não tem WhatsApp. Informe outro número." };
  }
  if (existe === null) return { ok: false, erro: "Não foi possível confirmar o número no WhatsApp agora. Tente de novo em instantes." };

  const cfg = await carregarConfig(sb);
  // Envio pedido por uma pessoa ganha chave própria na fila (permite reenviar); a liberação do envio
  // automático mantém a chave única da nota.
  const reenvio = !op.liberacao;
  return await enfileirarEnvio(sb, nota, cliente, cfg, deps, {
    telefone, userId: op.userId, manual: reenvio, evento: op.liberacao ? "ENVIO_LIBERADO" : "ENVIO_CLIENTE_ENFILEIRADO",
  });
}

/** Nota cancelada (ou em cancelamento) nunca é enviada: tira da fila o que ainda não saiu. */
export async function cancelarEnvioPendente(sb: any, notaId: string, motivo = "nota cancelada"): Promise<number> {
  try {
    const { data } = await sb.from("whatsapp_send_queue").update({ status: "cancelled", last_error: `NFSE_CANCELADA: ${motivo}` })
      .eq("origin_table", "fin_notas_fiscais").eq("origin_id", notaId).eq("status", "pending").select("id");
    const { data: n } = await sb.from("fin_notas_fiscais").select("envio_status").eq("id", notaId).maybeSingle();
    if (n && ["na_fila", "aguardando_liberacao"].includes(n.envio_status)) {
      await sb.from("fin_notas_fiscais").update({ envio_status: "nao_enviar", envio_erro: `Envio cancelado: ${motivo}.` }).eq("id", notaId);
      await evento(sb, notaId, "ENVIO_CLIENTE_CANCELADO", `Envio cancelado: ${motivo}.`);
    }
    return data?.length ?? 0;
  } catch (e) {
    console.error("[nfse-envio] cancelarEnvioPendente:", (e as Error).message);
    return 0;
  }
}

/** Antes de o worker disparar: a nota ainda pode ser enviada? */
export async function notaPodeSerEnviada(sb: any, notaId: string): Promise<{ ok: boolean; motivo?: string; caminho?: string | null }> {
  const { data: n } = await sb.from("fin_notas_fiscais").select("status, pdf_storage_path").eq("id", notaId).maybeSingle();
  if (!n) return { ok: false, motivo: "nota não encontrada" };
  if (n.status !== "AUTHORIZED") return { ok: false, motivo: `nota em ${n.status}` };
  return { ok: true, caminho: n.pdf_storage_path ?? null };
}

/** Resultado do worker da fila → situação do envio na nota. */
export async function registrarResultadoEnvio(sb: any, notaId: string, r: { ok: boolean; definitivo: boolean; erro?: string | null; quando: Date }) {
  try {
    if (r.ok) {
      await sb.from("fin_notas_fiscais").update({ envio_status: "enviada", enviada_em: r.quando.toISOString(), envio_erro: null }).eq("id", notaId);
      await evento(sb, notaId, "ENVIO_CLIENTE_OK", null);
    } else if (r.definitivo) {
      const erro = String(r.erro ?? "falha no envio").slice(0, 500);
      await sb.from("fin_notas_fiscais").update({ envio_status: "falhou", envio_erro: erro }).eq("id", notaId);
      await evento(sb, notaId, "ENVIO_CLIENTE_FALHOU", erro);
    }
  } catch (e) {
    console.error("[nfse-envio] registrarResultadoEnvio:", (e as Error).message);
  }
}
