// CONFERÊNCIA DA COBRANÇA — somente leitura.
//
// Serve à janela "Confirme a cobrança" antes de abrir/baixar/imprimir a 2ª via.
// - Identificador único: payment_id. Nunca busca por nome/CPF/valor/vencimento/mês.
// - Usa exclusivamente GET na API do Asaas (trava em _shared/asaas-leitura.ts).
// - Nunca cria, altera, cancela cobrança nem envia e-mail/WhatsApp/notificação.
// - Cobrança inexistente ou divergente: bloqueia e registra em Inconsistências.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireApprovedUser, corsHeaders } from "../_shared/auth.ts";
import { AsaasRateLimitError } from "../_shared/asaas-client.ts";
import {
  avaliarParcela,
  buscarCustomer,
  buscarPayment,
  conferirIdentidade,
  cpfMascarado,
  logDocumento,
  registrarInconsistencia,
} from "../_shared/asaas-documento.ts";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  let ctx;
  try {
    ctx = await requireApprovedUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  let body: {
    payment_id?: string;
    lancamento_id?: string | null;
    expect?: { due_date?: string | null; value?: number | null; customer_id?: string | null } | null;
  };
  try {
    body = await req.json();
  } catch {
    return json({ error: "JSON inválido" }, 400);
  }

  const paymentId = body?.payment_id?.trim();
  if (!paymentId) return json({ error: "payment_id é obrigatório" }, 400);

  const iniciou = Date.now();
  const service = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } },
  );

  const { data: local } = await service
    .from("asaas_charges")
    .select(
      "asaas_id, asaas_customer_id, customer_name, customer_cpf_cnpj, installment_number, installment_count, installment_id, external_reference, value, due_date, status, description",
    )
    .eq("asaas_id", paymentId)
    .maybeSingle();

  let payment: Record<string, any> | null;
  try {
    payment = await buscarPayment(paymentId);
  } catch (e) {
    if (e instanceof AsaasRateLimitError) {
      return json({ error: e.message, codigo: "ASAAS_INDISPONIVEL" }, 429);
    }
    return json(
      { error: "Não foi possível consultar esta cobrança no Asaas agora.", codigo: "ASAAS_ERRO" },
      502,
    );
  }

  if (!payment?.id) {
    await registrarInconsistencia(service, {
      tipo: "cobranca_inexistente",
      asaas_id: paymentId,
      lancamento_id: body?.lancamento_id ?? null,
      cliente_nome: local?.customer_name ?? null,
      descricao: local?.description ?? null,
      vencimento: local?.due_date ?? null,
      valor_sistema: local?.value ?? null,
      status_sistema: local?.status ?? null,
      divergencia: "Cobrança não encontrada no Asaas — emissão bloqueada, nada foi criado.",
    });
    await logDocumento(service, {
      user_id: ctx.userId,
      operacao: "segunda_via",
      asaas_id: paymentId,
      lancamento_id: body?.lancamento_id ?? null,
      customer_name: local?.customer_name ?? null,
      resultado: "bloqueado",
      motivo: "COBRANCA_INEXISTENTE",
      duracao_ms: Date.now() - iniciou,
    });
    return json(
      {
        error:
          "Esta cobrança não existe no Asaas. Nenhum boleto foi criado ou alterado. O registro foi enviado para Inconsistências.",
        codigo: "COBRANCA_INEXISTENTE",
      },
      409,
    );
  }

  const avaliacao = avaliarParcela(payment);
  const cliente = payment.customer ? await buscarCustomer(String(payment.customer)) : null;

  const esperado = body?.expect ?? {
    due_date: local?.due_date ?? null,
    value: local?.value == null ? null : Number(local.value),
    customer_id: local?.asaas_customer_id ?? null,
  };
  const conferencia = conferirIdentidade(payment, esperado);

  if (!conferencia.ok) {
    await registrarInconsistencia(service, {
      tipo: "divergencia_intranet_asaas",
      asaas_id: paymentId,
      lancamento_id: body?.lancamento_id ?? null,
      cliente_nome: cliente?.name ?? local?.customer_name ?? null,
      descricao: payment.description ?? null,
      vencimento: String(payment.dueDate ?? "").slice(0, 10) || null,
      valor_sistema: esperado?.value ?? local?.value ?? null,
      valor_gateway: payment.value ?? null,
      status_sistema: local?.status ?? null,
      status_gateway: String(payment.status ?? "") || null,
      divergencia: `Divergência de ${conferencia.divergencias.join(", ")}.`,
    });
  }

  const dueDate = String(payment.dueDate ?? "").slice(0, 10) || null;
  const originalDueDate = String(payment.originalDueDate ?? payment.dueDate ?? "").slice(0, 10) || null;

  await logDocumento(service, {
    user_id: ctx.userId,
    operacao: "segunda_via",
    asaas_id: paymentId,
    lancamento_id: body?.lancamento_id ?? null,
    customer_name: cliente?.name ?? local?.customer_name ?? null,
    installment_number: Number(payment.installmentNumber ?? local?.installment_number ?? 0) || null,
    due_date: dueDate,
    value: payment.value ?? null,
    status_gateway: String(payment.status ?? "") || null,
    resultado: conferencia.ok && avaliacao.pode_emitir && Boolean(dueDate) ? "ok" : "bloqueado",
    motivo: !dueDate ? "VENCIMENTO_INVALIDO" : conferencia.ok ? (avaliacao.codigo ?? "conferencia") : "DIVERGENCIA",
    duracao_ms: Date.now() - iniciou,
  });

  return json({
    payment_id: payment.id,
    cliente_nome: cliente?.name ?? local?.customer_name ?? null,
    cliente_cpf_mascarado: cpfMascarado(cliente?.cpfCnpj ?? local?.customer_cpf_cnpj),
    contrato: payment.description ?? local?.description ?? null,
    external_reference: payment.externalReference ?? local?.external_reference ?? null,
    installment_id: payment.installment ?? local?.installment_id ?? null,
    parcela_numero: payment.installmentNumber ?? local?.installment_number ?? null,
    parcela_total: local?.installment_count ?? null,
    valor: payment.value ?? null,
    vencimento: dueDate,
    vencimento_original: originalDueDate,
    status_gateway: String(payment.status ?? "") || null,
    billing_type: payment.billingType ?? null,
    tem_boleto: Boolean(payment.bankSlipUrl),
    invoice_url: payment.invoiceUrl ?? null,
    comprovante_url: payment.transactionReceiptUrl ?? null,
    paga: avaliacao.paga,
    pode_emitir: avaliacao.pode_emitir && conferencia.ok && Boolean(dueDate),
    bloqueio: !dueDate ? "VENCIMENTO_INVALIDO" : avaliacao.pode_emitir ? null : avaliacao.codigo ?? null,
    mensagem: !dueDate ? "Não foi possível confirmar o vencimento original no Asaas. Nenhum boleto foi criado ou alterado." : avaliacao.mensagem ?? null,
    divergencias: conferencia.divergencias,
    vencimento_local: local?.due_date ?? esperado?.due_date ?? null,
    valor_local: local?.value ?? esperado?.value ?? null,
  });
});
