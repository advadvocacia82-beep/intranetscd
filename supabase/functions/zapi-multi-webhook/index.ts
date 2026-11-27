import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  digits as waDigits,
  rememberLid,
  fetchZapiChatMeta,
  resolveKnownContactName,
  resolveSectorOwner,
  sendablePhone,
} from "../_shared/wa-identity.ts";
import { shouldDispatchAtendimentoAi } from "../_shared/wa-client-context.ts";

/** Ordem de progressão do status — nunca retrocede. */
export function statusRank(status: unknown): number {
  const value = String(status || "").toLowerCase();
  if (value === "read") return 5;
  if (value === "delivered" || value === "received") return 4;
  if (value === "sent") return 3;
  if (value === "processing") return 2;
  if (value === "queued" || value === "pending" || value === "sending") return 1;
  if (value === "failed") return 0;
  return 0;
}

/** Traduz os callbacks da Z-API para os status internos. */
export function mapDeliveryStatus(payload: any): string | null {
  const raw = String(payload?.status || "").toUpperCase();
  if (raw.startsWith("READ")) return "read";
  if (raw === "RECEIVED" || raw === "DELIVERED" || raw === "PLAYED") return "delivered";
  if (raw === "SENT") return "sent";
  if (raw === "ERROR" || raw === "FAILED") return "failed";
  // DeliveryCallback sem campo status = a Z-API entregou ao WhatsApp.
  if (payload?.type === "DeliveryCallback") return "sent";
  return null;
}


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

function isNumericIdentity(value: unknown): boolean {
  return /^\+?[\d\s()-]{5,}$/.test(String(value || "").trim());
}

function trustedDisplayName(...values: unknown[]): string | null {
  const value = values
    .map((item) => String(item || "").trim())
    .find((item) => item && !isNumericIdentity(item));
  return value || null;
}

