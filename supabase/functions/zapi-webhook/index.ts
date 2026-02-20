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

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const payload = await req.json();
    console.log("Z-API Webhook received:", JSON.stringify(payload).slice(0, 500));

    // Get admin user_id
    const { data: roleData } = await supabase
      .from("user_roles")
      .select("user_id")
      .eq("role", "admin")
      .limit(1)
      .single();

    if (!roleData?.user_id) {
      console.error("No admin user found");
      return new Response(JSON.stringify({ ok: true }), { headers: corsHeaders });
    }
    const adminUserId = roleData.user_id;

    // Extract message data from Z-API payload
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
        return new Response(JSON.stringify({ ok: true }), { headers: corsHeaders });
      }
    }

    // Extract phone number
    const phone = sender.replace("@s.whatsapp.net", "").replace("@lid", "").replace(/[^0-9@]/g, "");

    // Extract contact name
    const contactName = payload.senderName || payload.pushName || payload.contactName || null;
    const profilePicUrl = payload.photo || null;

    // Detect audio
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
    } else if (payload.document) {
      messageType = "document";
      content = payload.document?.documentUrl || payload.document?.fileName || "[Documento]";
    }

    if (!content && !audioUrl) {
      return new Response(JSON.stringify({ ok: true }), { headers: corsHeaders });
    }

    // Find or create conversation
    let conversation: any = null;

    // Search by LID first
    if (lid) {
      const { data } = await supabase
        .from("whatsapp_conversations")
        .select("*")
        .eq("user_id", adminUserId)
        .eq("contact_lid", lid)
        .maybeSingle();
      conversation = data;
    }

    // Then by phone
    if (!conversation && phone) {
      const { data } = await supabase
        .from("whatsapp_conversations")
        .select("*")
        .eq("user_id", adminUserId)
        .eq("contact_phone", phone)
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
        })
        .select()
        .single();
      if (error) throw error;
      conversation = newConv;
    } else {
      // Update conversation
      const updates: any = {
        last_message_at: new Date().toISOString(),
        unread_count: (conversation.unread_count || 0) + unreadIncrement,
      };
      if (contactName && !conversation.contact_name) updates.contact_name = contactName;
      if (lid && !conversation.contact_lid) updates.contact_lid = lid;
      if (profilePicUrl && !conversation.profile_picture_url) updates.profile_picture_url = profilePicUrl;
      // Reconcile LID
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
      status: "delivered",
      channel: "whatsapp",
    });

    // Upsert contact
    if (phone) {
      const { data: existingContact } = await supabase
        .from("whatsapp_contacts")
        .select("id, bot_disabled")
        .eq("user_id", adminUserId)
        .eq("phone", phone)
        .maybeSingle();

      // Detect human request
      const lowerContent = content.toLowerCase();
      const wantsHuman = HUMAN_TRIGGERS.some((t) => lowerContent.includes(t));

      if (!existingContact) {
        await supabase.from("whatsapp_contacts").insert({
          user_id: adminUserId,
          phone: phone,
          name: contactName,
          lid: lid,
          profile_picture_url: profilePicUrl,
          bot_disabled: wantsHuman,
        });
      } else if (wantsHuman && !existingContact.bot_disabled) {
        await supabase
          .from("whatsapp_contacts")
          .update({ bot_disabled: true })
          .eq("id", existingContact.id);
      }

      // If message from contact and not from me, trigger AI
      if (!isFromMe) {
        // Check AI config
        const { data: aiConfig } = await supabase
          .from("ai_assistant_config")
          .select("is_active")
          .eq("user_id", adminUserId)
          .maybeSingle();

        const contactBotDisabled = existingContact?.bot_disabled || wantsHuman;
        const convAiDisabled = conversation.ai_disabled;

        if (aiConfig?.is_active && !contactBotDisabled && !convAiDisabled) {
          // Call zapi-ai-respond async (fire and forget)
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
              audioUrl: audioUrl,
              zapiMessageId: messageId,
            }),
          }).catch((e) => console.error("Failed to call ai-respond:", e));
        }
      }
    }

    return new Response(JSON.stringify({ ok: true }), {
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
