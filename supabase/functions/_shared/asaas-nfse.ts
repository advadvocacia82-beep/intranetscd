// Operações de NFS-e no Asaas reaproveitando o cliente compartilhado (fila + backoff).
import { asaasFetch } from "./asaas-client.ts";
import { cancelarEnvioPendente, prepararEnvio } from "./nfse-envio.ts";
import { erroDeNotaJaVinculada, notaComErroDaCobranca, podeEmitirParaCobranca, statusDoEvento } from "./nfse-regras.ts";

export interface EmissaoInput {
  payment?: string | null;
  customer?: string | null;
  customer_name?: string | null;
  valor: number;
  data_efetiva: string; // YYYY-MM-DD
  descricao: string;
  observacoes?: string | null;
  municipal_service_code?: string | null;
  municipal_service_id?: string | null;
  municipal_service_name?: string | null;
  impostos: Record<string, unknown>;
}

function erroAsaas(data: any): string {
  if (Array.isArray(data?.errors)) return data.errors.map((e: any) => e.description ?? e.code).join("; ");
  return typeof data === "string" ? data : JSON.stringify(data ?? {});
}

export async function registrarEvento(sb: any, e: {
  nota_id?: string | null; asaas_invoice_id?: string | null; event_id?: string | null; tipo: string;
  status_anterior?: string | null; status_novo?: string | null; mensagem?: string | null; detalhes?: unknown; user_id?: string | null;
}) {
  const { error } = await sb.from("fin_notas_fiscais_eventos").insert(e);
  if (error && error.code !== "23505") console.error("[nfse] evento:", error.message);
  return error;
}

/** Aplica os dados de uma invoice do Asaas à nota local. */
export async function aplicarInvoice(sb: any, inv: any, origemEvento: string, eventId: string | null = null, userId: string | null = null) {
  const { data: nota } = await sb.from("fin_notas_fiscais").select("id, status, customer_name, cancelada_em").eq("asaas_invoice_id", inv.id).maybeSingle();
  const novo = statusDoEvento(origemEvento, inv.status) ?? inv.status;
  // Nota sem nome de cliente (importada do Asaas): usa o cadastro de clientes do Asaas.
  let nomeCliente: string | null = null;
  if (!String(nota?.customer_name ?? "").trim() && inv.customer) {
    const { data: cli } = await sb.from("asaas_customers").select("name").eq("asaas_id", inv.customer).maybeSingle();
    nomeCliente = String(cli?.name ?? "").trim() || null;
  }
  const campos: Record<string, unknown> = {
    status: novo,
    numero: inv.number ?? null,
    pdf_url: inv.pdfUrl ?? null,
    xml_url: inv.xmlUrl ?? null,
    codigo_verificacao: inv.validationCode ?? null,
    erro: novo === "ERROR" || novo === "CANCELLATION_DENIED" ? (inv.statusDescription ?? "Erro informado pela prefeitura") : null,
    payload: inv,
    updated_at: new Date().toISOString(),
  };
  if (nomeCliente) campos.customer_name = nomeCliente;
  if (novo === "CANCELED" && !nota?.cancelada_em) campos.cancelada_em = new Date().toISOString();
  let notaId = nota?.id ?? null;
  if (nota) {
    await sb.from("fin_notas_fiscais").update(campos).eq("id", nota.id);
  } else {
    // Nota criada fora da intranet (painel Asaas): registra para histórico.
    const { data: ins } = await sb.from("fin_notas_fiscais").insert({
      ...campos, asaas_invoice_id: inv.id, asaas_payment_id: inv.payment ?? null, asaas_customer_id: inv.customer ?? null,
      valor: inv.value ?? 0, data_efetiva: inv.effectiveDate ?? null, descricao_servico: inv.serviceDescription ?? null,
      municipal_service_code: inv.municipalServiceCode ?? null, origem: "asaas",
    }).select("id").maybeSingle();
    notaId = ins?.id ?? null;
  }
  await registrarEvento(sb, {
    nota_id: notaId, asaas_invoice_id: inv.id, event_id: eventId, tipo: origemEvento,
    status_anterior: nota?.status ?? null, status_novo: novo, mensagem: inv.statusDescription ?? null, user_id: userId,
  });
  // Depois da autorização: guarda o PDF e prepara o envio ao cliente. Nunca pode quebrar o webhook nem a emissão.
  if (notaId) {
    try {
      if (novo === "AUTHORIZED" && nota?.status !== "AUTHORIZED") await prepararEnvio(sb, notaId);
      else if (novo === "CANCELED" || novo === "PROCESSING_CANCELLATION") await cancelarEnvioPendente(sb, notaId);
    } catch (e) {
      console.error("[nfse] pós-status:", (e as Error).message);
    }
  }
  return { notaId, status: novo };
}

