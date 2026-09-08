// CARNÊ COMPLETO — PDF único com todas as parcelas válidas do mesmo carnê.
//
// Regras (não afrouxar):
// - Nunca cria cobrança.
// - O carnê é resolvido AO VIVO a partir do payment_id selecionado (nada de
//   installment guardado no cache local, que pode estar desatualizado).
// - Todas as parcelas precisam ser do MESMO cliente; caso contrário bloqueia.
// - Cache invalidado por assinatura do conjunto de parcelas (status/vencimento/valor),
//   então a virada do mês nunca devolve um carnê velho.
// - Sem fallback para PDF antigo.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireApprovedUser, corsHeaders } from "../_shared/auth.ts";
import { AsaasRateLimitError } from "../_shared/asaas-client.ts";
import { asaasLerBinario } from "../_shared/asaas-leitura.ts";
import {
  assinaturaCarne,
  buscarPayment,
  hashCurto,
  listarParcelasCarne,
  logDocumento,
} from "../_shared/asaas-documento.ts";
import { DEAD_GATEWAY } from "../_shared/asaas-cobranca.ts";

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
    installment_id?: string;
    filename?: string;
    lancamento_id?: string | null;
  };
  try {
    body = await req.json();
  } catch {
    return json({ error: "JSON inválido" }, 400);
  }

  const paymentId = body?.payment_id?.trim() || "";
  let installmentId = body?.installment_id?.trim() || "";
  if (!paymentId && !installmentId) {
    return json({ error: "payment_id (parcela do carnê) é obrigatório" }, 400);
  }

  const iniciou = Date.now();
  const service = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } },
  );

  const bloquear = async (status: number, codigo: string, mensagem: string) => {
    await logDocumento(service, {
      user_id: ctx.userId,
      operacao: "carne",
      asaas_id: paymentId || null,
      installment_id: installmentId || null,
      lancamento_id: body?.lancamento_id ?? null,
      resultado: "bloqueado",
      motivo: codigo,
      duracao_ms: Date.now() - iniciou,
    });
    return json({ error: mensagem, codigo }, status);
  };

  // 1) Resolve o carnê ao vivo pela parcela selecionada
  if (paymentId) {
    let payment: Record<string, any> | null;
    try {
      payment = await buscarPayment(paymentId);
    } catch (e) {
      if (e instanceof AsaasRateLimitError) return bloquear(429, "ASAAS_INDISPONIVEL", e.message);
      return bloquear(502, "ASAAS_ERRO", "Não foi possível consultar o carnê no Asaas agora.");
    }
    if (!payment?.id) {
      return bloquear(
        409,
        "COBRANCA_INEXISTENTE",
        "Não foi possível confirmar esta cobrança no Asaas. Atualize a situação ou solicite a correção.",
      );
    }
    if (!payment.installment) {
      return bloquear(
        409,
        "SEM_CARNE",
        "Esta cobrança não pertence a um carnê parcelado no Asaas — use a 2ª via da parcela.",
      );
    }
    installmentId = String(payment.installment);
  }

  // 2) Lista as parcelas reais do carnê e valida que são do mesmo cliente
  let parcelas: Record<string, any>[];
  try {
    parcelas = await listarParcelasCarne(installmentId);
  } catch (e) {
    if (e instanceof AsaasRateLimitError) return bloquear(429, "ASAAS_INDISPONIVEL", e.message);
    return bloquear(502, "ASAAS_ERRO", "Não foi possível listar as parcelas do carnê no Asaas.");
  }

  const validas = parcelas.filter(
    (p) => !DEAD_GATEWAY.includes(String(p.status ?? "").toUpperCase()) && p.deleted !== true,
  );
  if (validas.length === 0) {
    return bloquear(409, "CARNE_VAZIO", "Este carnê não possui parcelas válidas no Asaas.");
  }
  const clientes = new Set(validas.map((p) => String(p.customer ?? "")));
  if (clientes.size > 1) {
    return bloquear(
      409,
      "CARNE_INCONSISTENTE",
      "As parcelas deste carnê estão vinculadas a clientes diferentes no Asaas. Corrija antes de imprimir.",
    );
  }

  // 3) Guarda a identificação do carnê nas cobranças locais (idempotente)
  const total = validas.length;
  const ordenadas = [...validas].sort((a, b) =>
    String(a.dueDate ?? "").localeCompare(String(b.dueDate ?? "")),
  );
  for (let i = 0; i < ordenadas.length; i += 1) {
    const p = ordenadas[i];
    try {
      await service
        .from("asaas_charges")
        .update({
          installment_id: installmentId,
          installment_number: Number(p.installmentNumber ?? i + 1),
          installment_count: total,
        })
        .eq("asaas_id", p.id);
    } catch (e) {
      console.warn("[asaas-installment-booklet] update parcela falhou", String(e));
    }
  }

  const assinatura = assinaturaCarne(ordenadas);
  const storagePath = `book/${installmentId}-${hashCurto(assinatura)}.pdf`;
  const safeFilename = (body?.filename || `carne-${installmentId}.pdf`).replace(
    /[^a-zA-Z0-9._-]/g,
    "-",
  );

  // 4) Cache válido apenas para a assinatura atual
  try {
    const { data: blob } = await service.storage.from(BUCKET).download(storagePath);
    if (blob) {
      await logDocumento(service, {
        user_id: ctx.userId,
        operacao: "carne",
        asaas_id: paymentId || null,
        installment_id: installmentId,
        lancamento_id: body?.lancamento_id ?? null,
        installment_number: total,
        resultado: "ok",
        motivo: "cache",
        duracao_ms: Date.now() - iniciou,
      });
      return pdfResponse(await blob.arrayBuffer(), safeFilename, "HIT");
    }
  } catch (_) {
    /* cache miss */
  }

  // 5) PDF oficial do carnê na API do Asaas
  let pdfBytes: ArrayBuffer | null = null;
  try {
    const res = await asaasLerBinario(
      `/installments/${encodeURIComponent(installmentId)}/paymentBook`,
      { method: "GET" },
    );
    if (res.ok && (res.headers.get("content-type") ?? "").includes("application/pdf")) {
      pdfBytes = await res.arrayBuffer();
    } else {
      console.error("[asaas-installment-booklet] resposta inesperada", res.status);
    }
  } catch (e) {
    if (e instanceof AsaasRateLimitError) return bloquear(429, "ASAAS_INDISPONIVEL", e.message);
    console.error("[asaas-installment-booklet] erro", String(e));
  }

  if (!pdfBytes) {
    return bloquear(
      502,
      "PDF_INDISPONIVEL",
      "O Asaas não devolveu o PDF atualizado deste carnê. Tente novamente em alguns instantes.",
    );
  }

  try {
    await service.storage.from(BUCKET).upload(storagePath, new Uint8Array(pdfBytes), {
      contentType: "application/pdf",
      upsert: true,
    });
  } catch (e) {
    console.warn("[asaas-installment-booklet] cache upload falhou", String(e));
  }

  await logDocumento(service, {
    user_id: ctx.userId,
    operacao: "carne",
    asaas_id: paymentId || null,
    installment_id: installmentId,
    lancamento_id: body?.lancamento_id ?? null,
    installment_number: total,
    resultado: "ok",
    duracao_ms: Date.now() - iniciou,
  });

  return pdfResponse(pdfBytes, safeFilename, "MISS");
});
