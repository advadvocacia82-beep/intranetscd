import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

// ─── Comparação constant-time de segredos (anti timing attack) ────────────────
function timingSafeEqual(
  received: string | null | undefined,
  expected: string | null | undefined,
): boolean {
  if (!received || !expected) return false;
  const a = new TextEncoder().encode(received);
  const b = new TextEncoder().encode(expected);
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

function normalizeProviderTimestamp(value: unknown): string | null {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric <= 0) return null;
  const milliseconds = numeric > 1e12 ? numeric : numeric * 1000;
  const parsed = new Date(milliseconds);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

// ─── Resolve sector a partir do instance_id do webhook ───────────────────────
function resolveSectorFromInstance(
  instanceId: string | null,
): "atendimento" | "comercial" {
  if (!instanceId) return "atendimento";
  const idComercial = Deno.env.get("ZAPI_INSTANCE_ID_COMERCIAL");
  const idAtendimento = Deno.env.get("ZAPI_INSTANCE_ID");
  if (idComercial && timingSafeEqual(instanceId, idComercial))
    return "comercial";
  if (idAtendimento && timingSafeEqual(instanceId, idAtendimento))
    return "atendimento";
  console.warn(
    `[zapi-multi-webhook] WARNING fallback: instanceId=${instanceId} nao bate nenhum secret, caindo em sector=atendimento. Verifique secrets ZAPI_INSTANCE_ID e ZAPI_INSTANCE_ID_COMERCIAL.`,
  );
  return "atendimento"; // fallback seguro
}

// === Transcrição de áudio via Gemini multimodal (Lovable AI Gateway) ===
// Rodar ANTES do crm-sync para o matcher de gatilhos ver o texto real do áudio.
async function transcribeAudioGemini(
  mediaUrl: string,
  mime: string | null,
): Promise<string | null> {
  const key = Deno.env.get("LOVABLE_API_KEY");
  if (!key) return null;
  try {
    const audioRes = await fetch(mediaUrl);
    if (!audioRes.ok) {
      console.error("[transcribe] download failed", audioRes.status);
      return null;
    }
    const buf = new Uint8Array(await audioRes.arrayBuffer());
    const ct = (mime || audioRes.headers.get("content-type") || "audio/ogg").toLowerCase();
    const format =
      ct.includes("mp3") || ct.includes("mpeg") ? "mp3" :
      ct.includes("wav") ? "wav" :
      ct.includes("m4a") || ct.includes("mp4") ? "m4a" :
      ct.includes("webm") ? "webm" :
      ct.includes("aac") ? "aac" :
      ct.includes("flac") ? "flac" :
      "ogg";
    let bin = "";
    const chunk = 0x8000;
    for (let i = 0; i < buf.length; i += chunk) {
      bin += String.fromCharCode(...buf.subarray(i, i + chunk));
    }
    const b64 = btoa(bin);
    const t0 = Date.now();
    const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [{
          role: "user",
          content: [
            { type: "text", text: "Transcreva integralmente o áudio em português do Brasil. Responda APENAS com o texto transcrito, sem comentários nem aspas." },
            { type: "input_audio", input_audio: { data: b64, format } },
          ],
        }],
        temperature: 0,
      }),
    });
    if (!res.ok) {
      const t = await res.text().catch(() => "");
      console.error("[transcribe] gemini error", res.status, t.slice(0, 200));
      return null;
    }
    const j = await res.json().catch(() => ({} as any));
    const text = (j?.choices?.[0]?.message?.content || "").toString().trim();
    console.log(`[transcribe] webhook gemini ok ${Date.now() - t0}ms len=${text.length} fmt=${format}`);
    return text || null;
  } catch (e) {
    console.error("[transcribe] exception", e);
    return null;
  }
}