/**
 * Notas do Asaas ligadas à cobrança. Filtra pelo `payment` também no código (se o filtro da API
 * for ignorado) e, se a busca por cobrança vier vazia, procura pelas notas do cliente.
 */
async function buscarNotasDaCobranca(payment: string, customer: string | null): Promise<any[]> {
  const r = await asaasFetch(`/invoices?payment=${encodeURIComponent(payment)}&limit=20`);
  let lista = (r.data?.data ?? []).filter((i: any) => !i.payment || i.payment === payment);
  if (lista.length) return lista;
  let cliente = customer;
  if (!cliente) {
    const p = await asaasFetch(`/payments/${encodeURIComponent(payment)}`);
    cliente = p.ok ? (p.data?.customer ?? null) : null;
  }
  if (cliente) {
    const c = await asaasFetch(`/invoices?customer=${encodeURIComponent(cliente)}&limit=100`);
    lista = (c.data?.data ?? []).filter((i: any) => i.payment === payment);
  }
  return lista;
}

function corpoDaNota(input: EmissaoInput): Record<string, unknown> {
  const body: Record<string, unknown> = {
    serviceDescription: input.descricao,
    observations: input.observacoes || input.descricao,
    value: input.valor,
    deductions: 0,
    effectiveDate: input.data_efetiva,
    taxes: input.impostos,
    updatePayment: false,
  };
  if (input.municipal_service_id) { body.municipalServiceId = input.municipal_service_id; body.municipalServiceName = input.municipal_service_name; }
  else { body.municipalServiceCode = input.municipal_service_code; body.municipalServiceName = input.municipal_service_name || input.descricao.slice(0, 100); }
  return body;
}

/**
 * Reenvia a nota com erro que prende a cobrança, em vez de criar outra (que o Asaas recusa).
 * 1) atualiza a nota com os dados atuais; 2) pede a emissão (authorize);
 * 3) se o Asaas não aceitar o reenvio, cancela a nota com erro (nunca autorizada pela prefeitura)
 *    e devolve null para a emissão seguir criando a nota nova — só se o cancelamento for confirmado.
 */
