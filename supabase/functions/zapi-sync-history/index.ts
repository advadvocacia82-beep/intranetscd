import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireApprovedUser } from "../_shared/auth.ts";
import {
  digits,
  isNumericIdentity,
  rememberLid,
  resolveKnownContactName,
  resolveSectorOwner,
  trustedName,
} from "../_shared/wa-identity.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

type Sector = "atendimento" | "comercial";

const timestamp = (value: unknown) => {

  const numeric = Number(value);
  // Sem horário original não inventamos "agora" (mensagem antiga viraria nova).
  if (!Number.isFinite(numeric) || numeric <= 0) return null;
  return new Date(numeric > 1e12 ? numeric : numeric * 1000).toISOString();
};

const STATUS_MAP: Record<string, string> = {
  PENDING: "pending", SENT: "sent", SERVER_ACK: "sent", RECEIVED: "delivered",
  DELIVERY_ACK: "delivered", DELIVERED: "delivered", READ: "read", READ_BY_ME: "read",
  PLAYED: "read", FAILED: "failed", ERROR: "failed",
};
const normalizeStatus = (value: unknown) =>
  STATUS_MAP[String(value || "").toUpperCase()] || "delivered";

function messageContent(message: any) {
  const text = message.text?.message || message.body || message.message?.conversation ||
    message.message?.extendedTextMessage?.text ||
    (typeof message.message === "string" ? message.message : "") || message.caption ||
    message.image?.caption || message.video?.caption || message.document?.caption || "";
  if (text) return text;
  if (message.image || message.message?.imageMessage) return "[imagem]";
  if (message.video || message.message?.videoMessage) return "[vídeo]";
  if (message.audio || message.ptt || message.message?.audioMessage) return "[áudio]";
  if (message.document || message.message?.documentMessage) return "[documento]";
  if (message.sticker || message.message?.stickerMessage) return "[figurinha]";
  return "";
}

