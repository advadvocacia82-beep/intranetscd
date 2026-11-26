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
    let sectorRaw = (body?.sector || "atendimento").toString().toLowerCase();
    // Quando a mensagem pertence a uma conversa, a conta (setor) é a DA CONVERSA — nunca a do pedido:
    // chamadas antigas/internas sem "sector" mandavam conversa do Comercial pelo número do Escritório.
    if (body?.conversationId) {
      const { data: convSetor } = await supabase
        .from("whatsapp_conversations")
        .select("sector")
        .eq("id", body.conversationId)
        .maybeSingle();
      if (convSetor?.sector === "comercial" || convSetor?.sector === "atendimento") {
        if (sectorRaw !== convSetor.sector) {
          console.warn(`[zapi-send-message] sector do pedido (${sectorRaw}) difere da conversa (${convSetor.sector}); usando o da conversa`);
        }
        sectorRaw = convSetor.sector;
      }
    }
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
      if (!action || action === "forward") try {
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
        // Documento sem texto: não envia assinatura como legenda; fica o nome do arquivo.
        : type === "document" && !originalContent.trim()
        ? ""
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
          // A URL da Z-API contém o token: nunca devolver/gravar o erro cru.
          lastData = { error: String(e?.message || e).replace(/\/token\/[^/\s)"']+/g, "/token/***") };
          console.error(`[zapi] ${endpoint} erro rede tentativa ${attempt}:`, lastData.error);
          if (attempt < maxAttempts) {
            await new Promise((r) => setTimeout(r, 1500 * attempt));
            continue;
          }
        }
      }
      return { ok: false, data: lastData, endpoint, body, latency: Date.now() - started, http: lastStatus || 0 };
    };

    const jsonResp = (obj: unknown, status = 200) =>
      new Response(JSON.stringify(obj), {
        status,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });

    // ── Marcar como lida no WhatsApp (intranet → celular) ───────────────
    if (action === "read") {
      const r = await fetch(`${BASE_URL}/modify-chat`, {
        method: "POST",
        headers: ZAPI_HEADERS,
        body: JSON.stringify({ phone: recipient, action: "read" }),
      });
      const d = await r.json().catch(() => ({}));
      return jsonResp({ ok: r.ok, data: d }, r.ok ? 200 : 502);
    }

    // ── Editar mensagem enviada (também no WhatsApp) ────────────────────
    if (action === "edit") {
      const { messageDbId } = body;
      const { data: msg } = await supabase
        .from("whatsapp_messages")
        .select("id, conversation_id, zapi_message_id, is_from_contact, message_type, created_at")
        .eq("id", messageDbId)
        .maybeSingle();
      if (!msg || msg.is_from_contact || !msg.zapi_message_id) {
        return jsonResp({ error: "Só é possível editar mensagens de texto enviadas pelo escritório e confirmadas no WhatsApp." }, 400);
      }
      if (msg.message_type && msg.message_type !== "text") {
        return jsonResp({ error: "O WhatsApp só permite editar mensagens de texto." }, 400);
      }
      // WhatsApp só aceita edição até 15 min; depois disso a Z-API envia
      // como mensagem NOVA. Bloqueia antes para não duplicar.
      if (msg.created_at && Date.now() - new Date(msg.created_at).getTime() > 15 * 60 * 1000) {
        return jsonResp({ error: "O WhatsApp só permite editar mensagens até 15 minutos após o envio. Essa mensagem já passou do prazo." }, 400);
      }
      const r = await sendOne("/send-text", {
        phone: recipient,
        message: sentContent,
        editMessageId: msg.zapi_message_id,
      });
      if (!r.ok) {
        return jsonResp({
          error: "O WhatsApp recusou a edição (ele só aceita editar até 15 minutos após o envio).",
          details: r.data,
        }, 502);
      }
      await supabase.from("whatsapp_messages").update({
        content: sentContent,
        original_content: originalContent,
        sent_content: sentContent,
        edited_at: sentAt,
      } as any).eq("id", msg.id);
      return jsonResp({ success: true });
    }

    // ── Apagar mensagem para todos (também no WhatsApp) ─────────────────
    // Z-API: DELETE /messages?messageId=&phone=&owner=true
    if (action === "delete") {
      const { messageDbId } = body;
      const { data: msg } = await supabase
        .from("whatsapp_messages")
        .select("id, conversation_id, zapi_message_id, is_from_contact")
        .eq("id", messageDbId)
        .maybeSingle();
      if (!msg) return jsonResp({ error: "Mensagem não encontrada." }, 404);
      if (msg.zapi_message_id) {
        const qs = new URLSearchParams({
          messageId: String(msg.zapi_message_id),
          phone: String(recipient),
          owner: msg.is_from_contact ? "false" : "true",
        });
        const r = await fetch(`${BASE_URL}/messages?${qs}`, { method: "DELETE", headers: ZAPI_HEADERS });
        const d = await r.json().catch(() => ({}));
        console.log("[zapi-send-message] delete", r.status, JSON.stringify(d).slice(0, 300));
        if (!r.ok || d?.error) {
          return jsonResp({
            error: msg.is_from_contact
              ? "O WhatsApp não permite apagar para todos uma mensagem enviada pelo cliente."
              : "O WhatsApp recusou apagar a mensagem (só é possível apagar para todos até cerca de 2 dias após o envio).",
            details: d,
          }, 502);
        }
      }
      await supabase.from("whatsapp_messages").delete().eq("id", msg.id);
      return jsonResp({ success: true });
    }

    // ── Encaminhar mensagem/contato para outra conversa ─────────────────
    if (action === "forward") {
      const { sourceMessageId } = body;
      const { data: src } = await supabase
        .from("whatsapp_messages")
        .select("id, conversation_id, zapi_message_id, message_type, content, media_url, media_mime")
        .eq("id", sourceMessageId)
        .maybeSingle();
      if (!src?.zapi_message_id) {
        return jsonResp({ error: "Esta mensagem não tem identificador do WhatsApp e não pode ser encaminhada." }, 400);
      }
      const { data: srcConv } = await supabase
        .from("whatsapp_conversations")
        .select("contact_phone, contact_lid, is_group, group_id, zapi_instance_id")
        .eq("id", src.conversation_id)
        .maybeSingle();
      if (srcConv?.zapi_instance_id && srcConv.zapi_instance_id !== INSTANCE_ID) {
        return jsonResp({ error: "Só é possível encaminhar entre conversas do mesmo WhatsApp." }, 400);
      }
      let messagePhone = srcConv?.is_group && srcConv.group_id
        ? String(srcConv.group_id).replace(/@g\.us$/i, "")
        : sendablePhone(srcConv?.contact_phone) || "";
      if (!messagePhone && srcConv?.contact_lid) {
        const link = await lookupLid(supabase, sector, waDigits(srcConv.contact_lid));
        messagePhone = sendablePhone(link?.phone) || "";
      }
      if (!messagePhone) return jsonResp({ error: "Telefone da conversa de origem não identificado." }, 400);
      const r = await sendOne("/forward-message", {
        phone: recipient,
        messageId: src.zapi_message_id,
        messagePhone,
      });
      const fwdId = r.data?.messageId || r.data?.id || r.data?.zaapId || null;
      if (!r.ok || !fwdId) {
        return jsonResp({ error: "O WhatsApp não confirmou o encaminhamento.", details: r.data }, 502);
      }
      if (conversationId && userId) {
        await supabase.from("whatsapp_messages").insert({
          conversation_id: conversationId,
          user_id: userId,
          message_type: src.message_type || "text",
          content: src.content || "",
          original_content: src.content || "",
          sender_user_id: userId,
          sender_name: senderProfile.full_name,
          sender_cargo: senderProfile.cargo,
          sent_at: sentAt,
          media_url: src.media_url,
          media_mime: src.media_mime,
          is_from_contact: false,
          zapi_message_id: fwdId,
          status: "sent",
          channel: "whatsapp",
          sector,
          zapi_instance_id: INSTANCE_ID,
          persisted_at: sentAt,
        } as any);
        await supabase.from("whatsapp_conversations").update({
          last_message: `↪ ${src.content || "Mensagem encaminhada"}`.slice(0, 500),
          last_message_at: sentAt,
        }).eq("id", conversationId);
      }
      return jsonResp({ success: true, messageId: fwdId });
    }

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
      } else if (type === "contact") {
        zapiEndpoint = "/send-contact";
        zapiBody = {
          phone: recipient,
          contactName: String(body?.contactName || "").slice(0, 100),
          contactPhone: waDigits(body?.contactPhone),
        };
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
    return new Response(JSON.stringify({ error: String(error).replace(/\/token\/[^/\s)"']+/g, "/token/***") }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
