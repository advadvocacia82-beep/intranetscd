import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireApprovedUser } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  // Onda 1 — guardião de autenticação centralizado
  try {
    await requireApprovedUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  try {
    const INSTANCE_ID = Deno.env.get("ZAPI_INSTANCE_ID");
    const TOKEN = Deno.env.get("ZAPI_TOKEN");
    const CLIENT_TOKEN = Deno.env.get("ZAPI_CLIENT_TOKEN");

    if (!INSTANCE_ID || !TOKEN || !CLIENT_TOKEN) {
      return new Response(JSON.stringify({ error: "Z-API secrets not configured" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // ─── Resolver adminUserId com a mesma lógica do webhook ───────────────────
    // Prioridade 1: ai_assistant_config ativo com is_active = true
    let adminUserId: string | null = null;

    const { data: aiConfig } = await supabase
      .from("ai_assistant_config")
      .select("user_id")
      .eq("is_active", true)
      .order("updated_at", { ascending: false })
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

      if (roleData?.user_id) {
        adminUserId = roleData.user_id;
        console.log("Resolved user_id from user_roles (most recent admin):", adminUserId);
      }
    }

    if (!adminUserId) {
      return new Response(JSON.stringify({ error: "No active user found" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const BASE_URL = `https://api.z-api.io/instances/${INSTANCE_ID}/token/${TOKEN}`;
    const ZAPI_HEADERS = { "Client-Token": CLIENT_TOKEN, "Content-Type": "application/json" };

    // Fetch chats
    const chatsRes = await fetch(`${BASE_URL}/chats`, { headers: ZAPI_HEADERS });
    if (!chatsRes.ok) {
      throw new Error(`Z-API chats error: ${chatsRes.status}`);
    }
    const chatsData = await chatsRes.json();
    const chats = Array.isArray(chatsData) ? chatsData : (chatsData.chats || []);

    let conversationsImported = 0;
    let messagesImported = 0;

    for (const chat of chats.slice(0, 50)) {
      const phone = (chat.phone || chat.id || "").replace("@s.whatsapp.net", "").replace(/[^0-9]/g, "");
      if (!phone) continue;

      // Find or create conversation — sempre usando o adminUserId correto
      let { data: conv } = await supabase
        .from("whatsapp_conversations")
        .select("id")
        .eq("user_id", adminUserId)
        .eq("contact_phone", phone)
        .maybeSingle();

      if (!conv) {
        const { data: newConv } = await supabase
          .from("whatsapp_conversations")
          .insert({
            user_id: adminUserId,
            contact_phone: phone,
            contact_name: chat.name || chat.pushName || null,
            channel: "whatsapp",
            last_message_at: chat.t ? new Date(chat.t * 1000).toISOString() : null,
          })
          .select("id")
          .single();
        conv = newConv;
        conversationsImported++;
      }

      if (!conv?.id) continue;

      // Fetch messages for this chat
      try {
        const msgsRes = await fetch(`${BASE_URL}/chat-messages/${phone}`, { headers: ZAPI_HEADERS });
        if (!msgsRes.ok) continue;
        const msgsData = await msgsRes.json();
        const msgs = Array.isArray(msgsData) ? msgsData : (msgsData.messages || []);

        for (const msg of msgs.slice(0, 200)) {
          const msgId = msg.messageId || msg.id;
          if (!msgId) continue;

          // Check duplicate
          const { data: existing } = await supabase
            .from("whatsapp_messages")
            .select("id")
            .eq("zapi_message_id", msgId)
            .maybeSingle();
          if (existing) continue;

          const rawText =
            msg.text?.message ||
            msg.body ||
            msg.message?.conversation ||
            msg.message?.extendedTextMessage?.text ||
            (typeof msg.message === "string" ? msg.message : "") ||
            msg.caption ||
            msg.image?.caption ||
            msg.video?.caption ||
            msg.document?.caption ||
            "";
          let type = "text";
          if (msg.image || msg.message?.imageMessage) type = "image";
          else if (msg.video || msg.message?.videoMessage) type = "video";
          else if (msg.audio || msg.message?.audioMessage) type = "audio";
          else if (msg.document || msg.message?.documentMessage) type = "document";
          else if (msg.sticker || msg.message?.stickerMessage) type = "sticker";
          const placeholder =
            type === "image" ? "[imagem]"
            : type === "video" ? "[vídeo]"
            : type === "audio" ? "[áudio]"
            : type === "document" ? "[documento]"
            : type === "sticker" ? "[figurinha]"
            : "";
          const content = rawText || placeholder;
          if (!content) continue;

          await supabase.from("whatsapp_messages").insert({
            conversation_id: conv.id,
            user_id: adminUserId,
            message_type: type,
            content,
            is_from_contact: !msg.fromMe,
            is_ai_response: false,
            zapi_message_id: msgId,
            status: "delivered",
            channel: "whatsapp",
            created_at: msg.timestamp
              ? new Date(Number(msg.timestamp) > 1e12 ? Number(msg.timestamp) : Number(msg.timestamp) * 1000).toISOString()
              : new Date().toISOString(),
          });
          messagesImported++;
        }
      } catch (e) {
        console.error(`Error fetching messages for ${phone}:`, e);
      }
    }

    return new Response(JSON.stringify({
      ok: true,
      adminUserId,
      conversationsImported,
      messagesImported,
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Sync history error:", error);
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