async function reenviarNotaComErro(sb: any, presa: any, input: EmissaoInput, userId: string | null) {
  const { data: local } = await sb.from("fin_notas_fiscais").select("id").eq("asaas_invoice_id", presa.id).maybeSingle();
  const base = { nota_id: local?.id ?? null, asaas_invoice_id: presa.id, user_id: userId };
  try {
    const put = await asaasFetch(`/invoices/${presa.id}`, { method: "PUT", body: JSON.stringify(corpoDaNota(input)) });
    if (!put.ok) await registrarEvento(sb, { ...base, tipo: "REENVIO_ATUALIZACAO_RECUSADA", mensagem: erroAsaas(put.data) });

    const a = await asaasFetch(`/invoices/${presa.id}/authorize`, { method: "POST", body: "{}" });
    if (a.ok) {
      const ap = await aplicarInvoice(sb, a.data, "REENVIO_SOLICITADO", null, userId);
      return { ok: true, nota_id: ap.notaId, status: ap.status, reenviada: true };
    }
    const motivo = erroAsaas(a.data);
    await registrarEvento(sb, { ...base, tipo: "REENVIO_RECUSADO", mensagem: motivo });

    const c = await asaasFetch(`/invoices/${presa.id}/cancel`, { method: "POST", body: "{}" });
    if (c.ok) {
      const g = await asaasFetch(`/invoices/${presa.id}`);
      const inv = g.ok ? g.data : c.data;
      await aplicarInvoice(sb, inv, "CANCELAMENTO_SOLICITADO", null, userId);
      if (inv?.status === "CANCELED") return null;
    } else {
      await registrarEvento(sb, { ...base, tipo: "CANCELAMENTO_RECUSADO", mensagem: erroAsaas(c.data) });
    }
    return {
      ok: false, nota_id: local?.id ?? null,
      erro: `A nota com erro ligada a esta cobrança não pôde ser reenviada (${motivo}) nem cancelada automaticamente. Cancele-a no Asaas e emita de novo.`,
    };
  } catch (e) {
    // Sem resposta no meio do reenvio: não cria nota nova às cegas.
    await registrarEvento(sb, { ...base, tipo: "REENVIO_SEM_RESPOSTA", mensagem: (e as Error).message });
    return { ok: false, nota_id: local?.id ?? null, erro: "O Asaas não respondeu ao reenvio. Use \"Atualizar status\" na nota antes de tentar de novo." };
  }
}

/** Emite nota com proteção contra duplicidade. Nunca reenvia sem antes consultar o Asaas. */
/**
 * `opts.notaId`: nota de baixa manual que já está na fila ("AGENDADA_BAIXA"). Em vez de criar outro
 * registro, a emissão assume essa mesma linha (uma única vez); o resto do caminho é idêntico.
 */
