// Atualiza nome/foto reais do contato comercial a partir da Z-API quando a conversa é aberta.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireApprovedUser } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function onlyDigits(v: string) {
  return (v || "").replace("@s.whatsapp.net", "").replace("@c.us", "").replace(/[^0-9]/g, "");
}

async function zapiJson(url: string, headers: Record<string, string>) {
  const res = await fetch(url, { headers });
  const text = await res.text();
  let data: any = {};
  try { data = text ? JSON.parse(text) : {}; } catch { data = { raw: text }; }
  return { ok: res.ok, status: res.status, data };
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  let auth: any;
  try {
    auth = await requireApprovedUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  try {
    const { conversation_id } = await req.json().catch(() => ({}));
    if (!conversation_id) {
      return new Response(JSON.stringify({ error: "conversation_id obrigatório" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: conv, error: convErr } = await supabase
      .from("whatsapp_conversations")
      .select("id,user_id,contact_phone,contact_name,profile_picture_url,sector")
      .eq("id", conversation_id)
      .maybeSingle();
    if (convErr) throw convErr;
    if (!conv || conv.sector !== "comercial") {
      return new Response(JSON.stringify({ ok: true, skipped: "not_comercial" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const INSTANCE_ID = Deno.env.get("ZAPI_INSTANCE_ID_COMERCIAL");
    const TOKEN = Deno.env.get("ZAPI_TOKEN_COMERCIAL");
    const CLIENT_TOKEN = Deno.env.get("ZAPI_CLIENT_TOKEN_COMERCIAL");
    if (!INSTANCE_ID || !TOKEN || !CLIENT_TOKEN) {
      return new Response(JSON.stringify({ error: "Z-API Comercial secrets ausentes" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const phone = onlyDigits(conv.contact_phone);
    const BASE = `https://api.z-api.io/instances/${INSTANCE_ID}/token/${TOKEN}`;
    const HEADERS = { "Client-Token": CLIENT_TOKEN, "Content-Type": "application/json" };

    let name: string | null = null;
    let photoUrl: string | null = null;
    let statusText: string | null = null;

    const candidates = [
      `${BASE}/phone-exists/${phone}`,
      `${BASE}/contacts/${phone}`,
      `${BASE}/profile/${phone}`,
    ];
    for (const url of candidates) {
      const r = await zapiJson(url, HEADERS).catch(() => null);
      if (!r?.ok) continue;
      const d = r.data || {};
      name = name || d.name || d.pushName || d.displayName || d.shortName || d.contact?.name || d.contact?.pushName || null;
      photoUrl = photoUrl || d.photo || d.profilePicture || d.profilePictureUrl || d.profilePicUrl || d.picture || d.image || d.contact?.photo || null;
      statusText = statusText || d.status || d.about || d.message || d.contact?.status || null;
    }

    if (!photoUrl) {
      const photoCandidates = [
        `${BASE}/profile-picture/${phone}`,
        `${BASE}/profile-picture?phone=${phone}`,
        `${BASE}/contacts/${phone}/profile-picture`,
      ];
      for (const url of photoCandidates) {
        const r = await zapiJson(url, HEADERS).catch(() => null);
        if (!r?.ok) continue;
        const d = r.data || {};
        photoUrl = d.photo || d.profilePicture || d.profilePictureUrl || d.profilePicUrl || d.link || d.url || d.image || null;
        if (photoUrl) break;
      }
    }

    const fallbackName = conv.contact_name || phone;
    const finalName = name || fallbackName;
    const patch: any = { updated_at: new Date().toISOString() };
    if (finalName && finalName !== conv.contact_name) patch.contact_name = finalName;
    if (photoUrl && photoUrl !== conv.profile_picture_url) patch.profile_picture_url = photoUrl;
    if (statusText) patch.conversation_state = { whatsapp_status: statusText, profile_synced_at: new Date().toISOString() };

    if (Object.keys(patch).length > 1) {
      await supabase.from("whatsapp_conversations").update(patch).eq("id", conv.id);
    }

    const contactPayload: any = {
      user_id: conv.user_id || auth.user?.id,
      phone,
      name: finalName,
      profile_picture_url: photoUrl || conv.profile_picture_url || null,
      updated_at: new Date().toISOString(),
    };
    const { data: existingContact } = await supabase
      .from("whatsapp_contacts")
      .select("id")
      .eq("user_id", contactPayload.user_id)
      .eq("phone", phone)
      .maybeSingle();
    if (existingContact?.id) {
      await supabase.from("whatsapp_contacts").update(contactPayload).eq("id", existingContact.id);
    } else {
      await supabase.from("whatsapp_contacts").insert(contactPayload);
    }

    return new Response(JSON.stringify({ ok: true, name: finalName, photo_url: photoUrl, status: statusText }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("comercial-sync-profile error", e);
    return new Response(JSON.stringify({ error: String(e) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});