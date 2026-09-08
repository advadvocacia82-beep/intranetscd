// Retorna o PDF do boleto avulso (não-carnê) do Asaas com cache em Storage.
// Estratégia:
// - Tenta cache (bucket asaas-booklets, key = "slip/{paymentId}.pdf"), TTL 24h.
// - Em miss, busca em /payments/{id}/identificationField? não — usamos /v3/payments/{id}/bankSlipPdf via redirect ou bankSlipUrl?
//   A API REST Asaas expõe o PDF como GET binário em /payments/{id}/identificationField? Não.
//   O endpoint estável é o link `bankSlipUrl` do payment, que devolve HTML.
//   Para PDF binário direto: GET /payments/{id}/billingInfo? não.
//   Melhor caminho: usar /v3/payments/{id}/bankSlipPdf? Atualmente o método é
//   simplesmente baixar o `bankSlipUrl` (que entrega PDF quando Accept: application/pdf).
//   Mantemos isso aqui (server-side) para evitar bloqueios do navegador.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireApprovedUser, corsHeaders } from "../_shared/auth.ts";
import { asaasFetch, asaasFetchBinary, AsaasRateLimitError } from "../_shared/asaas-client.ts";

const BUCKET = "asaas-booklets";
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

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
      "Cache-Control": "private, max-age=86400",
      "X-Cache": cacheStatus,
    },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    await requireApprovedUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  let body: { payment_id?: string; filename?: string; force_refresh?: boolean };
  try {
    body = await req.json();
  } catch {
    return json({ error: "JSON inválido" }, 400);
  }

  const paymentId = body?.payment_id?.trim();
  if (!paymentId) {
    return json({ error: "payment_id é obrigatório" }, 400);
  }

  const safeFilename = (body?.filename || `boleto-${paymentId}.pdf`).replace(/[^a-zA-Z0-9._-]/g, "-");
  const storagePath = `slip/${paymentId}.pdf`;
  const forceRefresh = body?.force_refresh === true;

  const service = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } },
  );

  // 1) Cache
  if (!forceRefresh) {
    try {
      const { data: list } = await service.storage.from(BUCKET).list("slip", {
        search: `${paymentId}.pdf`,
        limit: 1,
      });
      const cached = list?.find((f) => f.name === `${paymentId}.pdf`);
      const createdAt = cached?.created_at ? new Date(cached.created_at).getTime() : 0;
      const fresh = cached && Date.now() - createdAt < CACHE_TTL_MS;
      if (cached && fresh) {
        const { data: blob, error } = await service.storage.from(BUCKET).download(storagePath);
        if (!error && blob) {
          const arr = await blob.arrayBuffer();
          console.log("[asaas-bank-slip-pdf] cache HIT", paymentId);
          return pdfResponse(arr, safeFilename, "HIT");
        }
      }
    } catch (e) {
      console.warn("[asaas-bank-slip-pdf] cache lookup failed", e);
    }
  }

  // 2) Tenta primeiro pelo pdf_storage_path salvo no banco (independe de TTL de listagem)
  let bankSlipUrl: string | null = null;
  let storedPath: string | null = null;
  try {
    const { data: chargeRow } = await service
      .from("asaas_charges")
      .select("bank_slip_url, pdf_storage_path")
      .eq("asaas_id", paymentId)
      .maybeSingle();
    bankSlipUrl = chargeRow?.bank_slip_url ?? null;
    storedPath = chargeRow?.pdf_storage_path ?? null;
  } catch (_) { /* ignore */ }

  if (!forceRefresh && storedPath) {
    try {
      const { data: blob } = await service.storage.from(BUCKET).download(storedPath);
      if (blob) {
        console.log("[asaas-bank-slip-pdf] DB-cache HIT", paymentId, storedPath);
        return pdfResponse(await blob.arrayBuffer(), safeFilename, "HIT");
      }
    } catch (_) { /* ignore */ }
  }

  // 3) Se não tiver, busca em /payments/{id}
  if (!bankSlipUrl) {
    try {
      const r = await asaasFetch(`/payments/${encodeURIComponent(paymentId)}`);
      if (r.ok) bankSlipUrl = r.data?.bankSlipUrl ?? null;
    } catch (e) {
      if (e instanceof AsaasRateLimitError) {
        // Sem URL e Asaas limitado → não tem como recuperar
        return json(
          { error: "Limite temporário da API Asaas atingido. Estamos exibindo os últimos dados salvos. Tente atualizar novamente em alguns minutos." },
          429,
        );
      }
      throw e;
    }
  }

  if (!bankSlipUrl) {
    return json({ error: "Cobrança não possui boleto disponível." }, 404);
  }

  // 4) Baixa o PDF (passando por fila/backoff)
  try {
    const res = await asaasFetchBinary(bankSlipUrl.replace("https://api.asaas.com/v3", ""), { method: "GET" });
    // Asaas pode redirecionar para um host de PDF; nesse caso usamos fetch direto
    let pdfBytes: ArrayBuffer | null = null;
    if (res.ok && res.headers.get("content-type")?.includes("application/pdf")) {
      pdfBytes = await res.arrayBuffer();
    } else {
      // Fallback: faz fetch direto do bankSlipUrl com Accept: application/pdf
      const direct = await fetch(bankSlipUrl, {
        headers: { Accept: "application/pdf", "User-Agent": "IntranetSCD/1.0" },
        redirect: "follow",
      });
      if (direct.ok) pdfBytes = await direct.arrayBuffer();
    }

    if (!pdfBytes) {
      // Fallback: serve cache antigo se existir
      try {
        const { data: blob } = await service.storage.from(BUCKET).download(storagePath);
        if (blob) {
          const arr = await blob.arrayBuffer();
          return pdfResponse(arr, safeFilename, "HIT");
        }
      } catch (_) { /* ignore */ }
      return json({ error: "Não foi possível obter o PDF do boleto." }, 502);
    }

    // 5) Persiste no cache
    try {
      await service.storage.from(BUCKET).upload(storagePath, new Uint8Array(pdfBytes), {
        contentType: "application/pdf",
        upsert: true,
      });
      await service.from("asaas_charges").update({ pdf_storage_path: storagePath }).eq("asaas_id", paymentId);
    } catch (e) {
      console.warn("[asaas-bank-slip-pdf] cache upload failed", e);
    }

    return pdfResponse(pdfBytes, safeFilename, "MISS");
  } catch (e) {
    if (e instanceof AsaasRateLimitError) {
      try {
        const { data: blob } = await service.storage.from(BUCKET).download(storagePath);
        if (blob) {
          const arr = await blob.arrayBuffer();
          return pdfResponse(arr, safeFilename, "HIT");
        }
      } catch (_) { /* ignore */ }
      return json({ error: e.message }, 429);
    }
    throw e;
  }
});
