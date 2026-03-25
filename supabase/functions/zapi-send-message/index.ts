import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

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

    const BASE_URL = `https://api.z-api.io/instances/${INSTANCE_ID}/token/${TOKEN}`;
    const ZAPI_HEADERS = {
      "Client-Token": CLIENT_TOKEN,
      "Content-Type": "application/json",
    };

    const body = await req.json();
    const { action, conversationId, phone, lid, content, messageType, fileUrl, fileBase64, fileName, userId } = body;

    // Check Z-API status
    if (action === "check-status") {
      const res = await fetch(`${BASE_URL}/status`, { headers: ZAPI_HEADERS });
      const data = await res.json();
      return new Response(JSON.stringify(data), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Determine recipient: prefer LID
    const recipient = lid || phone;
    if (!recipient) {
      return new Response(JSON.stringify({ error: "phone or lid required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let zapiEndpoint = "";
    let zapiBody: any = {};

    const type = messageType || "text";

    if (type === "text") {
      zapiEndpoint = "/send-text";
      zapiBody = { phone: recipient, message: content };
    } else if (type === "image") {
      zapiEndpoint = "/send-image";
      if (fileBase64) {
        zapiBody = { phone: recipient, image: fileBase64, caption: content || "" };
      } else {
        zapiBody = { phone: recipient, image: fileUrl, caption: content || "" };
      }
    } else if (type === "document") {
      zapiEndpoint = "/send-document/pdf";
      if (fileBase64) {
        zapiBody = { phone: recipient, document: fileBase64, fileName: fileName || "document.pdf", caption: content || "" };
      } else {
        zapiBody = { phone: recipient, document: fileUrl, fileName: fileName || "document.pdf", caption: content || "" };
      }
    } else if (type === "video") {
      zapiEndpoint = "/send-video";
      if (fileBase64) {
        zapiBody = { phone: recipient, video: fileBase64, caption: content || "" };
      } else {
        zapiBody = { phone: recipient, video: fileUrl, caption: content || "" };
      }
    } else if (type === "audio" || type === "ptt") {
      zapiEndpoint = "/send-audio";
      zapiBody = { phone: recipient, audio: fileBase64 || fileUrl };
    }

    const zapiRes = await fetch(`${BASE_URL}${zapiEndpoint}`, {
      method: "POST",
      headers: ZAPI_HEADERS,
      body: JSON.stringify(zapiBody),
    });

    const zapiData = await zapiRes.json();
    console.log("Z-API response:", zapiData);

    // Save message to DB if conversationId and userId provided
    if (conversationId && userId) {
      const supabase = createClient(
        Deno.env.get("SUPABASE_URL")!,
        Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
      );

      await supabase.from("whatsapp_messages").insert({
        conversation_id: conversationId,
        user_id: userId,
        message_type: type,
        content: content || fileUrl || "",
        is_from_contact: false,
        is_ai_response: false,
        zapi_message_id: zapiData?.messageId || zapiData?.id || null,
        status: zapiRes.ok ? "sent" : "failed",
        channel: "whatsapp",
      });

      // Update conversation last_message_at
      await supabase
        .from("whatsapp_conversations")
        .update({ last_message_at: new Date().toISOString() })
        .eq("id", conversationId);
    }

    return new Response(JSON.stringify(zapiData), {
      status: zapiRes.ok ? 200 : 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Send message error:", error);
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
