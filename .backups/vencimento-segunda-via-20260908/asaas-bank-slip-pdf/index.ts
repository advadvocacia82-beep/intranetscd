// 2ª via da PARCELA — PDF do boleto de um único payment_id do Asaas.
//
// Regras (não afrouxar):
// - Nunca cria cobrança. Só consulta.
// - O identificador é o payment_id. Nada de buscar por nome/valor/vencimento/mês.
// - Consulta AO VIVO no Asaas antes de qualquer coisa; nada de link salvo antigo.
// - Bloqueia parcela paga, cancelada, excluída, estornada ou inexistente.
// - Cache do PDF é invalidado por assinatura (status + vencimento + valor + tipo),
//   então a virada do mês nunca devolve o PDF de outro estado da parcela.
// - Sem fallback para PDF antigo: se não der para obter o PDF atual, devolve erro.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireApprovedUser, corsHeaders } from "../_shared/auth.ts";
import { AsaasRateLimitError } from "../_shared/asaas-client.ts";
import { asaasLerBinario } from "../_shared/asaas-leitura.ts";
import {
  assinaturaParcela,
  avaliarParcela,
  buscarPayment,
  conferirIdentidade,
  hashCurto,
  logDocumento,
} from "../_shared/asaas-documento.ts";

const BUCKET = "asaas-booklets";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function pdfResponse(bytes: ArrayBuffer | Uint8Array, filename: string, cacheStatus: "HIT" | "MISS") {
  return new Response(bytes, {
    status: 200,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${filename}"`,
      "Cache-Control": "no-store",
      "X-Cache": cacheStatus,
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
    .select("id, asaas_id, customer_name, pdf_storage_path, pdf_fingerprint, installment_number")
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
      await service
        .from("asaas_charges")
        .update({
          gateway_missing: true,
          last_validated_at: new Date().toISOString(),
        })
        .eq("asaas_id", paymentId);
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

  // 3) Identidade: a cobrança precisa ser exatamente a parcela selecionada
  if (body?.expect) {
    const conf = conferirIdentidade(pago, body.expect);
    if (!conf.ok) {
      return bloquear(
        409,
        "DIVERGENCIA",
        `Não foi possível confirmar esta cobrança no Asaas (divergência de ${conf.divergencias.join(", ")}). Atualize a situação ou solicite a correção.`,
        { divergencias: conf.divergencias },
        avaliacao.status_gateway,
      );
    }
  }

  // 4) Atualiza os dados oficiais no banco (link atual, nunca sobrescrevendo outra parcela)
  const assinatura = assinaturaParcela(pago);
  const storagePath = `slip/${paymentId}-${hashCurto(assinatura)}.pdf`;
  try {
    await service
      .from("asaas_charges")
      .update({
        status: pago.status,
        due_date: String(pago.dueDate ?? "").slice(0, 10) || null,
        value: pago.value ?? null,
        invoice_url: pago.invoiceUrl ?? null,
        bank_slip_url: pago.bankSlipUrl ?? null,
        installment_id: pago.installment ?? null,
        gateway_missing: false,
        last_validated_at: new Date().toISOString(),
        last_synced_status: pago.status,
      })
      .eq("asaas_id", paymentId);
  } catch (e) {
    console.warn("[asaas-bank-slip-pdf] update local falhou", String(e));
  }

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

  // 5) Cache só vale para a assinatura atual da parcela
  if (local?.pdf_fingerprint === assinatura && local?.pdf_storage_path === storagePath) {
    try {
      const { data: blob } = await service.storage.from(BUCKET).download(storagePath);
      if (blob) {
        await logDocumento(service, {
          user_id: ctx.userId,
          operacao: "segunda_via",
          asaas_id: paymentId,
          lancamento_id: body?.lancamento_id ?? null,
          customer_name: local?.customer_name ?? null,
          due_date: String(pago.dueDate ?? "").slice(0, 10) || null,
          value: pago.value ?? null,
          status_gateway: avaliacao.status_gateway,
          resultado: "ok",
          motivo: "cache",
          duracao_ms: Date.now() - iniciou,
        });
        return pdfResponse(await blob.arrayBuffer(), safeFilename, "HIT");
      }
    } catch (e) {
      console.warn("[asaas-bank-slip-pdf] cache download falhou", String(e));
    }
  }

  // 6) Baixa o PDF atual da própria cobrança
  let pdfBytes: ArrayBuffer | null = null;
  try {
    const res = await asaasLerBinario(bankSlipUrl.replace("https://api.asaas.com/v3", ""), {
      method: "GET",
    });
    if (res.ok && res.headers.get("content-type")?.includes("application/pdf")) {
      pdfBytes = await res.arrayBuffer();
    } else {
      const direct = await fetch(bankSlipUrl, {
        headers: { Accept: "application/pdf", "User-Agent": "IntranetSCD/1.0" },
        redirect: "follow",
      });
      if (direct.ok && (direct.headers.get("content-type") ?? "").includes("application/pdf")) {
        pdfBytes = await direct.arrayBuffer();
      }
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

  try {
    await service.storage.from(BUCKET).upload(storagePath, new Uint8Array(pdfBytes), {
      contentType: "application/pdf",
      upsert: true,
    });
    await service
      .from("asaas_charges")
      .update({ pdf_storage_path: storagePath, pdf_fingerprint: assinatura })
      .eq("asaas_id", paymentId);
  } catch (e) {
    console.warn("[asaas-bank-slip-pdf] cache upload falhou", String(e));
  }

  await logDocumento(service, {
    user_id: ctx.userId,
    operacao: "segunda_via",
    asaas_id: paymentId,
    lancamento_id: body?.lancamento_id ?? null,
    customer_name: local?.customer_name ?? null,
    due_date: String(pago.dueDate ?? "").slice(0, 10) || null,
    value: pago.value ?? null,
    status_gateway: avaliacao.status_gateway,
    resultado: "ok",
    duracao_ms: Date.now() - iniciou,
  });

  return pdfResponse(pdfBytes, safeFilename, "MISS");
});
