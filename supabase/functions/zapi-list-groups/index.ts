// Lista grupos disponíveis na instância oficial do WhatsApp (Z-API).
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireApprovedUser } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  let authUserId = "";
  try {
    const auth = await requireApprovedUser(req);
    authUserId = auth.userId;
  }
  catch (resp) { if (resp instanceof Response) return resp; throw resp; }

  try {
    const body = await req.json().catch(() => ({}));
    const sector = body?.sector === "comercial" ? "comercial" : "atendimento";
    const suffix = sector === "comercial" ? "_COMERCIAL" : "";
    const INSTANCE_ID = Deno.env.get(`ZAPI_INSTANCE_ID${suffix}`);
    const TOKEN = Deno.env.get(`ZAPI_TOKEN${suffix}`);
    const CLIENT_TOKEN = Deno.env.get(`ZAPI_CLIENT_TOKEN${suffix}`);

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
        const groupId = String(c.phone || c.id || "");
        const isGroup = c.isGroup === true || groupId.endsWith("-group") || groupId.endsWith("@g.us");
        if (isGroup) {
          groups.push({
            group_id: groupId,
            group_name: c.name || c.title || "(sem nome)",
            group_photo: c.photo || c.profilePicture || c.profilePictureUrl || null,
            participants: Array.isArray(c.participants) ? c.participants : [],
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

    // A listagem de chats nem sempre inclui foto e participantes. Completa os
    // metadados pelo endpoint oficial de cada grupo, em paralelo e sem bloquear
    // indefinidamente caso um grupo antigo já não esteja acessível.
    await Promise.all(unique.map(async (group) => {
      try {
        const metadataRes = await fetch(
          `${BASE_URL}/group-metadata/${encodeURIComponent(group.group_id)}`,
          { headers: { "Client-Token": CLIENT_TOKEN } },
        );
        if (!metadataRes.ok) return;
        const metadata = await metadataRes.json().catch(() => ({}));
        group.group_name = metadata.subject || metadata.name || group.group_name;
        group.group_photo =
          metadata.image ||
          metadata.photo ||
          metadata.profilePicture ||
          metadata.profilePictureUrl ||
          group.group_photo;
        group.participants = Array.isArray(metadata.participants)
          ? metadata.participants
          : group.participants;
        group.participants_count = metadata.participantsCount ?? group.participants.length;
      } catch (error) {
        console.warn(`[zapi-list-groups] metadata unavailable group=${group.group_id}`, error);
      }
    }));

    let repaired = 0;
    let imported = 0;
    let pending = 0;
    const errors: Array<{ group_id: string; error: string }> = [];
    if (body?.repair === true && unique.length > 0) {
      const supabaseUrl = Deno.env.get("SUPABASE_URL");
      const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
      if (supabaseUrl && serviceKey) {
        const supabase = createClient(supabaseUrl, serviceKey);
        for (const group of unique) {
          const digits = group.group_id.replace(/[^0-9]/g, "");
          const patch = {
            is_group: true,
            group_id: group.group_id,
            canonical_chat_id: `group:${group.group_id}`,
            zapi_instance_id: INSTANCE_ID,
            contact_name: group.group_name === "(sem nome)" ? "Carregando identificação do grupo…" : group.group_name,
            profile_picture_url: group.group_photo,
            group_participants: group.participants,
            group_metadata_updated_at: new Date().toISOString(),
          };
          const { data: byGroup } = await supabase
            .from("whatsapp_conversations")
            .select("id")
            .eq("sector", sector)
            .eq("group_id", group.group_id)
            .limit(1)
            .maybeSingle();
          const target = byGroup?.id
            ? byGroup
            : (await supabase.from("whatsapp_conversations").select("id").eq("sector", sector).eq("contact_phone", digits).limit(1).maybeSingle()).data;
          if (target?.id) {
            const { error } = await supabase
              .from("whatsapp_conversations")
              .update(patch)
              .eq("id", target.id)
              .eq("sector", sector);
            if (!error) repaired++;
            else errors.push({ group_id: group.group_id, error: error.message });
            continue;
          }

          if (!authUserId || authUserId === "service-role") {
            pending++;
            errors.push({ group_id: group.group_id, error: "Grupo novo sem responsável identificado" });
            continue;
          }

          const { error } = await supabase.from("whatsapp_conversations").insert({
            ...patch,
            user_id: authUserId,
            contact_phone: digits,
            channel: "whatsapp",
            sector,
            unread_count: 0,
            last_message: null,
          });
          if (!error) imported++;
          else errors.push({ group_id: group.group_id, error: error.message });
        }
      }
    }

    return new Response(
      JSON.stringify({ connected, sector, instanceId: INSTANCE_ID, groups: unique, total: unique.length, repaired, imported, pending, errors }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (e) {
    console.error("[zapi-list-groups]", e);
    return new Response(JSON.stringify({ error: String(e) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
