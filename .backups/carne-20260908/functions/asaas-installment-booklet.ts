import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireApprovedUser, corsHeaders } from "../_shared/auth.ts";
import { asaasFetchBinary, AsaasRateLimitError } from "../_shared/asaas-client.ts";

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

  let body: { installment_id?: string; filename?: string; force_refresh?: boolean };
  try {
    body = await req.json();
  } catch {
    return json({ error: "JSON inválido" }, 400);
  }

  const installmentId = body?.installment_id?.trim();
  if (!installmentId) return json({ error: "installment_id é obrigatório" }, 400);

  const safeFilename = (body?.filename || `carne-${installmentId}.pdf`).replace(/[^a-zA-Z0-9._-]/g, "-");
  const storagePath = `${installmentId}.pdf`;
  const forceRefresh = body?.force_refresh === true;

  const service = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } },
  );

  // 1) Cache fresco
  if (!forceRefresh) {
    try {
      const { data: list } = await service.storage.from(BUCKET).list("", {
        search: storagePath,
        limit: 1,
      });
      const cached = list?.find((f) => f.name === storagePath);
      const createdAt = cached?.created_at ? new Date(cached.created_at).getTime() : 0;
      const fresh = cached && Date.now() - createdAt < CACHE_TTL_MS;

      if (cached && fresh) {
        const { data: blob, error } = await service.storage.from(BUCKET).download(storagePath);
        if (!error && blob) {
          const arr = await blob.arrayBuffer();
          console.log("[asaas-installment-booklet] cache HIT", installmentId);
          return pdfResponse(arr, safeFilename, "HIT");
        }
      }
    } catch (e) {
      console.warn("[asaas-installment-booklet] cache lookup failed", e);
    }
  }

  // 2) Asaas com fila/backoff
  try {
    const res = await asaasFetchBinary(
      `/installments/${encodeURIComponent(installmentId)}/paymentBook`,
      { method: "GET" },
    );

    if (!res.ok) {
      // Fallback stale
      try {
        const { data: blob } = await service.storage.from(BUCKET).download(storagePath);
        if (blob) {
          console.warn("[asaas-installment-booklet] returning stale cache after Asaas error", res.status);
          return pdfResponse(await blob.arrayBuffer(), safeFilename, "HIT");
        }
      } catch (_) { /* ignore */ }

      const contentType = res.headers.get("content-type") ?? "";
      let detail: unknown = null;
      if (contentType.includes("application/json")) {
        detail = await res.json().catch(() => null);
      } else {
        detail = await res.text().catch(() => null);
      }
      return json(
        { error: "Falha ao gerar PDF do carnê no Asaas", detail, status: res.status },
        res.status,
      );
    }

    const pdfBytes = await res.arrayBuffer();

    // 3) Persiste
    try {
      await service.storage.from(BUCKET).upload(storagePath, new Uint8Array(pdfBytes), {
        contentType: "application/pdf",
        upsert: true,
      });
    } catch (e) {
      console.warn("[asaas-installment-booklet] cache upload failed", e);
    }

    return pdfResponse(pdfBytes, safeFilename, "MISS");
  } catch (e) {
    if (e instanceof AsaasRateLimitError) {
      try {
        const { data: blob } = await service.storage.from(BUCKET).download(storagePath);
        if (blob) {
          return pdfResponse(await blob.arrayBuffer(), safeFilename, "HIT");
        }
      } catch (_) { /* ignore */ }
      return json(
        { error: "Limite temporário da API Asaas atingido. Estamos exibindo os últimos dados salvos. Tente atualizar novamente em alguns minutos." },
        429,
      );
    }
    throw e;
  }
});
