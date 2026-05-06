// Cron diário de cobrança automática.
// - Para cada cobrança elegível em asaas_charges, envia mensagem WhatsApp via Z-API.
// - Idempotente via tabela asaas_collection_messages (constraint UNIQUE por asaas_id+message_type).
// Pode ser invocada manualmente para uma cobrança específica via body { asaas_id, message_type }.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { renderTemplate, formatBRL, formatDateBR, type CollectionType } from "../_shared/asaas-templates.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

const ZAPI_INSTANCE_ID = Deno.env.get("ZAPI_INSTANCE_ID");
const ZAPI_TOKEN = Deno.env.get("ZAPI_TOKEN");
const ZAPI_CLIENT_TOKEN = Deno.env.get("ZAPI_CLIENT_TOKEN");

function formatPhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let p = raw.replace(/\D/g, "");
  if (!p) return null;
  if (!p.startsWith("55")) p = "55" + p;
  return p;
}

async function sendWhatsApp(phone: string, message: string): Promise<{ ok: boolean; detail: any }> {
  if (!ZAPI_INSTANCE_ID || !ZAPI_TOKEN || !ZAPI_CLIENT_TOKEN) {
    return { ok: false, detail: "Z-API não configurado" };
  }
  const url = `https://api.z-api.io/instances/${ZAPI_INSTANCE_ID}/token/${ZAPI_TOKEN}/send-text`;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Client-Token": ZAPI_CLIENT_TOKEN },
      body: JSON.stringify({ phone, message }),
    });
    const text = await res.text();
    let data: any; try { data = JSON.parse(text); } catch { data = { raw: text }; }
    return { ok: res.ok, detail: data };
  } catch (e) {
    return { ok: false, detail: String(e) };
  }
}

function todayYMD(): string {
  return new Date().toISOString().slice(0, 10);
}
function ymdMinusDays(n: number): string {
  return new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const service = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } }
  );

  // Suporte a invocação manual para 1 cobrança
  let manual: { asaas_id?: string; message_type?: CollectionType } = {};
  if (req.method === "POST") {
    try { manual = await req.json(); } catch { /* ignore */ }
  }

  const today = todayYMD();
  const d1 = ymdMinusDays(1);
  const d3 = ymdMinusDays(3);
  const d7 = ymdMinusDays(7);

  // Carrega cobranças candidatas
  let charges: any[] = [];
  if (manual.asaas_id) {
    const { data } = await service
      .from("asaas_charges")
      .select("*")
      .eq("asaas_id", manual.asaas_id)
      .limit(1);
    charges = data || [];
  } else {
    const { data, error } = await service
      .from("asaas_charges")
      .select("*")
      .in("status", ["PENDING", "OVERDUE", "UNDEFINED"])
      .in("due_date", [today, d1, d3, d7]);
    if (error) {
      console.error("[asaas-collection-cron] query error", error);
      return json({ error: error.message }, 500);
    }
    charges = data || [];
  }

  console.log("[asaas-collection-cron] candidates", charges.length);

  const results: any[] = [];

  for (const c of charges) {
    let type: CollectionType | null = null;
    if (manual.message_type) {
      type = manual.message_type;
    } else if (c.due_date === today && (c.status === "PENDING" || c.status === "UNDEFINED")) {
      type = "INITIAL";
    } else if (c.due_date === d1 && c.status === "OVERDUE") {
      type = "REMINDER_D1";
    } else if (c.due_date === d3 && c.status === "OVERDUE") {
      type = "REMINDER_D3";
    } else if (c.due_date === d7 && c.status === "OVERDUE") {
      type = "REMINDER_D7";
    }
    if (!type) continue;

    const phone = formatPhone(c.customer_phone);
    if (!phone) {
      results.push({ asaas_id: c.asaas_id, type, skipped: "sem telefone" });
      continue;
    }

    // Idempotência: para tipos !=MANUAL, verifica se já enviou
    if (type !== "MANUAL") {
      const { data: existing } = await service
        .from("asaas_collection_messages")
        .select("id")
        .eq("asaas_id", c.asaas_id)
        .eq("message_type", type)
        .limit(1);
      if (existing && existing.length > 0) {
        results.push({ asaas_id: c.asaas_id, type, skipped: "já enviado" });
        continue;
      }
    }

    const message = renderTemplate(type, {
      nome: c.customer_name || "Cliente",
      valor: formatBRL(c.value),
      vencimento: formatDateBR(c.due_date),
      link: c.invoice_url,
      pix: c.billing_type === "PIX" || c.billing_type === "UNDEFINED" ? c.pix_qr_code : null,
    });

    const send = await sendWhatsApp(phone, message);

    await service.from("asaas_collection_messages").insert({
      charge_id: c.id,
      asaas_id: c.asaas_id,
      message_type: type,
      status: send.ok ? "sent" : "failed",
      phone,
      message_preview: message.slice(0, 500),
      error_detail: send.ok ? null : JSON.stringify(send.detail).slice(0, 1000),
    });

    results.push({ asaas_id: c.asaas_id, type, ok: send.ok });
  }

  return json({
    ok: true,
    processed: results.length,
    sent: results.filter((r) => r.ok).length,
    skipped: results.filter((r) => r.skipped).length,
    failed: results.filter((r) => r.ok === false).length,
    results,
  });
});
