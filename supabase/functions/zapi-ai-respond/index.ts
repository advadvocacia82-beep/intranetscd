import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireApprovedUser } from "../_shared/auth.ts";
import { paramsModelo } from "../_shared/modelo-params.ts";
import { synthesizeSpeech } from "../_shared/elevenlabs-tts.ts";
import { checkBudget } from "../_shared/ai-budget.ts";
import { logAiUsage } from "../_shared/ai-logger.ts";
import {
  AI_LOCK_SECONDS,
  AUDIO_MAX_BYTES,
  HANDOFF_DEFAULT_MESSAGE,
  buildClientAiContext,
  bytesToBase64,
  evaluateAiGate,
  isAllowedAudioHost,
  isLockActive,
  phoneIdentityKey,
  phoneTail4,
  shouldSendOutOfHours,
} from "../_shared/wa-client-context.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-service-role-key",
};

// ── IA do Escritório (atendimento) ──────────────────────────────────────────
// A IA só responde se alguém LIGOU a IA na conversa (conversation_state.ai_opt_in === true).
// Sem migration: a trava anti-resposta-dupla usa conversation_state.ai_lock_until com update
// condicional (compare-and-set sobre o valor lido). LIMITAÇÃO: o update regrava o JSON inteiro
// de conversation_state com a cópia lida; uma escrita concorrente de OUTRO processo nesse mesmo
// JSON dentro da janela de milissegundos entre leitura e escrita pode ser sobrescrita. Por isso
// as demais escritas de estado aqui sempre releem o estado antes de mesclar.

// Deduplication is handled via database checks (in-memory Map doesn't work in ephemeral edge functions)

function removeDuplicateParagraphs(text: string): string {
  const paragraphs = text.split(/\n+/);
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const p of paragraphs) {
    const normalized = p.trim().toLowerCase();
    if (normalized && !seen.has(normalized)) {
      seen.add(normalized);
      unique.push(p.trim());
    }
  }
  return unique.join("\n\n");
}

function isWithinWorkingHours(config: any): boolean {
  if (!config.working_hours_enabled) return true;
  const now = new Date();
  const brt = new Date(now.getTime() - 3 * 60 * 60 * 1000);
  const dayOfWeek = brt.getUTCDay().toString();
  const workingDays = (config.working_days || "1,2,3,4,5").split(",");
  if (!workingDays.includes(dayOfWeek)) return false;
  const hours = brt.getUTCHours();
  const minutes = brt.getUTCMinutes();
  const currentTime = hours * 60 + minutes;
  const [startH, startM] = (config.working_hours_start || "08:00").split(":").map(Number);
  const [endH, endM] = (config.working_hours_end || "18:00").split(":").map(Number);
  return currentTime >= startH * 60 + startM && currentTime <= endH * 60 + endM;
}

// Scheduling intent detection
const SCHEDULING_INTENTS = {
  agendar: ["quero marcar", "quero agendar", "tem horário", "preciso de consulta", "quero uma consulta", "marcar consulta", "agendar consulta", "agendar horário", "marcar horário", "disponibilidade", "horário disponível"],
  remarcar: ["quero mudar", "remarcar", "trocar horário", "outro dia", "mudar horário", "alterar consulta"],
  cancelar: ["cancelar", "desmarcar", "não vou mais", "quero cancelar", "cancelar consulta"],
  consultar: ["qual meu horário", "quando é minha consulta", "tenho horário marcado", "meu agendamento", "consulta marcada"],
};

function detectSchedulingIntent(text: string): string | null {
  const lower = text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  for (const [intent, phrases] of Object.entries(SCHEDULING_INTENTS)) {
    for (const phrase of phrases) {
      const normalizedPhrase = phrase.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      if (lower.includes(normalizedPhrase)) return intent;
    }
  }
  return null;
}

// Extract date from text (simple patterns)
function extractDateFromText(text: string): string | null {
  const lower = text.toLowerCase();
  const now = new Date();
  const brt = new Date(now.getTime() - 3 * 60 * 60 * 1000);

  if (lower.includes("hoje")) return brt.toISOString().split("T")[0];
  if (lower.includes("amanhã") || lower.includes("amanha")) {
    const tomorrow = new Date(brt);
    tomorrow.setDate(tomorrow.getDate() + 1);
    return tomorrow.toISOString().split("T")[0];
  }

  // Match dd/mm or dd/mm/yyyy
  const dateMatch = text.match(/(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/);
  if (dateMatch) {
    const day = parseInt(dateMatch[1]);
    const month = parseInt(dateMatch[2]) - 1;
    const year = dateMatch[3] ? (dateMatch[3].length === 2 ? 2000 + parseInt(dateMatch[3]) : parseInt(dateMatch[3])) : brt.getFullYear();
    const d = new Date(year, month, day);
    return d.toISOString().split("T")[0];
  }

  return null;
}

async function logAgentAction(supabase: any, params: {
  userId: string; conversationId?: string; agentId?: string;
  action: string; status: string; details?: string;
  apiName?: string; apiStatusCode?: number; apiResponse?: string;
}) {
  try {
    await supabase.from("agent_logs").insert({
      user_id: params.userId,
      conversation_id: params.conversationId || null,
      agent_id: params.agentId || null,
      action: params.action,
      status: params.status,
      details: params.details || null,
      api_name: params.apiName || null,
      api_status_code: params.apiStatusCode || null,
      api_response: params.apiResponse?.substring(0, 2000) || null,
    });
  } catch (e) {
    console.error("Failed to write agent log:", e);
  }
}

async function getAvailableSlots(supabase: any, supabaseUrl: string, serviceRoleKey: string, userId: string, date: string, conversationId?: string, agentId?: string): Promise<string[]> {
  await logAgentAction(supabase, { userId, conversationId, agentId, action: "Consultar horários Google Calendar", status: "pending", details: `Data: ${date}`, apiName: "google-calendar-sync" });
  try {
    const res = await fetch(`${supabaseUrl}/functions/v1/google-calendar-sync`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${serviceRoleKey}` },
      body: JSON.stringify({ action: "available-slots", userId, date }),
    });
    const text = await res.text();
    console.log("getAvailableSlots response:", res.status, text);
    let data: any;
    try { data = JSON.parse(text); } catch { data = { error: text }; }
    
    if (res.ok && data.slots) {
      await logAgentAction(supabase, { userId, conversationId, agentId, action: "Consultar horários Google Calendar", status: "success", details: `Slots em ${date}: ${data.slots.join(", ") || "nenhum"}`, apiName: "google-calendar-sync", apiStatusCode: res.status, apiResponse: text });
      return data.slots;
    } else {
      await logAgentAction(supabase, { userId, conversationId, agentId, action: "Consultar horários Google Calendar", status: "error", details: `Falha ao consultar agenda para ${date}`, apiName: "google-calendar-sync", apiStatusCode: res.status, apiResponse: text });
      return [];
    }
  } catch (e) {
    console.error("Error fetching available slots:", e);
    await logAgentAction(supabase, { userId, conversationId, agentId, action: "Consultar horários Google Calendar", status: "error", details: `Exceção: ${String(e)}`, apiName: "google-calendar-sync" });
    return [];
  }
}

async function createAppointment(
  supabase: any, supabaseUrl: string, serviceRoleKey: string, userId: string,
  params: { clientName: string; clientPhone: string; dateTime: string; notes?: string },
  conversationId?: string, agentId?: string
): Promise<any> {
  await logAgentAction(supabase, { userId, conversationId, agentId, action: "Criar evento Google Calendar", status: "pending", details: `${params.clientName} em ${params.dateTime}`, apiName: "google-calendar-sync" });
  try {
    const res = await fetch(`${supabaseUrl}/functions/v1/google-calendar-sync`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${serviceRoleKey}` },
      body: JSON.stringify({
        action: "create",
        userId,
        cliente_nome: params.clientName,
        cliente_telefone: params.clientPhone,
        data_hora: params.dateTime,
        tipo_atendimento: "Consulta",
        observacoes: params.notes || "Agendamento via WhatsApp",
        origem: "whatsapp",
      }),
    });
    const text = await res.text();
    console.log("createAppointment response:", res.status, text);
    let data: any;
    try { data = JSON.parse(text); } catch { data = { error: text }; }
    
    if (res.ok && data.id) {
      await logAgentAction(supabase, { userId, conversationId, agentId, action: "Criar evento Google Calendar", status: "success", details: `Evento criado: ${params.clientName} em ${params.dateTime}`, apiName: "google-calendar-sync", apiStatusCode: res.status, apiResponse: text });
      return data;
    } else {
      await logAgentAction(supabase, { userId, conversationId, agentId, action: "Criar evento Google Calendar", status: "error", details: `Falha ao criar evento`, apiName: "google-calendar-sync", apiStatusCode: res.status, apiResponse: text });
      return null;
    }
  } catch (e) {
    console.error("Error creating appointment:", e);
    await logAgentAction(supabase, { userId, conversationId, agentId, action: "Criar evento Google Calendar", status: "error", details: `Exceção: ${String(e)}`, apiName: "google-calendar-sync" });
    return null;
  }
}

