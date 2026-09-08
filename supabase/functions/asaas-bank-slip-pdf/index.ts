// 2ª via da PARCELA — PDF do boleto de um único payment_id do Asaas.
//
// Regras (não afrouxar):
// - Nunca cria cobrança. Só consulta.
// - O identificador é o payment_id. Nada de buscar por nome/valor/vencimento/mês.
// - Consulta AO VIVO no Asaas antes de qualquer coisa; nada de link salvo antigo.
// - Bloqueia parcela paga, cancelada, excluída, estornada ou inexistente.
// - Sem cache e sem fallback: baixa sempre o PDF oficial da cobrança consultada.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireApprovedUser, corsHeaders } from "../_shared/auth.ts";
import { AsaasRateLimitError } from "../_shared/asaas-client.ts";
import { asaasLerBinario, asaasLerUrlBinario } from "../_shared/asaas-leitura.ts";
import {
  avaliarParcela,
  buscarPayment,
  conferirIdentidade,
  logDocumento,
  registrarInconsistencia,
} from "../_shared/asaas-documento.ts";


function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function pdfResponse(bytes: ArrayBuffer | Uint8Array, filename: string) {
  return new Response(bytes, {
    status: 200,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${filename}"`,
      "Cache-Control": "no-store",
      "X-Source": "asaas-live-payment-id",
    },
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
    filename?: string;
    lancamento_id?: string | null;
    expect?: { due_date?: string | null; value?: number | null; customer_id?: string | null };
  };
  try {
    body = await req.json();
  } catch {
    return json({ error: "JSON inválido" }, 400);
  }

  const paymentId = body?.payment_id?.trim();
  if (!paymentId) return json({ error: "payment_id é obrigatório" }, 400);

  const iniciou = Date.now();
  const safeFilename = (body?.filename || `boleto-${paymentId}.pdf`).replace(/[^a-zA-Z0-9._-]/g, "-");
  const service = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } },
  );

  const { data: local } = await service
    .from("asaas_charges")
    .select("id, asaas_id, asaas_customer_id, customer_name, installment_number, due_date, value")
    .eq("asaas_id", paymentId)
    .maybeSingle();

  const bloquear = async (
    status: number,
    codigo: string,
    mensagem: string,
    extra: Record<string, unknown> = {},
    statusGateway: string | null = null,
  ) => {
    await logDocumento(service, {
      user_id: ctx.userId,
      operacao: "segunda_via",
      asaas_id: paymentId,
      lancamento_id: body?.lancamento_id ?? null,
      customer_name: local?.customer_name ?? null,
      installment_number: local?.installment_number ?? null,
      status_gateway: statusGateway,
      resultado: "bloqueado",
      motivo: codigo,
      duracao_ms: Date.now() - iniciou,
    });
    return json({ error: mensagem, codigo, ...extra }, status);
  };

  // 1) Consulta ao vivo
  let payment: Record<string, any> | null;
  try {
    payment = await buscarPayment(paymentId);
  } catch (e) {
    if (e instanceof AsaasRateLimitError) {
      return bloquear(429, "ASAAS_INDISPONIVEL", e.message);
    }
    return bloquear(502, "ASAAS_ERRO", "Não foi possível confirmar esta cobrança no Asaas agora.");
  }

  // 2) Status e existência
  const avaliacao = avaliarParcela(payment);
  if (!avaliacao.pode_emitir) {
    if (avaliacao.codigo === "COBRANCA_INEXISTENTE") {
      await registrarInconsistencia(service, {
        tipo: "cobranca_inexistente",
        asaas_id: paymentId,
        lancamento_id: body?.lancamento_id ?? null,
        cliente_nome: local?.customer_name ?? null,
        divergencia: "Cobrança original não encontrada no Asaas — emissão bloqueada.",
      });
    }
    return bloquear(
      409,
      avaliacao.codigo!,
      avaliacao.mensagem!,
      {
        paga: avaliacao.paga,
        comprovante_url: payment?.transactionReceiptUrl ?? null,
        status_gateway: avaliacao.status_gateway,
      },
      avaliacao.status_gateway,
    );
  }

  const pago = payment!;
  const dueDate = String(pago.dueDate ?? "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
    await registrarInconsistencia(service, {
      tipo: "vencimento_invalido_asaas",
      asaas_id: paymentId,
      lancamento_id: body?.lancamento_id ?? null,
      cliente_nome: local?.customer_name ?? null,
      divergencia: "O Asaas não retornou um dueDate válido — emissão bloqueada.",
    });
    return bloquear(
      409,
      "VENCIMENTO_INVALIDO",
      "Não foi possível confirmar o vencimento original no Asaas. Nenhum boleto foi criado ou alterado.",
      {},
      avaliacao.status_gateway,
    );
  }

  // 3) Identidade: a cobrança precisa ser exatamente a parcela selecionada
  const esperado = body?.expect ?? {
    due_date: local?.due_date ?? null,
    value: local?.value == null ? null : Number(local.value),
    customer_id: local?.asaas_customer_id ?? null,
  };
  if (esperado.due_date || esperado.value != null || esperado.customer_id) {
    const conf = conferirIdentidade(pago, esperado);
    if (!conf.ok) {
      await registrarInconsistencia(service, {
        tipo: "divergencia_intranet_asaas",
        asaas_id: paymentId,
        lancamento_id: body?.lancamento_id ?? null,
        cliente_nome: local?.customer_name ?? null,
        vencimento: String(pago.dueDate ?? "").slice(0, 10) || null,
        valor_sistema: esperado.value ?? null,
        valor_gateway: pago.value ?? null,
        status_gateway: avaliacao.status_gateway,
        divergencia: `Divergência de ${conf.divergencias.join(", ")} — emissão bloqueada.`,
      });
      return bloquear(
        409,
        "DIVERGENCIA",
        `Não foi possível confirmar esta cobrança no Asaas (divergência de ${conf.divergencias.join(", ")}). Atualize a situação ou solicite a correção.`,
        { divergencias: conf.divergencias },
        avaliacao.status_gateway,
      );
    }
  }

  // 4) Usa exclusivamente os dados retornados ao vivo pelo Asaas.
  const bankSlipUrl: string | null = pago.bankSlipUrl ?? null;
  if (!bankSlipUrl) {
    return bloquear(
      409,
      "SEM_BOLETO",
      "Esta cobrança não possui boleto no Asaas (provavelmente é apenas Pix ou cartão).",
      {},
      avaliacao.status_gateway,
    );
  }

  // 5) Baixa o PDF oficial atual da própria cobrança.
  let pdfBytes: ArrayBuffer | null = null;
  try {
    const res = bankSlipUrl.startsWith("https://api.asaas.com/v3/")
      ? await asaasLerBinario(bankSlipUrl.replace("https://api.asaas.com/v3", ""))
      : await asaasLerUrlBinario(bankSlipUrl);
    if (res.ok && res.headers.get("content-type")?.includes("application/pdf")) {
      pdfBytes = await res.arrayBuffer();
    }
  } catch (e) {
    if (e instanceof AsaasRateLimitError) {
      return bloquear(429, "ASAAS_INDISPONIVEL", e.message, {}, avaliacao.status_gateway);
    }
    console.error("[asaas-bank-slip-pdf] download falhou", String(e));
  }

  if (!pdfBytes) {
    // Nunca servimos PDF antigo aqui: seria justamente o bug do boleto errado.
    return bloquear(
      502,
      "PDF_INDISPONIVEL",
      "O Asaas não devolveu o PDF atualizado deste boleto. Tente novamente em alguns instantes.",
      {},
      avaliacao.status_gateway,
    );
  }

  await logDocumento(service, {
    user_id: ctx.userId,
    operacao: "segunda_via",
    asaas_id: paymentId,
    lancamento_id: body?.lancamento_id ?? null,
    customer_name: local?.customer_name ?? null,
    due_date: dueDate,
    value: pago.value ?? null,
    status_gateway: avaliacao.status_gateway,
    resultado: "ok",
    duracao_ms: Date.now() - iniciou,
  });

  return pdfResponse(pdfBytes, safeFilename);
});
