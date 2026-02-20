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
      return new Response(JSON.stringify({ error: "Z-API secrets not configured", instanceId: INSTANCE_ID }), {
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

    // 1. Use update-every-webhooks to set all at once (most reliable)
    const bulkRes = await fetch(`${BASE_URL}/update-every-webhooks`, {
      method: "PUT",
      headers: ZAPI_HEADERS,
      body: JSON.stringify({ 
        value: webhookUrl,
        notifySentByMe: true,  // Also receive callbacks for messages sent by me
      }),
    });
    const bulkData = await bulkRes.json().catch(() => null);
    
    console.log("Bulk webhook update:", JSON.stringify(bulkData));

    // 2. Also set received specifically to ensure it's correct
    const receivedRes = await fetch(`${BASE_URL}/update-webhook-received`, {
      method: "PUT",
      headers: ZAPI_HEADERS,
      body: JSON.stringify({ value: webhookUrl }),
    });
    const receivedData = await receivedRes.json().catch(() => null);

    // 3. Also set received-delivery (sent by me webhook)
    const deliveryRes = await fetch(`${BASE_URL}/update-webhook-received-delivery`, {
      method: "PUT",
      headers: ZAPI_HEADERS,
      body: JSON.stringify({ value: webhookUrl }),
    });
    const deliveryData = await deliveryRes.json().catch(() => null);

    // 4. Check current status
    const statusRes = await fetch(`${BASE_URL}/status`, { headers: ZAPI_HEADERS });
    const statusData = await statusRes.json().catch(() => null);

    const allOk = bulkRes.ok || receivedRes.ok;

    return new Response(JSON.stringify({ 
      webhookUrl, 
      allOk,
      instanceId: INSTANCE_ID,
      instanceStatus: statusData,
      results: {
        bulkUpdate: { status: bulkRes.status, ok: bulkRes.ok, data: bulkData },
        received: { status: receivedRes.status, ok: receivedRes.ok, data: receivedData },
        receivedDelivery: { status: deliveryRes.status, ok: deliveryRes.ok, data: deliveryData },
      }
    }), {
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