// ─── Detect event type from Z-API payload ────────────────────────────────────
function detectEventType(payload: any): string {
  const hasMessageContent = !!(
    payload.text?.message ||
    payload.body ||
    payload.message ||
    payload.caption ||
    payload.image ||
    payload.audio ||
    payload.video ||
    payload.document ||
    payload.sticker ||
    payload.ptt
  );
  if (
    payload.type === "ReceivedCallback" &&
    hasMessageContent &&
    payload.phone !== "status@broadcast"
  )
    return "message";
  if (
    payload.momType ||
    payload.text?.message ||
    payload.image ||
    payload.audio ||
    payload.video ||
    payload.document ||
    payload.sticker ||
    payload.ptt
  ) {
    if (!payload.type || payload.type === "chat" || payload.type === "text")
      return "message";
  }
  if (
    payload.type === "DeliveryCallback" ||
    payload.type === "ReceivedCallback"
  )
    return "delivery";
  if (payload.type === "MessageStatusCallback") return "message_status";
  if (payload.type === "ConnectedCallback") return "connected";
  if (payload.type === "DisconnectedCallback") return "disconnected";
  if (payload.type === "Qrcode") return "qrcode";
  if (payload.connected !== undefined) return "connected";
  if (payload.status === "DISCONNECTED") return "disconnected";
  return "unknown";
}

