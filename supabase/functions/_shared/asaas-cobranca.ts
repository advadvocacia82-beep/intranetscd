// Núcleo compartilhado de confiabilidade das cobranças Asaas.
// Toda validação/impressão/reconciliação passa por aqui para que exista UMA
// única verdade: a cobrança precisa existir de verdade no Asaas.
//
// Nunca logamos dados sensíveis completos (CPF, linha digitável, Pix).

import { asaasLer } from "./asaas-leitura.ts";
import { traduzirErroPix } from "./pix-regras.ts";

export const PAID_GATEWAY = ["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH"];
export const DEAD_GATEWAY = ["DELETED", "REFUNDED", "CHARGEBACK", "REPROVED", "REFUND_REQUESTED"];
export const OPEN_LOCAL = ["pendente", "atrasado", "vencido", "a_vencer"];

/** Mascara identificadores em logs (mantém apenas o final). */
export function mask(v: unknown): string {
  const s = String(v ?? "");
  if (s.length <= 4) return "***";
  return `***${s.slice(-4)}`;
}

export interface GatewayCharge {
  found: boolean;
  status: number;
  payment: any | null;
}

/** Consulta a cobrança real pelo ID. 404 → found=false (cobrança inexistente). */
export async function buscarCobrancaGateway(asaasId: string): Promise<GatewayCharge> {
  const res = await asaasLer(`/payments/${encodeURIComponent(asaasId)}`);
  if (res.status === 404) return { found: false, status: 404, payment: null };
  if (!res.ok) {
    const err: any = new Error("Não foi possível consultar a cobrança no provedor financeiro.");
    err.gatewayStatus = res.status;
    throw err;
  }
  return { found: true, status: res.status, payment: res.data };
}

/** Linha digitável / código de barras do boleto (silencioso quando indisponível). */
export async function buscarLinhaDigitavel(asaasId: string) {
  try {
    const res = await asaasLer(`/payments/${encodeURIComponent(asaasId)}/identificationField`);
    if (!res.ok) return { identificationField: null, barCode: null };
    return {
      identificationField: res.data?.identificationField ?? null,
      barCode: res.data?.barCode ?? res.data?.nossoNumero ?? null,
    };
  } catch {
    return { identificationField: null, barCode: null };
  }
}

/** QR Code + Pix copia e cola. */
export async function buscarPix(asaasId: string) {
  try {
    const res = await asaasLer(`/payments/${encodeURIComponent(asaasId)}/pixQrCode`);
    if (!res.ok) return { payload: null, encodedImage: null };
    return {
      payload: res.data?.payload ?? null,
      encodedImage: res.data?.encodedImage ?? null,
    };
  } catch {
    return { payload: null, encodedImage: null };
  }
}

/**
 * QR Code dinâmico da PRÓPRIA cobrança, com validade e o motivo quando o Asaas recusa.
 * Nunca usa chave avulsa/estática: o Pix fica preso à cobrança e a baixa segue pelo webhook.
 */
export async function buscarPixDetalhado(asaasId: string) {
  const res = await asaasLer(`/payments/${encodeURIComponent(asaasId)}/pixQrCode`);
  if (!res.ok || !res.data?.payload || !res.data?.encodedImage) {
    const t = traduzirErroPix(res.status, res.data);
    return { ok: false, http: res.status, payload: null, encodedImage: null, expirationDate: null, corpo: res.data, codigo: t.codigo, mensagem: t.mensagem };
  }
  return {
    ok: true, http: res.status,
    payload: String(res.data.payload), encodedImage: String(res.data.encodedImage),
    expirationDate: res.data.expirationDate ? String(res.data.expirationDate) : null,
  };
}

export function estadoGeracao(statusGateway: string | null | undefined): string {
  const s = String(statusGateway ?? "").toUpperCase();
  if (DEAD_GATEWAY.includes(s)) return "CANCELADA";
  return "CONFIRMADA";
}

/** Grava/atualiza a cobrança no banco a partir do payload real do Asaas. */
export async function persistirCobranca(
  service: any,
  payment: any,
  extra: Record<string, unknown> = {},
) {
  const row: Record<string, unknown> = {
    asaas_id: payment.id,
    asaas_customer_id: payment.customer ?? null,
    billing_type: payment.billingType ?? "UNDEFINED",
    value: payment.value ?? 0,
    net_value: payment.netValue ?? null,
    due_date: payment.dueDate,
    description: payment.description ?? null,
    external_reference: payment.externalReference ?? null,
    status: payment.status ?? "PENDING",
    last_synced_status: payment.status ?? "PENDING",
    last_sync_at: new Date().toISOString(),
    last_validated_at: new Date().toISOString(),
    payment_date: payment.paymentDate ?? payment.confirmedDate ?? null,
    client_payment_date: payment.clientPaymentDate ?? null,
    invoice_url: payment.invoiceUrl ?? null,
    bank_slip_url: payment.bankSlipUrl ?? null,
    transaction_receipt_url: payment.transactionReceiptUrl ?? null,
    gateway_missing: false,
    generation_state: estadoGeracao(payment.status),
    raw_payload: payment,
    ...extra,
  };
  const { error } = await service.from("asaas_charges").upsert(row, { onConflict: "asaas_id" });
  if (error) throw error;
  return row;
}

