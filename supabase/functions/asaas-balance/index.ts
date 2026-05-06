// Consulta saldo da conta Asaas.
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
  try {
    await requireApprovedUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  const apiKey = Deno.env.get("ASAAS_API_KEY");
  if (!apiKey) return json({ error: "ASAAS_API_KEY not configured" }, 500);

  try {
    const res = await fetch(`${ASAAS_BASE}/finance/balance`, {
      headers: { access_token: apiKey, "Content-Type": "application/json" },
    });
    const data = await res.json();
    if (!res.ok) {
      console.error("[asaas-balance] error", data);
      return json({ error: data?.errors?.[0]?.description || "Erro ao consultar saldo", details: data }, res.status);
    }
    return json({ ok: true, balance: data.balance ?? 0, raw: data });
  } catch (e: any) {
    console.error("[asaas-balance] exception", e);
    return json({ error: e.message }, 500);
  }
});
