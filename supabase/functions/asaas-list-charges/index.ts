// Lista cobranças locais (com sync opcional do status atualizado no Asaas).
// Requer JWT.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { requireApprovedUser } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  // Onda 1 — guardião de autenticação centralizado
  try {
    await requireApprovedUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: authHeader } } }
  );
  const token = authHeader.replace("Bearer ", "");
  const { data: userData, error } = await supabase.auth.getUser(token);
  if (error || !userData?.user) return json({ error: "Unauthorized" }, 401);

  const url = new URL(req.url);
  const status = url.searchParams.get("status");
  const search = url.searchParams.get("search");
  const dateFrom = url.searchParams.get("date_from");
  const dateTo = url.searchParams.get("date_to");
  const limit = Math.min(Number(url.searchParams.get("limit") || "2000"), 5000);

  // Pagina de 1000 em 1000 com ordem estável (due_date + id): o PostgREST corta em 1000 linhas mesmo
  // com .limit() maior, e sem desempate linhas com o mesmo vencimento podem repetir ou sumir.
  const PAGE = 1000;
  const rows: any[] = [];
  for (let from = 0; from < limit; from += PAGE) {
    const to = Math.min(from + PAGE, limit) - 1;
    let q = supabase
      .from("asaas_charges")
      .select("*")
      .order("due_date", { ascending: false })
      .order("id", { ascending: true })
      .range(from, to);
    if (status && status !== "ALL") q = q.eq("status", status);
    if (search) q = q.ilike("customer_name", `%${search}%`);
    if (dateFrom) q = q.gte("due_date", dateFrom);
    if (dateTo) q = q.lte("due_date", dateTo);
    const { data, error: qErr } = await q;
    if (qErr) {
      console.error("[asaas-list-charges] query error", qErr);
      return json({ error: qErr.message }, 500);
    }
    rows.push(...(data ?? []));
    if (!data || data.length < to - from + 1) break;
  }

  return json({ ok: true, charges: rows, truncated: rows.length >= limit });
});