/** Histórico de mudança de status — sempre com a origem da alteração. */
export async function registrarHistorico(
  service: any,
  entry: {
    asaas_id: string;
    lancamento_id?: string | null;
    status_anterior?: string | null;
    status_novo: string;
    origem: string;
    payment_date?: string | null;
    paid_value?: number | null;
    payment_method?: string | null;
    transaction_id?: string | null;
    detalhes?: Record<string, unknown> | null;
    created_by?: string | null;
  },
) {
  try {
    await service.from("asaas_charge_status_history").insert(entry);
  } catch (e) {
    console.warn("[asaas-cobranca] histórico não gravado", String(e));
  }
}

/** Registra inconsistência (idempotente: índice único de abertas por tipo+ids). */
export async function registrarInconsistencia(
  service: any,
  inc: Record<string, unknown>,
) {
  try {
    const { error } = await service.from("fin_inconsistencias").insert({ situacao: "aberta", ...inc });
    if (error && error.code !== "23505") {
      console.warn("[asaas-cobranca] inconsistência não gravada", error.code);
    }
  } catch (e) {
    console.warn("[asaas-cobranca] inconsistência erro", String(e));
  }
}

export async function resolverInconsistencias(service: any, asaasId: string, tipos: string[]) {
  try {
    await service
      .from("fin_inconsistencias")
      .update({ situacao: "resolvida", resolvido_em: new Date().toISOString() })
      .eq("asaas_id", asaasId)
      .eq("situacao", "aberta")
      .in("tipo", tipos);
  } catch { /* melhor esforço */ }
}

export interface ValidacaoCobranca {
  valida: boolean;
  pode_pagar: boolean;
  paga: boolean;
  motivos: string[];
  status_gateway: string | null;
  url: string | null;
  pix_copia_cola: string | null;
  pix_qr_image: string | null;
  linha_digitavel: string | null;
  due_date: string | null;
  value: number | null;
  billing_type: string | null;
}

/**
 * Valida a cobrança real no Asaas e sincroniza o banco.
 * Faz a baixa do lançamento quando o Asaas confirma pagamento.
 */
