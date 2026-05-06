// Lista transferências locais (com sync opcional do status no Asaas).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { requireApprovedUser, corsHeaders } from "../_shared/auth.ts";

const ASAAS_BASE = "https://api.asaas.com/v3";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  let auth;
  try {
    auth = await requireApprovedUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  const admin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );

  const url = new URL(req.url);
  const status = url.searchParams.get("status");
  const type = url.searchParams.get("type");
  const search = url.searchParams.get("search");
  const sync = url.searchParams.get("sync") === "1";
  const limit = Math.min(Number(url.searchParams.get("limit") || "200"), 500);

  // Sync opcional: atualiza status das pendentes no Asaas
  if (sync) {
    const apiKey = Deno.env.get("ASAAS_API_KEY");
    if (apiKey) {
      const { data: pendings } = await admin
        .from("asaas_transfers")
        .select("id, asaas_transfer_id")
        .in("status", ["PENDING", "BANK_PROCESSING"])
        .not("asaas_transfer_id", "is", null)
        .limit(50);
      for (const t of pendings || []) {
        try {
          const r = await fetch(`${ASAAS_BASE}/transfers/${t.asaas_transfer_id}`, {
            headers: { access_token: apiKey },
          });
          const d = await r.json();
          if (r.ok) {
            const mapped = d.status === "DONE" ? "DONE"
              : d.status === "BANK_PROCESSING" ? "BANK_PROCESSING"
              : d.status === "FAILED" ? "FAILED"
              : d.status === "CANCELLED" ? "CANCELLED"
              : "PENDING";
            await admin.from("asaas_transfers").update({
              status: mapped,
              effective_date: d.effectiveDate,
              raw_response: d,
            }).eq("id", t.id);
          }
        } catch (e) {
          console.error("[sync transfer]", t.asaas_transfer_id, e);
        }
      }
    }
  }

  let q = admin
    .from("asaas_transfers")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);

  if (status && status !== "ALL") q = q.eq("status", status);
  if (type && type !== "ALL") q = q.eq("transfer_type", type);
  if (search) q = q.or(`recipient_name.ilike.%${search}%,recipient_cpf_cnpj.ilike.%${search}%,description.ilike.%${search}%`);

  const { data, error } = await q;
  if (error) return json({ error: error.message }, 500);
  return json({ ok: true, transfers: data || [] });
});
