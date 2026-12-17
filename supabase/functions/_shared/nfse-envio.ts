// NFS-e autorizada → guarda o PDF, fila de impressão e envio ao cliente pelo WhatsApp do ESCRITÓRIO.
// Nada aqui pode derrubar o webhook nem a emissão: quem chama usa try/catch e este módulo só registra erros.
// Nunca envia mensagem direto: apenas coloca na fila (whatsapp_send_queue) com chave única por nota.
import { asaasFetch } from "./asaas-client.ts";
import { getZapiCredentials, phoneExists } from "./zapi-client.ts";
import { imprimirNoPrintNode, printNodeLigado } from "./printnode.ts";
import {
  agenteEfetivo, caminhoDoPdf, decidirEnvio, montarMensagem, nomeArquivoNota, normalizarTelefone, proximoHorarioDeEnvio, saudacaoSegura,
} from "./nfse-regras.ts";

declare const Deno: any;
export const BUCKET_NOTAS = "notas-fiscais";
const SETE_DIAS = 7 * 24 * 3600;
const CAMPOS_NOTA = "id, status, numero, valor, data_efetiva, descricao_servico, customer_name, asaas_customer_id, asaas_invoice_id, pdf_url, pdf_storage_path, envio_status, substitui_nota_id, impressa_em, payload";

export interface DepsEnvio {
  /** Baixa o PDF oficial (DANFSe). Devolve null se ainda não estiver disponível. */
  baixarPdf: (nota: any) => Promise<{ bytes: Uint8Array; pdfUrl?: string | null } | null>;
  /** Confere se o número tem WhatsApp. null = não foi possível conferir. */
  validarTelefone: (telefone: string) => Promise<boolean | null>;
  /** Só a saudação (primeira frase). null = usa o modelo fixo. */
  saudacaoIA: (primeiroNome: string) => Promise<string | null>;
  agora: () => Date;
  /** Telefones do cliente no ADVBox, pelo CPF/CNPJ (só dígitos). Usado quando o Asaas não tem número que sirva. */
  telefonesDoAdvbox: (documento: string) => Promise<string[]>;
  /** Grava o celular no cadastro do Asaas SÓ se lá estiver vazio. Devolve se gravou. */
  gravarCelularNoAsaas: (customerId: string, telefone: string) => Promise<boolean>;
}

const ehPdf = (b: Uint8Array) => b.length > 4 && b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46;
async function buscarBytes(url: string): Promise<Uint8Array | null> {
  try {
    const r = await fetch(url, { headers: { Accept: "application/pdf" }, signal: AbortSignal.timeout(15_000) });
    if (!r.ok) return null;
    const b = new Uint8Array(await r.arrayBuffer());
    return ehPdf(b) ? b : null;
  } catch { return null; }
}

