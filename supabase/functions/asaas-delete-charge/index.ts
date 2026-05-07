// Exclui/cancela uma cobrança no Asaas e remove do banco local.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireApprovedUser } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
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

  try { await requireApprovedUser(req); }
  catch (resp) { if (resp instanceof Response) return resp; throw resp; }

  if (!ASAAS_API_KEY) return json({ error: "ASAAS_API_KEY não configurada" }, 500);

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
  const { asaas_id } = body || {};
  if (!asaas_id) return json({ error: "asaas_id é obrigatório" }, 400);

  console.log("[asaas-delete-charge] start", { asaas_id });

  // Tenta deletar no Asaas (ignora erro se já não existir)
  let asaasResult: any = null;
  try {
    const res = await fetch(`${ASAAS_BASE}/payments/${asaas_id}`, {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "IntranetSCD/1.0",
        access_token: ASAAS_API_KEY,
      },
    });
    const text = await res.text();
    try { asaasResult = text ? JSON.parse(text) : null; } catch { asaasResult = { raw: text }; }
    console.log("[asaas-delete-charge] asaas response", res.status, asaasResult);
    if (!res.ok && res.status !== 404) {
      return json({ error: "Falha ao excluir no Asaas", detail: asaasResult }, 400);
    }
  } catch (e) {
    console.warn("[asaas-delete-charge] asaas delete error", e);
  }

  // Remove do banco local
  const service = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } },
  );
  const { error: dbErr } = await service.from("asaas_charges").delete().eq("asaas_id", asaas_id);
  if (dbErr) return json({ error: dbErr.message }, 500);

  // Desvincula de fin_lancamentos se existir
  await service.from("fin_lancamentos").update({ asaas_charge_id: null }).eq("asaas_charge_id", asaas_id);

  return json({ ok: true, asaas: asaasResult });
});