serve(async (req) => {
  if (req.method === "OPTIONS")
    return new Response(null, { headers: corsHeaders });

  try {
    const url = new URL(req.url);
    const instanceId = url.searchParams.get("instanceId");
    const configuredToken = Deno.env.get("ZAPI_WEBHOOK_TOKEN");
    const incomingToken = url.searchParams.get("token") || req.headers.get("client-token");
    if (!configuredToken || !timingSafeEqual(incomingToken, configuredToken)) {
      return new Response(JSON.stringify({ error: "Unauthorized webhook" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const officeInstance = Deno.env.get("ZAPI_INSTANCE_ID");
    const commercialInstance = Deno.env.get("ZAPI_INSTANCE_ID_COMERCIAL");
    if (!instanceId || (instanceId !== officeInstance && instanceId !== commercialInstance)) {
      return new Response(JSON.stringify({ error: "Unknown instance" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const sector = resolveSectorFromInstance(instanceId);
    const webhookReceivedAt = new Date().toISOString();

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const payload = await req.json().catch(() => ({}));
    const eventType = detectEventType(payload);

    console.log(
      `[zapi-multi-webhook] sector=${sector} instance_id=${instanceId} event=${eventType} payload=${JSON.stringify(payload).slice(0, 300)}`,
    );

    // ─── Resolver user_id pelo agente da instância ────────────────────────────
    let userId: string | null = null;

    if (instanceId) {
      const { data: agent } = await supabase
        .from("whatsapp_agents")
        .select("user_id")
        .eq("zapi_instance_id", instanceId)
        .eq("is_active", true)
        .maybeSingle();

      if (agent?.user_id) {
        userId = agent.user_id;
        console.log(
          `Resolved user_id from agent (instanceId=${instanceId}):`,
          userId,
        );
      }
    }

    // Fallback: ai_assistant_config ativo → admin mais recente
    if (!userId) {
      const { data: aiConfig } = await supabase
        .from("ai_assistant_config")
        .select("user_id")
        .eq("is_active", true)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (aiConfig?.user_id) {
        userId = aiConfig.user_id;
        console.log("Resolved user_id from ai_assistant_config:", userId);
      } else {
        const { data: roleData } = await supabase
          .from("user_roles")
          .select("user_id")
          .eq("role", "admin")
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        userId = roleData?.user_id ?? null;
        console.log(
          "Resolved user_id from user_roles (most recent admin):",
          userId,
        );
      }
    }

    if (!userId) {
      return new Response(JSON.stringify({ error: "No user resolved" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ─── Log do webhook ───────────────────────────────────────────────────────
    const { data: webhookLog } = await supabase.from("whatsapp_webhook_logs" as any).insert({
      user_id: userId,
      event_type: eventType,
      payload,
      received_at: webhookReceivedAt,
      zapi_instance_id: instanceId,
      sector,
      zapi_message_id: payload.messageId || payload.id || null,
      processing_status: "received",
    }).select("id").maybeSingle();

    const finishLog = async (status = "processed") => {
      if (!webhookLog?.id) return;
      const processedAt = new Date();
      await supabase.from("whatsapp_webhook_logs" as any).update({
        processed_at: processedAt.toISOString(),
        processing_ms: processedAt.getTime() - new Date(webhookReceivedAt).getTime(),
        processing_status: status,
      }).eq("id", webhookLog.id);
    };

    if (eventType === "message_status" || eventType === "delivery") {
      const messageId = payload.messageId || payload.id;
      const status = String(payload.status || payload.type || "sent").toLowerCase();
      if (messageId) await supabase.from("whatsapp_messages").update({ status }).eq("zapi_message_id", messageId).eq("zapi_instance_id", instanceId);
      await finishLog();
      return new Response(JSON.stringify({ ok: true, sector }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    if (eventType === "connected" || eventType === "disconnected") {
      await supabase.from("whatsapp_agents").update({
        connection_status: eventType,
        connection_changed_at: webhookReceivedAt,
        last_webhook_at: webhookReceivedAt,
      }).eq("zapi_instance_id", instanceId).eq("is_active", true);
      await finishLog();
      return new Response(JSON.stringify({ ok: true, sector }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // ─── Processar mensagem recebida ──────────────────────────────────────────
    if (eventType === "message") {
      const rawPhone = (payload.phone || "").toString();
      // Z-API envia "<lid>@lid" quando a mensagem foi enviada pelo WhatsApp
      // Business companion (celular). Esse "lid" NÃO é o telefone real do
      // destinatário — se cair na criação de conversa normal, vira fantasma.
      // LID-only quando o próprio phone é @lid SEM dígitos de telefone real.
      // Se o phone numérico existe, tratamos como conversa normal e usamos
      // chatLid apenas para memoizar contact_lid (evita falso descarte).
      const phoneDigits = rawPhone
        .replace("@s.whatsapp.net", "")
        .replace("@c.us", "")
        .replace(/@lid.*$/i, "")
        .replace(/[^0-9]/g, "");
      // Heurística LID: rawPhone marca @lid OU dígitos têm 15+ caracteres
      // (telefones internacionais válidos têm no máx 14, e LIDs do WhatsApp Business
      // companion costumam ter 15+ — ex: 115019308105883).
      const payloadIsGroup =
        payload.isGroup === true ||
        payload.isGroupMessage === true ||
        /@g\.us$/i.test(rawPhone) ||
        /-group$/i.test(rawPhone);
      const looksLikeLidByLength = !payloadIsGroup && phoneDigits.length >= 15;
      const hasLidMarker = /@lid\b/i.test(rawPhone);
      const isLid = (hasLidMarker && !phoneDigits) || looksLikeLidByLength;
      const lidDigits = (rawPhone.match(/(\d+)@lid/i)?.[1] ||
        (payload.chatLid || "").toString().replace(/[^0-9]/g, "") ||
        (looksLikeLidByLength ? phoneDigits : "") ||
        "").trim();
      let phone = isLid ? "" : phoneDigits;
      const mediaCaption =
        payload.image?.caption ||
        payload.video?.caption ||
        payload.document?.caption ||
        payload.document?.fileName ||
        "";
      // ─── Media extraction (URL + mime) ─────────────────────────────────────
      // Z-API expõe URLs públicas em campos como imageUrl/audioUrl/videoUrl/documentUrl.
      // Mantemos fallbacks múltiplos para resiliência contra mudanças de schema.
      const mediaUrl: string | null =
        payload.image?.imageUrl ||
        payload.image?.url ||
        payload.audio?.audioUrl ||
        payload.audio?.url ||
        payload.ptt?.audioUrl ||
        payload.ptt?.url ||
        payload.video?.videoUrl ||
        payload.video?.url ||
        payload.document?.documentUrl ||
        payload.document?.url ||
        payload.sticker?.stickerUrl ||
        payload.sticker?.url ||
        null;
      const mediaMime: string | null =
        payload.image?.mimeType ||
        payload.audio?.mimeType ||
        payload.ptt?.mimeType ||
        payload.video?.mimeType ||
        payload.document?.mimeType ||
        payload.sticker?.mimeType ||
        null;
      let messageTypeDb: "text" | "image" | "audio" | "video" | "document" | "sticker" = "text";
      if (payload.image) messageTypeDb = "image";
      else if (payload.audio || payload.ptt) messageTypeDb = "audio";
      else if (payload.video) messageTypeDb = "video";
      else if (payload.document) messageTypeDb = "document";
      else if (payload.sticker) messageTypeDb = "sticker";
      const mediaType =
        messageTypeDb === "image"
          ? "imagem"
          : messageTypeDb === "video"
            ? "vídeo"
            : messageTypeDb === "audio"
              ? "áudio"
              : messageTypeDb === "document"
                ? "documento"
                : messageTypeDb === "sticker"
                  ? "figurinha"
                  : null;
      const content =
        payload.text?.message ||
        payload.body ||
        payload.message ||
        mediaCaption ||
        (mediaType ? `[${mediaType} recebido]` : "");
      const messageId = payload.messageId || payload.id || null;
      const fromMe = payload.fromMe === true;
      // Em mensagens fromMe, senderName é o escritório; chatName é o destinatário.
      // Portanto, para resolver LID, nunca substituir chatName pelo remetente local.
      const chatName = payload.chatName || (!payload.fromMe
        ? payload.senderName || payload.pushName
        : null) || null;
      // Detecta grupo: Z-API marca isGroup=true e/ou IDs de grupo (@g.us).
      // NÃO inferir grupo por comprimento — IDs @lid também têm 15+ dígitos.
      const isGroup = payloadIsGroup;
      // Para GRUPO: usa SEMPRE o nome/foto do grupo (chatName/groupPicture), independente de fromMe.
      // Para 1-a-1: senderName/pushName em fromMe=true é o nome do ESCRITÓRIO — ignorar.
      const groupName = isGroup
        ? payload.chatName || payload.groupName || payload.subject || null
        : null;
      const groupPic = isGroup
        ? payload.groupPicture ||
          payload.groupPhoto ||
          payload.chatPhoto ||
          payload.photo ||
          null
        : null;
      const groupSenderName = isGroup && !fromMe
        ? payload.senderName ||
          payload.participantName ||
          payload.pushName ||
          payload.authorName ||
          payload.notifyName ||
          null
        : null;
      const groupSenderPhone = isGroup
        ? String(
            payload.participantPhone ||
            payload.participant ||
            payload.author ||
            payload.senderPhone ||
            payload.sender?.phone ||
            "",
          ).replace(/@(?:s\.whatsapp\.net|c\.us|lid)$/i, "").replace(/[^0-9]/g, "") || null
        : null;
      const senderName = isGroup
        ? groupName
        : !fromMe
          ? payload.senderName || payload.pushName || payload.chatName || null
          : null;
      const profilePicUrl = isGroup
        ? groupPic
        : !fromMe
          ? payload.photo ||
            payload.profilePicture ||
            payload.profilePictureUrl ||
            payload.profilePicUrl ||
            null
          : null;

      if (!content || (!phone && !isLid)) {
        await finishLog("skipped_no_content");
        return new Response(
          JSON.stringify({ ok: true, skipped: "no phone or content" }),
          {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          },
        );
      }

      // ─── LID resolver: NUNCA criar conversa a partir de @lid ───────────────
      // Resolve a conversa real por contact_lid; depois por chatName+sector.
      // Se não achar, descarta a mensagem (evita conversa fantasma).
      let lidResolvedConv: any = null;
      if (isLid) {
        if (lidDigits) {
          const { data } = await supabase
            .from("whatsapp_conversations")
            .select("id, ai_disabled, sector, unread_count, contact_name, profile_picture_url, contact_phone")
            .eq("user_id", userId)
            .eq("sector", sector)
            .eq("contact_lid", lidDigits)
            .maybeSingle();
          if (data) lidResolvedConv = data;
        }
        if (!lidResolvedConv && chatName) {
          const normalizedChatName = String(chatName)
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/[^a-zA-Z0-9 ]/g, " ")
            .replace(/\s+/g, " ")
            .trim();
          const { data } = await supabase
            .from("whatsapp_conversations")
            .select("id, ai_disabled, sector, unread_count, contact_name, profile_picture_url, contact_phone")
            .eq("user_id", userId)
            .eq("sector", sector)
            .ilike("contact_name", `%${normalizedChatName || chatName}%`)
            .not("contact_phone", "is", null)
            .order("last_message_at", { ascending: false, nullsFirst: false })
            .limit(1)
            .maybeSingle();
          if (data) {
            lidResolvedConv = data;
            // memoiza o LID na conversa real para próximas vezes
            if (lidDigits) {
              await supabase
                .from("whatsapp_conversations")
                .update({ contact_lid: lidDigits })
                .eq("id", data.id);
            }
          }
        }
        if (!lidResolvedConv) {
          console.warn(
            `[zapi-multi-webhook] LID sem conversa real: lid=${lidDigits} chatName=${chatName} sector=${sector} — criando vínculo provisório`,
          );
          // O LID é um identificador oficial do WhatsApp. Persistir por ele evita
          // perder mensagens enviadas pelo celular; quando o número real surgir,
          // a conversa é vinculada sem classificar o registro como grupo.
          phone = lidDigits;
        }
      }

      // Find or create conversation
      // Quando a mensagem chegou via @lid (fromMe do celular), usa a conversa
      // já resolvida acima e PULA a criação por phone (que seria fantasma).
      let conv: any = lidResolvedConv;
      if (!conv) {
        const { data: existingConv } = await supabase
          .from("whatsapp_conversations")
          .select(
            "id, ai_disabled, sector, unread_count, contact_name, profile_picture_url",
          )
          .eq("user_id", userId)
          .eq("sector", sector)
          .eq(isGroup ? "group_id" : "contact_phone", isGroup ? rawPhone : phone)
          .maybeSingle();
        conv = existingConv;
      }

      if (!conv) {
        const newConversationPayload: any = {
          user_id: userId,
          contact_phone: isGroup ? phone || rawPhone.replace(/\D/g, "") : phone,
          contact_name: senderName || (isGroup ? "Carregando identificação do grupo…" : null),
          profile_picture_url: profilePicUrl,
          channel: "whatsapp",
          sector,
          last_message_at: new Date().toISOString(),
          last_message: content,
          unread_count: fromMe ? 0 : 1,
          is_group: isGroup,
          group_id: isGroup ? rawPhone : null,
          contact_lid: isLid ? lidDigits : null,
          zapi_instance_id: instanceId,
        };
        if (sector === "comercial") newConversationPayload.ai_disabled = false;

        const { data: newConv } = await supabase
          .from("whatsapp_conversations")
          .insert(newConversationPayload)
          .select("id, ai_disabled, sector")
          .single();
        conv = newConv;
        console.log(
          `[zapi-multi-webhook] created conversation=${conv?.id} sector=${sector}`,
        );
      } else {
        // Atualiza apenas a conversa do MESMO setor da instância.
        const updates: any = {
          last_message_at: new Date().toISOString(),
          last_message: content,
          unread_count: fromMe ? 0 : ((conv as any).unread_count || 0) + 1,
        };
        if (isGroup) updates.is_group = true;
        if (isGroup) updates.group_id = rawPhone;
        updates.zapi_instance_id = instanceId;
        if (isGroup && (groupName || groupPic)) updates.group_metadata_updated_at = new Date().toISOString();
        if (
          senderName &&
          senderName.length >= ((conv as any).contact_name || "").length
        )
          updates.contact_name = senderName;
        if (
          profilePicUrl &&
          profilePicUrl !== (conv as any).profile_picture_url
        )
          updates.profile_picture_url = profilePicUrl;
        await supabase
          .from("whatsapp_conversations")
          .update(updates)
          .eq("id", conv.id)
          .eq("sector", (conv as any).sector); // guarda contra race
      }

      if (!conv?.id) {
        return new Response(
          JSON.stringify({ ok: false, error: "Failed to create conversation" }),
          {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          },
        );
      }

      // Check duplicate
      if (messageId) {
        const { data: existing } = await supabase
          .from("whatsapp_messages")
          .select("id")
          .eq("zapi_message_id", messageId)
          .maybeSingle();
        if (existing) {
          await finishLog("duplicate");
          return new Response(
            JSON.stringify({ ok: true, skipped: "duplicate" }),
            {
              headers: { ...corsHeaders, "Content-Type": "application/json" },
            },
          );
        }
      }

      // Save message
      const { data: insertedMsg, error: insertMessageError } = await supabase
        .from("whatsapp_messages")
        .insert({
          conversation_id: conv.id,
          user_id: userId,
          message_type: messageTypeDb,
          content,
          media_url: mediaUrl,
          media_mime: mediaMime,
          is_from_contact: !fromMe,
          is_ai_response: false,
          zapi_message_id: messageId,
          status: "delivered",
          channel: "whatsapp",
          created_at: new Date().toISOString(),
          sector,
          zapi_instance_id: instanceId,
          webhook_received_at: webhookReceivedAt,
          provider_timestamp: normalizeProviderTimestamp(payload.momment || payload.timestamp),
          persisted_at: new Date().toISOString(),
          group_sender_name: groupSenderName,
          group_sender_phone: groupSenderPhone,
        } as any)
        .select("id")
        .maybeSingle();

      if (insertMessageError) {
        console.error(
          `[zapi-multi-webhook] message insert failed id=${messageId || "none"} sector=${sector}`,
          insertMessageError,
        );
      }

      if (!isGroup && (senderName || profilePicUrl)) {
        const { data: existingContact } = await supabase
          .from("whatsapp_contacts")
          .select("id, name, profile_picture_url")
          .eq("user_id", userId)
          .eq("phone", phone)
          .maybeSingle();
        const contactPatch: any = {
          user_id: userId,
          phone,
          updated_at: new Date().toISOString(),
        };
        if (senderName) contactPatch.name = senderName;
        if (profilePicUrl) contactPatch.profile_picture_url = profilePicUrl;
        if (existingContact?.id) {
          await supabase
            .from("whatsapp_contacts")
            .update(contactPatch)
            .eq("id", existingContact.id);
        } else {
          await supabase.from("whatsapp_contacts").insert(contactPatch);
        }
      }

      await finishLog(insertedMsg?.id ? "processed" : "insert_failed");

      // ─── Transcrição inbound de áudio em segundo plano ─────────────────────
      // Garante que o matcher de gatilhos do CRM veja o texto real do áudio,
      // não a string "[áudio recebido]".
      if (
        !fromMe &&
        messageTypeDb === "audio" &&
        mediaUrl &&
        insertedMsg?.id
      ) {
        const transcriptionTask = (async () => { try {
          const transcript = await transcribeAudioGemini(mediaUrl, mediaMime);
          if (transcript) {
            const newContent = `🎙️ ${transcript}`;
            await supabase
              .from("whatsapp_messages")
              .update({
                transcription: transcript,
                content: newContent,
                media_processed_at: new Date().toISOString(),
              })
              .eq("id", insertedMsg.id);
            await supabase
              .from("whatsapp_conversations")
              .update({ last_message: newContent })
              .eq("id", conv.id);
          } else {
            await supabase
              .from("whatsapp_messages")
              .update({ media_processed_at: new Date().toISOString() })
              .eq("id", insertedMsg.id);
          }
        } catch (e) {
          console.error("[zapi-multi-webhook] transcribe inbound failed", e);
        } })();
        (globalThis as any).EdgeRuntime?.waitUntil?.(transcriptionTask);
      }


      // CRM sync comercial é a fonte de verdade do pipeline.
      // Roda ANTES do agente em inbound: se detectar interesse jurídico/agendamento,
      // move para encaminhado_humano, pausa IA e impede resposta automática indevida.
      let commercialCrmStage: string | null = null;
      let commercialCrmPausedAi = false;
      if (sector === "comercial" && insertedMsg?.id) {
        const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
        const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
        const crmSyncCall = fetch(
          `${supabaseUrl}/functions/v1/crm-sync-from-whatsapp`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${serviceKey}`,
              "x-service-role-key": serviceKey,
            },
            body: JSON.stringify({
              conversation_id: conv.id,
              message_id: insertedMsg?.id,
              source: "zapi-multi-webhook",
            }),
          },
        )
          .then(async (res) => {
            const json = await res.json().catch(() => ({}));
            commercialCrmStage = json?.stage || null;
            commercialCrmPausedAi = json?.paused_ai === true || json?.stage === "encaminhado_humano";
            if (!res.ok) {
              console.error("[zapi-multi-webhook] crm-sync-from-whatsapp error", res.status, json);
            } else {
              console.log(
                `[zapi-multi-webhook] crm-sync ok stage=${commercialCrmStage} paused_ai=${commercialCrmPausedAi}`,
              );
            }
            return json;
          })
          .catch((e) => {
            console.error("[zapi-multi-webhook] crm-sync-from-whatsapp dispatch failed", e);
            return null;
          });

        (globalThis as any).EdgeRuntime?.waitUntil?.(crmSyncCall);
      }

      // Comercial: só dispara agente se o CRM NÃO tiver acabado de detectar handoff.
      if (
        !fromMe &&
        (conv as any).ai_disabled !== true &&
        sector === "comercial" &&
        insertedMsg?.id &&
        !commercialCrmPausedAi
      ) {
        const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
        const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
        const autoAgentPromise = fetch(
          `${supabaseUrl}/functions/v1/comercial-auto-agent`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${serviceKey}`,
              "x-service-role-key": serviceKey,
            },
            body: JSON.stringify({
              conversation_id: conv.id,
              message_id: insertedMsg.id,
              source: "zapi-multi-webhook",
            }),
          },
        ).catch((e) =>
          console.error(
            "[zapi-multi-webhook] comercial-auto-agent dispatch failed",
            e,
          ),
        );
        (globalThis as any).EdgeRuntime?.waitUntil?.(autoAgentPromise);
      }

      // A qualificação do pipeline deve rodar mesmo com ai_disabled=true.
      // ai_disabled só impede resposta automática; não pode congelar o Kanban.
      if (!fromMe && sector === "comercial" && insertedMsg?.id) {
        const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
        const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
        const autoQualifyPromise = fetch(
          `${supabaseUrl}/functions/v1/comercial-auto-qualify`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${serviceKey}`,
              "x-service-role-key": serviceKey,
            },
            body: JSON.stringify({
              conversation_id: conv.id,
              message_id: insertedMsg.id,
              source: "zapi-multi-webhook",
            }),
          },
        ).catch((e) =>
          console.error(
            "[zapi-multi-webhook] comercial-auto-qualify dispatch failed",
            e,
          ),
        );
        (globalThis as any).EdgeRuntime?.waitUntil?.(autoQualifyPromise);
      }

      // Atendimento legado usa zapi-ai-respond; comercial usa comercial-auto-agent acima + trigger fallback.
      if (
        !fromMe &&
        (conv as any).ai_disabled !== true &&
        sector !== "comercial"
      ) {
        const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
        const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
        fetch(`${supabaseUrl}/functions/v1/zapi-ai-respond`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${serviceKey}`,
          },
          body: JSON.stringify({
            conversationId: conv.id,
            userId,
            phone,
            message: content,
            instanceId,
            sector,
          }),
        }).catch(console.error);
      }
    }

    await finishLog("ignored");
    return new Response(JSON.stringify({ ok: true, sector }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Multi-webhook error:", error);
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
