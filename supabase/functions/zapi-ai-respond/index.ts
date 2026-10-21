import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireApprovedUser } from "../_shared/auth.ts";
import { paramsModelo } from "../_shared/modelo-params.ts";
import { synthesizeSpeech } from "../_shared/elevenlabs-tts.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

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

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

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
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const body = await req.json();
    const { conversationId, messageContent, contactPhone, contactLid, userId, isAudioMessage, audioUrl, zapiMessageId } = body;

    if (!conversationId || !userId) {
      return new Response(JSON.stringify({ error: "conversationId and userId required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // DB-based dedup: check if AI already responded for this conversation in last 15 seconds
    const now = Date.now();
    const { data: recentAiMsg } = await supabase
      .from("whatsapp_messages").select("id")
      .eq("conversation_id", conversationId).eq("is_ai_response", true)
      .gte("created_at", new Date(now - 15000).toISOString())
      .limit(1).maybeSingle();
    if (recentAiMsg) {
      console.log("Dedup: AI already responded recently for conversation", conversationId);
      return new Response(JSON.stringify({ ok: true, skipped: "dedup_recent_response" }), { headers: corsHeaders });
    }

    // Get agent_id + handoff state from conversation (Sprint 4: skip when needs_human_attention)
    const { data: convInfo } = await supabase
      .from("whatsapp_conversations").select("agent_id, ai_disabled, conversation_state")
      .eq("id", conversationId).maybeSingle();
    const agentId = convInfo?.agent_id || null;
    if ((convInfo?.conversation_state as any)?.needs_human_attention === true) {
      return new Response(JSON.stringify({ ok: true, skipped: "handoff_active" }), { headers: corsHeaders });
    }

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
    if (convInfo?.ai_disabled) {
      return new Response(JSON.stringify({ ok: true, skipped: "ai_disabled_for_conversation" }), { headers: corsHeaders });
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

    // Check working hours
    if (!isWithinWorkingHours(activeConfig)) {
      const outMsg = activeConfig.out_of_hours_message;
      if (outMsg) {
        await sendMessageAndNotify(supabase, conversationId, userId, outMsg);
      }
      return new Response(JSON.stringify({ ok: true, skipped: "out_of_hours" }), { headers: corsHeaders });
    }

    // Transcribe audio if needed
    let finalMessageContent = messageContent;
    if (isAudioMessage && audioUrl) {
      try {
        const audioRes = await fetch(audioUrl);
        const audioBuffer = await audioRes.arrayBuffer();
        const audioBase64 = btoa(String.fromCharCode(...new Uint8Array(audioBuffer)));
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
          const transcribed = transcribeData.choices?.[0]?.message?.content;
          if (transcribed) finalMessageContent = `[Áudio transcrito]: ${transcribed}`;
        }
      } catch (e) {
        console.error("Audio transcription error:", e);
      }
    }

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
        const { data: cs } = await supabase.from("whatsapp_conversations").select("conversation_state").eq("id", conversationId).single();
        await supabase.from("whatsapp_conversations").update({
          conversation_state: { ...((cs?.conversation_state as any) || {}),
            needs_human_attention: true, handoff_reason: "intent_transfer", handoff_at: new Date().toISOString() },
        }).eq("id", conversationId);
        return new Response(JSON.stringify({ ok: true, intent: matchedIntent.intent_name, handoff: true }), { headers: corsHeaders });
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

    // Sprint 5 GAP fix: ADVBox context (when include_advbox_context flag set)
    let advboxContext = "";
    if (finalAiConfig.include_advbox_context && contactPhone) {
      try {
        const digits = String(contactPhone).replace(/\D/g, "");
        const last8 = digits.slice(-8);
        if (last8) {
          const { data: client } = await supabase
            .from("advbox_clients")
            .select("advbox_id, name, document, phone, raw")
            .ilike("phone", `%${last8}%`)
            .limit(1)
            .maybeSingle();
          if (client?.advbox_id) {
            const cid = client.advbox_id;
            const [{ data: lawsuits }, { data: tasks }, { data: movements }] = await Promise.all([
              supabase.from("advbox_lawsuits").select("number, area, status, court").eq("customer_id", cid).limit(10),
              supabase.from("advbox_tasks").select("title, date_deadline, status").eq("customer_id", cid).eq("done", false).order("date_deadline", { ascending: true }).limit(10),
              supabase.from("advbox_movements").select("description, date").in("lawsuit_id",
                ((await supabase.from("advbox_lawsuits").select("advbox_id").eq("customer_id", cid)).data || []).map((l: any) => l.advbox_id)
              ).order("date", { ascending: false }).limit(5),
            ]);
            const parts: string[] = [];
            parts.push(`Cliente: ${client.name || "-"}, CPF/CNPJ: ${client.document || "-"}`);
            if (lawsuits?.length) {
              parts.push("Processos ativos:\n" + lawsuits.map((l: any) => `- ${l.number || "s/nº"} | ${l.area || "-"} | ${l.status || "-"} | vara ${l.court || "-"}`).join("\n"));
            }
            if (tasks?.length) {
              parts.push("Tarefas pendentes:\n" + tasks.map((t: any) => `- ${t.title} | vence ${t.date_deadline ? new Date(t.date_deadline).toLocaleDateString("pt-BR") : "-"}`).join("\n"));
            }
            if (movements?.length) {
              parts.push("Últimas movimentações:\n" + movements.map((m: any) => `- ${m.date ? new Date(m.date).toLocaleDateString("pt-BR") : "-"}: ${m.description || "-"}`).join("\n"));
            }
            advboxContext = "\n\n## CONTEXTO ADVBOX DO CLIENTE (uso interno do agente):\n" + parts.join("\n\n");
          }
        }
      } catch (e) {
        console.error("advbox context fetch failed (non-fatal):", e);
      }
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
      await sendMessageAndNotify(supabase, conversationId, userId, activeConfig.initial_message);
      return new Response(JSON.stringify({ ok: true, sent: "initial_message" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ── Scheduling intent detection ──
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const schedulingIntent = detectSchedulingIntent(finalMessageContent);
    let schedulingContext = "";

    if (schedulingIntent && agentId) {
      // Fetch agent_config for scheduling settings
      const { data: agentCfg } = await supabase
        .from("agent_config").select("*")
        .eq("agente_id", agentId).maybeSingle();

      if (schedulingIntent === "consultar") {
        // Look up existing appointments for this phone
        const phone = contactPhone?.replace(/\D/g, "") || "";
        if (phone) {
          const { data: appointments } = await supabase
            .from("agendamentos").select("*")
            .eq("user_id", userId).ilike("cliente_telefone", `%${phone.slice(-8)}%`)
            .eq("status", "confirmado").order("data_hora", { ascending: true }).limit(3);
          if (appointments && appointments.length > 0) {
            schedulingContext = "\n\n## AGENDAMENTOS DO CLIENTE:\n";
            for (const apt of appointments) {
              const dt = new Date(apt.data_hora);
              schedulingContext += `- ${dt.toLocaleDateString("pt-BR")} às ${dt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })} — ${apt.tipo_atendimento || "Consulta"} (Status: ${apt.status})\n`;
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
          const { data: appointments } = await supabase
            .from("agendamentos").select("*")
            .eq("user_id", userId).ilike("cliente_telefone", `%${phone.slice(-8)}%`)
            .eq("status", "confirmado").order("data_hora", { ascending: true }).limit(1);
          if (appointments && appointments.length > 0) {
            const apt = appointments[0];
            const dt = new Date(apt.data_hora);
            schedulingContext = `\n\n## CANCELAMENTO:
O cliente tem um agendamento em ${dt.toLocaleDateString("pt-BR")} às ${dt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}.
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
Se o cliente pedir para falar com humano, mostrar reclamação séria, ou apresentar caso muito complexo/urgente que você não tem confiança para responder, adicione no FINAL da resposta a tag [HANDOFF:motivo] (motivo = human_request | complaint | legal_complex | ai_uncertain | payment). Ainda dê uma resposta cordial avisando que um humano vai assumir.`;

    // Build messages — auto_load_chat_history controls amount
    const histSlice = (finalAiConfig.auto_load_chat_history === false ? historyReversed.slice(-4) : historyReversed.slice(-12));
    const messages: any[] = [{ role: "system", content: systemPrompt }];
    for (const msg of histSlice) {
      messages.push({ role: msg.is_from_contact ? "user" : "assistant", content: msg.content });
    }
    messages.push({ role: "user", content: finalMessageContent });

    // Delay before responding
    if ((activeConfig.response_delay_seconds || 0) > 0) {
      await new Promise((r) => setTimeout(r, (activeConfig.response_delay_seconds || 2) * 1000));
    }

    const aiModel = activeConfig.ai_model || "google/gemini-2.5-flash";
    const aiTemperature = activeConfig.temperature != null ? Number(activeConfig.temperature) : 0.7;
    const aiMaxTokens = activeConfig.max_tokens || 450;

    // Call Lovable AI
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
      const { data: convCur } = await supabase
        .from("whatsapp_conversations")
        .select("conversation_state")
        .eq("id", conversationId)
        .single();
      const newState = {
        ...((convCur?.conversation_state as any) || {}),
        needs_human_attention: true,
        handoff_reason: handoffReason,
        handoff_at: new Date().toISOString(),
      };
      await supabase
        .from("whatsapp_conversations")
        .update({ conversation_state: newState, last_message_at: new Date().toISOString() })
        .eq("id", conversationId);
      await logAgentAction(supabase, {
        userId, conversationId, agentId,
        action: "Handoff para humano",
        status: "success",
        details: `Motivo: ${handoffReason}`,
      });
      // Sprint 5 GAP fix: persist handoff in whatsapp_ai_audit_log (service role)
      try {
        await supabase.from("whatsapp_ai_audit_log").insert({
          conversation_id: conversationId,
          contact_phone: contactPhone || null,
          event_type: "handoff",
          handoff_reason: handoffReason,
          handoff_message: responseText,
          ai_response_attempted: rawLlmResponse,
          metadata: {
            agent_id: agentId,
            model: aiModel,
            used_intents: matchedIntent ? 1 : 0,
            matched_intent: matchedIntent?.intent_name || null,
          },
        });
      } catch (e) { console.error("audit log insert failed", e); }
      // Skip AI auto-reply when handoff triggered (let human take over)
      return new Response(JSON.stringify({ ok: true, handoff: true, reason: handoffReason }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }


    // ── Process scheduling tags in response ──
    const agendarMatch = responseText.match(/\[AGENDAR:(\d{4}-\d{2}-\d{2}):(\d{2}:\d{2}):(.+?)\]/);
    if (agendarMatch) {
      const [fullTag, date, time, clientName] = agendarMatch;
      responseText = responseText.replace(fullTag, "").trim();

      try {
        const dateTime = `${date}T${time}:00-03:00`;
        const result = await createAppointment(supabase, supabaseUrl, serviceRoleKey, userId, {
          clientName: clientName || convInfo?.contact_name || "Cliente",
          clientPhone: contactPhone || "",
          dateTime,
          notes: `Agendamento via WhatsApp`,
        }, conversationId, agentId);
        console.log("Appointment created:", date, time, clientName, result);
      } catch (e) {
        console.error("Error creating appointment:", e);
      }
    }

    const cancelarMatch = responseText.match(/\[CANCELAR:(.+?)\]/);
    if (cancelarMatch) {
      const [fullTag, appointmentId] = cancelarMatch;
      responseText = responseText.replace(fullTag, "").trim();
      try {
        await supabase.from("agendamentos").update({ status: "cancelado" }).eq("id", appointmentId);
        console.log("Appointment cancelled:", appointmentId);
      } catch (e) {
        console.error("Error cancelling appointment:", e);
      }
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
      return new Response(JSON.stringify({ ok: true, mode: "assistant", draft: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Automatic mode: send via Z-API
    const { data: convDetails } = await supabase
      .from("whatsapp_conversations").select("contact_phone, contact_lid")
      .eq("id", conversationId).single();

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
        await supabase.from("whatsapp_messages").insert({
          conversation_id: conversationId, user_id: userId, message_type: "audio",
          content: `🎙️ [Resposta por voz] ${responseText}`, is_from_contact: false,
          is_ai_response: true, status: "sent", channel: "whatsapp",
        });
        const zapiRes = await fetch(`${supabaseUrl}/functions/v1/zapi-send-message`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "Authorization": `Bearer ${serviceRoleKey}` },
          body: JSON.stringify({
            phone: convDetails?.contact_phone, lid: convDetails?.contact_lid,
            content: responseText, messageType: "ptt", fileBase64: tts.dataUri,
            conversationId, userId, isAiResponse: true,
          }),
        });
        await logAgentAction(supabase, { userId, conversationId, agentId, action: "Enviar áudio Z-API (voz clonada)", status: zapiRes.ok ? "success" : "error", apiName: "zapi-send-message", apiStatusCode: zapiRes.status });
        await supabase.from("whatsapp_conversations").update({ last_message_at: new Date().toISOString() }).eq("id", conversationId);
        return new Response(JSON.stringify({ ok: true, voice: true }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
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
    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      if (i > 0) await new Promise((r) => setTimeout(r, 1000));

      await supabase.from("whatsapp_messages").insert({
        conversation_id: conversationId, user_id: userId, message_type: "text",
        content: chunk, is_from_contact: false, is_ai_response: true,
        status: "sent", channel: "whatsapp",
      });

      const zapiRes = await fetch(`${supabaseUrl}/functions/v1/zapi-send-message`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${serviceRoleKey}` },
        body: JSON.stringify({
          phone: convDetails?.contact_phone, lid: convDetails?.contact_lid,
          content: chunk, messageType: "text", conversationId, userId,
        }),
      });
      await logAgentAction(supabase, { userId, conversationId, agentId, action: "Enviar mensagem Z-API", status: zapiRes.ok ? "success" : "error", details: `Chunk ${i+1}/${chunks.length}`, apiName: "zapi-send-message", apiStatusCode: zapiRes.status });
    }

    await supabase.from("whatsapp_conversations").update({ last_message_at: new Date().toISOString() }).eq("id", conversationId);

    return new Response(JSON.stringify({ ok: true, chunks: chunks.length }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("AI respond error:", error);
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

// Helper to send a message and forward via Z-API
async function sendMessageAndNotify(supabase: any, conversationId: string, userId: string, content: string) {
  await supabase.from("whatsapp_messages").insert({
    conversation_id: conversationId, user_id: userId, message_type: "text",
    content, is_from_contact: false, is_ai_response: true, status: "sent", channel: "whatsapp",
  });
  const { data: convDetails } = await supabase
    .from("whatsapp_conversations").select("contact_phone, contact_lid")
    .eq("id", conversationId).single();
  await fetch(`${Deno.env.get("SUPABASE_URL")!}/functions/v1/zapi-send-message`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": `Bearer ${Deno.env.get("SUPABASE_ANON_KEY")}` },
    body: JSON.stringify({
      phone: convDetails?.contact_phone, lid: convDetails?.contact_lid,
      content, messageType: "text", conversationId, userId,
    }),
  });
}
