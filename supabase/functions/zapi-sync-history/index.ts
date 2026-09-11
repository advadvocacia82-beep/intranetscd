import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireApprovedUser } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

type Sector = "atendimento" | "comercial";

const digits = (value: unknown) => String(value || "").replace(/[^0-9]/g, "");
const isNumericIdentity = (value: unknown) => /^\+?[\d\s()-]{5,}$/.test(String(value || "").trim());
const trustedName = (...values: unknown[]) => {
  const value = values.map((item) => String(item || "").trim()).find((item) => item && !isNumericIdentity(item));
  return value || null;
};
const timestamp = (value: unknown) => {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric <= 0) return new Date().toISOString();
  return new Date(numeric > 1e12 ? numeric : numeric * 1000).toISOString();
};

function messageContent(message: any) {
  const text = message.text?.message || message.body || message.message?.conversation ||
    message.message?.extendedTextMessage?.text ||
    (typeof message.message === "string" ? message.message : "") || message.caption ||
    message.image?.caption || message.video?.caption || message.document?.caption || "";
  if (text) return text;
  if (message.image || message.message?.imageMessage) return "[imagem]";
  if (message.video || message.message?.videoMessage) return "[vídeo]";
  if (message.audio || message.ptt || message.message?.audioMessage) return "[áudio]";
  if (message.document || message.message?.documentMessage) return "[documento]";
  if (message.sticker || message.message?.stickerMessage) return "[figurinha]";
  return "";
}

