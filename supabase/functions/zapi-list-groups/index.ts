// Lista grupos disponíveis na instância oficial do WhatsApp (Z-API).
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

    if (!INSTANCE_ID || !TOKEN || !CLIENT_TOKEN) {
      return new Response(JSON.stringify({ error: "Credenciais Z-API ausentes" }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const BASE_URL = `https://api.z-api.io/instances/${INSTANCE_ID}/token/${TOKEN}`;

    // status
    const statusRes = await fetch(`${BASE_URL}/status`, {
      headers: { "Client-Token": CLIENT_TOKEN },
    });
    const statusData = await statusRes.json().catch(() => ({}));
    const connected = statusData?.connected === true || statusData?.status === "connected";

    // grupos — paginação por 100
    const groups: any[] = [];
    let page = 1;
    const pageSize = 100;
    for (let i = 0; i < 20; i++) {
      const res = await fetch(`${BASE_URL}/chats?page=${page}&pageSize=${pageSize}`, {
        headers: { "Client-Token": CLIENT_TOKEN },
      });
      const chunk = await res.json().catch(() => []);
      if (!Array.isArray(chunk) || chunk.length === 0) break;
      for (const c of chunk) {
        // Z-API marca grupo com isGroup true ou phone que termina em -group ou @g.us
        const isGroup = c.isGroup === true || String(c.phone || "").includes("-") || String(c.phone || "").endsWith("@g.us");
        if (isGroup) {
          groups.push({
            group_id: c.phone || c.id,
            group_name: c.name || c.title || "(sem nome)",
            participants_count: c.participantsCount ?? null,
          });
        }
      }
      if (chunk.length < pageSize) break;
      page++;
    }

    // dedup
    const seen = new Set();
    const unique = groups.filter((g) => {
      if (seen.has(g.group_id)) return false;
      seen.add(g.group_id);
      return true;
    });

    return new Response(
      JSON.stringify({ connected, instanceId: INSTANCE_ID, groups: unique, total: unique.length }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (e) {
    console.error("[zapi-list-groups]", e);
    return new Response(JSON.stringify({ error: String(e) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
