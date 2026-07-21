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

  // ── STEP 1: Backfill de conversas a partir de GET /chats ──────────────────
  // Lista chats da instância Z-API Comercial e cria/atualiza whatsapp_conversations
  // com sector='comercial'. Sem isso, não há conversas para popular do nada.
  let chatsImported = 0;
  if (!onlyConvId) {
    try {
      const chatsRes = await fetch(`${BASE}/chats?page=1&pageSize=100`, { headers: HEADERS });
      if (chatsRes.ok) {
        const chatsJson = await chatsRes.json();
        const chats = Array.isArray(chatsJson) ? chatsJson : (chatsJson.chats || chatsJson.data || []);
        for (const c of chats) {
          const phoneRaw = (c.phone || c.id || "").toString();
          const phone = phoneRaw.replace("@s.whatsapp.net", "").replace("@c.us", "").replace(/[^0-9]/g, "");
          if (!phone) continue;
          // Ignora grupos
          if (phoneRaw.includes("@g.us") || (c.isGroup === true)) continue;
          const name = c.name || c.pushName || c.shortName || null;
          const lastTs = c.lastMessageTime || c.messageTimestamp || null;
          let lastIso = new Date().toISOString();
          try {
            if (lastTs) {
              const ms = Number(lastTs) > 1e12 ? Number(lastTs) : Number(lastTs) * 1000;
              const d = new Date(ms);
              if (!isNaN(d.getTime())) lastIso = d.toISOString();
            }
          } catch { /* keep default */ }


          const { data: existingConv } = await supabase
            .from("whatsapp_conversations")
            .select("id, sector, contact_name")
            .eq("user_id", adminUserId)
            .eq("contact_phone", phone)
            .maybeSingle();

          if (!existingConv) {
            const { data: created } = await supabase
              .from("whatsapp_conversations")
              .insert({
                user_id: adminUserId,
                contact_phone: phone,
                contact_name: name,
                channel: "whatsapp",
                sector: "comercial",
                ai_disabled: false,
                last_message_at: lastIso,
                unread_count: c.unreadCount || 0,
              })
              .select("id")
              .single();
            if (created?.id) chatsImported++;
          } else {
            const patch: any = { last_message_at: lastIso };
            if (!existingConv.contact_name && name) patch.contact_name = name;
            if (existingConv.sector !== "comercial") patch.sector = "comercial";
            if (existingConv.sector !== "comercial") patch.ai_disabled = false;
            await supabase.from("whatsapp_conversations").update(patch).eq("id", existingConv.id);
          }
        }
      } else {
        console.error("comercial-sync-messages: GET /chats failed", chatsRes.status, await chatsRes.text().catch(()=>""));
      }
    } catch (e) {
      console.error("comercial-sync-messages: chats step error", e);
    }
  }

  // Lista de telefones a sincronizar (agora inclui as recém-criadas)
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
      .limit(100);
    targets = (data || []).map((d: any) => ({ id: d.id, phone: d.contact_phone }));
  }


  let messagesImported = 0;
  let conversationsTouched = 0;

  // Extrai texto do payload considerando todos os formatos que a Z-API devolve
  // (varia por tipo de mensagem e direção). Retorna string vazia quando é mídia
  // sem legenda — nesse caso usamos placeholder baseado no tipo.
  const extractContent = (m: any): { content: string; type: string } => {
    const text =
      m.text?.message ||
      m.body ||
      m.message?.conversation ||
      m.message?.extendedTextMessage?.text ||
      (typeof m.message === "string" ? m.message : "") ||
      m.caption ||
      m.image?.caption ||
      m.video?.caption ||
      m.document?.caption ||
      m.audio?.caption ||
      "";
    let type = "text";
    if (m.image || m.message?.imageMessage) type = "image";
    else if (m.video || m.message?.videoMessage) type = "video";
    else if (m.audio || m.message?.audioMessage) type = "audio";
    else if (m.document || m.message?.documentMessage) type = "document";
    else if (m.sticker || m.message?.stickerMessage) type = "sticker";
    else if (m.location || m.message?.locationMessage) type = "location";
    if (text) return { content: text, type };
    const label =
      type === "image" ? "imagem"
      : type === "video" ? "vídeo"
      : type === "audio" ? "áudio"
      : type === "document" ? "documento"
      : type === "sticker" ? "figurinha"
      : type === "location" ? "localização"
      : "";
    if (label) return { content: `[${label}]`, type };
    return { content: "", type };
  };

  for (const t of targets) {
    if (!t.phone) continue;
    try {
      const res = await fetch(`${BASE}/chat-messages/${t.phone}`, { headers: HEADERS });
      if (!res.ok) continue;
      const j = await res.json();
      const msgs = Array.isArray(j) ? j : j.messages || [];
      for (const m of msgs.slice(0, 200)) {
        const mid = m.messageId || m.id;
        if (!mid) continue;
        const fromMe = m.fromMe === true;
        const { content, type } = extractContent(m);
        // Aceita mensagens outgoing (fromMe) mesmo sem conteúdo textual —
        // usa placeholder do tipo. Sem isso conversas ficavam com só os
        // recados do lead. Só descarta se realmente não houver nada.
        if (!content) continue;
        const { data: existing } = await supabase
          .from("whatsapp_messages").select("id").eq("zapi_message_id", mid).maybeSingle();
        if (existing) continue;
        await supabase.from("whatsapp_messages").insert({
          conversation_id: t.id,
          user_id: adminUserId,
          message_type: type,
          content,
          is_from_contact: !fromMe,
          is_ai_response: false,
          zapi_message_id: mid,
          status: "delivered",
          channel: "whatsapp",
          created_at: m.timestamp
            ? new Date(Number(m.timestamp) > 1e12 ? Number(m.timestamp) : Number(m.timestamp) * 1000).toISOString()
            : new Date().toISOString(),
        });
        messagesImported++;
      }
      conversationsTouched++;
    } catch (e) {
      console.error("sync conv error", t.phone, e);
    }
  }

  return new Response(JSON.stringify({
    ok: true, chatsImported, conversationsTouched, messagesImported, targets: targets.length,
  }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
});

