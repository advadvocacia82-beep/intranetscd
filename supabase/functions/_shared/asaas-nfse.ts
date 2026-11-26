// Operações de NFS-e no Asaas reaproveitando o cliente compartilhado (fila + backoff).
import { asaasFetch } from "./asaas-client.ts";
import { podeEmitirParaCobranca, statusDoEvento } from "./nfse-regras.ts";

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
  const { data: nota } = await sb.from("fin_notas_fiscais").select("id, status").eq("asaas_invoice_id", inv.id).maybeSingle();
  const novo = statusDoEvento(origemEvento, inv.status) ?? inv.status;
  const campos = {
    status: novo,
    numero: inv.number ?? null,
    pdf_url: inv.pdfUrl ?? null,
    xml_url: inv.xmlUrl ?? null,
    codigo_verificacao: inv.validationCode ?? null,
    erro: novo === "ERROR" || novo === "CANCELLATION_DENIED" ? (inv.statusDescription ?? "Erro informado pela prefeitura") : null,
    payload: inv,
    updated_at: new Date().toISOString(),
  };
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
  return { notaId, status: novo };
}

/** Emite nota com proteção contra duplicidade. Nunca reenvia sem antes consultar o Asaas. */
export async function emitirNota(sb: any, input: EmissaoInput, origem: "manual" | "automatica", userId: string | null) {
  if (input.payment) {
    const { data: existentes } = await sb.from("fin_notas_fiscais").select("id, status").eq("asaas_payment_id", input.payment);
    if (!podeEmitirParaCobranca(existentes ?? [])) {
      return { ok: false, duplicada: true, erro: "Esta cobrança já possui nota fiscal ativa." };
    }
    // Confere no Asaas se já existe nota para a cobrança (ex.: emitida no painel ou envio anterior sem resposta).
    const r = await asaasFetch(`/invoices?payment=${encodeURIComponent(input.payment)}&limit=20`);
    const ativa = (r.data?.data ?? []).find((i: any) => !["CANCELED", "ERROR"].includes(i.status));
    if (ativa) {
      const ap = await aplicarInvoice(sb, ativa, "IMPORTADA_DO_ASAAS", null, userId);
      return { ok: false, duplicada: true, nota_id: ap.notaId, erro: "O Asaas já possui nota ativa para esta cobrança; ela foi registrada aqui." };
    }
  }

  // 1) Registro pendente antes de chamar o Asaas (o índice único bloqueia corrida).
  const { data: nota, error: insErr } = await sb.from("fin_notas_fiscais").insert({
    asaas_payment_id: input.payment ?? null, asaas_customer_id: input.customer ?? null, customer_name: input.customer_name ?? null,
    origem, status: "PENDENTE_ENVIO", valor: input.valor, data_efetiva: input.data_efetiva, descricao_servico: input.descricao,
    observacoes: input.observacoes ?? null, municipal_service_code: input.municipal_service_code || null,
    municipal_service_id: input.municipal_service_id || null, municipal_service_name: input.municipal_service_name || null,
    impostos: input.impostos, criado_por: userId,
  }).select("id").single();
  if (insErr) {
    if (insErr.code === "23505") return { ok: false, duplicada: true, erro: "Esta cobrança já possui nota fiscal ativa." };
    throw new Error(insErr.message);
  }

  const body: Record<string, unknown> = {
    serviceDescription: input.descricao,
    observations: input.observacoes || input.descricao,
    externalReference: nota.id,
    value: input.valor,
    deductions: 0,
    effectiveDate: input.data_efetiva,
    taxes: input.impostos,
    updatePayment: false,
  };
  if (input.payment) body.payment = input.payment; else body.customer = input.customer;
  if (input.municipal_service_id) { body.municipalServiceId = input.municipal_service_id; body.municipalServiceName = input.municipal_service_name; }
  else { body.municipalServiceCode = input.municipal_service_code; body.municipalServiceName = input.municipal_service_name || input.descricao.slice(0, 100); }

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
    const msg = erroAsaas(r.data);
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
