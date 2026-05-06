import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const HUMAN_TRIGGERS = [
  "falar com atendente", "falar com humano", "quero atendente", "atendimento humano",
  "falar com pessoa", "quero falar com alguém", "suporte humano", "atendente humano",
  "preciso de ajuda humana", "fale com humano",
];

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

function extractPhone(raw: string): string {
  return (raw || "").replace("@s.whatsapp.net", "").replace("@lid", "").replace(/[^0-9@]/g, "");
}

function detectEventType(payload: any): string {
  // ── 1. REAL INCOMING MESSAGES — check FIRST, before any status/callback logic ──
  // Z-API real message payloads do NOT have a `type` field (or have type="chat").
  // They carry content fields like momType, text, image, audio, etc.
  const hasContent =
    payload.momType ||
    payload.text?.message ||
    payload.image ||
    payload.audio ||
    payload.ptt ||
    payload.video ||
    payload.document ||
    payload.sticker ||
    payload.location ||
    payload.contact ||
    payload.listResponse ||
    payload.buttonList?.buttonResponse;

  if (hasContent) {
    // Only treat as message if there's no explicit callback type (or it's "chat")
    const t = payload.type;
    if (!t || t === "chat" || t === "ReceivedCallback") return "message";
  }

  // ── 2. Connection events ──
  if (payload.type === "Connected" || payload.connected === true) return "connected";
  if (payload.type === "Disconnected" || payload.connected === false) return "disconnected";

  // ── 3. Status / delivery callbacks (explicit type field) ──
  if (payload.type === "DeliveryCallback") return "delivery";
  if (payload.type === "MessageStatusCallback") return "message_status";
  // Guard: only treat as message_status if it has an explicit status AND no content
  if (payload.status !== undefined && payload.messageId && !hasContent) return "message_status";

  // ── 4. Revocation (deleted message) ──
  if (payload.type === "RevokeMessageCallback" || payload.isDelete === true) return "revocation";

  // ── 5. Reactions ──
  if (payload.type === "ReactionCallback" || payload.reactionMessage !== undefined) return "reaction";

  // ── 6. Participants (group) ──
  if (payload.type === "ParticipantsCallback" || payload.participants !== undefined) return "participants";

  // ── 7. Presence (typing, online) ──
  if (payload.type === "PresenceCallback" || payload.presence !== undefined) return "presence";

  // ── 8. Stories/Status ──
  if (payload.type === "StatusStoryCallback" || payload.isStatus === true) return "status_story";

  // ── 9. Labels ──
  if (payload.type === "LabelChangeCallback" || payload.label !== undefined) return "label_change";

  // ── 10. Orders ──
  if (payload.type === "OrderCallback" || payload.order !== undefined) return "order";

  // ── 11. Default — treat as message ──
  return "message";
}

// ─────────────────────────────────────────────────────────────────────────────
// Event handlers
// ─────────────────────────────────────────────────────────────────────────────

async function handleDeliveryOrStatus(supabase: any, payload: any) {
  const messageId = payload.messageId || payload.id;
  if (!messageId) return;

  // Map Z-API status codes to our statuses
  const zapiStatus = payload.status || payload.type || "";
  let status = "delivered";

  if (zapiStatus === "READ" || zapiStatus === "read" || payload.isViewed === true) {
    status = "read";
  } else if (zapiStatus === "DELIVERY_ACK" || zapiStatus === "delivered" || zapiStatus === "ReceivedCallback") {
    status = "delivered";
  } else if (zapiStatus === "SENT" || zapiStatus === "sent") {
    status = "sent";
  } else if (zapiStatus === "FAILED" || zapiStatus === "failed") {
    status = "failed";
  } else if (zapiStatus === "DeliveryCallback") {
    status = "delivered";
  }

  await supabase
    .from("whatsapp_messages")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("zapi_message_id", messageId);

  console.log(`Message ${messageId} status updated to: ${status}`);
}