export async function emitirNota(sb: any, input: EmissaoInput, origem: "manual" | "automatica" | "baixa_manual", userId: string | null, opts: { notaId?: string | null } = {}) {
  if (input.payment) {
    const { data: todas } = await sb.from("fin_notas_fiscais").select("id, status").eq("asaas_payment_id", input.payment);
    const existentes = (todas ?? []).filter((n: any) => n.id !== opts.notaId);
    if (!podeEmitirParaCobranca(existentes ?? [])) {
      return { ok: false, duplicada: true, erro: "Esta cobrança já possui nota fiscal ativa." };
    }
    // Confere no Asaas se já existe nota para a cobrança (ex.: emitida no painel ou envio anterior sem resposta).
    const notasDaCobranca = await buscarNotasDaCobranca(input.payment, input.customer ?? null);
    const ativa = notasDaCobranca.find((i: any) => !["CANCELED", "ERROR"].includes(i.status));
    if (ativa) {
      const ap = await aplicarInvoice(sb, ativa, "IMPORTADA_DO_ASAAS", null, userId);
      return { ok: false, duplicada: true, nota_id: ap.notaId, erro: "O Asaas já possui nota ativa para esta cobrança; ela foi registrada aqui." };
    }
    // Nota com erro presa à cobrança: o Asaas recusa uma nota nova enquanto ela existir.
    const presa = notaComErroDaCobranca(notasDaCobranca);
    if (presa) {
      const reenvio = await reenviarNotaComErro(sb, presa, input, userId);
      if (reenvio) return reenvio;
      // reenvio === null: a nota presa foi cancelada no Asaas; segue para criar a nota nova.
    }
  }

  // 1) Registro pendente antes de chamar o Asaas (o índice único bloqueia corrida).
  const campos = {
    asaas_payment_id: input.payment ?? null, asaas_customer_id: input.customer ?? null, customer_name: input.customer_name ?? null,
    origem, status: "PENDENTE_ENVIO", valor: input.valor, data_efetiva: input.data_efetiva, descricao_servico: input.descricao,
    observacoes: input.observacoes ?? null, municipal_service_code: input.municipal_service_code || null,
    municipal_service_id: input.municipal_service_id || null, municipal_service_name: input.municipal_service_name || null,
    impostos: input.impostos,
  };
  const { data: nota, error: insErr } = opts.notaId
    // Nota que estava na fila: só quem a encontrar ainda "AGENDADA_BAIXA" segue (nunca dois envios da mesma nota).
    ? await sb.from("fin_notas_fiscais").update({ ...campos, processando_em: null, updated_at: new Date().toISOString() })
      .eq("id", opts.notaId).eq("status", "AGENDADA_BAIXA").select("id").maybeSingle()
    : await sb.from("fin_notas_fiscais").insert({ ...campos, criado_por: userId }).select("id").single();
  if (!insErr && !nota) return { ok: false, ja_processada: true, erro: "Esta nota já saiu da fila ou já foi enviada." };
  if (insErr) {
    if (insErr.code === "23505") return { ok: false, duplicada: true, erro: "Esta cobrança já possui nota fiscal ativa." };
    throw new Error(insErr.message);
  }

  const body: Record<string, unknown> = { ...corpoDaNota(input), externalReference: nota.id };
  if (input.payment) body.payment = input.payment; else body.customer = input.customer;

  await registrarEvento(sb, { nota_id: nota.id, tipo: "ENVIO_SOLICITADO", status_novo: "PENDENTE_ENVIO", user_id: userId, detalhes: { origem } });

  let r;
  try {
    r = await asaasFetch("/invoices", { method: "POST", body: JSON.stringify(body) });
  } catch (e) {
    // Sem resposta: mantém pendente; a varredura procura por externalReference antes de nova tentativa.
    await registrarEvento(sb, { nota_id: nota.id, tipo: "ENVIO_SEM_RESPOSTA", mensagem: (e as Error).message, user_id: userId });
    return { ok: false, nota_id: nota.id, erro: "O Asaas não respondeu. A nota ficou pendente e será conferida automaticamente." };
  }
  if (!r.ok) {
    let msg = erroAsaas(r.data);
    if (erroDeNotaJaVinculada(msg))
      msg += " — Existe uma nota antiga ligada a esta cobrança no Asaas. Abra a nota com erro e use \"Emitir agora\" para reenviá-la, ou cancele-a e emita de novo.";
    await sb.from("fin_notas_fiscais").update({ status: "FALHA_ENVIO", erro: msg, updated_at: new Date().toISOString() }).eq("id", nota.id);
    await registrarEvento(sb, { nota_id: nota.id, tipo: "ENVIO_RECUSADO", status_anterior: "PENDENTE_ENVIO", status_novo: "FALHA_ENVIO", mensagem: msg, detalhes: { http: r.status }, user_id: userId });
    return { ok: false, nota_id: nota.id, erro: msg };
  }
  await sb.from("fin_notas_fiscais").update({ asaas_invoice_id: r.data.id }).eq("id", nota.id);
  await aplicarInvoice(sb, r.data, "AGENDADA", null, userId);
  // Emissão imediata (como no Emissor Nacional): antecipa a nota agendada (POST /invoices/{id}/authorize).
  // Se a antecipação falhar, a nota segue agendada no Asaas e o erro fica no histórico — nunca recria a nota.
  try {
    const a = await asaasFetch(`/invoices/${r.data.id}/authorize`, { method: "POST", body: "{}" });
    if (a.ok) {
      const ap = await aplicarInvoice(sb, a.data, "EMISSAO_IMEDIATA_SOLICITADA", null, userId);
      return { ok: true, nota_id: nota.id, status: ap.status };
    }
    await registrarEvento(sb, { nota_id: nota.id, asaas_invoice_id: r.data.id, tipo: "EMISSAO_IMEDIATA_RECUSADA", mensagem: erroAsaas(a.data), user_id: userId });
  } catch (e) {
    await registrarEvento(sb, { nota_id: nota.id, asaas_invoice_id: r.data.id, tipo: "EMISSAO_IMEDIATA_SEM_RESPOSTA", mensagem: (e as Error).message, user_id: userId });
  }
  return { ok: true, nota_id: nota.id, status: r.data.status };
}
