// Lista logs de pagamentos (eventos de transferências).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { requireApprovedUser, corsHeaders } from "../_shared/auth.ts";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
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

  const admin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );

  const url = new URL(req.url);
  const limit = Math.min(Number(url.searchParams.get("limit") || "200"), 500);
  const status = url.searchParams.get("status");

  let q = admin
    .from("asaas_payment_logs")
    .select("*, transfer:asaas_transfers(transfer_type, value, recipient_name, recipient_cpf_cnpj)")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (status && status !== "ALL") q = q.eq("status", status);

  const { data, error } = await q;
  if (error) return json({ error: error.message }, 500);
  return json({ ok: true, logs: data || [] });
});