async function handleRevocation(supabase: any, payload: any, adminUserId: string) {
  const messageId = payload.messageId || payload.id;
  if (!messageId) return;

  // Mark message as deleted
  await supabase
    .from("whatsapp_messages")
    .update({ status: "deleted", content: "[Mensagem apagada]", updated_at: new Date().toISOString() })
    .eq("zapi_message_id", messageId);

  console.log(`Message ${messageId} marked as revoked`);
}

async function handleReaction(supabase: any, payload: any, adminUserId: string) {
  const messageId = payload.reactionMessage?.messageId || payload.messageId;
  const emoji = payload.reactionMessage?.text || payload.reactionEmoji || "";

  if (!messageId) return;

  // Store reaction as metadata update (append to content or store separately)
  console.log(`Reaction ${emoji} on message ${messageId}`);
  // Optionally update metadata in DB if we have a reactions column
}

async function handleConnectionEvent(supabase: any, payload: any, adminUserId: string, isConnected: boolean) {
  // Log connection event - could be used for alerting
  console.log(`WhatsApp connection event: ${isConnected ? "CONNECTED" : "DISCONNECTED"}`, JSON.stringify(payload).slice(0, 200));
}

async function handlePresence(supabase: any, payload: any, adminUserId: string) {
  // Typing indicator — could update a realtime field on conversations
  const sender = payload.phone || payload.sender || "";
  const phone = extractPhone(sender);
  const presence = payload.presence; // "composing", "paused", "available", "unavailable"

  if (!phone || !presence) return;

  // Update conversation with presence if needed
  const { data: conv } = await supabase
    .from("whatsapp_conversations")
    .select("id")
    .eq("user_id", adminUserId)
    .eq("contact_phone", phone)
    .maybeSingle();

  if (conv?.id) {
    // Store typing status for real-time UI updates
    await supabase
      .from("whatsapp_conversations")
      .update({ updated_at: new Date().toISOString() })
      .eq("id", conv.id);
    console.log(`Presence ${presence} for ${phone}`);
  }
}

