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

    // Get config
    const { data: config, error: cfgErr } = await supabase
      .from("inss_alerta_config")
      .select("*")
      .limit(1)
      .single();

    if (cfgErr || !config) {
      return new Response(JSON.stringify({ error: "Config not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let body: any = {};
    try { body = await req.json(); } catch { /* cron calls with empty body */ }

    const { test, destinatarioId } = body;

    // Get recipients
    let recipientQuery = supabase.from("inss_alerta_destinatarios").select("*").eq("ativo", true);
    if (test && destinatarioId) {
      recipientQuery = supabase.from("inss_alerta_destinatarios").select("*").eq("id", destinatarioId);
    }

    const { data: recipients, error: recErr } = await recipientQuery;
    if (recErr || !recipients || recipients.length === 0) {
      return new Response(JSON.stringify({ error: "No active recipients found" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const results: any[] = [];

    for (const dest of recipients) {
      try {
        const phone = dest.telefone.replace(/\D/g, "");
        const fullPhone = phone.startsWith("55") ? phone : `55${phone}`;

        const res = await fetch(`${BASE_URL}/send-text`, {
          method: "POST",
          headers: {
            "Client-Token": CLIENT_TOKEN,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            phone: fullPhone,
            message: config.mensagem_automatica,
          }),
        });

        const data = await res.json();
        console.log(`Sent to ${dest.nome} (${fullPhone}):`, data);
        results.push({ nome: dest.nome, status: res.ok ? "sent" : "failed", data });
      } catch (e) {
        console.error(`Error sending to ${dest.nome}:`, e);
        results.push({ nome: dest.nome, status: "error", error: String(e) });
      }
    }

    return new Response(JSON.stringify({ success: true, results }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("send-inss-reminder error:", error);
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
