// Retorna o saldo atual da conta Asaas (GET /v3/finance/balance).
// Requer JWT do usuário autenticado e aprovado.

import { requireApprovedUser } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const ASAAS_BASE = "https://api.asaas.com/v3";
const ASAAS_API_KEY = Deno.env.get("ASAAS_API_KEY");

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

  if (!ASAAS_API_KEY) {
    return json({ error: "ASAAS_API_KEY não configurada", balance: null }, 200);
  }

  try {
    const res = await fetch(`${ASAAS_BASE}/finance/balance`, {
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "IntranetSCD/1.0",
        access_token: ASAAS_API_KEY,
      },
    });
    const text = await res.text();
    let data: any = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = { raw: text }; }

    if (!res.ok) {
      console.warn("[asaas-get-balance] upstream error", res.status, data);
      // fallback gracioso — não derruba o card
      return json({ ok: false, error: data?.errors?.[0]?.description || `HTTP ${res.status}`, balance: null }, 200);
    }

    // Asaas retorna { balance: number } ou { totalBalance: number } a depender da versão
    const balance = typeof data?.balance === "number"
      ? data.balance
      : typeof data?.totalBalance === "number"
        ? data.totalBalance
        : null;

    console.log("[asaas-get-balance] ok", balance);
    return json({ ok: true, balance, raw: data });
  } catch (e) {
    console.error("[asaas-get-balance] error", e);
    return json({ ok: false, error: String(e), balance: null }, 200);
  }
});