export async function validarCobranca(
  service: any,
  opts: {
    asaasId: string;
    lancamentoId?: string | null;
    origem: string;
    userId?: string | null;
  },
): Promise<ValidacaoCobranca> {
  const { asaasId, origem } = opts;
  const motivos: string[] = [];

  const { data: local } = await service
    .from("asaas_charges")
    .select("*")
    .eq("asaas_id", asaasId)
    .maybeSingle();

  const { data: lanc } = opts.lancamentoId
    ? await service
        .from("fin_lancamentos")
        .select("id, status, valor, data_vencimento, cliente_nome, asaas_charge_id")
        .eq("id", opts.lancamentoId)
        .maybeSingle()
    : await service
        .from("fin_lancamentos")
        .select("id, status, valor, data_vencimento, cliente_nome, asaas_charge_id")
        .eq("asaas_charge_id", asaasId)
        .maybeSingle();

  let gateway: GatewayCharge;
  try {
    gateway = await buscarCobrancaGateway(asaasId);
  } catch (e) {
    console.error("[validar-cobranca] erro de API", mask(asaasId), String(e));
    throw e;
  }

  if (!gateway.found) {
    console.warn("[validar-cobranca] cobrança inexistente no gateway", mask(asaasId));
    await service
      .from("asaas_charges")
      .update({
        gateway_missing: true,
        generation_state: "FALHA_NA_GERACAO",
        generation_error: "Cobrança não encontrada no provedor financeiro.",
        last_validated_at: new Date().toISOString(),
      })
      .eq("asaas_id", asaasId);
    await registrarInconsistencia(service, {
      tipo: "cobranca_inexistente",
      asaas_id: asaasId,
      lancamento_id: lanc?.id ?? null,
      cliente_nome: local?.customer_name ?? lanc?.cliente_nome ?? null,
      cliente_cpf_cnpj: local?.customer_cpf_cnpj ?? null,
      descricao: local?.description ?? null,
      vencimento: local?.due_date ?? null,
      valor_sistema: local?.value ?? lanc?.valor ?? null,
      status_sistema: lanc?.status ?? local?.status ?? null,
      status_gateway: "INEXISTENTE",
      divergencia: "Cobrança não existe no provedor financeiro",
    });
    return {
      valida: false,
      pode_pagar: false,
      paga: false,
      motivos: ["Esta cobrança não existe mais no provedor financeiro."],
      status_gateway: "INEXISTENTE",
      url: null,
      pix_copia_cola: null,
      pix_qr_image: null,
      linha_digitavel: null,
      due_date: local?.due_date ?? null,
      value: local?.value ?? null,
      billing_type: local?.billing_type ?? null,
    };
  }

  const p = gateway.payment;
  // Cobrança excluída no Asaas continua vindo no GET com o status antigo e
  // deleted:true — trata como DELETED para nunca ser enviada ao cliente.
  const statusGateway = p.deleted === true ? "DELETED" : String(p.status ?? "PENDING").toUpperCase();
  const paga = PAID_GATEWAY.includes(statusGateway);
  const morta = DEAD_GATEWAY.includes(statusGateway);

  // Boleto/Pix atualizados direto da fonte
  const querBoleto = ["BOLETO", "UNDEFINED"].includes(String(p.billingType ?? "").toUpperCase());
  const querPix = ["PIX", "UNDEFINED"].includes(String(p.billingType ?? "").toUpperCase());
  const [slip, pix] = await Promise.all([
    querBoleto && !morta ? buscarLinhaDigitavel(asaasId) : Promise.resolve({ identificationField: null, barCode: null }),
    querPix && !morta ? buscarPix(asaasId) : Promise.resolve({ payload: null, encodedImage: null }),
  ]);

  await persistirCobranca(service, p, {
    digitable_line: slip.identificationField,
    bank_slip_barcode: slip.barCode ?? p.identificationField ?? null,
    // Boleto não consulta Pix aqui: mantém o Pix já gerado pelo botão "Gerar Pix".
    pix_copia_cola: pix.payload ?? local?.pix_copia_cola ?? null,
    pix_qr_code: pix.payload ?? local?.pix_qr_code ?? null,
    pix_qr_image: pix.encodedImage ?? local?.pix_qr_image ?? null,
    paid_value: p.netValue ?? p.value ?? local?.paid_value ?? null,
    generation_error: null,
  });

  if (local && local.status !== statusGateway) {
    await registrarHistorico(service, {
      asaas_id: asaasId,
      lancamento_id: lanc?.id ?? null,
      status_anterior: local.status,
      status_novo: statusGateway,
      origem,
      payment_date: p.paymentDate ?? p.confirmedDate ?? null,
      paid_value: p.netValue ?? p.value ?? null,
      payment_method: p.billingType ?? null,
      transaction_id: p.id ?? null,
      detalhes: { credit_date: p.creditDate ?? null },
      created_by: opts.userId ?? null,
    });
  }

  // Divergências de valor/vencimento em relação à parcela
  if (lanc && Math.abs(Number(lanc.valor ?? 0) - Number(p.value ?? 0)) > 0.01) {
    motivos.push("O valor da cobrança está diferente do valor da parcela.");
    await registrarInconsistencia(service, {
      tipo: "valor_divergente",
      asaas_id: asaasId,
      lancamento_id: lanc.id,
      cliente_nome: lanc.cliente_nome ?? null,
      vencimento: p.dueDate ?? null,
      valor_sistema: lanc.valor ?? null,
      valor_gateway: p.value ?? null,
      status_sistema: lanc.status ?? null,
      status_gateway: statusGateway,
      divergencia: "Valor da parcela diferente do valor da cobrança",
    });
  }

  // Baixa automática quando o gateway confirma o pagamento
  if (paga && lanc && OPEN_LOCAL.includes(String(lanc.status))) {
    const pagamento = p.paymentDate ?? p.confirmedDate ?? new Date().toISOString().slice(0, 10);
    const { error: upErr } = await service
      .from("fin_lancamentos")
      .update({
        status: "recebido",
        data_pagamento: pagamento,
        updated_at: new Date().toISOString(),
      })
      .eq("id", lanc.id);
    if (!upErr) {
      await registrarHistorico(service, {
        asaas_id: asaasId,
        lancamento_id: lanc.id,
        status_anterior: lanc.status,
        status_novo: "recebido",
        origem: `${origem}:baixa`,
        payment_date: pagamento,
        paid_value: p.netValue ?? p.value ?? null,
        payment_method: p.billingType ?? null,
        transaction_id: p.id ?? null,
        detalhes: { credit_date: p.creditDate ?? null },
        created_by: opts.userId ?? null,
      });
      await resolverInconsistencias(service, asaasId, ["parcela_paga_pendente", "pagamento_sem_baixa"]);
    }
  }

  if (morta) motivos.push("Esta cobrança foi cancelada/estornada no provedor financeiro.");

  const vencida = !paga && !morta && String(p.dueDate ?? "") < new Date().toISOString().slice(0, 10);
  const url = p.invoiceUrl ?? p.bankSlipUrl ?? null;
  if (!url && !paga && !morta) motivos.push("O provedor não devolveu um link de pagamento para esta cobrança.");

  return {
    valida: !morta && gateway.found,
    // Vencida ainda é pagável no Asaas (atualiza boleto). Cancelada não.
    pode_pagar: !morta && !paga && !!url,
    paga,
    motivos: motivos.concat(vencida ? ["Cobrança vencida — o provedor emite a via atualizada."] : []),
    status_gateway: statusGateway,
    url,
    pix_copia_cola: pix.payload,
    pix_qr_image: pix.encodedImage,
    linha_digitavel: slip.identificationField,
    due_date: p.dueDate ?? null,
    value: p.value ?? null,
    billing_type: p.billingType ?? null,
  };
}
