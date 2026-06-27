// Notifica o atendente humano configurado via WhatsApp Comercial (Z-API).
// Não altera a conversa do cliente. Não pausa IA. Apenas dispara mensagem
// para o número salvo em whatsapp_human_config.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const PUBLIC_URL = "https://intranetscd.lovable.app";

function normalizePhone(input: string): string | null {
  const digits = (input || "").replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 15) return null;
  return digits;
}

function sameBrazilianWhatsapp(a: string | null | undefined, b: string | null | undefined) {
  const da = normalizePhone(a || "");
  const db = normalizePhone(b || "");
  if (!da || !db) return false;
  if (da === db) return true;
  const key = (phone: string) => {
    const withoutCountry = phone.startsWith("55") ? phone.slice(2) : phone;
    const ddd = withoutCountry.slice(0, 2);
    const last8 = withoutCountry.slice(-8);
    return `${ddd}:${last8}`;
  };
  return key(da) === key(db);
}

async function sendViaZapiComercial(phone: string, message: string) {
  const INSTANCE_ID = Deno.env.get("ZAPI_INSTANCE_ID_COMERCIAL");
  const TOKEN = Deno.env.get("ZAPI_TOKEN_COMERCIAL");
  const CLIENT_TOKEN = Deno.env.get("ZAPI_CLIENT_TOKEN_COMERCIAL");
  if (!INSTANCE_ID || !TOKEN || !CLIENT_TOKEN) {
    throw new Error("ZAPI_*_COMERCIAL secrets missing");
  }
  const url = `https://api.z-api.io/instances/${INSTANCE_ID}/token/${TOKEN}/send-text`;
  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Client-Token": CLIENT_TOKEN },
    body: JSON.stringify({ phone, message }),
  });
  const text = await r.text();
  let json: any = null;
  try { json = JSON.parse(text); } catch { /* keep text */ }
  if (!r.ok) throw new Error(`Z-API ${r.status}: ${text}`);
  return json ?? { raw: text };
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const body = await req.json().catch(() => ({}));
    const action = (body?.action || "notify").toString();

    // --- TESTE manual: { action: "test", message?: string }
    if (action === "test") {
      const { data: cfg } = await supabase
        .from("whatsapp_human_config")
        .select("phone_number")
        .eq("active", true)
        .maybeSingle();
      if (!cfg?.phone_number) {
        return new Response(JSON.stringify({ error: "no_active_config" }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const phone = normalizePhone(cfg.phone_number);
      if (!phone) {
        return new Response(JSON.stringify({ error: "invalid_phone" }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const msg = body?.message || "✅ Teste de notificação — atendimento humano configurado no CRM Comercial.";
      const result = await sendViaZapiComercial(phone, msg);
      return new Response(JSON.stringify({ ok: true, sent_to: phone, zapi: result }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // --- NOTIFY: { action: "notify", lead_id, reason?, stage? }
    const leadId = body?.lead_id as string | undefined;
    if (!leadId) {
      return new Response(JSON.stringify({ error: "missing_lead_id" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: cfg } = await supabase
      .from("whatsapp_human_config")
      .select("phone_number")
      .eq("active", true)
      .maybeSingle();
    if (!cfg?.phone_number) {
      console.log("[notify-human] no active config, skipping");
      return new Response(JSON.stringify({ skipped: "no_active_config" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const dest = normalizePhone(cfg.phone_number);
    if (!dest) {
      return new Response(JSON.stringify({ skipped: "invalid_phone" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: lead } = await supabase
      .from("crm_leads")
      .select("id, nome, telefone, etapa, origem, whatsapp_conversation_id")
      .eq("id", leadId)
      .maybeSingle();
    if (!lead) {
      return new Response(JSON.stringify({ error: "lead_not_found" }), {
        status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const reason = body?.reason || "Lead solicitou atendimento humano";
    const stage = body?.stage || lead.etapa || "—";
    const crmLink = `${PUBLIC_URL}/comercial/crm`;

    if (sameBrazilianWhatsapp(dest, lead.telefone)) {
      await supabase.from("crm_pipeline_events").insert({
        lead_id: lead.id,
        tipo: "human_notify_skipped_same_contact",
        payload: { configured_phone: dest, lead_phone: lead.telefone, reason },
      });
      console.warn("[notify-human] skipped: configured human phone equals lead phone");
      return new Response(JSON.stringify({ skipped: "configured_phone_equals_lead_phone" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const message = `🚨 NOVO LEAD PARA ATENDIMENTO HUMANO

Nome: ${lead.nome || "—"}
Telefone: ${lead.telefone || "—"}
Etapa atual: ${stage}
Origem: ${lead.origem || "WhatsApp Comercial"}
Motivo: ${reason}

🔗 Abrir CRM: ${crmLink}`;

    const result = await sendViaZapiComercial(dest, message);

    await supabase.from("crm_pipeline_events").insert({
      lead_id: lead.id,
      tipo: "human_notified",
      payload: { sent_to: dest, reason, zapi: result },
    });

    if (lead.whatsapp_conversation_id) {
      await supabase.from("whatsapp_chat_internal_notes").insert({
        conversation_id: lead.whatsapp_conversation_id,
        user_id: "00000000-0000-0000-0000-000000000000",
        user_name: "Automação CRM",
        content: `Atendente humano notificado: ${dest}. Motivo: ${reason}`,
      }).then(
        () => null,
        (e) => console.error("[notify-human] internal note failed", e),
      );
    }

    return new Response(JSON.stringify({ ok: true, sent_to: dest }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e: any) {
    console.error("[comercial-notify-human] fatal", e);
    return new Response(JSON.stringify({ error: e?.message || String(e) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
