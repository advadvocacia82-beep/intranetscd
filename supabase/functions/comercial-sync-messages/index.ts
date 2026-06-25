// Sincronização manual de mensagens da instância Z-API Comercial.
// Reaproveita /chat-messages/{phone} e faz upsert por zapi_message_id evitando duplicatas.
// Body opcional: { conversation_id?: string }  - se enviado, sincroniza só esta conversa.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireApprovedUser } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    await requireApprovedUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  const INSTANCE_ID = Deno.env.get("ZAPI_INSTANCE_ID_COMERCIAL");
  const TOKEN = Deno.env.get("ZAPI_TOKEN_COMERCIAL");
  const CLIENT_TOKEN = Deno.env.get("ZAPI_CLIENT_TOKEN_COMERCIAL");
  if (!INSTANCE_ID || !TOKEN || !CLIENT_TOKEN) {
    return new Response(JSON.stringify({ error: "Z-API Comercial secrets ausentes" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const BASE = `https://api.z-api.io/instances/${INSTANCE_ID}/token/${TOKEN}`;
  const HEADERS = { "Client-Token": CLIENT_TOKEN, "Content-Type": "application/json" };

  let body: any = {};
  try { body = await req.json(); } catch {}
  const onlyConvId: string | null = body?.conversation_id ?? null;

  // Resolver adminUserId (mesma lógica usada em zapi-sync-history)
  let adminUserId: string | null = null;
  const { data: aiCfg } = await supabase
    .from("ai_assistant_config").select("user_id").eq("is_active", true)
    .order("updated_at", { ascending: false }).limit(1).maybeSingle();
  adminUserId = aiCfg?.user_id ?? null;
  if (!adminUserId) {
    const { data: roleData } = await supabase
      .from("user_roles").select("user_id, created_at").eq("role", "admin")
      .order("created_at", { ascending: false }).limit(1).maybeSingle();
    adminUserId = roleData?.user_id ?? null;
  }
  if (!adminUserId) {
    return new Response(JSON.stringify({ error: "No admin user found" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // Lista de telefones a sincronizar
  let targets: Array<{ id: string; phone: string }> = [];

  if (onlyConvId) {
    const { data } = await supabase
      .from("whatsapp_conversations")
      .select("id, contact_phone, sector")
      .eq("id", onlyConvId).single();
    if (data && data.sector === "comercial") targets.push({ id: data.id, phone: data.contact_phone });
  } else {
    const { data } = await supabase
      .from("whatsapp_conversations")
      .select("id, contact_phone")
      .eq("sector", "comercial")
      .order("last_message_at", { ascending: false, nullsFirst: false })
      .limit(50);
    targets = (data || []).map((d: any) => ({ id: d.id, phone: d.contact_phone }));
  }

  let messagesImported = 0;
  let conversationsTouched = 0;

  for (const t of targets) {
    if (!t.phone) continue;
    try {
      const res = await fetch(`${BASE}/chat-messages/${t.phone}`, { headers: HEADERS });
      if (!res.ok) continue;
      const j = await res.json();
      const msgs = Array.isArray(j) ? j : j.messages || [];
      for (const m of msgs.slice(0, 100)) {
        const mid = m.messageId || m.id;
        const content = m.text?.message || m.body || m.message || "";
        if (!mid || !content) continue;
        const { data: existing } = await supabase
          .from("whatsapp_messages").select("id").eq("zapi_message_id", mid).maybeSingle();
        if (existing) continue;
        await supabase.from("whatsapp_messages").insert({
          conversation_id: t.id,
          user_id: adminUserId,
          message_type: "text",
          content,
          is_from_contact: !m.fromMe,
          is_ai_response: false,
          zapi_message_id: mid,
          status: "delivered",
          channel: "whatsapp",
          created_at: m.timestamp ? new Date(m.timestamp * 1000).toISOString() : new Date().toISOString(),
        });
        messagesImported++;
      }
      conversationsTouched++;
    } catch (e) {
      console.error("sync conv error", t.phone, e);
    }
  }

  return new Response(JSON.stringify({
    ok: true, conversationsTouched, messagesImported, targets: targets.length,
  }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
});
