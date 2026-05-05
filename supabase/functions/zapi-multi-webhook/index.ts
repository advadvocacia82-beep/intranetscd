import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// ─── Detect event type from Z-API payload ────────────────────────────────────
function detectEventType(payload: any): string {
  // 1. Mensagem de conteúdo — verificar PRIMEIRO
  if (
    payload.momType ||
    payload.text?.message ||
    payload.image ||
    payload.audio ||
    payload.video ||
    payload.document ||
    payload.sticker ||
    payload.ptt
  ) {
    // Só é mensagem se NÃO tiver um type explícito de callback
    if (!payload.type || payload.type === "chat" || payload.type === "text") return "message";
  }
  // 2. Callbacks com type explícito
  if (payload.type === "DeliveryCallback" || payload.type === "ReceivedCallback") return "delivery";
  if (payload.type === "MessageStatusCallback") return "message_status";
  if (payload.type === "ConnectedCallback") return "connected";
  if (payload.type === "DisconnectedCallback") return "disconnected";
  if (payload.type === "Qrcode") return "qrcode";
  // 3. Campos estruturais alternativos
  if (payload.connected !== undefined) return "connected";
  if (payload.status === "DISCONNECTED") return "disconnected";
  return "unknown";
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  // ── Onda 2 SHADOW MODE — apenas LOGA, não rejeita ────────────────────────
  try {
    const SHADOW_TOKEN = Deno.env.get("ZAPI_WEBHOOK_TOKEN");
    const _shadowUrl = new URL(req.url);
    const incomingToken = _shadowUrl.searchParams.get("token");
    const tokenMatch = !!SHADOW_TOKEN && incomingToken === SHADOW_TOKEN;
    console.log(JSON.stringify({
      source: "zapi-webhook-shadow",
      fn: "zapi-multi-webhook",
      shadow_mode: true,
      has_secret_configured: !!SHADOW_TOKEN,
      has_incoming_token: !!incomingToken,
      token_match: tokenMatch,
      url_path: _shadowUrl.pathname,
      url_search: _shadowUrl.search,
      ts: new Date().toISOString(),
    }));
  } catch (_shadowErr) {
    console.error("[zapi-webhook-shadow] log failure", _shadowErr);
  }

  try {
    const url = new URL(req.url);
    const instanceId = url.searchParams.get("instanceId");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const payload = await req.json().catch(() => ({}));
    const eventType = detectEventType(payload);

    console.log(`Z-API Multi-Webhook [${eventType}] instanceId=${instanceId}:`, JSON.stringify(payload).slice(0, 300));

    // ─── Resolver user_id pelo agente da instância ────────────────────────────
    let userId: string | null = null;

    if (instanceId) {
      const { data: agent } = await supabase
        .from("whatsapp_agents")
        .select("user_id")
        .eq("zapi_instance_id", instanceId)
        .eq("is_active", true)
        .maybeSingle();

      if (agent?.user_id) {
        userId = agent.user_id;
        console.log(`Resolved user_id from agent (instanceId=${instanceId}):`, userId);
      }
    }

    // Fallback: ai_assistant_config ativo → admin mais recente
    if (!userId) {
      const { data: aiConfig } = await supabase
        .from("ai_assistant_config")
        .select("user_id")
        .eq("is_active", true)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (aiConfig?.user_id) {
        userId = aiConfig.user_id;
        console.log("Resolved user_id from ai_assistant_config:", userId);
      } else {
        const { data: roleData } = await supabase
          .from("user_roles")
          .select("user_id")
          .eq("role", "admin")
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        userId = roleData?.user_id ?? null;
        console.log("Resolved user_id from user_roles (most recent admin):", userId);
      }
    }

    if (!userId) {
      return new Response(JSON.stringify({ error: "No user resolved" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ─── Log do webhook ───────────────────────────────────────────────────────
    await supabase.from("whatsapp_webhook_logs" as any).insert({
      user_id: userId,
      event_type: eventType,
      payload,
      received_at: new Date().toISOString(),
    });

    // ─── Processar mensagem recebida ──────────────────────────────────────────
    if (eventType === "message") {
      const phone = (payload.phone || "").replace("@s.whatsapp.net", "").replace(/[^0-9]/g, "");
      const content = payload.text?.message || payload.body || payload.message || "";
      const senderName = payload.senderName || payload.pushName || null;
      const messageId = payload.messageId || payload.id || null;
      const fromMe = payload.fromMe === true;

      if (!phone || !content) {
        return new Response(JSON.stringify({ ok: true, skipped: "no phone or content" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Find or create conversation
      let { data: conv } = await supabase
        .from("whatsapp_conversations")
        .select("id, ai_disabled")
        .eq("user_id", userId)
        .eq("contact_phone", phone)
        .maybeSingle();

      if (!conv) {
        const { data: newConv } = await supabase
          .from("whatsapp_conversations")
          .insert({
            user_id: userId,
            contact_phone: phone,
            contact_name: senderName,
            channel: "whatsapp",
            last_message_at: new Date().toISOString(),
            unread_count: fromMe ? 0 : 1,
          })
          .select("id, ai_disabled")
          .single();
        conv = newConv;
      } else {
        // Update last_message_at and unread_count
        await supabase
          .from("whatsapp_conversations")
          .update({
            last_message_at: new Date().toISOString(),
            unread_count: fromMe ? 0 : (((conv as any).unread_count || 0) + 1),
            ...(senderName && !conv ? { contact_name: senderName } : {}),
          })
          .eq("id", conv.id);
      }

      if (!conv?.id) {
        return new Response(JSON.stringify({ ok: false, error: "Failed to create conversation" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Check duplicate
      if (messageId) {
        const { data: existing } = await supabase
          .from("whatsapp_messages")
          .select("id")
          .eq("zapi_message_id", messageId)
          .maybeSingle();
        if (existing) {
          return new Response(JSON.stringify({ ok: true, skipped: "duplicate" }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
      }

      // Save message
      await supabase.from("whatsapp_messages").insert({
        conversation_id: conv.id,
        user_id: userId,
        message_type: "text",
        content,
        is_from_contact: !fromMe,
        is_ai_response: false,
        zapi_message_id: messageId,
        status: "delivered",
        channel: "whatsapp",
        created_at: new Date().toISOString(),
      });

      // Trigger AI response only if explicitly enabled for this conversation
      if (!fromMe && (conv as any).ai_disabled === false) {
        const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
        const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
        fetch(`${supabaseUrl}/functions/v1/zapi-ai-respond`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "Authorization": `Bearer ${serviceKey}` },
          body: JSON.stringify({ conversationId: conv.id, userId, phone, message: content, instanceId }),
        }).catch(console.error);
      }
    }

    return new Response(JSON.stringify({ ok: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Multi-webhook error:", error);
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