async function handleIncomingMessage(supabase: any, payload: any, adminUserId: string) {
  const isFromMe = payload.fromMe === true;
  const sender = payload.phone || payload.sender || "";
  const lid = payload.lid || payload.contact?.lid || null;
  const messageId = payload.messageId || payload.id || null;

  // Deduplicate
  if (messageId) {
    const { data: existing } = await supabase
      .from("whatsapp_messages")
      .select("id")
      .eq("zapi_message_id", messageId)
      .maybeSingle();
    if (existing) {
      console.log("Duplicate message, skipping:", messageId);
      return null;
    }
  }

  const phone = extractPhone(sender);
  const contactName = payload.senderName || payload.pushName || payload.contactName || null;
  const profilePicUrl = payload.photo || null;

  // Guard: não criar conversa se phone for "0", vazio ou inválido e não houver LID
  if ((!phone || phone === "0") && !lid) {
    console.log("Skipping message: invalid phone (0 or empty) with no LID");
    return null;
  }

  // Detect message type
  let messageType = "text";
  let content = payload.text?.message || payload.body || payload.message || "";
  let audioUrl: string | null = null;

  if (payload.audio || payload.ptt) {
    messageType = payload.ptt ? "ptt" : "audio";
    audioUrl = payload.audio?.audioUrl || payload.ptt?.pttUrl || null;
    content = audioUrl || "[Áudio]";
  } else if (payload.image) {
    messageType = "image";
    content = payload.image?.imageUrl || "[Imagem]";
  } else if (payload.video) {
    messageType = "video";
    content = payload.video?.videoUrl || "[Vídeo]";
  } else if (payload.document) {
    messageType = "document";
    content = payload.document?.documentUrl || payload.document?.fileName || "[Documento]";
  } else if (payload.sticker) {
    messageType = "sticker";
    content = payload.sticker?.stickerUrl || "[Sticker]";
  } else if (payload.location) {
    messageType = "location";
    const loc = payload.location;
    content = `[Localização] ${loc.name || ""} lat:${loc.latitude} lon:${loc.longitude}`;
  } else if (payload.contact) {
    messageType = "contact";
    content = `[Contato] ${payload.contact?.displayName || ""}`;
  } else if (payload.listResponse) {
    messageType = "text";
    content = payload.listResponse?.title || payload.listResponse?.description || "[Lista]";
  } else if (payload.buttonList?.buttonResponse) {
    messageType = "text";
    content = payload.buttonList?.buttonResponse?.selectedButtonId || "[Botão]";
  }

  if (!content && !audioUrl) return null;

  // Localiza conversa: phone PRIMEIRO (UNIQUE), LID apenas como fallback
  let conversation: any = null;

  if (phone) {
    const { data } = await supabase
      .from("whatsapp_conversations")
      .select("*")
      .eq("user_id", adminUserId)
      .eq("contact_phone", phone)
      .maybeSingle();
    conversation = data;
  }

  if (!conversation && lid) {
    const { data } = await supabase
      .from("whatsapp_conversations")
      .select("*")
      .eq("user_id", adminUserId)
      .eq("contact_lid", lid)
      .maybeSingle();
    conversation = data;
  }

  const unreadIncrement = isFromMe ? 0 : 1;

  if (!conversation) {
    const { data: newConv, error } = await supabase
      .from("whatsapp_conversations")
      .insert({
        user_id: adminUserId,
        contact_phone: phone,
        contact_name: contactName,
        contact_lid: lid,
        last_message_at: new Date().toISOString(),
        unread_count: unreadIncrement,
        channel: "whatsapp",
        profile_picture_url: profilePicUrl,
        is_new_contact: !isFromMe, // marca NOVO quando contato envia primeiro
      })
      .select()
      .single();
    if (error) throw error;
    conversation = newConv;
  } else {
    const updates: any = {
      last_message_at: new Date().toISOString(),
      unread_count: (conversation.unread_count || 0) + unreadIncrement,
    };
    if (contactName && !conversation.contact_name) updates.contact_name = contactName;
    if (lid && !conversation.contact_lid) updates.contact_lid = lid;
    if (profilePicUrl && !conversation.profile_picture_url) updates.profile_picture_url = profilePicUrl;
    if (lid && conversation.contact_lid !== lid) updates.contact_lid = lid;

    await supabase
      .from("whatsapp_conversations")
      .update(updates)
      .eq("id", conversation.id);
  }

  // Save message
  await supabase.from("whatsapp_messages").insert({
    conversation_id: conversation.id,
    user_id: adminUserId,
    message_type: messageType,
    content: content,
    is_from_contact: !isFromMe,
    is_ai_response: false,
    zapi_message_id: messageId,
    status: isFromMe ? "sent" : "delivered",
    channel: "whatsapp",
  });

  // Upsert contact and check human trigger
  if (phone) {
    const { data: existingContact } = await supabase
      .from("whatsapp_contacts")
      .select("id, bot_disabled")
      .eq("user_id", adminUserId)
      .eq("phone", phone)
      .maybeSingle();

    const lowerContent = content.toLowerCase();
    const wantsHuman = HUMAN_TRIGGERS.some((t) => lowerContent.includes(t));

    if (!existingContact) {
      await supabase.from("whatsapp_contacts").insert({
        user_id: adminUserId,
        phone,
        name: contactName,
        lid,
        profile_picture_url: profilePicUrl,
        bot_disabled: wantsHuman,
      });
    } else if (wantsHuman && !existingContact.bot_disabled) {
      await supabase
        .from("whatsapp_contacts")
        .update({ bot_disabled: true })
        .eq("id", existingContact.id);
    }

    // Trigger AI for incoming messages
    if (!isFromMe) {
      const { data: aiConfig } = await supabase
        .from("ai_assistant_config")
        .select("is_active")
        .eq("user_id", adminUserId)
        .maybeSingle();

      const contactBotDisabled = existingContact?.bot_disabled || wantsHuman;
      // AI only responds if explicitly enabled for this conversation (ai_disabled === false)
      const convAiEnabled = conversation.ai_disabled === false;

      if (aiConfig?.is_active && !contactBotDisabled && convAiEnabled) {
        const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
        fetch(`${supabaseUrl}/functions/v1/zapi-ai-respond`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${Deno.env.get("SUPABASE_ANON_KEY")}`,
          },
          body: JSON.stringify({
            conversationId: conversation.id,
            messageContent: content,
            contactPhone: phone,
            contactLid: lid,
            userId: adminUserId,
            isAudioMessage: messageType === "audio" || messageType === "ptt",
            audioUrl,
            zapiMessageId: messageId,
          }),
        }).catch((e) => console.error("Failed to call ai-respond:", e));
      }
    }
  }

  return conversation;
}

// ─────────────────────────────────────────────────────────────────────────────
// Main handler
// ─────────────────────────────────────────────────────────────────────────────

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
      fn: "zapi-webhook",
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
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const payload = await req.json();
    const eventType = detectEventType(payload);
    console.log(`Z-API Webhook [${eventType}]:`, JSON.stringify(payload).slice(0, 300));

    // Get admin user_id — prioridade: dono do ai_assistant_config ativo → admin mais recente
    let adminUserId: string | null = null;

    // Prioridade 1: user_id com ai_assistant_config ativo (configurou o WhatsApp)
    const { data: aiConfig } = await supabase
      .from("ai_assistant_config")
      .select("user_id")
      .eq("is_active", true)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (aiConfig?.user_id) {
      adminUserId = aiConfig.user_id;
      console.log("Resolved user_id from ai_assistant_config:", adminUserId);
    } else {
      // Prioridade 2: admin mais recente (ORDER BY created_at DESC)
      const { data: roleData } = await supabase
        .from("user_roles")
        .select("user_id, created_at")
        .eq("role", "admin")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      adminUserId = roleData?.user_id ?? null;
      console.log("Resolved user_id from user_roles (latest admin):", adminUserId);
    }

    if (!adminUserId) {
      console.error("No admin user found");
      return new Response(JSON.stringify({ ok: true }), { headers: corsHeaders });
    }

    // Log webhook event for status monitoring (fire and forget)
    supabase
      .from("whatsapp_webhook_logs" as any)
      .insert({
        user_id: adminUserId,
        event_type: eventType,
        payload: JSON.stringify(payload).slice(0, 2000),
      })
      .then(() => {})
      .catch(() => {});

    // Route to the appropriate handler
    switch (eventType) {
      case "connected":
        await handleConnectionEvent(supabase, payload, adminUserId, true);
        break;

      case "disconnected":
        await handleConnectionEvent(supabase, payload, adminUserId, false);
        break;

      case "delivery":
      case "message_status":
        await handleDeliveryOrStatus(supabase, payload);
        break;

      case "revocation":
        await handleRevocation(supabase, payload, adminUserId);
        break;

      case "reaction":
        await handleReaction(supabase, payload, adminUserId);
        break;

      case "presence":
        await handlePresence(supabase, payload, adminUserId);
        break;

      case "status_story":
        // Stories/Status — log and ignore for now
        console.log("Status/Story event received");
        break;

      case "participants":
        // Group participants changes — log for now
        console.log("Group participants event:", payload.participants?.length, "participants");
        break;

      case "label_change":
        // Label change event — log for now
        console.log("Label change event");
        break;

      case "order":
        // Orders — log for now
        console.log("Order event received");
        break;

      case "message":
      default:
        await handleIncomingMessage(supabase, payload, adminUserId);
        break;
    }

    return new Response(JSON.stringify({ ok: true, event: eventType }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Webhook error:", error);
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
