// Edge function pública que recebe os webhooks do Asaas.
// Endpoint: https://txopfbocqaznnirfvbvh.supabase.co/functions/v1/asaas-webhook
//
// O Asaas envia eventos com header `asaas-access-token`. Validamos contra
// ASAAS_WEBHOOK_TOKEN. Se bater, registramos o evento e atualizamos a cobrança.
// Sempre respondemos 200 para o Asaas não reenfileirar.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { aplicarInvoice, emitirNota } from "../_shared/asaas-nfse.ts";
import { completarAutomatico } from "../_shared/nfse-endereco.ts";
import { depsEndereco, registrarPendenciaDeEndereco, vincularEnderecoANota } from "../_shared/nfse-endereco-deps.ts";
import { deveEmitirAutomatico } from "../_shared/nfse-regras.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, asaas-access-token",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const WEBHOOK_TOKEN = Deno.env.get("ASAAS_WEBHOOK_TOKEN");

const supabase = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false },
});

function ok(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function mapEventToStatus(eventType: string): string | null {
  switch (eventType) {
    case "PAYMENT_CREATED":
      return "PENDING";
    case "PAYMENT_AWAITING_RISK_ANALYSIS":
      return "AWAITING_RISK_ANALYSIS";
    case "PAYMENT_APPROVED_BY_RISK_ANALYSIS":
    case "PAYMENT_CONFIRMED":
      return "CONFIRMED";
    case "PAYMENT_RECEIVED":
    case "PAYMENT_RECEIVED_IN_CASH":
      return "RECEIVED";
    case "PAYMENT_OVERDUE":
      return "OVERDUE";
    case "PAYMENT_DELETED":
      return "DELETED";
    case "PAYMENT_REFUNDED":
    case "PAYMENT_REFUND_IN_PROGRESS":
      return "REFUNDED";
    case "PAYMENT_CHARGEBACK_REQUESTED":
    case "PAYMENT_CHARGEBACK_DISPUTE":
    case "PAYMENT_AWAITING_CHARGEBACK_REVERSAL":
      return "CHARGEBACK";
    case "PAYMENT_REPROVED_BY_RISK_ANALYSIS":
      return "REPROVED";
    default:
      return null;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  console.log("[asaas-webhook] received", req.method, req.url);

  if (req.method !== "POST") {
    return ok({ error: "Method not allowed" }, 405);
  }

  // Validação fail-closed: rejeita se o secret não estiver configurado
  // ou se o header `asaas-access-token` não bater. Nunca logamos o valor
  // recebido (nem parcial) porque é considerado secret.
  const incomingToken = req.headers.get("asaas-access-token");
  if (!WEBHOOK_TOKEN) {
    console.error(
      "[asaas-webhook] ASAAS_WEBHOOK_TOKEN not configured — REJECTING request"
    );
    return ok({ error: "Webhook not configured" }, 503);
  }
  if (incomingToken !== WEBHOOK_TOKEN) {
    console.warn("[asaas-webhook] invalid token");
    return ok({ error: "Invalid token" }, 401);
  }

  let payload: any;
  try {
    payload = await req.json();
  } catch (e) {
    console.error("[asaas-webhook] invalid JSON", e);
    return ok({ error: "Invalid JSON" }, 400);
  }

  const eventType: string = payload?.event ?? "UNKNOWN";
  const eventId: string | null = payload?.id ?? null;
  const payment = payload?.payment ?? {};
  const asaasPaymentId: string | null = payment?.id ?? null;

  console.log("[asaas-webhook] event", { eventType, eventId, asaasPaymentId });

  // Registra o evento (idempotência via event_id único)
  try {
    const { error: insertEventError } = await supabase
      .from("asaas_webhook_events")
      .insert({
        event_id: eventId,
        event_type: eventType,
        asaas_payment_id: asaasPaymentId,
        payload,
        processed: false,
      });

    if (insertEventError) {
      // Conflito de event_id = evento duplicado, OK
      if (insertEventError.code === "23505") {
        console.log("[asaas-webhook] duplicate event, ignoring", eventId);
        return ok({ ok: true, duplicate: true });
      }
      console.error("[asaas-webhook] failed to log event", insertEventError);
    }
  } catch (e) {
    console.error("[asaas-webhook] log error", e);
  }

  // Notas fiscais (NFS-e): eventos INVOICE_* não carregam `payment`.
  if (eventType.startsWith("INVOICE_")) {
    const inv = payload?.invoice;
    if (inv?.id) {
      try {
        // aplicarInvoice já guarda o PDF e prepara o envio ao cliente quando a nota passa para AUTORIZADA
        // (em try/catch e com limite de tempo, para nunca segurar nem quebrar o webhook).
        await aplicarInvoice(supabase, inv, eventType, eventId);
        await supabase.from("asaas_webhook_events").update({ processed: true }).eq("event_id", eventId);
      } catch (e) {
        console.error("[asaas-webhook] invoice error", e);
        return ok({ error: "invoice processing failed" }, 500);
      }
    }
    return ok({ ok: true });
  }

  // Atualiza a cobrança (upsert por asaas_id)
  if (asaasPaymentId) {
    let newStatus = mapEventToStatus(eventType) ?? payment.status ?? "PENDING";
    const PAGOS = ["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH"];
    const MORTOS = ["DELETED", "REFUNDED", "CHARGEBACK", "REPROVED"];
    const ABERTOS = ["pendente", "atrasado", "vencido", "a_vencer"];

    // Sanitiza nome: rejeita placeholders (—, -, null, cus_*, customer_*, vazio).
    const rawName = (payment.customerName ?? "").toString().trim();
    const isPlaceholder =
      !rawName ||
      ["—", "-", "–", "null", "NULL", "Cliente não identificado"].includes(rawName) ||
      /^cus_[0-9a-z]+$/i.test(rawName) ||
      /^customer_[0-9a-z]+$/i.test(rawName);
    const cleanName = isPlaceholder ? null : rawName;

    // Estado anterior (para histórico e idempotência de baixa)
    const { data: antes } = await supabase
      .from("asaas_charges")
      .select("status, customer_name")
      .eq("asaas_id", asaasPaymentId)
      .maybeSingle();

    // Eventos podem chegar fora de ordem ou ser reenviados: um PAYMENT_CREATED/OVERDUE/UPDATED ATRASADO
    // não pode rebaixar uma cobrança já PAGA para "em aberto" (o recebido sumiria e o valor pago seria zerado).
    // Cancelamentos/estornos reais (MORTOS) continuam valendo.
    if (
      antes?.status && PAGOS.includes(String(antes.status).toUpperCase()) && !PAGOS.includes(newStatus) &&
      !MORTOS.includes(newStatus) && eventType !== "PAYMENT_RECEIVED_IN_CASH_UNDONE"
    ) {
      console.warn("[asaas-webhook] evento fora de ordem ignorado (cobrança já paga)", { eventType, de: antes.status, para: newStatus });
      // Não regrava: o payload antigo traria payment_date/valor defasados e sobrescreveria os dados do pagamento.
      await supabase.from("asaas_webhook_events").update({ processed: true }).eq("event_id", eventId);
      return ok({ ok: true, ignored: "out_of_order" });
    }

    const update = {
      asaas_id: asaasPaymentId,
      asaas_customer_id: payment.customer ?? null,
      customer_name: cleanName ?? antes?.customer_name ?? null,
      billing_type: payment.billingType ?? "UNDEFINED",
      value: payment.value ?? 0,
      net_value: payment.netValue ?? null,
      due_date: payment.dueDate ?? new Date().toISOString().slice(0, 10),
      description: payment.description ?? null,
      external_reference: payment.externalReference ?? null,
      status: newStatus,
      last_synced_status: newStatus,
      last_sync_at: new Date().toISOString(),
      last_validated_at: new Date().toISOString(),
      generation_state: MORTOS.includes(newStatus) ? "CANCELADA" : "CONFIRMADA",
      gateway_missing: false,
      payment_date: payment.paymentDate ?? payment.confirmedDate ?? null,
      client_payment_date: payment.clientPaymentDate ?? null,
      // valor pago só existe quando a cobrança está paga (evita boleto pendente com "valor pago")
      paid_value: PAGOS.includes(newStatus) ? (payment.netValue ?? payment.value ?? null) : null,
      invoice_url: payment.invoiceUrl ?? null,
      bank_slip_url: payment.bankSlipUrl ?? null,
      transaction_receipt_url: payment.transactionReceiptUrl ?? null,
      pix_qr_code: payment.pix?.payload ?? payment.pixQrCode ?? null,
      pix_copia_cola: payment.pix?.payload ?? payment.pixQrCode ?? null,
      pix_qr_image: payment.pix?.encodedImage ?? null,
      bank_slip_barcode: payment.identificationField ?? payment.nossoNumero ?? null,
      digitable_line: payment.identificationField ?? null,
      raw_payload: payment,
    };

    try {
      const { error: upsertErr } = await supabase
        .from("asaas_charges")
        .upsert(update, { onConflict: "asaas_id" });

      if (upsertErr) {
        console.error("[asaas-webhook] upsert error", upsertErr);
      } else {
        // Histórico da mudança de status (idempotente: só quando muda)
        const { data: lanc } = await supabase
          .from("fin_lancamentos")
          .select("id, status, data_pagamento")
          .eq("asaas_charge_id", asaasPaymentId)
          .maybeSingle();

        if (antes?.status !== newStatus) {
          await supabase.from("asaas_charge_status_history").insert({
            asaas_id: asaasPaymentId,
            lancamento_id: lanc?.id ?? null,
            status_anterior: antes?.status ?? null,
            status_novo: newStatus,
            origem: "webhook",
            payment_date: payment.paymentDate ?? payment.confirmedDate ?? null,
            paid_value: payment.netValue ?? payment.value ?? null,
            payment_method: payment.billingType ?? null,
            transaction_id: asaasPaymentId,
            detalhes: { event_type: eventType, event_id: eventId },
          });
        }

        // Baixa automática (inclui dinheiro/RECEIVED_IN_CASH)
        if (PAGOS.includes(newStatus) && lanc && ABERTOS.includes(String(lanc.status))) {
          const pagamento =
            payment.paymentDate ??
            payment.clientPaymentDate ??
            payment.confirmedDate ??
            new Date().toISOString().slice(0, 10);
          const { error: baixaErr } = await supabase
            .from("fin_lancamentos")
            .update({
              status: "recebido",
              data_pagamento: lanc.data_pagamento || pagamento,
              updated_at: new Date().toISOString(),
            })
            .eq("id", lanc.id);
          if (baixaErr) {
            console.error("[asaas-webhook] baixa error", baixaErr.code);
          } else {
            await supabase.from("asaas_charge_status_history").insert({
              asaas_id: asaasPaymentId,
              lancamento_id: lanc.id,
              status_anterior: lanc.status,
              status_novo: "recebido",
              origem: "webhook:baixa",
              payment_date: pagamento,
              paid_value: payment.netValue ?? payment.value ?? null,
              payment_method: payment.billingType ?? null,
              transaction_id: asaasPaymentId,
            });
            await supabase
              .from("fin_inconsistencias")
              .update({ situacao: "resolvida", resolvido_em: new Date().toISOString() })
              .eq("asaas_id", asaasPaymentId)
              .eq("situacao", "aberta")
              .in("tipo", ["parcela_paga_pendente", "pagamento_sem_baixa"]);
          }
        }

        // Baixa em dinheiro desfeita no Asaas: a nota de baixa manual que ainda estava na fila sai dela.
        if (eventType === "PAYMENT_RECEIVED_IN_CASH_UNDONE" || MORTOS.includes(newStatus)) {
          try {
            await supabase.rpc("nfse_remover_da_fila", {
              p_lancamento_id: null, p_payment_id: asaasPaymentId, p_user_id: null,
              p_motivo: MORTOS.includes(newStatus) ? "A cobrança foi cancelada ou estornada no Asaas antes do envio da nota." : "A baixa foi desfeita no Asaas antes do envio da nota.",
            });
          } catch (e) {
            console.error("[asaas-webhook] nfse fila error", e);
          }
        }

        // Emissão automática de NFS-e (desligada por padrão; nunca bloqueia a baixa)
        if (PAGOS.includes(newStatus) && antes?.status !== newStatus) {
          try {
            const { data: cfg } = await supabase.from("fin_notas_config").select("*").eq("id", 1).maybeSingle();
            const { data: notas } = await supabase.from("fin_notas_fiscais").select("status").eq("asaas_payment_id", asaasPaymentId);
            const dec = deveEmitirAutomatico(cfg, newStatus, notas ?? []);
            // Cliente sem endereço no Asaas: completa com o ADVBox (CPF/CNPJ igual e dados completos) ou deixa o aviso em "Precisam de atenção".
            let enderecoOk = true;
            if (dec.emitir && payment.customer) {
              try {
                const e = await completarAutomatico(payment.customer, { userId: null }, depsEndereco(supabase, { aoVivo: true }));
                if (e.ok === false) {
                  enderecoOk = false;
                  await registrarPendenciaDeEndereco(supabase, {
                    payment: asaasPaymentId, customer: payment.customer, customer_name: update.customer_name ?? null, valor: Number(payment.value ?? 0),
                    data_efetiva: new Date().toLocaleDateString("sv-SE", { timeZone: "America/Fortaleza" }), motivo: e.motivo, cfg,
                  });
                }
              } catch (e) {
                console.error("[asaas-webhook] nfse endereço", (e as Error).message); // Asaas sem resposta: a emissão segue como antes
              }
            }
            if (dec.emitir && enderecoOk) {
              const r = await emitirNota(supabase, {
                payment: asaasPaymentId, customer: payment.customer ?? null, customer_name: update.customer_name,
                valor: Number(payment.value ?? 0), data_efetiva: new Date().toISOString().slice(0, 10),
                descricao: cfg.descricao_padrao, observacoes: cfg.observacoes_padrao,
                municipal_service_code: cfg.municipal_service_code, municipal_service_id: cfg.municipal_service_id,
                municipal_service_name: cfg.municipal_service_name, impostos: cfg.impostos,
              }, "automatica", null);
              if ((r as any).nota_id) await vincularEnderecoANota(supabase, payment.customer, (r as any).nota_id);
              console.log("[asaas-webhook] nfse auto", { ok: r.ok, erro: (r as any).erro ?? null });
            }
          } catch (e) {
            console.error("[asaas-webhook] nfse auto error", e);
          }
        }

        await supabase
          .from("asaas_webhook_events")
          .update({ processed: true })
          .eq("event_id", eventId);
      }
    } catch (e) {
      console.error("[asaas-webhook] upsert exception", e);
    }
  }

  // Sempre 200 para evitar reenfileiramento
  return ok({ ok: true });
});