async function patchConversationState(supabase: any, conversationId: string, patch: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  const { data: cur } = await supabase.from("whatsapp_conversations").select("conversation_state").eq("id", conversationId).maybeSingle();
  const merged: Record<string, unknown> = { ...((cur?.conversation_state as any) || {}), ...patch };
  for (const k of Object.keys(merged)) if (merged[k] === undefined) delete merged[k];
  await supabase.from("whatsapp_conversations").update({ conversation_state: merged, ...extra }).eq("id", conversationId);
}

async function acquireConversationLock(supabase: any, conversationId: string, state: any): Promise<boolean> {
  if (isLockActive(state)) return false;
  const prev = state?.ai_lock_until ?? null;
  const until = new Date(Date.now() + AI_LOCK_SECONDS * 1000).toISOString();
  let q = supabase.from("whatsapp_conversations")
    .update({ conversation_state: { ...(state || {}), ai_lock_until: until } })
    .eq("id", conversationId);
  q = prev == null ? q.is("conversation_state->>ai_lock_until", null) : q.eq("conversation_state->>ai_lock_until", String(prev));
  const { data, error } = await q.select("id");
  if (error) { console.error("[zapi-ai-respond] lock error", error.message); return false; }
  return Array.isArray(data) && data.length === 1;
}

async function releaseConversationLock(supabase: any, conversationId: string) {
  try { await patchConversationState(supabase, conversationId, { ai_lock_until: undefined }); }
  catch (e) { console.error("[zapi-ai-respond] release lock failed", e); }
}

async function auditAi(supabase: any, row: { conversationId: string; contactPhone?: string | null; event: string; reason?: string | null; message?: string | null; attempted?: string | null; metadata?: Record<string, unknown> }) {
  try {
    await supabase.from("whatsapp_ai_audit_log").insert({
      conversation_id: row.conversationId,
      contact_phone: row.contactPhone || null,
      event_type: row.event,
      handoff_reason: row.reason || null,
      handoff_message: row.message || null,
      ai_response_attempted: row.attempted || null,
      metadata: row.metadata || {},
    });
  } catch (e) { console.error("audit log insert failed", e); }
}

