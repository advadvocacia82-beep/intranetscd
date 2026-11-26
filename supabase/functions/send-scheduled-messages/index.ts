import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Fetch pending scheduled messages due now
    const { data: pending, error } = await supabase
      .from("scheduled_messages")
      .select("*, whatsapp_conversations(contact_phone, contact_lid)")
      .eq("status", "pending")
      .lte("scheduled_at", new Date().toISOString())
      .limit(50);

    if (error) throw error;

    let sent = 0;
    let failed = 0;

    for (const msg of pending || []) {
      try {
        const conv = msg.whatsapp_conversations as any;
        const supabaseUrl = Deno.env.get("SUPABASE_URL")!;

        const res = await fetch(`${supabaseUrl}/functions/v1/zapi-send-message`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
            // Sem este header a chamada interna recebia 401 e o agendamento não era enviado.
            "x-service-role-key": Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
          },
          body: JSON.stringify({
            phone: conv?.contact_phone,
            lid: conv?.contact_lid,
            content: msg.content,
            messageType: "text",
            conversationId: msg.conversation_id,
            userId: msg.user_id,
          }),
        });

        if (res.ok) {
          await supabase
            .from("scheduled_messages")
            .update({ status: "sent", sent_at: new Date().toISOString() })
            .eq("id", msg.id);
          sent++;
        } else {
          const errText = await res.text();
          await supabase
            .from("scheduled_messages")
            .update({ status: "failed", error_message: errText })
            .eq("id", msg.id);
          failed++;
        }
      } catch (e) {
        await supabase
          .from("scheduled_messages")
          .update({ status: "failed", error_message: String(e) })
          .eq("id", msg.id);
        failed++;
      }
    }

    return new Response(JSON.stringify({ ok: true, sent, failed }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Scheduled messages error:", error);
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
