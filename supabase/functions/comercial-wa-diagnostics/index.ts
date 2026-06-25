import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireApprovedUser } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

function onlyDigits(v: string | null | undefined) {
  return (v || "")
    .replace("@s.whatsapp.net", "")
    .replace("@c.us", "")
    .replace(/[^0-9]/g, "");
}

function contentPreview(payload: any) {
  const text =
    payload?.text?.message ||
    payload?.body ||
    payload?.message ||
    payload?.caption;
  if (text) return String(text).slice(0, 260);
  const media =
    payload?.image ||
    payload?.video ||
    payload?.document ||
    payload?.audio ||
    payload?.ptt ||
    payload?.sticker;
  const caption = media?.caption || media?.title || media?.fileName;
  if (caption) return String(caption).slice(0, 260);
  if (payload?.type) return `[${payload.type}]`;
  return "";
}

function hasMessagePayload(payload: any) {
  const rawType = payload?.type || "";
  if (
    [
      "PresenceChatCallback",
      "DeliveryCallback",
      "MessageStatusCallback",
    ].includes(rawType)
  )
    return false;
  return Boolean(
    contentPreview(payload) ||
    payload?.image ||
    payload?.video ||
    payload?.document ||
    payload?.audio ||
    payload?.ptt ||
    payload?.sticker,
  );
}