export function depsPadrao(sb?: any): DepsEnvio {
  return {
    agora: () => new Date(),
    telefonesDoAdvbox: async (documento) => {
      if (!sb) return [];
      const { data } = await sb.from("advbox_clients").select("phone, raw").or(`cpf_digits.eq.${documento},document.eq.${documento},cnpj.eq.${documento}`).limit(10);
      return (data ?? []).flatMap((c: any) => [c?.raw?.cellphone, c?.phone, c?.raw?.phone]).filter(Boolean).map(String);
    },
    gravarCelularNoAsaas: async (customerId, telefone) => {
      try {
        const atual = await asaasFetch(`/customers/${encodeURIComponent(customerId)}`);
        if (!atual.ok || !atual.data?.id || atual.data.deleted || String(atual.data.mobilePhone ?? "").trim()) return false;
        const r = await asaasFetch(`/customers/${encodeURIComponent(customerId)}`, { method: "PUT", body: JSON.stringify({ mobilePhone: telefone.replace(/^55/, "") }) });
        if (!r.ok || !r.data?.id) return false;
        if (sb) await sb.from("asaas_customers").update({ mobile_phone: r.data.mobilePhone ?? telefone.replace(/^55/, ""), raw_payload: r.data, updated_at: new Date().toISOString() }).eq("asaas_id", customerId);
        return true;
      } catch (e) { console.error("[nfse-envio] celular no Asaas:", (e as Error).message); return false; }
    },
    baixarPdf: async (nota) => {
      if (nota.pdf_url) { const b = await buscarBytes(nota.pdf_url); if (b) return { bytes: b }; }
      if (!nota.asaas_invoice_id) return null;
      const r = await asaasFetch(`/invoices/${nota.asaas_invoice_id}`);
      const url = r.ok ? (r.data?.pdfUrl ?? null) : null;
      if (!url) return null;
      const b = await buscarBytes(url);
      return b ? { bytes: b, pdfUrl: url } : null;
    },
    validarTelefone: async (telefone) => {
      try {
        // Limite de tempo: a conferência nunca pode segurar o aviso do Asaas.
        const r = await Promise.race([
          phoneExists(getZapiCredentials("atendimento"), telefone),
          new Promise<null>((ok) => setTimeout(() => ok(null), 10_000)),
        ]);
        return r && r.checked ? r.exists : null;
      } catch { return null; }
    },
    saudacaoIA: async (primeiroNome) => {
      try {
        const chave = Deno.env.get("ANTHROPIC_API_KEY");
        if (!chave) return null;
        const r = await fetch("https://api.anthropic.com/v1/messages", {
          method: "POST", signal: AbortSignal.timeout(8_000),
          headers: { "x-api-key": chave, "anthropic-version": "2023-06-01", "content-type": "application/json" },
          body: JSON.stringify({
            model: Deno.env.get("CLAUDE_MODEL") || "claude-sonnet-4-6", max_tokens: 60,
            system: "Você escreve APENAS uma saudação curta e cordial (uma frase, até 12 palavras) para abrir uma mensagem de um escritório de advocacia a um cliente. Não cite valores, números, datas, notas fiscais nem links. Responda só com a frase.",
            messages: [{ role: "user", content: `Primeiro nome do cliente: ${primeiroNome}` }],
          }),
        });
        if (!r.ok) return null;
        const j = await r.json();
        return saudacaoSegura(j?.content?.[0]?.text);
      } catch { return null; }
    },
  };
}

async function evento(sb: any, e: Record<string, unknown>) {
  const { error } = await sb.from("fin_notas_fiscais_eventos").insert(e);
  if (error) console.error("[nfse-envio] evento:", error.message);
}
const atualizar = (sb: any, id: string, campos: Record<string, unknown>) =>
  sb.from("fin_notas_fiscais").update({ ...campos, updated_at: new Date().toISOString() }).eq("id", id);