function messageType(message: any) {
  if (message.image || message.message?.imageMessage) return "image";
  if (message.video || message.message?.videoMessage) return "video";
  if (message.audio || message.ptt || message.message?.audioMessage) return "audio";
  if (message.document || message.message?.documentMessage) return "document";
  if (message.sticker || message.message?.stickerMessage) return "sticker";
  return "text";
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    await requireApprovedUser(req);
  } catch (response) {
    if (response instanceof Response) return response;
    throw response;
  }

  try {
    const body = await req.json().catch(() => ({}));
    const sector: Sector = body?.sector === "comercial" ? "comercial" : "atendimento";
    const suffix = sector === "comercial" ? "_COMERCIAL" : "";
    const instanceId = Deno.env.get(`ZAPI_INSTANCE_ID${suffix}`);
    const token = Deno.env.get(`ZAPI_TOKEN${suffix}`);
    const clientToken = Deno.env.get(`ZAPI_CLIENT_TOKEN${suffix}`);
    if (!instanceId || !token || !clientToken) {
      return new Response(JSON.stringify({ error: `Credenciais Z-API de ${sector} ausentes` }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const cloud = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );
    const { data: agent } = await cloud.from("whatsapp_agents")
      .select("user_id").eq("zapi_instance_id", instanceId).eq("is_active", true).maybeSingle();
    if (!agent?.user_id) {
      return new Response(JSON.stringify({ error: "Instância sem responsável ativo" }), {
        status: 409,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const baseUrl = `https://api.z-api.io/instances/${instanceId}/token/${token}`;
    const headers = { "Client-Token": clientToken, "Content-Type": "application/json" };
    const chats: any[] = [];
    for (let page = 1; page <= 100; page++) {
      const response = await fetch(`${baseUrl}/chats?page=${page}&pageSize=100`, { headers });
      if (!response.ok) throw new Error(`Z-API chats: HTTP ${response.status}`);
      const payload = await response.json().catch(() => []);
      const chunk = Array.isArray(payload) ? payload : payload.chats || [];
      chats.push(...chunk);
      if (chunk.length < 100) break;
    }

    let conversationsImported = 0;
    let conversationsUpdated = 0;
    let messagesImported = 0;
    const errors: Array<{ chat_id: string; error: string }> = [];

    for (const chat of chats) {
      const rawChatId = String(chat.phone || chat.id || chat.chatId || "");
      const isGroup = chat.isGroup === true || /@g\.us$|-group$/i.test(rawChatId);
      const isLid = /@lid$/i.test(rawChatId);
      const chatDigits = digits(rawChatId);
      if (!rawChatId || (!chatDigits && !isGroup)) continue;
      const canonicalChatId = isGroup ? `group:${rawChatId}` : isLid ? `lid:${chatDigits}` : `phone:${chatDigits}`;

      let { data: conversation } = await cloud.from("whatsapp_conversations")
        .select("id, contact_name, contact_phone")
        .eq("zapi_instance_id", instanceId)
        .eq("sector", sector)
        .eq("canonical_chat_id", canonicalChatId)
        .maybeSingle();

      if (!conversation && !isLid) {
        const exact = await cloud.from("whatsapp_conversations")
          .select("id, contact_name, contact_phone")
          .eq("zapi_instance_id", instanceId)
          .eq("sector", sector)
          .eq(isGroup ? "group_id" : "contact_phone", isGroup ? rawChatId : chatDigits)
          .limit(1)
          .maybeSingle();
        conversation = exact.data;
      }

      const resolvedName = trustedName(chat.name, chat.title, chat.pushName);
      const patch = {
        user_id: agent.user_id,
        contact_phone: isGroup ? null : (isLid ? null : chatDigits),
        contact_lid: isLid ? chatDigits : (chat.lid ? digits(chat.lid) : null),
        contact_name: resolvedName,
        profile_picture_url: chat.photo || chat.profilePicture || chat.profilePictureUrl || null,
        channel: "whatsapp",
        sector,
        zapi_instance_id: instanceId,
        canonical_chat_id: canonicalChatId,
        is_group: isGroup,
        group_id: isGroup ? rawChatId : null,
        last_message_at: chat.t || chat.timestamp ? timestamp(chat.t || chat.timestamp) : null,
      };

      if (conversation?.id) {
        const existingName = String(conversation.contact_name || "").trim();
        const safePatch = {
          ...patch,
          contact_name: resolvedName && (!existingName || isNumericIdentity(existingName)) ? resolvedName : existingName || null,
          contact_phone: isLid ? null : (conversation.contact_phone || patch.contact_phone),
        };
        const { error } = await cloud.from("whatsapp_conversations").update(safePatch).eq("id", conversation.id);
        if (error) {
          errors.push({ chat_id: rawChatId, error: error.message });
          continue;
        }
        conversationsUpdated++;
      } else {
        const { data, error } = await cloud.from("whatsapp_conversations").insert(patch).select("id").single();
        if (error || !data?.id) {
          errors.push({ chat_id: rawChatId, error: error?.message || "Falha ao criar conversa" });
          continue;
        }
        conversation = data;
        conversationsImported++;
      }

      if (!conversation?.id) continue;
      try {
        for (let page = 1; page <= 200; page++) {
          const response = await fetch(`${baseUrl}/chat-messages/${encodeURIComponent(rawChatId)}?page=${page}&pageSize=200`, { headers });
          if (!response.ok) break;
          const payload = await response.json().catch(() => []);
          const messages = Array.isArray(payload) ? payload : payload.messages || [];
          if (messages.length === 0) break;
          const rows = messages.map((message: any) => {
            const id = message.messageId || message.id;
            const content = messageContent(message);
            if (!id || !content) return null;
            const participant = String(message.participantPhone || message.participant || message.author || "");
            return {
              conversation_id: conversation.id,
              user_id: agent.user_id,
              message_type: messageType(message),
              content,
              is_from_contact: !message.fromMe,
              is_ai_response: false,
              zapi_message_id: String(id),
              status: message.status || "delivered",
              channel: "whatsapp",
              sector,
              zapi_instance_id: instanceId,
              provider_timestamp: timestamp(message.momment || message.timestamp),
              created_at: timestamp(message.momment || message.timestamp),
              group_sender_name: isGroup && !message.fromMe
                ? message.senderName || message.participantName || message.pushName || null
                : null,
              group_sender_phone: isGroup && !message.fromMe ? digits(participant) || null : null,
            };
          }).filter(Boolean);
          if (rows.length) {
            const { data, error } = await cloud.from("whatsapp_messages")
              .upsert(rows, { onConflict: "zapi_message_id", ignoreDuplicates: true }).select("id");
            if (error) errors.push({ chat_id: rawChatId, error: error.message });
            else messagesImported += data?.length || 0;
          }
          if (messages.length < 200) break;
        }
      } catch (error) {
        errors.push({ chat_id: rawChatId, error: String(error) });
      }
    }

    return new Response(JSON.stringify({
      ok: errors.length === 0,
      sector,
      ranAt: new Date().toISOString(),
      chatsScanned: chats.length,
      conversationsImported,
      conversationsUpdated,
      conversationsTouched: conversationsImported + conversationsUpdated,
      messagesImported,
      errors,
    }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (error) {
    console.error("[zapi-sync-history]", error);
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});