function messageType(message: any) {
  if (message.image || message.message?.imageMessage) return "image";
  if (message.video || message.message?.videoMessage) return "video";
  if (message.audio || message.ptt || message.message?.audioMessage) return "audio";
  if (message.document || message.message?.documentMessage) return "document";
  if (message.sticker || message.message?.stickerMessage) return "sticker";
  return "text";
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    await requireApprovedUser(req);
  } catch (response) {
    if (response instanceof Response) return response;
    throw response;
  }

  try {
    const body = await req.json().catch(() => ({}));
    const sector: Sector = body?.sector === "comercial" ? "comercial" : "atendimento";
    const suffix = sector === "comercial" ? "_COMERCIAL" : "";
    const instanceId = Deno.env.get(`ZAPI_INSTANCE_ID${suffix}`);
    const token = Deno.env.get(`ZAPI_TOKEN${suffix}`);
    const clientToken = Deno.env.get(`ZAPI_CLIENT_TOKEN${suffix}`);
    if (!instanceId || !token || !clientToken) {
      return new Response(JSON.stringify({ error: `Credenciais Z-API de ${sector} ausentes` }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const cloud = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );
    const ownerId = await resolveSectorOwner(cloud, sector, instanceId);
    if (!ownerId) {
      return new Response(JSON.stringify({ error: "Setor sem responsável ativo" }), {
        status: 409,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const agent = { user_id: ownerId };


    const baseUrl = `https://api.z-api.io/instances/${instanceId}/token/${token}`;
    const headers = { "Client-Token": clientToken, "Content-Type": "application/json" };
    // Lotes com orçamento de tempo: nunca ultrapassa o limite do servidor (150s).
    const inicio = Date.now();
    const ORCAMENTO_MS = 90_000;
    const desde = Math.max(0, Number(body?.desde) || 0);
    const limite = Math.min(60, Math.max(1, Number(body?.limite) || 25));
    const completo = body?.completo === true;
    const maxPaginasMsg = completo ? 200 : 2;

    let allChats: any[] = [];
    for (let page = 1; page <= 100; page++) {
      const response = await fetch(`${baseUrl}/chats?page=${page}&pageSize=100`, { headers });
      if (!response.ok) throw new Error(`Z-API chats: HTTP ${response.status}`);
      const payload = await response.json().catch(() => []);
      const chunk = Array.isArray(payload) ? payload : payload.chats || [];
      allChats.push(...chunk);
      if (chunk.length < 100) break;
    }
    // Mais recentes primeiro; ignora status/broadcast/newsletter.
    allChats = allChats
      .filter((c) => !/status@broadcast|@newsletter|@broadcast/i.test(String(c.phone || c.id || "")))
      .sort((a, b) => Number(b.lastMessageTime || b.t || 0) - Number(a.lastMessageTime || a.t || 0));

    // Sincronizar só a conversa aberta, quando pedido.
    if (body?.conversation_id) {
      const { data: alvo } = await cloud.from("whatsapp_conversations")
        .select("contact_phone, contact_lid, group_id").eq("id", body.conversation_id).maybeSingle();
      const chaves = new Set([alvo?.group_id, alvo?.contact_phone, alvo?.contact_lid].filter(Boolean).map(String));
      allChats = allChats.filter((c) => {
        const raw = String(c.phone || c.id || "");
        return chaves.has(raw) || chaves.has(digits(raw));
      });
    }
    const chats = body?.conversation_id ? allChats : allChats.slice(desde, desde + limite);
    let processados = 0;

    let conversationsImported = 0;
    let lidsPendentes = 0;

    let conversationsUpdated = 0;
    let messagesImported = 0;
    const errors: Array<{ chat_id: string; error: string }> = [];

    for (const chat of chats) {
      if (Date.now() - inicio > ORCAMENTO_MS) break;
      processados++;
      const rawChatId = String(chat.phone || chat.id || chat.chatId || "");
      const isGroup = chat.isGroup === true || /@g\.us$|-group$/i.test(rawChatId) ||
        /^120363[0-9]+$/.test(digits(rawChatId));
      const isLid = /@lid$/i.test(rawChatId);
      const chatDigits = digits(rawChatId);
      if (!rawChatId || (!chatDigits && !isGroup)) continue;

      // LID nunca cria conversa: resolvemos para o telefone real (mapa/agenda).
      let phoneDigits = isGroup || isLid ? "" : chatDigits;
      let lidDigits = isLid ? chatDigits : digits(chat.lid);
      if (isLid) {
        const { data: link } = await cloud.from("whatsapp_lid_map")
          .select("phone").eq("sector", sector).eq("lid", chatDigits).maybeSingle();
        phoneDigits = digits(link?.phone);
        if (phoneDigits === chatDigits || phoneDigits.length >= 14) phoneDigits = "";
        if (!phoneDigits) {
          const { data: contact } = await cloud.from("whatsapp_contacts")
            .select("phone").eq("lid", chatDigits).limit(1).maybeSingle();
          phoneDigits = digits(contact?.phone);
          if (phoneDigits === chatDigits || phoneDigits.length >= 14) phoneDigits = "";
        }
        if (!phoneDigits) {
          lidsPendentes++;
          continue;
        }
      }
      if (lidDigits) {
        await rememberLid(cloud, sector, {
          lid: lidDigits,
          phone: phoneDigits,
          name: chat.name || chat.title || chat.pushName,
          source: "sync_history",
        });
      }

      const canonicalChatId = isGroup ? `group:${rawChatId}` : `phone:${phoneDigits}`;

      let { data: conversation } = await cloud.from("whatsapp_conversations")
        .select("id, contact_name, contact_phone")
        .eq("zapi_instance_id", instanceId)
        .eq("sector", sector)
        .eq("canonical_chat_id", canonicalChatId)
        .maybeSingle();

      if (!conversation) {
        const exact = await cloud.from("whatsapp_conversations")
          .select("id, contact_name, contact_phone")
          .eq("sector", sector)
          .eq(isGroup ? "group_id" : "contact_phone", isGroup ? rawChatId : phoneDigits)
          .limit(1)
          .maybeSingle();
        conversation = exact.data;
      }

      const zapiName = trustedName(chat.name, chat.title, chat.pushName);
      const known = zapiName || isGroup
        ? { name: zapiName, picture: null as string | null }
        : await resolveKnownContactName(cloud, phoneDigits);
      const resolvedName = zapiName || known.name;
      const patch = {
        user_id: agent.user_id,
        contact_phone: isGroup ? chatDigits : phoneDigits,
        contact_lid: lidDigits || null,
        contact_name: resolvedName,
        profile_picture_url:
          chat.photo || chat.profilePicture || chat.profilePictureUrl || known.picture || null,
        channel: "whatsapp",
        sector,
        zapi_instance_id: instanceId,
        canonical_chat_id: canonicalChatId,
        is_group: isGroup,
        group_id: isGroup ? rawChatId : null,
      } as Record<string, unknown>;
      const chatAt = timestamp(chat.lastMessageTime || chat.t || chat.timestamp);
      if (chatAt) patch.last_message_at = chatAt;
      // Estado real de leitura da Z-API: só aplicamos quando ela informa.
      if (chat.unread !== undefined && chat.unread !== null && Number.isFinite(Number(chat.unread))) {
        patch.unread_count = Math.max(0, Number(chat.unread));
      }

      if (conversation?.id) {
        const existingName = String(conversation.contact_name || "").trim();
        const safePatch = {
          ...patch,
          contact_name: resolvedName && (!existingName || isNumericIdentity(existingName)) ? resolvedName : existingName || null,
          contact_phone: patch.contact_phone || conversation.contact_phone,
        };
        const { error } = await cloud.from("whatsapp_conversations").update(safePatch).eq("id", conversation.id);
        if (error) {
          errors.push({ chat_id: rawChatId, error: error.message });
          continue;
        }
        conversationsUpdated++;
      } else {
        const { data, error } = await cloud.from("whatsapp_conversations").insert(patch).select("id").single();
        if (error || !data?.id) {
          errors.push({ chat_id: rawChatId, error: error?.message || "Falha ao criar conversa" });
          continue;
        }
        conversation = data as any;
        conversationsImported++;
      }


      if (!conversation?.id) continue;
      try {
        for (let page = 1; page <= maxPaginasMsg; page++) {
          const response = await fetch(`${baseUrl}/chat-messages/${encodeURIComponent(rawChatId)}?page=${page}&pageSize=200`, { headers });
          if (!response.ok) break;
          const payload = await response.json().catch(() => []);
          const messages = Array.isArray(payload) ? payload : payload.messages || [];
          if (messages.length === 0) break;
          const rows = messages.map((message: any) => {
            const id = message.messageId || message.id;
            const content = messageContent(message);
            const at = timestamp(message.momment || message.timestamp);
            if (!id || !content || !at) return null;
            const participant = String(message.participantPhone || message.participant || message.author || "");
            return {
              conversation_id: conversation.id,
              user_id: agent.user_id,
              message_type: messageType(message),
              content,
              is_from_contact: !message.fromMe,
              is_ai_response: false,
              zapi_message_id: String(id),
              status: normalizeStatus(message.status),
              channel: "whatsapp",
              sector,
              zapi_instance_id: instanceId,
              provider_timestamp: at,
              created_at: at,
              group_sender_name: isGroup && !message.fromMe
                ? message.senderName || message.participantName || message.pushName || null
                : null,
              group_sender_phone: isGroup && !message.fromMe ? digits(participant) || null : null,
            };
          }).filter(Boolean);
          if (rows.length) {
            // O índice único de zapi_message_id é PARCIAL, então o upsert (ON CONFLICT) era recusado pelo Postgres
            // e nenhuma mensagem era importada. Aqui: descobre as já existentes (nesta conta) e insere só as novas.
            const ids = rows.map((r: any) => r.zapi_message_id).filter(Boolean);
            const { data: jaExistem, error: exErr } = await cloud.from("whatsapp_messages")
              .select("zapi_message_id").eq("sector", sector).in("zapi_message_id", ids);
            if (exErr) { errors.push({ chat_id: rawChatId, error: exErr.message }); continue; }
            const existentes = new Set((jaExistem || []).map((r: any) => r.zapi_message_id));
            const novas = rows.filter((r: any) => !r.zapi_message_id || !existentes.has(r.zapi_message_id));
            if (novas.length) {
              const { data, error } = await cloud.from("whatsapp_messages").insert(novas).select("id");
              if (error && error.code === "23505") {
                // Corrida com o webhook: insere uma a uma, ignorando as que já entraram.
                for (const r of novas) {
                  const { error: e1 } = await cloud.from("whatsapp_messages").insert(r);
                  if (!e1) messagesImported += 1;
                  else if (e1.code !== "23505") errors.push({ chat_id: rawChatId, error: e1.message });
                }
              } else if (error) errors.push({ chat_id: rawChatId, error: error.message });
              else messagesImported += data?.length || 0;
            }
          }
          if (messages.length < 200) break;
        }
      } catch (error) {
        errors.push({ chat_id: rawChatId, error: String(error) });
      }
    }

    return new Response(JSON.stringify({
      ok: errors.length === 0,
      sector,
      ranAt: new Date().toISOString(),
      chatsScanned: processados,
      totalChats: allChats.length,
      proximoDesde: desde + processados,
      temMais: !body?.conversation_id && desde + processados < allChats.length,
      conversationsImported,
      conversationsUpdated,
      conversationsTouched: conversationsImported + conversationsUpdated,
      lidsPendentes,

      messagesImported,
      errors,
    }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (error) {
    console.error("[zapi-sync-history]", error);
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});