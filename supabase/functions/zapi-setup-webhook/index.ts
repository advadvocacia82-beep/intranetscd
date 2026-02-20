import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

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
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL");

    if (!INSTANCE_ID || !TOKEN || !CLIENT_TOKEN || !SUPABASE_URL) {
      return new Response(JSON.stringify({ error: "Z-API secrets not configured" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const BASE_URL = `https://api.z-api.io/instances/${INSTANCE_ID}/token/${TOKEN}`;
    const webhookUrl = `${SUPABASE_URL}/functions/v1/zapi-webhook`;

    const ZAPI_HEADERS = {
      "Client-Token": CLIENT_TOKEN,
      "Content-Type": "application/json",
    };

    const results: any = {};

    // Set received webhook
    const res1 = await fetch(`${BASE_URL}/update-webhook-received`, {
      method: "PUT",
      headers: ZAPI_HEADERS,
      body: JSON.stringify({ value: webhookUrl }),
    });
    results.received = { status: res1.status, data: await res1.json().catch(() => null) };

    // Set delivery webhook
    const res2 = await fetch(`${BASE_URL}/update-webhook-delivery`, {
      method: "PUT",
      headers: ZAPI_HEADERS,
      body: JSON.stringify({ value: webhookUrl }),
    });
    results.delivery = { status: res2.status, data: await res2.json().catch(() => null) };

    // Set message status webhook
    const res3 = await fetch(`${BASE_URL}/update-webhook-message-status`, {
      method: "PUT",
      headers: ZAPI_HEADERS,
      body: JSON.stringify({ value: webhookUrl }),
    });
    results.messageStatus = { status: res3.status, data: await res3.json().catch(() => null) };

    return new Response(JSON.stringify({ webhookUrl, results }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Setup webhook error:", error);
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
