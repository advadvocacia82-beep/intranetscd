import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireApprovedUser, corsHeaders } from "../_shared/auth.ts";

const ASAAS_BASE = "https://api.asaas.com/v3";
const ASAAS_API_KEY = Deno.env.get("ASAAS_API_KEY");
const BUCKET = "asaas-booklets";
// TTL do cache (24h). Após esse período, refazemos a busca para refletir alterações no carnê.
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

  if (!ASAAS_API_KEY) {
    return json({ error: "ASAAS_API_KEY não configurada" }, 500);
  }

  let body: { installment_id?: string; filename?: string; force_refresh?: boolean };
  try {
    body = await req.json();
  } catch {
    return json({ error: "JSON inválido" }, 400);
  }

  const installmentId = body?.installment_id?.trim();
  if (!installmentId) {
    return json({ error: "installment_id é obrigatório" }, 400);
  }

  const safeFilename = (body?.filename || `carne-${installmentId}.pdf`).replace(/[^a-zA-Z0-9._-]/g, "-");
  const storagePath = `${installmentId}.pdf`;
  const forceRefresh = body?.force_refresh === true;

  const service = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } },
  );

  // 1) Tenta cache no Storage (a menos que force_refresh)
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

  // 2) Busca no Asaas
  console.log("[asaas-installment-booklet] cache MISS, fetching", installmentId);
  const asaasRes = await fetch(
    `${ASAAS_BASE}/installments/${encodeURIComponent(installmentId)}/paymentBook`,
    {
      method: "GET",
      headers: {
        access_token: ASAAS_API_KEY,
        Accept: "application/pdf",
        "User-Agent": "IntranetSCD/1.0",
      },
    },
  );

  if (!asaasRes.ok) {
    const contentType = asaasRes.headers.get("content-type") ?? "";
    let detail: unknown = null;
    if (contentType.includes("application/json")) {
      detail = await asaasRes.json().catch(() => null);
    } else {
      detail = await asaasRes.text().catch(() => null);
    }

    // Fallback: se Asaas falhou (ex.: 429) mas temos cache antigo, devolve cache antigo
    try {
      const { data: blob } = await service.storage.from(BUCKET).download(storagePath);
      if (blob) {
        const arr = await blob.arrayBuffer();
        console.warn("[asaas-installment-booklet] returning stale cache after Asaas error", asaasRes.status);
        return pdfResponse(arr, safeFilename, "HIT");
      }
    } catch (_e) { /* ignore */ }

    return json(
      { error: "Falha ao gerar PDF do carnê no Asaas", detail, status: asaasRes.status },
      asaasRes.status,
    );
  }

  const pdfBytes = await asaasRes.arrayBuffer();

  // 3) Guarda no cache (best-effort)
  try {
    const { error: upErr } = await service.storage.from(BUCKET).upload(
      storagePath,
      new Uint8Array(pdfBytes),
      { contentType: "application/pdf", upsert: true },
    );
    if (upErr) console.warn("[asaas-installment-booklet] cache upload failed", upErr);
  } catch (e) {
    console.warn("[asaas-installment-booklet] cache upload exception", e);
  }

  return pdfResponse(pdfBytes, safeFilename, "MISS");
});
