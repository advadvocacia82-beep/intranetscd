// Atualiza uma cobrança no Asaas e sincroniza no banco local.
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

async function asaasFetch(path: string, init: RequestInit = {}) {
  const res = await fetch(`${ASAAS_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      "User-Agent": "IntranetSCD/1.0",
      access_token: ASAAS_API_KEY!,
      ...(init.headers || {}),
    },
  });
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = { raw: text }; }
  return { ok: res.ok, status: res.status, data };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try { await requireApprovedUser(req); }
  catch (resp) { if (resp instanceof Response) return resp; throw resp; }

  if (!ASAAS_API_KEY) return json({ error: "ASAAS_API_KEY não configurada" }, 500);

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Invalid JSON" }, 400); }

  const {
    asaas_id,
    customer_name,
    value,
    due_date,
    description,
    billing_type,
    observations,
    status, // só atualiza no banco local (Asaas controla seu fluxo)
  } = body || {};

  if (!asaas_id) return json({ error: "asaas_id é obrigatório" }, 400);

  console.log("[asaas-update-charge] start", { asaas_id });

  // Atualiza no Asaas
  const payload: any = {};
  if (value != null) payload.value = Number(value);
  if (due_date) payload.dueDate = due_date;
  if (description !== undefined) payload.description = description || null;
  if (billing_type) payload.billingType = billing_type;

  let asaasData: any = null;
  if (Object.keys(payload).length > 0) {
    const upd = await asaasFetch(`/payments/${asaas_id}`, {
      method: "POST", // Asaas usa POST para update
      body: JSON.stringify(payload),
    });
    if (!upd.ok) {
      console.error("[asaas-update-charge] asaas update failed", upd);
      return json({ error: "Falha ao atualizar no Asaas", detail: upd.data }, 400);
    }
    asaasData = upd.data;
  }

  // Atualiza no banco local
  const service = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } },
  );

  const updateRow: any = { updated_at: new Date().toISOString() };
  if (customer_name !== undefined) updateRow.customer_name = customer_name;
  if (value != null) updateRow.value = Number(value);
  if (due_date) updateRow.due_date = due_date;
  if (description !== undefined) updateRow.description = description || null;
  if (billing_type) updateRow.billing_type = billing_type;
  if (status) updateRow.status = status;
  if (asaasData) {
    updateRow.value = asaasData.value ?? updateRow.value;
    updateRow.due_date = asaasData.dueDate ?? updateRow.due_date;
    updateRow.status = asaasData.status ?? updateRow.status;
    updateRow.invoice_url = asaasData.invoiceUrl ?? null;
    updateRow.bank_slip_url = asaasData.bankSlipUrl ?? null;
    updateRow.raw_payload = asaasData;
  }

  // Observações: tenta gravar se a coluna existir; senão ignora
  if (observations !== undefined) {
    const { error: obsErr } = await service
      .from("asaas_charges")
      .update({ ...updateRow, observations })
      .eq("asaas_id", asaas_id);
    if (obsErr && /observations/i.test(obsErr.message)) {
      // coluna não existe — atualiza sem ela
      const { error: e2 } = await service
        .from("asaas_charges")
        .update(updateRow)
        .eq("asaas_id", asaas_id);
      if (e2) return json({ error: e2.message }, 500);
    } else if (obsErr) {
      return json({ error: obsErr.message }, 500);
    }
  } else {
    const { error: dbErr } = await service
      .from("asaas_charges")
      .update(updateRow)
      .eq("asaas_id", asaas_id);
    if (dbErr) return json({ error: dbErr.message }, 500);
  }

  return json({ ok: true, asaas: asaasData });
});