/** Envia via zapi-send-message (que grava a mensagem em whatsapp_messages). */
async function sendViaZapi(p: {
  phone?: string | null; lid?: string | null; content: string; messageType?: string; fileBase64?: string;
  conversationId: string; userId: string;
}): Promise<{ ok: boolean; status: number; error?: string }> {
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  try {
    const res = await fetch(`${Deno.env.get("SUPABASE_URL")!}/functions/v1/zapi-send-message`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${serviceKey}`, "x-service-role-key": serviceKey },
      body: JSON.stringify({
        phone: p.phone, lid: p.lid, content: p.content, messageType: p.messageType || "text",
        ...(p.fileBase64 ? { fileBase64: p.fileBase64 } : {}),
        conversationId: p.conversationId, userId: p.userId, isAiResponse: true, sector: "atendimento",
      }),
    });
    const txt = await res.text();
    let j: any = null; try { j = JSON.parse(txt); } catch { /* ignore */ }
    if (!res.ok || j?.success === false || j?.error) {
      return { ok: false, status: res.status, error: String(j?.error || j?.message || txt).slice(0, 300) };
    }
    return { ok: true, status: res.status };
  } catch (e) {
    return { ok: false, status: 0, error: String(e).slice(0, 300) };
  }
}

/** Agendamentos futuros confirmados do MESMO número (igualdade de chave normalizada, nunca "últimos 8"). */
async function findAppointmentsByPhone(supabase: any, userId: string, phone: string, limit: number) {
  const key = phoneIdentityKey(phone);
  const tail = phoneTail4(phone);
  if (!key || !tail) return [];
  const { data } = await supabase.from("agendamentos").select("*")
    .eq("user_id", userId).ilike("cliente_telefone", `%${tail}%`)
    .eq("status", "confirmado").gte("data_hora", new Date().toISOString())
    .order("data_hora", { ascending: true }).limit(100);
  return (data || []).filter((a: any) => phoneIdentityKey(a.cliente_telefone) === key).slice(0, limit);
}

async function downloadAudioBase64(url: string): Promise<string | null> {
  if (!isAllowedAudioHost(url, Deno.env.get("SUPABASE_URL"))) {
    console.warn("[zapi-ai-respond] audioUrl bloqueada (host não permitido)");
    return null;
  }
  const res = await fetch(url, { redirect: "error" });
  if (!res.ok || !res.body) return null;
  const declared = Number(res.headers.get("content-length") || 0);
  if (declared > AUDIO_MAX_BYTES) return null;
  const reader = res.body.getReader();
  const parts: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > AUDIO_MAX_BYTES) { try { await reader.cancel(); } catch { /* ignore */ } return null; }
    parts.push(value);
  }
  const all = new Uint8Array(total);
  let off = 0;
  for (const p of parts) { all.set(p, off); off += p.byteLength; }
  return bytesToBase64(all);
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  // Onda 1 — guardião de autenticação centralizado
  let auth: Awaited<ReturnType<typeof requireApprovedUser>>;
  try {
    auth = await requireApprovedUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }
  const automatic = auth.isServiceRole === true;
  const jsonOut = (obj: unknown, status = 200) =>
    new Response(JSON.stringify(obj), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

  let lockHeld = false;
  let lockConversationId: string | null = null;
  let supabaseForFinally: any = null;

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );
    supabaseForFinally = supabase;

    const body = await req.json();
    const { conversationId, messageContent, contactLid, userId, isAudioMessage, audioUrl, zapiMessageId } = body;
    let contactPhone: string | undefined = body.contactPhone;

    if (!conversationId || !userId) {
      return new Response(JSON.stringify({ error: "conversationId and userId required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Conversa: estado, setor, grupo, telefone (fonte de verdade é o banco, não o body)
    const { data: convInfo } = await supabase
      .from("whatsapp_conversations")
      .select("agent_id, ai_disabled, conversation_state, sector, is_group, contact_phone, contact_lid, contact_name")
      .eq("id", conversationId).maybeSingle();
    if (!convInfo) return jsonOut({ ok: true, skipped: "conversation_not_found" });
    const agentId = convInfo.agent_id || null;
    const convSector: string = convInfo.sector || "atendimento";
    const convState = ((convInfo.conversation_state as any) || {}) as Record<string, unknown>;
    contactPhone = convInfo.contact_phone || contactPhone;

    // Gate de segurança: opt-in (ligar a IA na conversa), grupo, desligada, handoff e humano recente.
    let lastHumanReplyAt: string | null = null;
    if (automatic) {
      const { data: lastHuman } = await supabase
        .from("whatsapp_messages").select("created_at")
        .eq("conversation_id", conversationId).eq("is_from_contact", false).eq("is_ai_response", false)
        .order("created_at", { ascending: false }).limit(1).maybeSingle();
      lastHumanReplyAt = lastHuman?.created_at || null;
    }
    const gate = evaluateAiGate({
      sector: convSector, conversationState: convState, aiDisabled: convInfo.ai_disabled,
      isGroup: convInfo.is_group, lastHumanReplyAt, automatic,
    });
    if (!gate.allow) {
      return jsonOut({ ok: true, skipped: gate.reason });
    }
    const isAtendimento = convSector !== "comercial";

    // Dedup por mensagem do cliente já respondida (audit log) — vale para reentregas do webhook.
    if (zapiMessageId) {
      const { data: already } = await supabase.from("whatsapp_ai_audit_log").select("id")
        .eq("conversation_id", conversationId).eq("event_type", "ai_reply")
        .eq("metadata->>zapi_message_id", String(zapiMessageId)).limit(1).maybeSingle();
      if (already) return jsonOut({ ok: true, skipped: "already_answered" });
    }

    // Disparo automático: se a última mensagem da conversa já é resposta (IA ou humano), não há o que responder.
    if (automatic) {
      const { data: lastAny } = await supabase.from("whatsapp_messages").select("is_from_contact")
        .eq("conversation_id", conversationId).order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (lastAny && lastAny.is_from_contact === false) return jsonOut({ ok: true, skipped: "already_answered" });
    }

    // Trava atômica por conversa (anti resposta dupla).
    if (!(await acquireConversationLock(supabase, conversationId, convState))) {
      return jsonOut({ ok: true, skipped: "locked" });
    }
    lockHeld = true;
    lockConversationId = conversationId;
    const startedAt = new Date().toISOString();

    // Check AI config — prefer new whatsapp_ai_config (Sprint 5), fallback legacy ai_assistant_config
    let waConfigQ = supabase.from("whatsapp_ai_config").select("*").eq("user_id", userId);
    waConfigQ = agentId ? waConfigQ.eq("agent_id", agentId) : waConfigQ.is("agent_id", null);
    const { data: waConfigData } = await waConfigQ.maybeSingle();

    let aiConfigQuery = supabase.from("ai_assistant_config").select("*").eq("user_id", userId);
    if (agentId) aiConfigQuery = aiConfigQuery.eq("agent_id", agentId);
    else aiConfigQuery = aiConfigQuery.is("agent_id", null);
    const { data: aiConfigData } = await aiConfigQuery.maybeSingle();

    // Merge: legacy provides scheduling/working-hours/initial_message; new provides behavior/context flags
    let finalAiConfig: any = { ...(aiConfigData || {}), ...(waConfigData || {}) };
    if (!aiConfigData && !waConfigData) {
      const { data: fallbackConfig } = await supabase
        .from("ai_assistant_config").select("*")
        .eq("user_id", userId).eq("is_active", true).maybeSingle();
      finalAiConfig = fallbackConfig;
    }

    if (!finalAiConfig?.is_active) {
      return new Response(JSON.stringify({ ok: true, skipped: "ai_inactive" }), { headers: corsHeaders });
    }

    // Check contact bot_disabled
    if (contactPhone) {
      const { data: contact } = await supabase
        .from("whatsapp_contacts").select("bot_disabled")
        .eq("user_id", userId).eq("phone", contactPhone).maybeSingle();
      if (contact?.bot_disabled) {
        return new Response(JSON.stringify({ ok: true, skipped: "bot_disabled_for_contact" }), { headers: corsHeaders });
      }
    }

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY not configured");

    const activeConfig = finalAiConfig!;

    // Orçamento mensal de IA (se bloqueado, não chama o modelo nem envia nada)
    const budget = await checkBudget(supabase);
    if (budget.should_block) {
      await auditAi(supabase, { conversationId, contactPhone, event: "ai_skipped", reason: "budget_blocked", metadata: { used_usd: budget.used_usd } });
      return jsonOut({ ok: true, skipped: "budget_blocked" });
    }

    // Check working hours — no máximo 1 aviso a cada 6h por conversa
    if (!isWithinWorkingHours(activeConfig)) {
      const outMsg = activeConfig.out_of_hours_message;
      if (outMsg && shouldSendOutOfHours(convState)) {
        const sent = await sendViaZapi({ phone: convInfo.contact_phone, lid: convInfo.contact_lid, content: outMsg, conversationId, userId });
        await logAgentAction(supabase, { userId, conversationId, agentId, action: "Mensagem fora do horário", status: sent.ok ? "success" : "error", details: sent.error, apiName: "zapi-send-message", apiStatusCode: sent.status });
        if (sent.ok) await patchConversationState(supabase, conversationId, { ai_out_of_hours_at: new Date().toISOString() });
      }
      return jsonOut({ ok: true, skipped: "out_of_hours" });
    }

    // Transcribe audio if needed
    let finalMessageContent = messageContent;
    let audioUnreadable = false;
    if (isAudioMessage) {
      let transcribed: string | null = null;
      if (audioUrl) {
        try {
          const audioBase64 = await downloadAudioBase64(String(audioUrl));
          if (audioBase64) {
            const transcribeRes = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
              method: "POST",
              headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
              body: JSON.stringify({
                model: "google/gemini-2.5-flash",
                messages: [{ role: "user", content: [
                  { type: "text", text: "Transcreva este áudio em português:" },
                  { type: "input_audio", input_audio: { data: audioBase64, format: "ogg" } },
                ]}],
                max_tokens: 500,
              }),
            });
            if (transcribeRes.ok) {
              const transcribeData = await transcribeRes.json();
              transcribed = transcribeData.choices?.[0]?.message?.content || null;
            }
          }
        } catch (e) {
          console.error("Audio transcription error:", e);
        }
      }
      if (transcribed) finalMessageContent = `[Áudio transcrito]: ${transcribed}`;
      else audioUnreadable = true;
    }
    finalMessageContent = String(finalMessageContent || "");

    // Handoff: avisa o cliente (nunca fica em silêncio), pede atendente, desliga a IA da conversa e registra.
    const doHandoff = async (reason: string, aiText: string | null, attempted: string | null, meta: Record<string, unknown> = {}) => {
      const nowIso = new Date().toISOString();
      await patchConversationState(supabase, conversationId, {
        needs_human_attention: true, ai_opt_in: false, ai_opt_out_reason: "handoff",
        handoff_reason: reason, handoff_at: nowIso,
      });
      const text = (aiText || "").trim() || HANDOFF_DEFAULT_MESSAGE;
      const sent = await sendViaZapi({ phone: convInfo.contact_phone, lid: convInfo.contact_lid, content: text, conversationId, userId });
      await logAgentAction(supabase, {
        userId, conversationId, agentId, action: "Handoff para humano", status: sent.ok ? "success" : "error",
        details: `Motivo: ${reason}${sent.ok ? "" : " | falha ao avisar cliente: " + sent.error}`,
        apiName: "zapi-send-message", apiStatusCode: sent.status,
      });
      await auditAi(supabase, {
        conversationId, contactPhone, event: "handoff", reason, message: text, attempted,
        metadata: { agent_id: agentId, customer_notified: sent.ok, send_error: sent.error || null, zapi_message_id: zapiMessageId || null, ...meta },
      });
      return sent;
    };

    // Fetch training documents (legacy + new whatsapp_ai_training_docs Sprint 5)
    let docsQuery = supabase.from("ai_training_documents").select("title, content")
      .eq("user_id", userId).eq("status", "trained").limit(10);
    if (agentId) docsQuery = docsQuery.eq("agent_id", agentId);
    else docsQuery = docsQuery.is("agent_id", null);
    const { data: legacyDocs } = await docsQuery;

    let waDocsQ = supabase.from("whatsapp_ai_training_docs")
      .select("title, content, category, priority, file_url")
      .eq("user_id", userId).eq("status", "active");
    if (agentId) waDocsQ = waDocsQ.eq("agent_id", agentId); else waDocsQ = waDocsQ.is("agent_id", null);
    const { data: waDocs } = await waDocsQ;
    const PRI: Record<string, number> = { critica: 4, alta: 3, normal: 2, baixa: 1 };
    const sortedWaDocs = (waDocs || []).sort((a: any, b: any) => (PRI[b.priority] || 0) - (PRI[a.priority] || 0));
    const criticas = sortedWaDocs.filter((d: any) => d.priority === "critica");
    const others = sortedWaDocs.filter((d: any) => d.priority !== "critica").slice(0, 10);
    const trainingDocs = [...(legacyDocs || []), ...criticas, ...others];

    // Fetch intents (legacy + new)
    let intentsQuery = supabase.from("ai_intents").select("intent_name, trigger_phrases, action_type, action_value")
      .eq("user_id", userId).eq("is_active", true);
    if (agentId) intentsQuery = intentsQuery.eq("agent_id", agentId);
    else intentsQuery = intentsQuery.is("agent_id", null);
    const { data: legacyIntents } = await intentsQuery;

    let waIntentsQ = supabase.from("whatsapp_ai_intents")
      .select("intent_name, trigger_phrases, action_type, action_value")
      .eq("user_id", userId).eq("is_active", true);
    if (agentId) waIntentsQ = waIntentsQ.eq("agent_id", agentId); else waIntentsQ = waIntentsQ.is("agent_id", null);
    const { data: waIntents } = await waIntentsQ;
    const intents = [...(legacyIntents || []), ...(waIntents || [])];

    // Simple intent matching (case-insensitive includes) — execute simple side-effects before LLM
    const lowerMsg = (finalMessageContent || "").toLowerCase();
    const matchedIntent = intents.find((it: any) =>
      (it.trigger_phrases || []).some((p: string) => p && lowerMsg.includes(String(p).toLowerCase()))
    );
    if (matchedIntent) {
      console.log("Intent matched:", matchedIntent.intent_name, "->", matchedIntent.action_type);
      if (matchedIntent.action_type === "transfer_to_human") {
        const sent = await doHandoff("intent_transfer", null, null, { matched_intent: matchedIntent.intent_name });
        return jsonOut({ ok: true, intent: matchedIntent.intent_name, handoff: true, customer_notified: sent.ok });
      }
      if (matchedIntent.action_type === "tag_conversation" && matchedIntent.action_value) {
        try {
          const { data: cs } = await supabase.from("whatsapp_conversations").select("contact_phone").eq("id", conversationId).single();
          if (cs?.contact_phone) {
            const { data: contact } = await supabase.from("whatsapp_contacts").select("id, tags").eq("user_id", userId).eq("phone", cs.contact_phone).maybeSingle();
            const newTags = Array.from(new Set([...((contact?.tags as any) || []), matchedIntent.action_value]));
            if (contact) await supabase.from("whatsapp_contacts").update({ tags: newTags }).eq("id", contact.id);
          }
        } catch (e) { console.error("tag_conversation failed", e); }
      }
    }

    // Internal notes context (Sprint 5)
    let notesContext = "";
    if (finalAiConfig.include_internal_notes) {
      try {
        const { data: contactRow } = await supabase.from("whatsapp_contacts")
          .select("notes").eq("user_id", userId).eq("phone", contactPhone || "").maybeSingle();
        const { data: chatNotes } = await supabase.from("whatsapp_chat_internal_notes")
          .select("content, created_at").eq("conversation_id", conversationId)
          .order("created_at", { ascending: false }).limit(10);
        const parts: string[] = [];
        if (contactRow?.notes) parts.push(`Notas do contato: ${contactRow.notes}`);
        if (chatNotes && chatNotes.length) parts.push("Últimas notas internas da equipe:\n" + chatNotes.map((n: any) => `- ${n.content}`).join("\n"));
        if (parts.length) notesContext = "\n\n## NOTAS INTERNAS (não compartilhar com cliente):\n" + parts.join("\n\n");
      } catch (e) { console.error("notes context failed", e); }
    }

    // Contexto do processo do cliente — só com identificação segura (igualdade de telefone normalizado,
    // exatamente 1 cliente ADVBox). Não identificado => nenhum dado é injetado e a IA encaminha a um atendente.
    // Atendimento: sempre ativo (o dono pediu acesso ao andamento); demais setores seguem a flag da config.
    let advboxContext = "";
    let clientIdentified = false;
    if (isAtendimento || finalAiConfig.include_advbox_context) {
      const ctx = await buildClientAiContext(supabase, contactPhone);
      advboxContext = ctx.promptBlock;
      clientIdentified = ctx.identified;
      await auditAi(supabase, { conversationId, contactPhone, event: "client_context", metadata: { identified: ctx.identified, reason: ctx.reason || null } });
    }

    // Fetch last 20 messages when auto_load_chat_history (else last 10)
    const historyLimit = finalAiConfig.auto_load_chat_history === false ? 10 : 20;
    const { data: history } = await supabase
      .from("whatsapp_messages").select("content, is_from_contact, is_ai_response, created_at")
      .eq("conversation_id", conversationId).order("created_at", { ascending: false }).limit(historyLimit);
    const historyReversed = (history || []).reverse();
    const hasRespondedBefore = historyReversed.some((m: any) => m.is_ai_response);

    // Check if should send initial message — if so, send and RETURN immediately (don't generate AI response too)
    if (!hasRespondedBefore && activeConfig.initial_message) {
      const sent = await sendViaZapi({ phone: convInfo.contact_phone, lid: convInfo.contact_lid, content: activeConfig.initial_message, conversationId, userId });
      await logAgentAction(supabase, { userId, conversationId, agentId, action: "Mensagem inicial", status: sent.ok ? "success" : "error", details: sent.error, apiName: "zapi-send-message", apiStatusCode: sent.status });
      if (!sent.ok) return jsonOut({ ok: false, error: "send_failed", detail: sent.error || null }, 502);
      return jsonOut({ ok: true, sent: "initial_message" });
    }

    // ── Scheduling intent detection ──
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const schedulingIntent = detectSchedulingIntent(finalMessageContent);
    let schedulingContext = "";
    // Só ids/horários OFERECIDOS no contexto desta conversa podem virar ação ([AGENDAR]/[CANCELAR]).
    const offeredSlots = new Set<string>();
    const offeredCancelIds = new Set<string>();

    if (schedulingIntent && agentId) {
      // Fetch agent_config for scheduling settings
      const { data: agentCfg } = await supabase
        .from("agent_config").select("*")
        .eq("agente_id", agentId).maybeSingle();

      if (schedulingIntent === "consultar") {
        // Look up existing appointments for this phone
        const phone = contactPhone?.replace(/\D/g, "") || "";
        if (phone) {
          const appointments = await findAppointmentsByPhone(supabase, userId, phone, 3);
          if (appointments && appointments.length > 0) {
            schedulingContext = "\n\n## AGENDAMENTOS DO CLIENTE:\n";
            for (const apt of appointments) {
              const dt = new Date(apt.data_hora);
              schedulingContext += `- ${dt.toLocaleDateString("pt-BR", { timeZone: "America/Fortaleza" })} às ${dt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Fortaleza" })} — ${apt.tipo_atendimento || "Consulta"} (Status: ${apt.status})\n`;
            }
            schedulingContext += "\nInforme ao cliente sobre seus agendamentos acima.";
          } else {
            schedulingContext = "\n\nO cliente não possui agendamentos futuros confirmados. Informe isso e pergunte se deseja agendar.";
          }
        }
      } else if (schedulingIntent === "agendar" || schedulingIntent === "remarcar") {
        const requestedDate = extractDateFromText(finalMessageContent);
        const targetDate = requestedDate || new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString().split("T")[0];
        const slots = await getAvailableSlots(supabase, supabaseUrl, serviceRoleKey, userId, targetDate, conversationId, agentId);
        for (const sl of slots) offeredSlots.add(`${targetDate}|${String(sl).slice(0, 5)}`);

        const horarioInicio = agentCfg?.horario_inicio || "08:00";
        const horarioFim = agentCfg?.horario_fim || "18:00";
        const duracao = agentCfg?.duracao_consulta || 60;
        const endereco = agentCfg?.endereco_escritorio || "";
        const diasAtendimento = agentCfg?.dias_atendimento || ["seg", "ter", "qua", "qui", "sex"];

        schedulingContext = `\n\n## CONTEXTO DE AGENDAMENTO:
Horário de atendimento: ${horarioInicio} às ${horarioFim}
Dias de atendimento: ${diasAtendimento.join(", ")}
Duração por consulta: ${duracao} minutos
${endereco ? `Endereço: ${endereco}` : ""}

Data consultada: ${targetDate}
Horários disponíveis para ${targetDate}: ${slots.length > 0 ? slots.join(", ") : "NENHUM horário disponível nesta data"}

INSTRUÇÕES DE AGENDAMENTO:
- NUNCA confirme um horário sem antes verificar a disponibilidade real na agenda.
- Se o cliente quer agendar e há horários disponíveis, ofereça as opções de horário.
- Quando o cliente CONFIRMAR um horário específico (ex: "pode ser às 14:00"), responda com a confirmação incluindo: data, hora${endereco ? ", e o endereço: " + endereco : ""}.
- Quando confirmar, adicione no final da sua resposta EXATAMENTE esta tag (sem espaços extras): [AGENDAR:${targetDate}:HORARIO:NOME_CLIENTE]
- Substitua HORARIO pelo horário confirmado (ex: 14:00) e NOME_CLIENTE pelo nome do contato.
- Se não há horários disponíveis na data solicitada, informe que está indisponível e sugira consultar outra data.
- Se houve ERRO ao consultar a agenda, diga: "Estou verificando a disponibilidade, aguarde um momento." e NÃO confirme nenhum horário.
- ${schedulingIntent === "remarcar" ? "O cliente quer REMARCAR. Cancele o agendamento anterior e ofereça novos horários." : ""}`;
      } else if (schedulingIntent === "cancelar") {
        const phone = contactPhone?.replace(/\D/g, "") || "";
        if (phone) {
          const appointments = await findAppointmentsByPhone(supabase, userId, phone, 1);
          if (appointments && appointments.length > 0) {
            const apt = appointments[0];
            offeredCancelIds.add(String(apt.id));
            const dt = new Date(apt.data_hora);
            schedulingContext = `\n\n## CANCELAMENTO:
O cliente tem um agendamento em ${dt.toLocaleDateString("pt-BR", { timeZone: "America/Fortaleza" })} às ${dt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Fortaleza" })}.
Peça confirmação do cancelamento. Se o cliente confirmar, adicione no final: [CANCELAR:${apt.id}]`;
          } else {
            schedulingContext = "\n\nO cliente não possui agendamentos futuros para cancelar. Informe isso.";
          }
        }
      }
    }

    // Build system prompt
    const agentName = activeConfig.agent_name || "Assistente";
    const companyName = activeConfig.company_name || "";
    const companyDesc = activeConfig.company_description || "";
    const emojiInstruction = activeConfig.use_emojis ? "Use emojis de forma adequada." : "Não use emojis.";
    const styleInstruction = activeConfig.communication_style === "informal"
      ? "Use linguagem informal e amigável." : "Use linguagem formal e profissional.";

    let systemPrompt = `Você é ${agentName}, assistente virtual${companyName ? ` da ${companyName}` : ""}.
${companyDesc ? `Sobre a empresa: ${companyDesc}` : ""}
${activeConfig.behavior_prompt ? `\nInstruções específicas: ${activeConfig.behavior_prompt}` : ""}
${styleInstruction}
${emojiInstruction}
${activeConfig.sign_agent_name ? `Assine suas mensagens como "${agentName}".` : ""}
${hasRespondedBefore ? "\nIMPORTANTE: Esta conversa já está em andamento. NÃO faça saudações iniciais. Responda diretamente à mensagem." : ""}
${activeConfig.restrict_topics ? "Responda apenas sobre tópicos relacionados ao negócio." : ""}
Seja conciso e objetivo. Responda em português.`;

    if (trainingDocs && trainingDocs.length > 0) {
      systemPrompt += "\n\n## BASE DE CONHECIMENTO:\n";
      for (const doc of trainingDocs) {
        systemPrompt += `\n### ${doc.title}\n${doc.content}\n`;
      }
    }

    if (intents && intents.length > 0) {
      systemPrompt += "\n\n## INTENÇÕES CONFIGURADAS:\n";
      for (const intent of intents) {
        systemPrompt += `- ${intent.intent_name}: gatilhos=[${intent.trigger_phrases?.join(", ")}], ação=${intent.action_type}: ${intent.action_value}\n`;
      }
    }

    // Add scheduling context
    if (schedulingContext) {
      systemPrompt += schedulingContext;
    }

    // Sprint 5: notes context
    if (notesContext) {
      systemPrompt += notesContext;
    }

    // Sprint 5 GAP fix: inject ADVBox context if any
    if (advboxContext) {
      systemPrompt += advboxContext;
    }

    // Sprint 4: handoff instructions
    systemPrompt += `\n\n## INSTRUÇÕES DE HANDOFF:
Se o cliente pedir para falar com humano, mostrar reclamação séria, ou apresentar caso muito complexo/urgente que você não tem confiança para responder, adicione no FINAL da resposta a tag [HANDOFF:motivo] (motivo = human_request | complaint | legal_complex | ai_uncertain | payment | identity_unverified). Ainda dê uma resposta cordial avisando que um humano vai assumir.`;
    if (audioUnreadable) {
      systemPrompt += "\n\nO cliente enviou um áudio que não pôde ser transcrito. Peça gentilmente que escreva a mensagem por texto. Não invente o conteúdo do áudio.";
    }

    // Build messages — auto_load_chat_history controls amount
    const histSlice = (finalAiConfig.auto_load_chat_history === false ? historyReversed.slice(-4) : historyReversed.slice(-12));
    const messages: any[] = [{ role: "system", content: systemPrompt }];
    for (const msg of histSlice) {
      messages.push({ role: msg.is_from_contact ? "user" : "assistant", content: msg.content });
    }
    // O webhook já gravou a mensagem atual: se ela é a última do histórico, substitui (ex.: áudio transcrito)
    // em vez de duplicar; senão acrescenta. Mensagens seguidas do cliente ficam em sequência para o modelo.
    const lastMsg = messages[messages.length - 1];
    const lastIsCurrent = lastMsg && lastMsg.role === "user" && (isAudioMessage || String(lastMsg.content).trim() === finalMessageContent.trim());
    if (lastIsCurrent) lastMsg.content = finalMessageContent;
    else messages.push({ role: "user", content: finalMessageContent });

    // Delay before responding
    if ((activeConfig.response_delay_seconds || 0) > 0) {
      await new Promise((r) => setTimeout(r, (activeConfig.response_delay_seconds || 2) * 1000));
    }

    const aiModel = activeConfig.ai_model || "google/gemini-2.5-flash";
    const aiTemperature = activeConfig.temperature != null ? Number(activeConfig.temperature) : 0.7;
    const aiMaxTokens = activeConfig.max_tokens || 450;

    // Call Lovable AI
    const llmStart = Date.now();
    await logAgentAction(supabase, { userId, conversationId, agentId, action: "Chamada IA (Lovable AI)", status: "pending", details: `Modelo: ${aiModel}`, apiName: "lovable-ai" });
    const aiRes = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: aiModel, messages, ...paramsModelo(aiModel, { temperature: aiTemperature, maxTokens: aiMaxTokens }) }),
    });

    if (!aiRes.ok) {
      const errText = await aiRes.text();
      console.error("AI API error:", aiRes.status, errText);
      await logAgentAction(supabase, { userId, conversationId, agentId, action: "Chamada IA (Lovable AI)", status: "error", details: `Status ${aiRes.status}`, apiName: "lovable-ai", apiStatusCode: aiRes.status, apiResponse: errText });
      throw new Error(`AI API error: ${aiRes.status}`);
    }
    await logAgentAction(supabase, { userId, conversationId, agentId, action: "Chamada IA (Lovable AI)", status: "success", apiName: "lovable-ai", apiStatusCode: aiRes.status });

    const aiData = await aiRes.json();
    let responseText = aiData.choices?.[0]?.message?.content || "";
    const rawLlmResponse = responseText; // Sprint 5 GAP: keep raw for audit log

    await logAiUsage(supabase, {
      edge_function: "zapi-ai-respond", model: aiModel, provider: "lovable",
      input_tokens: aiData.usage?.prompt_tokens || 0, output_tokens: aiData.usage?.completion_tokens || 0,
      user_id: userId, agent_id: agentId, conversation_id: conversationId,
      request_ms: Date.now() - llmStart, status: "ok",
    });
    // Sprint 5: log usage
    try {
      const u = aiData.usage || {};
      await supabase.from("whatsapp_ai_usage_logs").insert({
        user_id: userId, agent_id: agentId, conversation_id: conversationId,
        model: aiModel,
        prompt_tokens: u.prompt_tokens || 0,
        completion_tokens: u.completion_tokens || 0,
        total_tokens: u.total_tokens || 0,
        metadata: { intent_matched: matchedIntent?.intent_name || null },
      });
    } catch (e) { console.error("usage log failed", e); }

    if (!responseText) {
      return new Response(JSON.stringify({ ok: true, skipped: "empty_ai_response" }), { headers: corsHeaders });
    }

    responseText = removeDuplicateParagraphs(responseText);

    // ── Handoff detection (Sprint 4): client phrase OR AI tag triggers human handoff ──
    const HANDOFF_PATTERNS: Array<[RegExp, string]> = [
      [/\b(falar|conversar|atend(er|imento)|quero)\s+(com\s+)?(humano|pessoa|atendente|advogad[oa]|dr[a]?\.?|sueli)\b/i, "human_request"],
      [/\b(n[aã]o\s+(quero|gosto)\s+(de\s+)?(rob[oô]|bot|ia|intelig[eê]ncia))\b/i, "human_request"],
      [/\b(reclama[cç][aã]o|insatisfeit[oa]|p[eé]ssimo|horr[ií]vel|absurdo|processar?\s+voc[eê]s)\b/i, "complaint"],
      [/\b(urgente|emerg[eê]ncia|preso|deten[cç][aã]o|audi[eê]ncia\s+(hoje|amanh[aã]))\b/i, "legal_complex"],
    ];
    let handoffReason: string | null = null;
    for (const [re, reason] of HANDOFF_PATTERNS) {
      if (re.test(messageContent || "")) { handoffReason = reason; break; }
    }
    const aiHandoffTag = responseText.match(/\[HANDOFF(?::([a-z_]+))?\]/i);
    if (aiHandoffTag) {
      handoffReason = handoffReason || aiHandoffTag[1] || "ai_uncertain";
      responseText = responseText.replace(aiHandoffTag[0], "").trim();
    }
    if (handoffReason) {
      // Modo assistente: não fala com o cliente; só sinaliza o handoff para a equipe.
      if ((activeConfig.mode || "automatic") === "assistant") {
        await patchConversationState(supabase, conversationId, { needs_human_attention: true, handoff_reason: handoffReason, handoff_at: new Date().toISOString() });
        await auditAi(supabase, { conversationId, contactPhone, event: "handoff", reason: handoffReason, message: responseText, attempted: rawLlmResponse, metadata: { agent_id: agentId, mode: "assistant" } });
        return jsonOut({ ok: true, handoff: true, reason: handoffReason, mode: "assistant" });
      }
      // Só reaproveita o texto do modelo quando foi ELE quem pediu o handoff (tag); gatilho por regex usa texto padrão.
      const sent = await doHandoff(handoffReason, aiHandoffTag ? responseText : null, rawLlmResponse, {
        model: aiModel, used_intents: matchedIntent ? 1 : 0, matched_intent: matchedIntent?.intent_name || null,
        client_identified: clientIdentified,
      });
      return jsonOut({ ok: true, handoff: true, reason: handoffReason, customer_notified: sent.ok });
    }

    // ── Process scheduling tags in response (somente ids/horários oferecidos nesta conversa) ──
    const agendarMatch = responseText.match(/\[AGENDAR:(\d{4}-\d{2}-\d{2}):(\d{2}:\d{2}):(.+?)\]/);
    if (agendarMatch) {
      const [fullTag, date, time, clientName] = agendarMatch;
      responseText = responseText.replace(fullTag, "").trim();
      if (!offeredSlots.has(`${date}|${time}`)) {
        await logAgentAction(supabase, { userId, conversationId, agentId, action: "Criar evento Google Calendar", status: "error", details: `Horário ${date} ${time} não foi oferecido nesta conversa — ignorado` });
      } else {
        try {
          const dateTime = `${date}T${time}:00-03:00`;
          const safeName = String(clientName || "").replace(/[\r\n]+/g, " ").trim().slice(0, 80);
          const result = await createAppointment(supabase, supabaseUrl, serviceRoleKey, userId, {
            clientName: safeName || convInfo?.contact_name || "Cliente",
            clientPhone: contactPhone || "",
            dateTime,
            notes: `Agendamento via WhatsApp`,
          }, conversationId, agentId);
          console.log("Appointment created:", date, time, result ? "ok" : "falhou");
        } catch (e) {
          console.error("Error creating appointment:", e);
        }
      }
    }

    const cancelarMatch = responseText.match(/\[CANCELAR:(.+?)\]/);
    if (cancelarMatch) {
      const [fullTag, appointmentId] = cancelarMatch;
      responseText = responseText.replace(fullTag, "").trim();
      if (!offeredCancelIds.has(String(appointmentId).trim())) {
        await logAgentAction(supabase, { userId, conversationId, agentId, action: "Cancelar agendamento", status: "error", details: "id de agendamento não oferecido nesta conversa — ignorado" });
      } else {
        try {
          await supabase.from("agendamentos").update({ status: "cancelado" }).eq("id", String(appointmentId).trim()).eq("user_id", userId).eq("status", "confirmado");
          console.log("Appointment cancelled:", appointmentId);
        } catch (e) {
          console.error("Error cancelling appointment:", e);
        }
      }
    }

    // Nunca deixar tags internas vazarem para o cliente.
    responseText = responseText.replace(/\[(?:AGENDAR|CANCELAR|HANDOFF)[^\]]*\]/gi, "").trim();
    if (!responseText) {
      return jsonOut({ ok: true, skipped: "empty_ai_response" });
    }

    // Assistant mode: save as draft
    const aiMode = activeConfig.mode || "automatic";
    if (aiMode === "assistant") {
      await supabase.from("whatsapp_messages").insert({
        conversation_id: conversationId, user_id: userId, message_type: "text",
        content: `[Sugestão IA] ${responseText}`, is_from_contact: false,
        is_ai_response: true, status: "draft", channel: "whatsapp",
      });
      await supabase.from("whatsapp_conversations").update({ last_message_at: new Date().toISOString() }).eq("id", conversationId);
      return jsonOut({ ok: true, mode: "assistant", draft: true });
    }

    // Automatic mode: send via Z-API (zapi-send-message grava a mensagem; aqui NÃO inserimos para não duplicar)
    const recordReply = (chunksSent: number, extra: Record<string, unknown> = {}) =>
      auditAi(supabase, {
        conversationId, contactPhone, event: "ai_reply", attempted: rawLlmResponse,
        metadata: { agent_id: agentId, model: aiModel, zapi_message_id: zapiMessageId || null, chunks: chunksSent, client_identified: clientIdentified, ...extra },
      });
    const failSend = async (what: string, sent: { status: number; error?: string }) => {
      await logAgentAction(supabase, { userId, conversationId, agentId, action: what, status: "error", details: sent.error, apiName: "zapi-send-message", apiStatusCode: sent.status });
      await auditAi(supabase, { conversationId, contactPhone, event: "send_failed", reason: "zapi_send_failed", attempted: responseText, metadata: { agent_id: agentId, zapi_message_id: zapiMessageId || null, error: sent.error || null, status: sent.status } });
      return jsonOut({ ok: false, error: "send_failed", detail: sent.error || null }, 502);
    };

    // ── Resposta por voz (ElevenLabs) ──
    // Regra: cliente mandou ÁUDIO + "Responder por voz" ligado + voice ID
    // configurado → responde em áudio com a voz clonada. Texto falado limitado
    // a ~900 caracteres; acima disso (ou se o TTS falhar) cai para texto.
    const wantsVoice =
      isAudioMessage === true &&
      activeConfig.voice_response_enabled === true &&
      !!activeConfig.elevenlabs_voice_id &&
      responseText.length > 0 &&
      responseText.length <= 900;

    if (wantsVoice) {
      const tts = await synthesizeSpeech(responseText, activeConfig.elevenlabs_voice_id);
      if (tts) {
        const sent = await sendViaZapi({
          phone: convInfo.contact_phone, lid: convInfo.contact_lid,
          content: responseText, messageType: "ptt", fileBase64: tts.dataUri, conversationId, userId,
        });
        await logAgentAction(supabase, { userId, conversationId, agentId, action: "Enviar áudio Z-API (voz clonada)", status: sent.ok ? "success" : "error", details: sent.error, apiName: "zapi-send-message", apiStatusCode: sent.status });
        if (!sent.ok) return await failSend("Enviar áudio Z-API (voz clonada)", sent);
        await recordReply(1, { voice: true });
        await supabase.from("whatsapp_conversations").update({ last_message_at: new Date().toISOString() }).eq("id", conversationId);
        return jsonOut({ ok: true, voice: true });
      }
      console.warn("[zapi-ai-respond] TTS retornou null — caindo para resposta em texto");
    }

    // Split long messages
    const chunks: string[] = [];
    if (activeConfig.split_long_messages && responseText.length > 900) {
      const sentences = responseText.split(/(?<=[.!?])\s+/);
      let current = "";
      for (const sentence of sentences) {
        if ((current + sentence).length > 900 && current) {
          chunks.push(current.trim());
          current = sentence;
        } else {
          current += (current ? " " : "") + sentence;
        }
      }
      if (current) chunks.push(current.trim());
    } else {
      chunks.push(responseText);
    }

    // Send each chunk
    let delivered = 0;
    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      if (i > 0) await new Promise((r) => setTimeout(r, 1000));
      const sent = await sendViaZapi({ phone: convInfo.contact_phone, lid: convInfo.contact_lid, content: chunk, conversationId, userId });
      await logAgentAction(supabase, { userId, conversationId, agentId, action: "Enviar mensagem Z-API", status: sent.ok ? "success" : "error", details: `Chunk ${i + 1}/${chunks.length}${sent.error ? " | " + sent.error : ""}`, apiName: "zapi-send-message", apiStatusCode: sent.status });
      if (!sent.ok) {
        if (delivered > 0) await recordReply(delivered, { partial: true });
        return await failSend("Enviar mensagem Z-API", sent);
      }
      delivered++;
    }
    await recordReply(delivered);

    await supabase.from("whatsapp_conversations").update({ last_message_at: new Date().toISOString() }).eq("id", conversationId);

    // Mensagem do cliente chegou durante o processamento (travada por 'locked')? Reprocessa uma vez.
    if (automatic && body._followup !== true) {
      const { data: newer } = await supabase.from("whatsapp_messages").select("id")
        .eq("conversation_id", conversationId).eq("is_from_contact", true)
        .gt("created_at", startedAt).limit(1).maybeSingle();
      if (newer) {
        const followUp = (async () => {
          await releaseConversationLock(supabase, conversationId);
          lockHeld = false;
          const { data: latest } = await supabase.from("whatsapp_messages").select("content, message_type")
            .eq("conversation_id", conversationId).eq("is_from_contact", true)
            .order("created_at", { ascending: false }).limit(1).maybeSingle();
          await fetch(`${supabaseUrl}/functions/v1/zapi-ai-respond`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${serviceRoleKey}`, "x-service-role-key": serviceRoleKey },
            body: JSON.stringify({
              conversationId, userId, contactPhone, contactLid,
              messageContent: latest?.content || "", isAudioMessage: false, sector: convSector, _followup: true,
            }),
          }).catch((e) => console.error("[zapi-ai-respond] follow-up failed", e));
        })();
        (globalThis as any).EdgeRuntime?.waitUntil?.(followUp);
      }
    }

    return jsonOut({ ok: true, chunks: delivered });
  } catch (error) {
    console.error("AI respond error:", error);
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } finally {
    if (lockHeld && lockConversationId && supabaseForFinally) {
      await releaseConversationLock(supabaseForFinally, lockConversationId);
    }
  }
});
