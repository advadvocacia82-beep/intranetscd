import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireApprovedUser } from "../_shared/auth.ts";
import { birthdayMessageSector } from "../_shared/birthday-routing.ts";
import {
  applySignature,
  buildSignatureLine,
  loadSenderProfile,
  loadSignatureSettings,
} from "../_shared/wa-signature.ts";
import {
  digits as waDigits,
  fetchZapiChatMeta,
  isGroupId,
  lookupLid,
  sendablePhone,
} from "../_shared/wa-identity.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS")
    return new Response(null, { headers: corsHeaders });

  // Onda 1 — guardião de autenticação centralizado
  try {
    await requireApprovedUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const body = await req.json();

    // ─── Roteamento por sector (FASE 5 v2) ────────────────────────────────────
    const sectorRaw = (body?.sector || "atendimento").toString().toLowerCase();
    const sector: "atendimento" | "comercial" =
      birthdayMessageSector(body?.birthdayLog, sectorRaw);

    const SUFFIX = sector === "comercial" ? "_COMERCIAL" : "";
    const INSTANCE_ID = Deno.env.get(`ZAPI_INSTANCE_ID${SUFFIX}`);
    const TOKEN = Deno.env.get(`ZAPI_TOKEN${SUFFIX}`);
    const CLIENT_TOKEN = Deno.env.get(`ZAPI_CLIENT_TOKEN${SUFFIX}`);

    const missing: string[] = [];
    if (!INSTANCE_ID) missing.push(`ZAPI_INSTANCE_ID${SUFFIX}`);
    if (!TOKEN) missing.push(`ZAPI_TOKEN${SUFFIX}`);
    if (!CLIENT_TOKEN) missing.push(`ZAPI_CLIENT_TOKEN${SUFFIX}`);

    if (missing.length > 0) {
      if (sector === "comercial") {
        return new Response(
          JSON.stringify({
            error:
              "Setor comercial nao configurado. Cadastre os secrets ZAPI_INSTANCE_ID_COMERCIAL, ZAPI_TOKEN_COMERCIAL e ZAPI_CLIENT_TOKEN_COMERCIAL na UI Lovable.",
            sector_requested: "comercial",
            missing_secrets: missing,
          }),
          {
            status: 503,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          },
        );
      }
      return new Response(
        JSON.stringify({
          error: "Z-API secrets not configured",
          missing_secrets: missing,
        }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    console.log(`[zapi-send-message] sector=${sector} instanceId=${INSTANCE_ID}`);

    const BASE_URL = `https://api.z-api.io/instances/${INSTANCE_ID}/token/${TOKEN}`;
    const ZAPI_HEADERS = {
      "Client-Token": CLIENT_TOKEN!,
      "Content-Type": "application/json",
    };

    const {
      action,
      conversationId,
      phone,
      lid,
      content,
      messageType,
      fileUrl,
      fileBase64,
      fileName,
      userId,
      birthdayLog,
    } = body;

    if (action === "check-status") {
      const res = await fetch(`${BASE_URL}/status`, { headers: ZAPI_HEADERS });
      const data = await res.json();
      return new Response(JSON.stringify(data), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ── Leitura WhatsApp → intranet ─────────────────────────────────────
    // Conversas abertas no celular zeram o "não lidas" da Z-API; trazemos esse
    // estado para cá (só zera — nunca cria não lidas que o webhook não viu).
    if (action === "sync-unread") {
      let cleared = 0;
      const lidas = new Set<string>();
      for (let page = 1; page <= 5; page++) {
        const r = await fetch(`${BASE_URL}/chats?page=${page}&pageSize=100`, { headers: ZAPI_HEADERS });
        if (!r.ok) break;
        const chats: any[] = await r.json().catch(() => []);
        if (!Array.isArray(chats) || chats.length === 0) break;
        for (const c of chats) {
          if (c?.unread !== undefined && Number(c.unread) === 0) {
            const id = String(c.phone || "");
            if (id) lidas.add(id.replace(/@.*$/, ""));
          }
        }
        if (chats.length < 100) break;
      }
      const { data: pend } = await supabase
        .from("whatsapp_conversations")
        .select("id, contact_phone, group_id, is_group")
        .eq("zapi_instance_id", INSTANCE_ID)
        .gt("unread_count", 0)
        .limit(500);
      const now = new Date().toISOString();
      for (const c of pend || []) {
        const key = c.is_group ? String(c.group_id || "").replace(/@.*$/, "") : waDigits(c.contact_phone);
        if (!key || !lidas.has(key)) continue;
        await supabase.from("whatsapp_conversations").update({ unread_count: 0 }).eq("id", c.id);
        await supabase.from("whatsapp_messages").update({ read_at: now })
          .eq("conversation_id", c.id).eq("is_from_contact", true).is("read_at", null);
        cleared++;
      }
      return new Response(JSON.stringify({ ok: true, cleared }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ── Destinatário ────────────────────────────────────────────────────
    // A Z-API só entrega quando "phone" é o telefone real em dígitos com DDI 55.
    // O LID é identificador interno e nunca pode ir no envio: quando só temos o
    // LID, resolvemos pelo banco (conversa/mapa) e, por último, pela própria
    // Z-API. Grupos continuam usando o ID do grupo.
    const alvoBruto = String(phone || lid || "");
    let recipient = "";

    if (isGroupId(alvoBruto)) {
      recipient = alvoBruto.replace(/@g\.us$/i, "");
    } else {
      recipient = sendablePhone(phone) || "";

      if (!recipient && conversationId) {
        const { data: conv } = await supabase
          .from("whatsapp_conversations")
          .select("contact_phone, contact_lid, is_group, group_id")
          .eq("id", conversationId)
          .maybeSingle();
        if (conv?.is_group && conv.group_id) recipient = String(conv.group_id).replace(/@g\.us$/i, "");
        else recipient = sendablePhone(conv?.contact_phone) || "";
        if (!recipient && conv?.contact_lid) {
          const link = await lookupLid(supabase, sector, waDigits(conv.contact_lid));
          recipient = sendablePhone(link?.phone) || "";
        }
      }

      const lidDigits = waDigits(lid) || waDigits(alvoBruto);
      if (!recipient && lidDigits) {
        const link = await lookupLid(supabase, sector, lidDigits);
        recipient = sendablePhone(link?.phone) || "";
        if (!recipient) {
          const meta = await fetchZapiChatMeta(
            { instanceId: INSTANCE_ID!, token: TOKEN!, clientToken: CLIENT_TOKEN! },
            `${lidDigits}@lid`,
          );
          recipient = sendablePhone(meta.phone) || "";
        }
      }

      if (!recipient) {
        console.error(
          `[zapi-send-message] telefone real nao resolvido sector=${sector} conversationId=${conversationId ?? "-"}`,
        );
        return new Response(
          JSON.stringify({
            error:
              "Não foi possível identificar o telefone real deste contato. Abra a conversa, use o reparo de contatos e tente novamente.",
            code: "phone_unresolved",
          }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      // A Z-API aceita o envio e devolve messageId mesmo para número sem
      // WhatsApp — daí o "enviado no sistema e não chega ao cliente".
      // Confirmamos a existência antes de gastar o envio.
      try {
        const check = await fetch(`${BASE_URL}/phone-exists/${recipient}`, {
          headers: ZAPI_HEADERS,
        });
        const checkData: any = await check.json().catch(() => null);
        const existe =
          typeof checkData?.exists === "boolean"
            ? checkData.exists
            : typeof checkData?.existsWhatsapp === "boolean"
              ? checkData.existsWhatsapp
              : null;
        if (existe === false) {
          console.error(`[zapi-send-message] numero sem WhatsApp recipient=${recipient}`);
          // Aniversariantes: resultado esperado (cadastro errado), não falha do
          // sistema — responde 200 {success:false} para a tela só avisar.
          return new Response(
            JSON.stringify({
              success: false,
              error:
                "Este número não possui WhatsApp ativo. Confirme o telefone do contato antes de enviar.",
              code: "phone_without_whatsapp",
              phone: recipient,
            }),
            { status: birthdayLog ? 200 : 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
          );
        }
      } catch (e) {
        console.error("[zapi-send-message] phone-exists falhou (segue o envio)", e);
      }
    }

    const type = messageType || "text";
    const todayIso = new Date().toISOString().split("T")[0];

    // ── Identificação do colaborador ────────────────────────────────────
    // Assinatura aplicada no backend, antes da Z-API, para que o cliente saiba
    // quem está atendendo. Não assina mensagens de aniversário (modelo próprio).
    const isAiResponse = body?.isAiResponse === true;
    const signatureSettings = await loadSignatureSettings(supabase, sector);
    const senderProfile = await loadSenderProfile(supabase, userId);
    const signatureLine = birthdayLog?.clientName
      ? null
      : buildSignatureLine(signatureSettings, senderProfile, isAiResponse);
    const originalContent = String(content ?? "");
    // Áudio não carrega legenda na Z-API; a assinatura vai no texto/legenda.
    const sentContent =
      type === "audio" || type === "ptt"
        ? originalContent
        : applySignature(originalContent, signatureLine);
    const sentAt = new Date().toISOString();

    // ── Birthday: server-side dedup + instance status check ─────────────
    if (birthdayLog?.clientName && birthdayLog?.clientPhone) {
      if (birthdayLog.clientId) {
        const { data: existing } = await supabase
          .from("birthday_greetings_log")
          .select("id, status")
          .eq("client_id", birthdayLog.clientId)
          .eq("sent_date", todayIso)
          .eq("status", "sent")
          .maybeSingle();
        if (existing) {
          return new Response(
            JSON.stringify({
              error: "Cliente já recebeu mensagem de aniversário hoje.",
              alreadySent: true,
            }),
            { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } },
          );
        }
      }
      // Check Z-API instance connection
      try {
        const st = await fetch(`${BASE_URL}/status`, { headers: ZAPI_HEADERS });
        const stData = await st.json();
        const connected = stData?.connected === true || stData?.status === "connected";
        if (!connected) {
          await supabase.from("birthday_greetings_log").insert({
            client_name: birthdayLog.clientName,
            client_phone: birthdayLog.clientPhone,
            client_id: birthdayLog.clientId ?? null,
            sent_date: todayIso,
            status: "failed",
            error_message: `Instância WhatsApp desconectada: ${JSON.stringify(stData).slice(0, 400)}`,
            sent_by: birthdayLog.sentBy ?? null,
            sent_type: birthdayLog.sentType ?? "manual",
          });
          return new Response(
            JSON.stringify({
              error: "Instância oficial do WhatsApp está desconectada. Reconecte antes de enviar.",
              status: stData,
            }),
            { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } },
          );
        }
      } catch (e) {
        console.error("[zapi-send-message] status check failed", e);
      }
    }

    // ── Send helper com retry em 502/503/504 e erros de rede ────────────
    const sendOne = async (endpoint: string, body: any) => {
      const started = Date.now();
      const maxAttempts = 4;
      let lastStatus = 0;
      let lastData: any = { error: "network_error" };
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 30000);
          const res = await fetch(`${BASE_URL}${endpoint}`, {
            method: "POST",
            headers: ZAPI_HEADERS,
            body: JSON.stringify(body),
            signal: controller.signal,
          }).finally(() => clearTimeout(timer));
          const data = await res.json().catch(() => ({}));
          lastStatus = res.status;
          lastData = data;
          const succeeded =
            res.ok && !data?.error && Boolean(data?.messageId || data?.id || data?.zaapId);
          if (succeeded) {
            return { ok: true, data, endpoint, body, latency: Date.now() - started, http: res.status };
          }
          // Retry apenas em 5xx/429
          if ([429, 502, 503, 504].includes(res.status) && attempt < maxAttempts) {
            const wait = 1500 * attempt;
            console.log(`[zapi] ${endpoint} HTTP ${res.status} tentativa ${attempt}, esperando ${wait}ms`);
            await new Promise((r) => setTimeout(r, wait));
            continue;
          }
          return { ok: false, data, endpoint, body, latency: Date.now() - started, http: res.status };
        } catch (e: any) {
          lastData = { error: String(e?.message || e) };
          console.error(`[zapi] ${endpoint} erro rede tentativa ${attempt}:`, lastData.error);
          if (attempt < maxAttempts) {
            await new Promise((r) => setTimeout(r, 1500 * attempt));
            continue;
          }
        }
      }
      return { ok: false, data: lastData, endpoint, body, latency: Date.now() - started, http: lastStatus || 0 };
    };

    // ── Birthday two-step (video first, then text) ──────────────────────
    let zapiEndpoint = "";
    let zapiBody: any = {};
    let zapiData: any = null;
    let deliverySucceeded = false;
    let latencyMs = 0;
    let zapiHttpStatus = 200;
    const isBirthdayVideo =
      birthdayLog?.clientName && type === "video" && (fileUrl || fileBase64) && content;

    if (isBirthdayVideo) {
      // 1) Send video WITHOUT caption
      const videoPayload: any = { phone: recipient };
      if (fileBase64) videoPayload.video = fileBase64;
      else videoPayload.video = fileUrl;
      const videoRes = await sendOne("/send-video", videoPayload);
      if (!videoRes.ok) {
        zapiEndpoint = videoRes.endpoint;
        zapiBody = videoRes.body;
        zapiData = { step: "video", ...videoRes.data };
        deliverySucceeded = false;
        latencyMs = videoRes.latency;
        zapiHttpStatus = videoRes.http;
      } else {
        // 2) Send text as separate message
        await new Promise((r) => setTimeout(r, 1500));
        const textRes = await sendOne("/send-text", { phone: recipient, message: content });
        zapiEndpoint = "/send-video + /send-text";
        zapiBody = { video: videoPayload, text: { phone: recipient, message: content } };
        zapiData = { video: videoRes.data, text: textRes.data };
        deliverySucceeded = textRes.ok;
        latencyMs = videoRes.latency + textRes.latency;
        zapiHttpStatus = textRes.http;
      }
    } else {
      if (type === "text") {
        zapiEndpoint = "/send-text";
        zapiBody = { phone: recipient, message: sentContent };
      } else if (type === "image") {
        zapiEndpoint = "/send-image";
        zapiBody = fileBase64
          ? { phone: recipient, image: fileBase64, caption: sentContent || "" }
          : { phone: recipient, image: fileUrl, caption: sentContent || "" };
      } else if (type === "document") {
        zapiEndpoint = "/send-document/pdf";
        zapiBody = fileBase64
          ? { phone: recipient, document: fileBase64, fileName: fileName || "document.pdf", caption: sentContent || "" }
          : { phone: recipient, document: fileUrl, fileName: fileName || "document.pdf", caption: sentContent || "" };
      } else if (type === "video") {
        zapiEndpoint = "/send-video";
        zapiBody = fileBase64
          ? { phone: recipient, video: fileBase64, caption: sentContent || "" }
          : { phone: recipient, video: fileUrl, caption: sentContent || "" };
      } else if (type === "audio" || type === "ptt") {
        zapiEndpoint = "/send-audio";
        zapiBody = { phone: recipient, audio: fileBase64 || fileUrl };
      }
      const r = await sendOne(zapiEndpoint, zapiBody);
      zapiData = r.data;
      deliverySucceeded = r.ok;
      latencyMs = r.latency;
      zapiHttpStatus = r.http;
    }

    console.log("Z-API response:", zapiData);
    // Só é envio real quando a Z-API devolve o identificador da mensagem.
    const providerMessageId: string | null =
      zapiData?.messageId || zapiData?.id || zapiData?.zaapId ||
      zapiData?.text?.messageId || zapiData?.video?.messageId || null;
    if (deliverySucceeded && !providerMessageId) {
      deliverySucceeded = false;
      zapiData = {
        ...(zapiData || {}),
        error: "A Z-API não retornou o identificador da mensagem (envio não confirmado).",
      };
      console.error("[zapi-send-message] sem messageId — marcando como falha");
    }
    const zapiRes = { ok: deliverySucceeded, status: zapiHttpStatus } as any;

    if (birthdayLog?.clientName && birthdayLog?.clientPhone) {
      const logStatus = deliverySucceeded ? "sent" : "failed";
      const logError = deliverySucceeded ? null : JSON.stringify(zapiData).slice(0, 2000);

      const { error: birthdayLogError } = await supabase
        .from("birthday_greetings_log")
        .insert({
          client_name: birthdayLog.clientName,
          client_phone: birthdayLog.clientPhone,
          client_id: birthdayLog.clientId ?? null,
          sent_date: todayIso,
          status: logStatus,
          error_message: logError,
          sent_by: birthdayLog.sentBy ?? null,
          sent_type: birthdayLog.sentType ?? "manual",
        });

      if (birthdayLogError) {
        console.error("Birthday log insert error:", birthdayLogError);
      } else {
        console.log(`Birthday log saved: ${birthdayLog.clientName} -> ${logStatus}`);
      }
    }

    let dbMessageId: string | null = null;
    if (conversationId && userId) {
      // Para mensagens outbound de mídia, persistimos uma URL renderizável (data URL
      // quando o cliente enviou base64, ou a URL pública informada) para que o próprio
      // atendente visualize o que enviou imediatamente na conversa.
      const outboundMediaUrl =
        type !== "text"
          ? fileUrl ||
            (fileBase64
              ? fileBase64.startsWith("data:")
                ? fileBase64
                : `data:${type === "image" ? "image/jpeg" : type === "audio" ? "audio/ogg" : type === "video" ? "video/mp4" : "application/octet-stream"};base64,${fileBase64}`
              : null)
          : null;
      const outboundMime =
        type === "image"
          ? "image/jpeg"
          : type === "audio"
            ? "audio/ogg"
            : type === "video"
              ? "video/mp4"
              : type === "document"
                ? "application/pdf"
                : null;
      const { data: scopedConversation } = await supabase
        .from("whatsapp_conversations")
        .select("sector, zapi_instance_id")
        .eq("id", conversationId)
        .maybeSingle();
      const { data: insertedMessage, error: insertMsgError } = await supabase
        .from("whatsapp_messages")
        .insert({
          conversation_id: conversationId,
          user_id: userId,
          message_type: type,
          content: sentContent || fileName || "",
          original_content: originalContent || fileName || "",
          sent_content: sentContent || null,
          sender_user_id: userId || null,
          sender_name: senderProfile.full_name,
          sender_cargo: senderProfile.cargo,
          sent_at: sentAt,
          media_url: outboundMediaUrl,
          media_mime: outboundMime,
          is_from_contact: false,
          is_ai_response: isAiResponse,
          zapi_message_id: providerMessageId,
          status: deliverySucceeded ? "sent" : "failed",
          channel: "whatsapp",
          sector: scopedConversation?.sector || sector,
          zapi_instance_id: INSTANCE_ID,
          persisted_at: new Date().toISOString(),
        } as any)
        .select("id")
        .maybeSingle();
      if (insertMsgError)
        console.error("whatsapp_messages insert error:", insertMsgError);
      dbMessageId = insertedMessage?.id ?? null;

      // A conversa só reflete o envio quando a Z-API confirmou a entrega.
      if (deliverySucceeded) {
        await supabase
          .from("whatsapp_conversations")
          .update({
            last_message: content || fileUrl || "",
            last_message_at: new Date().toISOString(),
          })
          .eq("id", conversationId);
      }

      if (sector === "comercial" && dbMessageId) {
        const syncPromise = fetch(
          `${Deno.env.get("SUPABASE_URL")!}/functions/v1/crm-sync-from-whatsapp`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!}`,
            },
            body: JSON.stringify({
              conversation_id: conversationId,
              message_id: dbMessageId,
              source: "zapi-send-message",
            }),
          },
        ).catch((e) => console.error("[zapi-send-message] crm sync failed", e));
        (globalThis as any).EdgeRuntime?.waitUntil?.(syncPromise);
      }
    }

    await supabase
      .from("whatsapp_message_send_log" as any)
      .insert({
        message_id: dbMessageId,
        phone_to: recipient,
        payload: { sector, endpoint: zapiEndpoint, body: zapiBody },
        zapi_response: zapiData,
        status_http: zapiRes.status,
        latency_ms: latencyMs,
        error_text: deliverySucceeded
          ? null
          : JSON.stringify(zapiData).slice(0, 1000),
      })
      .then(
        () => null,
        (e) => console.error("send log insert failed", e),
      );

    const normalizedResponse = deliverySucceeded
      ? {
          success: true,
          messageId: providerMessageId,
          ...zapiData,
        }
      : zapiData;

    return new Response(JSON.stringify(normalizedResponse), {
      status: deliverySucceeded ? 200 : 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Send message error:", error);
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