function paraBase64(b: Uint8Array): string {
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Garante o PDF no Storage privado. Devolve o caminho (e os bytes, se acabou de baixar). */
export async function garantirPdf(sb: any, nota: any, deps: DepsEnvio): Promise<{ path: string | null; bytes?: Uint8Array }> {
  if (nota.pdf_storage_path) return { path: nota.pdf_storage_path };
  const pdf = await deps.baixarPdf(nota);
  if (!pdf) return { path: null };
  const path = caminhoDoPdf(nota.numero, nota.customer_name, nota.data_efetiva, nota.id);
  const { error } = await sb.storage.from(BUCKET_NOTAS).upload(path, pdf.bytes, { contentType: "application/pdf", upsert: true });
  if (error) { console.error("[nfse-envio] upload:", error.message); return { path: null, bytes: pdf.bytes }; }
  await atualizar(sb, nota.id, { pdf_storage_path: path, ...(pdf.pdfUrl ? { pdf_url: pdf.pdfUrl } : {}) });
  nota.pdf_storage_path = path;
  await evento(sb, { nota_id: nota.id, tipo: "PDF_GUARDADO" });
  return { path, bytes: pdf.bytes };
}

/** Bytes do PDF oficial para imprimir/baixar: Storage primeiro; senão baixa do Asaas e guarda. */
export async function obterPdf(sb: any, notaId: string, deps: DepsEnvio = depsPadrao()): Promise<{ bytes: Uint8Array; nota: any } | { erro: string }> {
  const { data: nota } = await sb.from("fin_notas_fiscais").select(CAMPOS_NOTA).eq("id", notaId).maybeSingle();
  if (!nota) return { erro: "Nota não encontrada." };
  if (nota.status !== "AUTHORIZED") return { erro: "Só notas autorizadas têm o documento oficial." };
  if (nota.pdf_storage_path) {
    const { data } = await sb.storage.from(BUCKET_NOTAS).download(nota.pdf_storage_path);
    if (data) return { bytes: new Uint8Array(await data.arrayBuffer()), nota };
  }
  const g = await garantirPdf(sb, { ...nota, pdf_storage_path: null }, deps);
  if (g.bytes) return { bytes: g.bytes, nota };
  return { erro: "O PDF oficial ainda não está disponível no Asaas. Tente de novo em alguns minutos." };
}

async function dadosDoCliente(sb: any, nota: any) {
  const id = nota.asaas_customer_id ?? nota.payload?.customer ?? null;
  if (!id) return null;
  const { data } = await sb.from("asaas_customers").select("asaas_id, name, cpf_cnpj, phone, mobile_phone, nf_envio_bloqueado").eq("asaas_id", id).maybeSingle();
  return data ?? null;
}

async function textoDaNota(sb: any, nota: any, cfg: any, nomeCliente: string | null, deps: DepsEnvio): Promise<string> {
  const primeiro = String(nomeCliente ?? nota.customer_name ?? "").trim().split(/\s+/)[0] || "";
  const nomeBonito = primeiro ? primeiro.charAt(0).toUpperCase() + primeiro.slice(1).toLowerCase() : null;
  let substituiNumero: string | null = null;
  if (nota.substitui_nota_id) {
    const { data: antiga } = await sb.from("fin_notas_fiscais").select("numero").eq("id", nota.substitui_nota_id).maybeSingle();
    substituiNumero = antiga?.numero ?? null;
  }
  const saudacaoIA = cfg?.envio_ia_personalizar && nomeBonito ? await deps.saudacaoIA(nomeBonito).catch(() => null) : null;
  return montarMensagem(cfg?.envio_mensagem_modelo, {
    nome: nomeBonito, numero: nota.numero, valor: Number(nota.valor ?? 0), data: nota.data_efetiva, descricao: nota.descricao_servico,
  }, { saudacaoIA, substituiNumero });
}

/**
 * Coloca o envio na fila do WhatsApp do escritório. A chave única "nfse:<nota>" impede o envio em dobro;
 * um reenvio pedido por uma pessoa usa uma chave própria e só entra se não houver outro envio pendente.
 */
export async function enfileirarEnvio(sb: any, nota: any, o: { telefone: string; mensagem: string; quando: Date; userId?: string | null; reenvio?: boolean }) {
  if (!nota.pdf_storage_path) return { ok: false, erro: "O PDF da nota ainda não foi guardado." };
  const { data: assinada, error: errUrl } = await sb.storage.from(BUCKET_NOTAS).createSignedUrl(nota.pdf_storage_path, SETE_DIAS);
  if (errUrl || !assinada?.signedUrl) return { ok: false, erro: "Não foi possível gerar o link do PDF." };
  const chave = o.reenvio ? `nfse:${nota.id}:reenvio:${o.quando.getTime()}` : `nfse:${nota.id}`;
  const { error } = await sb.from("whatsapp_send_queue").insert({
    phone: o.telefone, message: o.mensagem, message_type: "document", sector: "atendimento", media_url: assinada.signedUrl,
    file_name: `NFSe_${String(nota.numero ?? "").replace(/\D/g, "") || "nota"}.pdf`, caption: o.mensagem, category: "nfse",
    origin_table: "fin_notas_fiscais", origin_id: nota.id, dedupe_key: chave, vary_text: false,
    scheduled_at: o.quando.toISOString(), created_by: o.userId ?? null,
  });
  if (error) {
    if (error.code === "23505") return { ok: false, duplicado: true, erro: "Esta nota já está na fila de envio." };
    return { ok: false, erro: error.message };
  }
  await atualizar(sb, nota.id, { envio_status: "na_fila", envio_telefone: o.telefone, envio_mensagem: o.mensagem, envio_erro: null });
  await evento(sb, { nota_id: nota.id, tipo: "ENVIO_CLIENTE_ENFILEIRADO", mensagem: `Para ${o.telefone}`, user_id: o.userId ?? null, detalhes: { agendado_para: o.quando.toISOString(), reenvio: !!o.reenvio } });
  return { ok: true };
}

/**
 * Chamada sempre que a nota passa para AUTORIZADA. Idempotente.
 * Guarda o PDF sempre; prepara o WhatsApp se o agente estiver ligado — e, com a emissão automática ligada,
 * o envio é sempre automático (sem aprovação). Sem telefone no Asaas, busca no ADVBox pelo CPF/CNPJ.
 */
export async function prepararEnvio(sb: any, notaId: string, depsParciais: Partial<DepsEnvio> = {}) {
  const deps = { ...depsPadrao(sb), ...depsParciais };
  const { data: nota } = await sb.from("fin_notas_fiscais").select(CAMPOS_NOTA).eq("id", notaId).maybeSingle();
  if (!nota || nota.status !== "AUTHORIZED") return { acao: "parar", motivo: "nota não está autorizada" };
  if (nota.envio_status) return { acao: "parar", motivo: "envio já tratado" };

  const { data: cfg } = await sb.from("fin_notas_config").select("*").eq("id", 1).maybeSingle();
  const cliente = await dadosDoCliente(sb, nota);
  if (!nota.customer_name && cliente?.name) nota.customer_name = cliente.name;

  // PDF guardado sempre, mesmo com o agente desligado.
  const pdf = await garantirPdf(sb, nota, deps);
  if (!pdf.path) await evento(sb, { nota_id: nota.id, tipo: "PDF_INDISPONIVEL", mensagem: "O PDF oficial ainda não pôde ser baixado." });
  if (cfg?.impressao_automatica) {
    await atualizar(sb, nota.id, { na_fila_impressao: true });
    if (pdf.bytes && printNodeLigado()) {
      const p = await imprimirNoPrintNode(paraBase64(pdf.bytes), nomeArquivoNota(nota.numero, nota.customer_name));
      if (p.ok) { await atualizar(sb, nota.id, { impressa_em: new Date().toISOString() }); await evento(sb, { nota_id: nota.id, tipo: "IMPRESSA", mensagem: "Impressão direta (PrintNode)" }); }
    }
  }

  const bloqueado = !!cliente?.nf_envio_bloqueado;
  const agente = agenteEfetivo(cfg);
  const ligado = agente.ligado;
  let telefone: string | null = null;
  if (ligado && !bloqueado) {
    const conferir = async (bruto: unknown): Promise<"ok" | "nao" | "indisponivel"> => {
      const t = normalizarTelefone(bruto as string);
      if (!t || vistos.has(t)) return "nao";
      vistos.add(t);
      const existe = await deps.validarTelefone(t);
      if (existe === true) { telefone = t; return "ok"; }
      if (existe === null) {
        await atualizar(sb, nota.id, { envio_status: "falhou", envio_telefone: t, envio_erro: "Não foi possível conferir o número no WhatsApp. Use \"Enviar ao cliente\" para tentar de novo." });
        await evento(sb, { nota_id: nota.id, tipo: "ENVIO_CLIENTE_FALHOU", mensagem: "WhatsApp do escritório não respondeu à conferência do número." });
        return "indisponivel";
      }
      return "nao";
    };
    const vistos = new Set<string>();
    for (const bruto of [cliente?.mobile_phone, cliente?.phone]) {
      const r = await conferir(bruto);
      if (r === "ok") break;
      if (r === "indisponivel") return { acao: "falhou", motivo: "conferência do número indisponível" };
    }
    // Asaas sem número que sirva: busca no ADVBox pelo CPF/CNPJ e grava o celular no Asaas (só se lá estiver vazio).
    const documento = String(cliente?.cpf_cnpj ?? "").replace(/\D/g, "");
    if (!telefone && cliente?.asaas_id && (documento.length === 11 || documento.length === 14)) {
      for (const bruto of await deps.telefonesDoAdvbox(documento).catch(() => [] as string[])) {
        const r = await conferir(bruto);
        if (r === "indisponivel") return { acao: "falhou", motivo: "conferência do número indisponível" };
        if (r !== "ok") continue;
        const gravou = await deps.gravarCelularNoAsaas(cliente.asaas_id, telefone!).catch(() => false);
        await evento(sb, { nota_id: nota.id, tipo: "TELEFONE_DO_ADVBOX", mensagem: gravou ? `${telefone} — gravado no cadastro do Asaas` : `${telefone} — usado só neste envio (o Asaas já tinha um celular)` });
        break;
      }
    }
  }
  const d = decidirEnvio({ status: nota.status, envioStatusAtual: nota.envio_status, clienteBloqueado: bloqueado, agenteLigado: ligado, modo: agente.modo, telefoneValido: !!telefone });
  if (d.acao === "nao_enviar") {
    await atualizar(sb, nota.id, { envio_status: "nao_enviar", envio_erro: bloqueado ? d.motivo : null });
    return d;
  }
  if (d.acao === "sem_telefone") {
    await atualizar(sb, nota.id, { envio_status: "sem_telefone", envio_erro: d.motivo });
    await evento(sb, { nota_id: nota.id, tipo: "ENVIO_SEM_TELEFONE", mensagem: d.motivo });
    return d;
  }
  if (d.acao === "parar") return d;

  const mensagem = await textoDaNota(sb, nota, cfg, cliente?.name ?? null, deps);
  if (d.acao === "aguardando_liberacao") {
    await atualizar(sb, nota.id, { envio_status: "aguardando_liberacao", envio_telefone: telefone, envio_mensagem: mensagem });
    await evento(sb, { nota_id: nota.id, tipo: "ENVIO_AGUARDANDO_LIBERACAO" });
    return d;
  }
  if (!nota.pdf_storage_path) {
    await atualizar(sb, nota.id, { envio_status: "falhou", envio_telefone: telefone, envio_mensagem: mensagem, envio_erro: "O PDF oficial ainda não estava disponível. Use \"Enviar ao cliente\" para tentar de novo." });
    await evento(sb, { nota_id: nota.id, tipo: "ENVIO_CLIENTE_FALHOU", mensagem: "PDF indisponível no momento da autorização." });
    return { acao: "falhou", motivo: "PDF indisponível" };
  }
  const quando = proximoHorarioDeEnvio(deps.agora(), { inicio: cfg?.envio_horario_inicio, fim: cfg?.envio_horario_fim, diasUteis: cfg?.envio_dias_uteis });
  const r = await enfileirarEnvio(sb, nota, { telefone: telefone!, mensagem, quando });
  return r.ok ? d : { acao: "parar", motivo: r.erro ?? "não enfileirado" };
}

/** Libera (modo "com aprovação") os envios que estavam aguardando. */
export async function liberarEnvios(sb: any, notaIds: string[], userId: string | null, depsParciais: Partial<DepsEnvio> = {}) {
  const deps = { ...depsPadrao(), ...depsParciais };
  const { data: cfg } = await sb.from("fin_notas_config").select("*").eq("id", 1).maybeSingle();
  const liberadas: string[] = []; const recusadas: { id: string; motivo: string }[] = [];
  for (const id of notaIds) {
    const { data: nota } = await sb.from("fin_notas_fiscais").select(CAMPOS_NOTA + ", envio_telefone, envio_mensagem").eq("id", id).maybeSingle();
    if (!nota || nota.status !== "AUTHORIZED") { recusadas.push({ id, motivo: "Nota não está autorizada." }); continue; }
    if (nota.envio_status !== "aguardando_liberacao") { recusadas.push({ id, motivo: "Não está aguardando liberação." }); continue; }
    const cliente = await dadosDoCliente(sb, nota);
    if (cliente?.nf_envio_bloqueado) { recusadas.push({ id, motivo: "Cliente marcado para não receber notas." }); continue; }
    if (!nota.envio_telefone) { recusadas.push({ id, motivo: "Sem telefone." }); continue; }
    await garantirPdf(sb, nota, deps);
    const mensagem = nota.envio_mensagem || await textoDaNota(sb, nota, cfg, cliente?.name ?? null, deps);
    const quando = proximoHorarioDeEnvio(deps.agora(), { inicio: cfg?.envio_horario_inicio, fim: cfg?.envio_horario_fim, diasUteis: cfg?.envio_dias_uteis });
    const r = await enfileirarEnvio(sb, nota, { telefone: nota.envio_telefone, mensagem, quando, userId });
    if (!r.ok) { recusadas.push({ id, motivo: r.erro ?? "Falha ao enfileirar." }); continue; }
    await atualizar(sb, id, { liberada_por: userId });
    await evento(sb, { nota_id: id, tipo: "ENVIO_LIBERADO", user_id: userId });
    liberadas.push(id);
  }
  return { liberadas, recusadas };
}

/** Envio manual ou reenvio de nota autorizada (pedido por uma pessoa), com telefone alternativo opcional. */
export async function enviarAoCliente(sb: any, notaId: string, o: { telefone?: string | null; userId: string | null }, depsParciais: Partial<DepsEnvio> = {}) {
  const deps = { ...depsPadrao(), ...depsParciais };
  const { data: nota } = await sb.from("fin_notas_fiscais").select(CAMPOS_NOTA).eq("id", notaId).maybeSingle();
  if (!nota) return { ok: false, erro: "Nota não encontrada." };
  if (nota.status !== "AUTHORIZED") return { ok: false, erro: "Só notas autorizadas podem ser enviadas ao cliente." };
  if (nota.envio_status === "na_fila") return { ok: false, erro: "Esta nota já está na fila de envio." };
  const { data: cfg } = await sb.from("fin_notas_config").select("*").eq("id", 1).maybeSingle();
  const cliente = await dadosDoCliente(sb, nota);
  const candidatos = o.telefone ? [o.telefone] : [cliente?.mobile_phone, cliente?.phone];
  let telefone: string | null = null;
  for (const bruto of candidatos) {
    const t = normalizarTelefone(bruto);
    if (!t) continue;
    const existe = await deps.validarTelefone(t);
    if (existe === null) return { ok: false, erro: "Não foi possível conferir o número no WhatsApp do escritório. Tente de novo em instantes." };
    if (existe) { telefone = t; break; }
  }
  if (!telefone) {
    if (!o.telefone) { await atualizar(sb, nota.id, { envio_status: "sem_telefone", envio_erro: "Cliente sem telefone válido no WhatsApp." }); }
    return { ok: false, erro: o.telefone ? "O número informado não tem WhatsApp." : "O cliente não tem telefone válido no WhatsApp. Informe outro número." };
  }
  if (!nota.customer_name && cliente?.name) nota.customer_name = cliente.name;
  const g = await garantirPdf(sb, nota, deps);
  if (!g.path) return { ok: false, erro: "O PDF oficial ainda não está disponível no Asaas. Tente de novo em alguns minutos." };
  const mensagem = await textoDaNota(sb, nota, cfg, cliente?.name ?? null, deps);
  const { data: anteriores } = await sb.from("whatsapp_send_queue").select("id").eq("origin_table", "fin_notas_fiscais").eq("origin_id", nota.id).neq("status", "cancelled").limit(1);
  return await enfileirarEnvio(sb, nota, { telefone, mensagem, quando: deps.agora(), userId: o.userId, reenvio: (anteriores ?? []).length > 0 });
}

/** Nota cancelada (ou em cancelamento) nunca é enviada: tira da fila o que ainda não saiu. */
export async function cancelarEnvioPendente(sb: any, notaId: string) {
  const { data: tirados } = await sb.from("whatsapp_send_queue").update({ status: "cancelled", last_error: "Nota fiscal cancelada" })
    .eq("origin_table", "fin_notas_fiscais").eq("origin_id", notaId).eq("status", "pending").select("id");
  const { data: nota } = await sb.from("fin_notas_fiscais").select("envio_status").eq("id", notaId).maybeSingle();
  if (nota && ["na_fila", "aguardando_liberacao"].includes(nota.envio_status)) {
    await atualizar(sb, notaId, { envio_status: "nao_enviar", envio_erro: "Envio cancelado: a nota foi cancelada." });
    await evento(sb, { nota_id: notaId, tipo: "ENVIO_CLIENTE_CANCELADO", mensagem: "A nota foi cancelada antes do envio." });
  }
  return { removidos: (tirados ?? []).length };
}

/**
 * Envios AUTOMÁTICOS ainda não saídos (sem pessoa responsável) deixam a fila quando o gestor desliga o agente
 * ou bloqueia o cliente. Envios pedidos ou liberados por uma pessoa não são tocados.
 */
export async function cancelarEnviosAutomaticos(sb: any, o: { customer?: string | null; motivo: string }) {
  const { data: pendentes } = await sb.from("whatsapp_send_queue").select("id, origin_id, created_by")
    .eq("category", "nfse").eq("origin_table", "fin_notas_fiscais").eq("status", "pending").limit(1000);
  let removidos = 0;
  for (const item of pendentes ?? []) {
    if (item.created_by) continue;
    if (o.customer) {
      const { data: nota } = await sb.from("fin_notas_fiscais").select("asaas_customer_id").eq("id", item.origin_id).maybeSingle();
      if (nota?.asaas_customer_id !== o.customer) continue;
    }
    const { data: tirado } = await sb.from("whatsapp_send_queue").update({ status: "cancelled", last_error: o.motivo }).eq("id", item.id).eq("status", "pending").select("id");
    if (!(tirado ?? []).length) continue;
    await atualizar(sb, item.origin_id, { envio_status: "nao_enviar", envio_erro: o.motivo });
    await evento(sb, { nota_id: item.origin_id, tipo: "ENVIO_CLIENTE_CANCELADO", mensagem: o.motivo });
    removidos++;
  }
  return { removidos };
}

/**
 * Fila do WhatsApp, logo antes de enviar: confere de novo a nota e renova o link do PDF.
 * Envio automático (sem pessoa responsável) também confere se o agente segue ligado e se o cliente não foi bloqueado.
 */
export async function conferirAntesDeEnviar(sb: any, item: { origin_id: string; created_by?: string | null }): Promise<{ ok: true; mediaUrl: string | null } | { ok: false; motivo: string }> {
  const { data: nota } = await sb.from("fin_notas_fiscais").select("id, status, pdf_storage_path, asaas_customer_id").eq("id", item.origin_id).maybeSingle();
  if (!nota) return { ok: false, motivo: "Nota fiscal não encontrada." };
  if (nota.status !== "AUTHORIZED") return { ok: false, motivo: "Nota fiscal não está mais autorizada (cancelada ou em cancelamento)." };
  if (!item.created_by) {
    const { data: cfg } = await sb.from("fin_notas_config").select("emissao_automatica, envio_whatsapp_automatico, envio_modo").eq("id", 1).maybeSingle();
    const cliente = await dadosDoCliente(sb, nota);
    const motivo = !agenteEfetivo(cfg).ligado ? "Agente de envio desligado antes do envio." : cliente?.nf_envio_bloqueado ? "Cliente marcado para não receber notas automaticamente." : null;
    if (motivo) {
      await atualizar(sb, nota.id, { envio_status: "nao_enviar", envio_erro: motivo });
      await evento(sb, { nota_id: nota.id, tipo: "ENVIO_CLIENTE_CANCELADO", mensagem: motivo });
      return { ok: false, motivo };
    }
  }
  if (!nota.pdf_storage_path) return { ok: true, mediaUrl: null };
  const { data } = await sb.storage.from(BUCKET_NOTAS).createSignedUrl(nota.pdf_storage_path, 3600);
  return { ok: true, mediaUrl: data?.signedUrl ?? null };
}

/** Fila do WhatsApp, depois da tentativa: grava o resultado na nota e no histórico. */
export async function registrarResultadoDoEnvio(sb: any, item: { origin_id: string }, r: { ok: boolean; erro?: string | null; definitivo?: boolean }) {
  if (r.ok) {
    await atualizar(sb, item.origin_id, { envio_status: "enviada", enviada_em: new Date().toISOString(), envio_erro: null });
    await evento(sb, { nota_id: item.origin_id, tipo: "ENVIO_CLIENTE_OK" });
  } else if (r.definitivo) {
    await atualizar(sb, item.origin_id, { envio_status: "falhou", envio_erro: String(r.erro ?? "Falha no envio").slice(0, 500) });
    await evento(sb, { nota_id: item.origin_id, tipo: "ENVIO_CLIENTE_FALHOU", mensagem: String(r.erro ?? "").slice(0, 500) });
  }
}