// ─── Resolve sector a partir do instance_id do webhook ───────────────────────
function resolveSectorFromInstance(
  instanceId: string | null,
): "atendimento" | "comercial" | null {
  if (!instanceId) return null;
  const idComercial = Deno.env.get("ZAPI_INSTANCE_ID_COMERCIAL");
  const idAtendimento = Deno.env.get("ZAPI_INSTANCE_ID");
  if (idComercial && timingSafeEqual(instanceId, idComercial))
    return "comercial";
  if (idAtendimento && timingSafeEqual(instanceId, idAtendimento))
    return "atendimento";
  return null;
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
    payload.contact ||
    payload.ptt
  );
  if (
    payload.type === "ReceivedCallback" &&
    hasMessageContent &&
    payload.phone !== "status@broadcast" &&
    !/@newsletter|@broadcast/i.test(String(payload.phone || "")) &&
    payload.broadcast !== true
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
    payload.contact ||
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
    if (!sector) {
      return new Response(JSON.stringify({ error: "Unknown instance" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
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
    // Se nenhum atendente tiver o instance_id vinculado (cadastro antigo), usamos
    // a cadeia de fallback do setor e AUTOCORRIGIMOS o vínculo. Sem isso o
    // webhook recusava todos os eventos com 409 e nada chegava na intranet.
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
      }
    }

    if (!userId) {
      userId = await resolveSectorOwner(supabase, sector, instanceId);
      if (userId) {
        // Autocorreção do vínculo instância ↔ atendente do setor.
        await supabase
          .from("whatsapp_agents")
          .update({ zapi_instance_id: instanceId })
          .eq("sector", sector)
          .eq("user_id", userId)
          .eq("is_active", true)
          .is("zapi_instance_id", null);
        console.log(
          `[zapi-multi-webhook] owner resolvido por fallback sector=${sector} vinculo_corrigido=true`,
        );
      }
    }

    if (!userId) {
      // Responde 200 para a Z-API não entrar em retentativa infinita, mas
      // registra o motivo real nos logs para o Diagnóstico.
      console.error(
        `[zapi-multi-webhook] sem responsável ativo para sector=${sector} — evento ${eventType} descartado`,
      );
      return new Response(
        JSON.stringify({ ok: false, reason: "sector_without_owner", sector }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // ─── Log do webhook ───────────────────────────────────────────────────────
    const { data: webhookLog, error: webhookLogError } = await supabase
      .from("whatsapp_webhook_logs" as any)
      .insert({
        user_id: userId,
        event_type: eventType,
        payload,
        received_at: webhookReceivedAt,
        zapi_instance_id: instanceId,
        sector,
        zapi_message_id: payload.messageId || payload.id || null,
        processing_status: "received",
      })
      .select("id")
      .maybeSingle();
    if (webhookLogError) {
      console.error("[zapi-multi-webhook] falha ao registrar log:", webhookLogError.message);
    }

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
      // A Z-API envia o identificador em "ids" (array) no MessageStatusCallback e
      // em "messageId"/"id" nos demais. Ignorar o array deixava a mensagem presa
      // em "enviado" mesmo depois de entregue/lida.
      const idsBrutos: unknown[] = Array.isArray(payload.ids)
        ? payload.ids
        : [payload.messageId, payload.id, payload.zaapId];
      const messageIds = idsBrutos
        .map((v) => String(v || "").trim())
        .filter((v) => v.length > 0);
      const nextStatus = mapDeliveryStatus(payload);
      const isBroadcast = String(payload.phone || "").includes("status@broadcast");
      if (messageIds.length && nextStatus && !isBroadcast) {
        // Só avança o status (nunca volta de "read" para "sent").
        const { data: atuais } = await supabase
          .from("whatsapp_messages")
          .select("id, status")
          .in("zapi_message_id", messageIds)
          .eq("zapi_instance_id", instanceId);
        for (const current of atuais || []) {
          if (statusRank(nextStatus) > statusRank(current.status)) {
            const patch: Record<string, unknown> = { status: nextStatus };
            if (nextStatus === "read") patch.read_at = webhookReceivedAt;
            await supabase.from("whatsapp_messages").update(patch).eq("id", current.id);
          }
        }
      }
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
      const payloadIsGroup =
        payload.isGroup === true ||
        payload.isGroupMessage === true ||
        /@g\.us$/i.test(rawPhone) ||
        /-group$/i.test(rawPhone);
      const hasLidMarker = /@lid\b/i.test(rawPhone);
      const explicitChatLid = String(payload.chatLid || payload.lid || "");
      const isLid = hasLidMarker;
      const lidDigits = (rawPhone.match(/(\d+)@lid/i)?.[1] ||
        explicitChatLid.replace(/[^0-9]/g, "") ||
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
      let messageTypeDb: "text" | "image" | "audio" | "video" | "document" | "sticker" | "contact" = "text";
      if (payload.image) messageTypeDb = "image";
      else if (payload.audio || payload.ptt) messageTypeDb = "audio";
      else if (payload.video) messageTypeDb = "video";
      else if (payload.document) messageTypeDb = "document";
      else if (payload.sticker) messageTypeDb = "sticker";
      else if (payload.contact) messageTypeDb = "contact";
      // Contato compartilhado: nome + telefones do vCard.
      const contactCard = payload.contact
        ? (() => {
            const c = payload.contact;
            const fones: string[] = Array.isArray(c.phones) && c.phones.length
              ? c.phones.map((p: unknown) => String(p))
              : (String(c.vCard || "").match(/waid=(\d+)/gi) || []).map((x) => x.replace(/\D/g, ""));
            return `👤 ${c.displayName || "Contato"}${fones.length ? "\n" + fones.join("\n") : ""}`;
          })()
        : "";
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
        contactCard ||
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
      let senderName = isGroup
        ? trustedDisplayName(groupName)
        : !fromMe
          ? trustedDisplayName(payload.senderName, payload.pushName, payload.chatName)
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

      if (!content || (!phone && !isLid && !isGroup)) {
        await finishLog("skipped_no_content");
        return new Response(
          JSON.stringify({ ok: true, skipped: "no phone or content" }),
          {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          },
        );
      }

      // ─── LID resolver ──────────────────────────────────────────────────────
      // O LID é um identificador interno do WhatsApp: nunca vira nome nem
      // telefone. Resolvemos na origem: conversa com o mesmo LID -> mapa
      // LID/telefone -> agenda de contatos. Sem vínculo, guardamos o LID no
      // mapa e devolvemos "pendente" (sem criar conversa fantasma).
      let lidResolvedConv: any = null;
      if (isLid && lidDigits) {
        const { data } = await supabase
          .from("whatsapp_conversations")
          .select("id, ai_disabled, sector, unread_count, contact_name, profile_picture_url, contact_phone")
          .eq("user_id", userId)
          .eq("sector", sector)
          .eq("contact_lid", lidDigits)
          .is("merged_into_id", null)
          .order("created_at", { ascending: true })
          .limit(1)
          .maybeSingle();
        if (data) lidResolvedConv = data;

        if (!lidResolvedConv) {
          const { data: link } = await supabase
            .from("whatsapp_lid_map")
            .select("phone")
            .eq("sector", sector)
            .eq("lid", lidDigits)
            .maybeSingle();
          let resolvedPhone = waDigits(link?.phone);
          if (!resolvedPhone) {
            const { data: contact } = await supabase
              .from("whatsapp_contacts")
              .select("phone")
              .eq("lid", lidDigits)
              .limit(1)
              .maybeSingle();
            resolvedPhone = waDigits(contact?.phone);
          }
          if (resolvedPhone) {
            phone = resolvedPhone;
            const { data: byPhone } = await supabase
              .from("whatsapp_conversations")
              .select("id, ai_disabled, sector, unread_count, contact_name, profile_picture_url, contact_phone")
              .eq("user_id", userId)
              .eq("sector", sector)
              .eq("contact_phone", resolvedPhone)
              .is("merged_into_id", null)
              .order("created_at", { ascending: true })
              .limit(1)
              .maybeSingle();
            if (byPhone) {
              lidResolvedConv = byPhone;
              await supabase
                .from("whatsapp_conversations")
                .update({ contact_lid: lidDigits })
                .eq("id", byPhone.id);
            }
          }
        }
      }

      // Último recurso: metadados oficiais do chat/contato na própria Z-API.
      if (isLid && lidDigits && !phone && !lidResolvedConv) {
        const SUFFIX = sector === "comercial" ? "_COMERCIAL" : "";
        const creds = {
          instanceId: Deno.env.get(`ZAPI_INSTANCE_ID${SUFFIX}`) || "",
          token: Deno.env.get(`ZAPI_TOKEN${SUFFIX}`) || "",
          clientToken: Deno.env.get(`ZAPI_CLIENT_TOKEN${SUFFIX}`) || "",
        };
        if (creds.instanceId && creds.token && creds.clientToken) {
          const meta = await fetchZapiChatMeta(creds, `${lidDigits}@lid`);
          const metaPhone = sendablePhone(meta.phone);
          if (metaPhone) {
            phone = metaPhone;
            const { data: byMetaPhone } = await supabase
              .from("whatsapp_conversations")
              .select("id, ai_disabled, sector, unread_count, contact_name, profile_picture_url, contact_phone")
              .eq("sector", sector)
              .eq("contact_phone", metaPhone)
              .is("merged_into_id", null)
              .maybeSingle();
            if (byMetaPhone) {
              lidResolvedConv = byMetaPhone;
              await supabase
                .from("whatsapp_conversations")
                .update({ contact_lid: lidDigits })
                .eq("id", byMetaPhone.id);
            }
          }
          if (meta.name && !senderName) senderName = meta.name;
        }
      }

      if (isLid && lidDigits) {
        await rememberLid(supabase, sector as "atendimento" | "comercial", {
          lid: lidDigits,
          phone: phone || lidResolvedConv?.contact_phone,
          name: chatName,
          source: "webhook",
        });
      }

      if (isLid && !lidResolvedConv && !phone) {
        console.warn(
          `[zapi-multi-webhook] LID sem vínculo confirmado: lid=${lidDigits} sector=${sector}`,
        );
        await finishLog("pending_lid_resolution");
        return new Response(JSON.stringify({ ok: true, pending: "lid_resolution" }), {
          status: 202,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Hora original da mensagem (nunca a hora de recebimento do webhook).
      const providerAt = normalizeProviderTimestamp(payload.momment || payload.timestamp) || webhookReceivedAt;
      // Mensagem antiga reentregue (reconexão/histórico) não conta como nova.
      const isFreshMessage = Date.now() - new Date(providerAt).getTime() < 6 * 60 * 60 * 1000;

      // Duplicata ANTES de mexer na conversa: reentregas não podem inflar
      // não lidas nem mover a conversa para o topo.
      if (messageId) {
        const { data: dup } = await supabase
          .from("whatsapp_messages").select("id").eq("zapi_message_id", messageId).eq("sector", sector).limit(1).maybeSingle();
        if (dup) {
          await finishLog("duplicate");
          return new Response(JSON.stringify({ ok: true, skipped: "duplicate" }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
      }

      // Find or create conversation
      let conv: any = lidResolvedConv;
      if (!conv) {
        // Busca por setor + chave do chat (sem filtrar por dono): se o dono
        // resolvido mudar, a mensagem continua na MESMA conversa.
        const { data: existingConvs } = await supabase
          .from("whatsapp_conversations")
          .select(
            "id, user_id, ai_disabled, sector, unread_count, contact_name, profile_picture_url, canonical_chat_id",
          )
          .eq("sector", sector)
          .eq(isGroup ? "group_id" : "contact_phone", isGroup ? rawPhone : phone)
          .is("merged_into_id", null)
          .order("created_at", { ascending: true })
          .limit(1);
        conv = existingConvs?.[0] || null;
        if (conv?.user_id) userId = conv.user_id;
      }


      if (!conv) {
        // Nome: o que a Z-API informou ou o cadastro já existente (ADVBox, CRM,
        // agenda). Nunca gravamos telefone/LID como nome.
        const knownName = isGroup || senderName
          ? null
          : (await resolveKnownContactName(supabase, phone)).name;
        const newConversationPayload: any = {
          user_id: userId,
          contact_phone: isGroup ? waDigits(rawPhone) : phone,
          contact_name:
            senderName || knownName || (isGroup ? "Carregando identificação do grupo…" : null),
          profile_picture_url: profilePicUrl,
          channel: "whatsapp",
          sector,
          last_message_at: providerAt,
          last_message: content,
          unread_count: fromMe || !isFreshMessage ? 0 : 1,
          is_group: isGroup,
          group_id: isGroup ? rawPhone : null,
          canonical_chat_id: isGroup ? `group:${rawPhone}` : `phone:${phone}`,
          contact_lid: lidDigits || null,
          zapi_instance_id: instanceId,
        };
        if (sector === "comercial") newConversationPayload.ai_disabled = false;

        const { data: newConv, error: convInsertError } = await supabase
          .from("whatsapp_conversations")
          .insert(newConversationPayload)
          .select("id, ai_disabled, sector")
          .single();
        conv = newConv;
        if (convInsertError) {
          console.error("[zapi-multi-webhook] conversation insert failed", convInsertError.code, convInsertError.message);
          if (convInsertError.code === "23505") {
            // Corrida: outra entrega criou a conversa no mesmo instante. Reaproveita a existente.
            const { data: again } = await supabase
              .from("whatsapp_conversations")
              .select("id, ai_disabled, sector")
              .eq("sector", sector)
              .eq(isGroup ? "group_id" : "contact_phone", isGroup ? rawPhone : (newConversationPayload.contact_phone as string))
              .is("merged_into_id", null)
              .order("created_at", { ascending: true })
              .limit(1);
            conv = again?.[0] || null;
          }
        }
        console.log(
          `[zapi-multi-webhook] created conversation=${conv?.id} sector=${sector}`,
        );
      } else {
        // Atualiza apenas a conversa do MESMO setor da instância.
        const updates: any = {};
        const { data: atual } = await supabase.from("whatsapp_conversations")
          .select("last_message_at").eq("id", conv.id).maybeSingle();
        const isNewest = !atual?.last_message_at ||
          new Date(providerAt).getTime() >= new Date(atual.last_message_at).getTime();
        if (isNewest) {
          updates.last_message_at = providerAt;
          updates.last_message = content;
        }
        // Resposta pelo celular = conversa lida; mensagem antiga não soma.
        if (fromMe && isNewest) updates.unread_count = 0;
        else if (!fromMe && isFreshMessage) updates.unread_count = ((conv as any).unread_count || 0) + 1;
        if (isGroup) updates.is_group = true;
        if (isGroup) updates.group_id = rawPhone;
        updates.zapi_instance_id = instanceId;
        if (isGroup) updates.canonical_chat_id = `group:${rawPhone}`;
        else if (phone) updates.canonical_chat_id = `phone:${phone}`;
        if (lidDigits) updates.contact_lid = lidDigits;
        if (isGroup && (groupName || groupPic)) updates.group_metadata_updated_at = new Date().toISOString();
        const currentName = String((conv as any).contact_name || "").trim();
        const needsName = !currentName || isNumericIdentity(currentName);
        if (senderName && needsName) updates.contact_name = senderName;
        else if (needsName && !isGroup && phone) {
          const known = await resolveKnownContactName(supabase, phone);
          if (known.name) updates.contact_name = known.name;
          if (known.picture && !(conv as any).profile_picture_url)
            updates.profile_picture_url = known.picture;
        }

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
        // Erro (não 200): a Z-API reenvia o evento; a deduplicação por messageId torna o reenvio seguro.
        await finishLog("conv_insert_failed");
        return new Response(
          JSON.stringify({ ok: false, error: "Failed to create conversation" }),
          {
            status: 500,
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
          .eq("sector", sector)
          .limit(1)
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
          created_at: providerAt,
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
        if (insertMessageError.code === "23505") {
          // Já existe (reentrega ou eco): não é perda.
          await finishLog("duplicate");
          return new Response(JSON.stringify({ ok: true, skipped: "duplicate" }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        // Falha real ao gravar: responde 500 para a Z-API reenviar em vez de perder a mensagem.
        await finishLog("insert_failed");
        return new Response(JSON.stringify({ ok: false, error: "message_insert_failed" }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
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

      // Atendimento (Escritório): a IA SÓ responde se alguém LIGOU a IA nesta conversa
      // (conversation_state.ai_opt_in === true). Comercial usa comercial-auto-agent acima.
      // zapi-ai-respond revalida tudo (opt-in, grupo, humano recente, handoff) — defesa em profundidade.
      if (
        sector !== "comercial" &&
        !fromMe &&
        !isGroup &&
        (conv as any).ai_disabled !== true &&
        (messageTypeDb === "text" || messageTypeDb === "audio") &&
        insertedMsg?.id
      ) {
        const { data: stateRow } = await supabase
          .from("whatsapp_conversations")
          .select("conversation_state, ai_disabled")
          .eq("id", conv.id)
          .maybeSingle();
        if (
          shouldDispatchAtendimentoAi({
            fromMe,
            isGroup,
            messageType: messageTypeDb,
            aiDisabled: (stateRow as any)?.ai_disabled,
            conversationState: (stateRow as any)?.conversation_state,
          })
        ) {
          const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
          const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
          const aiRespondPromise = fetch(`${supabaseUrl}/functions/v1/zapi-ai-respond`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${serviceKey}`,
              "x-service-role-key": serviceKey,
            },
            body: JSON.stringify({
              conversationId: conv.id,
              userId,
              contactPhone: isGroup ? null : phone,
              contactLid: (conv as any).contact_lid ?? null,
              messageContent: content,
              isAudioMessage: messageTypeDb === "audio",
              audioUrl: messageTypeDb === "audio" ? mediaUrl : null,
              zapiMessageId: messageId,
              sector,
            }),
          }).catch((e) =>
            console.error("[zapi-multi-webhook] zapi-ai-respond dispatch failed", e),
          );
          (globalThis as any).EdgeRuntime?.waitUntil?.(aiRespondPromise);
        }
      }
    }

    if (eventType !== "message") await finishLog("ignored");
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