serve(async (req) => {
  if (req.method === "OPTIONS")
    return new Response(null, { headers: corsHeaders });

  try {
    await requireApprovedUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  try {
    const instanceId = Deno.env.get("ZAPI_INSTANCE_ID_COMERCIAL") || null;
    const tokenConfigured = Boolean(Deno.env.get("ZAPI_TOKEN_COMERCIAL"));
    const clientTokenConfigured = Boolean(
      Deno.env.get("ZAPI_CLIENT_TOKEN_COMERCIAL"),
    );
    const since24 = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

    const [
      { data: settingsRows },
      { data: agents },
      { data: webhookRows },
      { data: messagesRows },
      { data: auditRows },
      { data: sendRows },
    ] = await Promise.all([
      supabase
        .from("system_settings")
        .select("key,value")
        .in("key", [
          "comercial_auto_agent",
          "comercial_auto_qualify",
          "comercial_schedule_forwarding",
        ]),
      supabase
        .from("whatsapp_ai_agents_pack")
        .select("id,name,is_active,modelo,purpose,updated_at")
        .eq("sector", "comercial")
        .order("created_at", { ascending: true }),
      supabase
        .from("whatsapp_webhook_logs")
        .select("id,event_type,payload,received_at")
        .order("received_at", { ascending: false })
        .limit(80),
      supabase
        .from("whatsapp_messages")
        .select(
          "id,conversation_id,content,is_from_contact,is_ai_response,status,created_at,zapi_message_id,whatsapp_conversations!inner(contact_phone,contact_name,sector)",
        )
        .eq("whatsapp_conversations.sector", "comercial")
        .order("created_at", { ascending: false })
        .limit(80),
      supabase
        .from("whatsapp_ai_audit_log")
        .select(
          "id,conversation_id,contact_phone,event_type,ai_response_attempted,metadata,created_at",
        )
        .order("created_at", { ascending: false })
        .limit(80),
      supabase
        .from("whatsapp_message_send_log")
        .select(
          "id,phone_to,payload,zapi_response,status_http,latency_ms,error_text,attempted_at",
        )
        .order("attempted_at", { ascending: false })
        .limit(50),
    ]);

    const settingsMap: Record<string, any> = {};
    for (const row of settingsRows || []) {
      let value = row.value;
      if (typeof value === "string") {
        try {
          value = JSON.parse(value);
        } catch {
          /* keep */
        }
      }
      settingsMap[row.key] = value;
    }

    const commercialWebhooks = (webhookRows || []).filter((l: any) => {
      const payload = l.payload || {};
      return !instanceId || payload.instanceId === instanceId;
    });

    const webhookLogs = commercialWebhooks.slice(0, 50).map((l: any) => ({
      id: l.id,
      event_type: l.event_type,
      received_at: l.received_at,
      phone: onlyDigits(l.payload?.phone),
      senderName:
        l.payload?.senderName ||
        l.payload?.pushName ||
        l.payload?.chatName ||
        null,
      preview: contentPreview(l.payload),
      has_message_payload: hasMessagePayload(l.payload),
      raw_type: l.payload?.type || null,
      fromMe: l.payload?.fromMe === true,
    }));

    const messageLogs = (messagesRows || []).map((m: any) => ({
      id: m.id,
      conversation_id: m.conversation_id,
      content: m.content,
      is_from_contact: m.is_from_contact,
      is_ai_response: m.is_ai_response,
      status: m.status,
      created_at: m.created_at,
      zapi_message_id: m.zapi_message_id,
      contact_phone: m.whatsapp_conversations?.contact_phone,
      contact_name: m.whatsapp_conversations?.contact_name,
    }));

    const inbound24 = messageLogs.filter(
      (m: any) => m.is_from_contact && m.created_at >= since24,
    ).length;
    const outbound24 = messageLogs.filter(
      (m: any) => !m.is_from_contact && m.created_at >= since24,
    ).length;
    const failed24 = messageLogs.filter(
      (m: any) =>
        !m.is_from_contact && m.status === "failed" && m.created_at >= since24,
    ).length;
    const webhooks24 = webhookLogs.filter(
      (l: any) => l.received_at >= since24,
    ).length;
    const webhookMessagePayload24 = webhookLogs.filter(
      (l: any) =>
        l.received_at >= since24 && l.has_message_payload && !l.fromMe,
    ).length;
    const aiActions24 = (auditRows || []).filter(
      (a: any) =>
        a.created_at >= since24 &&
        String(a.event_type || "").includes("auto_agent"),
    ).length;

    const diagnosis: string[] = [];
    if (!instanceId || !tokenConfigured || !clientTokenConfigured) {
      diagnosis.push(
        "Credenciais da instância comercial incompletas: envio/recebimento pode falhar.",
      );
    }
    if (webhookMessagePayload24 > 0 && inbound24 === 0) {
      diagnosis.push(
        "A Z-API entregou payloads com conteúdo nas últimas 24h, mas eles não viraram mensagens recebidas no banco.",
      );
    }
    if (
      (settingsMap.comercial_auto_agent?.enabled ?? true) &&
      aiActions24 === 0 &&
      inbound24 > 0
    ) {
      diagnosis.push(
        "Existem mensagens recebidas, mas o agente 24/7 não registrou ações recentes.",
      );
    }
    if ((agents || []).filter((a: any) => a.is_active).length === 0) {
      diagnosis.push("Nenhum agente comercial ativo para responder leads.");
    }
    if (settingsMap.comercial_auto_agent?.enabled === false) {
      diagnosis.push(
        "Agente 24/7 está desligado na configuração global; por isso nenhuma resposta automática é enviada.",
      );
    }
    if (settingsMap.comercial_auto_qualify?.enabled === false) {
      diagnosis.push(
        "Auto-qualificação está desligada; o lead entra no chat, mas não é classificado automaticamente.",
      );
    }
    if (!settingsMap.comercial_schedule_forwarding?.phone) {
      diagnosis.push(
        "Número de funcionário para agendamento ainda não configurado; pedidos de agenda serão logados, mas não encaminhados.",
      );
    }

    return new Response(
      JSON.stringify({
        ok: true,
        generated_at: new Date().toISOString(),
        kpis: {
          webhooks24h: webhooks24,
          webhookMessagePayload24h: webhookMessagePayload24,
          inboundMessages24h: inbound24,
          outboundMessages24h: outbound24,
          failedOutbound24h: failed24,
          aiActions24h: aiActions24,
        },
        settings: {
          instanceConfigured: Boolean(instanceId),
          tokenConfigured,
          clientTokenConfigured,
          webhookConfigured: webhooks24 > 0,
          autoAgentEnabled: settingsMap.comercial_auto_agent?.enabled !== false,
          autoQualifyEnabled:
            settingsMap.comercial_auto_qualify?.enabled !== false,
          scheduleForwardingEnabled:
            settingsMap.comercial_schedule_forwarding?.enabled !== false,
          scheduleForwardingPhone:
            settingsMap.comercial_schedule_forwarding?.phone || null,
          selectedGlobalAgentId:
            settingsMap.comercial_auto_qualify?.agent_id || null,
          agents: agents || [],
        },
        diagnosis,
        logs: {
          webhooks: webhookLogs,
          messages: messageLogs,
          outbound: messageLogs.filter((m: any) => !m.is_from_contact),
          sendAttempts: sendRows || [],
          ai: auditRows || [],
        },
      }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  } catch (e) {
    console.error("comercial-wa-diagnostics error", e);
    return new Response(JSON.stringify({ ok: false, error: String(e) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
