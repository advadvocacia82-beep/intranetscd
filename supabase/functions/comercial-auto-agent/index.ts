// Agente automático do WhatsApp Comercial
// Acionado pelo trigger trg_comercial_auto_agent em INSERT de mensagem inbound.
// 1) Se contact_name vazio e nenhuma outbound anterior: envia boas-vindas + marca awaiting_name
// 2) Se awaiting_name: extrai nome via Lovable AI, atualiza conv + upsert crm_leads
// 3) Sempre faz upsert/update do crm_leads vinculado e registra crm_lead_interacoes
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { paramsModelo } from "../_shared/modelo-params.ts";
import { synthesizeSpeech, resolveSueliVoiceId } from "../_shared/elevenlabs-tts.ts";
import {
  PROMPT_PADRAO_QUALIFICACAO,
  aplicarLinkFormulario,
  atualizarQualificacao,
  decidirEnvioFormulario,
  registrarEnvioFormulario,
  decidirFormato,
  decidirHandoff,
  deveUsarIA,
  detectarSinais,
  extrairCamposPorRegras,
  lerQualificacao,
  marcarHandoff,
  mascararCpf,
  mesclarConversationState,
  montarBlocoQualificacao,
  montarPatchLeadExistente,
  montarPromptExtracaoIA,
  montarResumoCRM,
  registrarPergunta,
  textoParaFala,
  validarExtracaoIA,
  variantesTelefone,
  ETAPA_INICIAL_LEAD,
  STATUS_INICIAL_LEAD,
  MOTIVO_HANDOFF_LABEL,
  type Qualificacao,
  type DecisaoHandoff,
  type AcaoFormulario,
} from "../_shared/comercial-qualificacao.ts";
import { resolverLinkFormulario } from "../_shared/comercial-formulario.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

// As respostas vêm do prompt configurado em /automacao/agentes, acrescido do
// protocolo dinâmico de qualificação (_shared/comercial-qualificacao.ts).
// Sem agente ativo / sem prompt: usa o modelo padrão e registra
// auto_agent:default_prompt_used no audit log.
// REGRA: esta função NÃO move leads no CRM (etapa/status são manuais).


function normalizeSettingValue(value: any) {
  if (!value) return {};
  if (typeof value === "string") {
    try {
      return JSON.parse(value);
    } catch {
      return {};
    }
  }
  return value;
}

async function zapiSendAudio(phone: string, audioDataUri: string) {
  const INSTANCE_ID = Deno.env.get("ZAPI_INSTANCE_ID_COMERCIAL");
  const TOKEN = Deno.env.get("ZAPI_TOKEN_COMERCIAL");
  const CLIENT_TOKEN = Deno.env.get("ZAPI_CLIENT_TOKEN_COMERCIAL");
  if (!INSTANCE_ID || !TOKEN || !CLIENT_TOKEN) {
    throw new Error("Z-API Comercial secrets ausentes");
  }
  const url = `https://api.z-api.io/instances/${INSTANCE_ID}/token/${TOKEN}/send-audio`;
  const started = Date.now();
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Client-Token": CLIENT_TOKEN,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ phone, audio: audioDataUri }),
  });
  const data = await res.json().catch(() => ({}));
  return {
    ok: res.ok,
    status: res.status,
    data,
    latency_ms: Date.now() - started,
  };
}

async function zapiSendText(phone: string, message: string) {
  const INSTANCE_ID = Deno.env.get("ZAPI_INSTANCE_ID_COMERCIAL");
  const TOKEN = Deno.env.get("ZAPI_TOKEN_COMERCIAL");
  const CLIENT_TOKEN = Deno.env.get("ZAPI_CLIENT_TOKEN_COMERCIAL");
  if (!INSTANCE_ID || !TOKEN || !CLIENT_TOKEN) {
    throw new Error("Z-API Comercial secrets ausentes");
  }
  const url = `https://api.z-api.io/instances/${INSTANCE_ID}/token/${TOKEN}/send-text`;
  const started = Date.now();
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Client-Token": CLIENT_TOKEN,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ phone, message }),
  });
  const data = await res.json().catch(() => ({}));
  return {
    ok: res.ok,
    status: res.status,
    data,
    latency_ms: Date.now() - started,
  };
}

async function configuracaoVoz(
  supabase: any,
  conv: any,
): Promise<{ habilitada: boolean; voiceId: string | null }> {
  try {
    const { data: vs } = await supabase
      .from("voice_reply_settings")
      .select("enabled, voice_id, whatsapp_mode")
      .eq("id", 1)
      .maybeSingle();
    if (vs?.enabled && vs.whatsapp_mode !== "texto") {
      const id = vs.voice_id || (await resolveSueliVoiceId(supabase));
      if (id) return { habilitada: true, voiceId: id };
    }
    // Legado: configuração por usuário/agente (só se explicitamente ligada).
    let q = supabase
      .from("whatsapp_ai_config")
      .select("voice_response_enabled, elevenlabs_voice_id")
      .eq("user_id", conv.user_id)
      .eq("voice_response_enabled", true);
    q = conv.agent_id ? q.or(`agent_id.eq.${conv.agent_id},agent_id.is.null`) : q.is("agent_id", null);
    const { data: waCfg } = await q.limit(1).maybeSingle();
    if (waCfg?.elevenlabs_voice_id) return { habilitada: true, voiceId: waCfg.elevenlabs_voice_id };
  } catch (e) {
    console.error("[comercial-auto-agent] configuração de voz falhou — texto", e);
  }
  return { habilitada: false, voiceId: null };
}

// Read-modify-write com leitura FRESCA do conversation_state (evita sobrescrever
// chaves gravadas por outras funções entre o início e o fim do turno).
async function patchConversationState(
  supabase: any,
  conversationId: string,
  qualificacao: Qualificacao | null,
  extras: Record<string, unknown> = {},
  columns: Record<string, unknown> = {},
) {
  const { data } = await supabase
    .from("whatsapp_conversations")
    .select("conversation_state")
    .eq("id", conversationId)
    .maybeSingle();
  const base = (data?.conversation_state as any) || {};
  const merged = qualificacao
    ? mesclarConversationState(base, qualificacao, extras)
    : { ...base, ...extras };
  const { error } = await supabase
    .from("whatsapp_conversations")
    .update({ conversation_state: merged, updated_at: new Date().toISOString(), ...columns })
    .eq("id", conversationId);
  if (error) console.error("[comercial-auto-agent] state patch failed", error);
}

async function extrairCamposPorIA(key: string, text: string, ultimo: any) {
  try {
    const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Lovable-API-Key": key },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [{ role: "user", content: montarPromptExtracaoIA(text, ultimo) }],
        response_format: { type: "json_object" },
        temperature: 0,
      }),
    });
    if (!res.ok) return {};
    const j = await res.json().catch(() => ({} as any));
    return validarExtracaoIA(j?.choices?.[0]?.message?.content, text);
  } catch (e) {
    console.error("[comercial-auto-agent] extração IA falhou", e);
    return {};
  }
}

async function safeAudit(supabase: any, payload: Record<string, any>) {
  const { error } = await supabase
    .from("whatsapp_ai_audit_log")
    .insert(payload);
  if (error) console.error("audit insert failed", error);
}

function normalizeForIntent(s: string) {
  return (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

// Apenas pedidos EXPLÍCITOS por humano pausam o agente antes da qualificação.
// Demais sinais (interesse, dúvida, tema jurídico) seguem a qualificação normal,
// e o handoff só ocorre quando o lead CONFIRMAR a reunião com Dra. Sueli.
const EARLY_HUMAN_TRIGGERS = [
  "falar com humano", "falar com atendente", "atendente humano",
  "falar com advogado", "falar com advogada", "falar com a dra", "falar com dra sueli",
  "preciso de advogado", "preciso de advogada", "atendimento humano", "pessoa de verdade",
];

function hasEarlyHumanIntent(text: string) {
  const n = normalizeForIntent(text);
  return EARLY_HUMAN_TRIGGERS.find((k) => n.includes(normalizeForIntent(k))) || null;
}

async function syncCrmPipeline(supabase: any, conversationId: string, messageId: string, source: string) {
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const res = await fetch(`${supabaseUrl}/functions/v1/crm-sync-from-whatsapp`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${serviceKey}` },
    body: JSON.stringify({ conversation_id: conversationId, message_id: messageId, source }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) console.error("[comercial-auto-agent] crm-sync failed", res.status, data);
  return data;
}

async function safeSendLog(
  supabase: any,
  payload: {
    phone: string;
    message: string;
    sent: any;
    reason: string;
    messageId?: string | null;
  },
) {
  const { error } = await supabase.from("whatsapp_message_send_log").insert({
    message_id: payload.messageId || null,
    phone_to: onlyDigits(payload.phone),
    payload: {
      source: "comercial-auto-agent",
      reason: payload.reason,
      body: { phone: onlyDigits(payload.phone), message: payload.message },
    },
    zapi_response: payload.sent?.data || {},
    status_http: payload.sent?.status || null,
    latency_ms: payload.sent?.latency_ms || null,
    error_text: payload.sent?.ok
      ? null
      : JSON.stringify(payload.sent?.data || {}).slice(0, 1000),
  });
  if (error) console.error("send log insert failed", error);
}

function onlyDigits(v: string | null | undefined) {
  return (v || "").replace(/[^0-9]/g, "");
}

function wantsScheduling(text: string | null | undefined) {
  const t = (text || "").toLowerCase();
  return /\b(agend|agenda|marcar|hor[aá]rio|consulta|reuni[aã]o|liga[cç][aã]o|atendimento presencial|videochamada)\b/i.test(
    t,
  );
}

function isAudioRefusal(text: string | null | undefined) {
  const t = normalizeForIntent(text || "");
  return (
    /nao\s+consigo\s+(ouvir|escutar|abrir|acessar).*(audio|audios|midia|midias)/i.test(t) ||
    /nao\s+(tenho|temos)\s+acesso.*(audio|audios|midia|midias)/i.test(t) ||
    /poderia\s+escrever/i.test(t) ||
    /manda(r)?\s+(por\s+)?texto/i.test(t) ||
    /escrev(a|e)\s+resumidamente/i.test(t) ||
    /nao\s+deu\s+para\s+(ouvir|escutar)/i.test(t)
  );
}

function sanitizeAssistantHistory(content: string | null | undefined) {
  const text = (content || "")
    .replace(/^🎙️\s*\[Resposta por voz\]\s*/i, "")
    .trim();
  if (!text) return "";
  if (!isAudioRefusal(text)) return text;
  return "Entendi. Para te ajudar melhor, me conte qual é o assunto principal do seu caso.";
}

function inboundTextForAi(m: any) {
  if (m?.is_from_contact && m?.message_type === "audio") {
    const transcription = (m.transcription || "").toString().trim();
    if (transcription) return transcription;
    const content = (m.content || "").toString().trim();
    if (content && !/^\[.*recebido\]$/i.test(content)) {
      return content.replace(/^🎙️\s*/, "").trim();
    }
    return "";
  }
  return (m?.content || "").toString().replace(/^🎙️\s*/, "").trim();
}

async function repairAudioRefusalReply(params: {
  key: string;
  model: string;
  agentPrompt: string;
  leadText: string;
  contactName: string | null;
}) {
  const leadText = params.leadText.trim();
  const fallback = leadText
    ? `Entendi. Sobre isso, para te orientar melhor, esse caso envolve BPC/LOAS, INSS, autismo/TEA ou outro assunto jurídico? 😊`
    : `Entendi. Para te ajudarmos direitinho, esse caso é sobre BPC/LOAS, INSS, autismo/TEA ou outro assunto jurídico? 😊`;
  try {
    const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Lovable-API-Key": params.key,
      },
      body: JSON.stringify({
        model: params.model,
        messages: [
          {
            role: "system",
            content:
              `${params.agentPrompt}\n\n` +
              `REGRA CRÍTICA: a mensagem do lead abaixo JÁ É A TRANSCRIÇÃO REAL. ` +
              `Responda ao conteúdo como WhatsApp normal. É proibido dizer que não consegue ouvir áudio, pedir para escrever ou mencionar áudio/transcrição. ` +
              `Responda curto, acolhedor e com UMA pergunta de qualificação.`,
          },
          {
            role: "user",
            content: leadText || "O lead enviou uma mensagem, mas o texto ficou muito curto. Continue qualificando com naturalidade.",
          },
        ],
        ...paramsModelo(params.model, { temperature: 0.35 }),
      }),
    });
    if (!res.ok) return fallback;
    const json = await res.json().catch(() => ({} as any));
    const repaired = (json?.choices?.[0]?.message?.content || "").toString().trim();
    if (!repaired || isAudioRefusal(repaired)) return fallback;
    return repaired;
  } catch (e) {
    console.error("[comercial-auto-agent] repairAudioRefusalReply failed", e);
    return fallback;
  }
}

// === Transcrição de áudio via Gemini multimodal (Lovable AI Gateway) ===
// Baixa a URL pública da Z-API, converte para base64 e envia ao chat completions
// do google/gemini-2.5-flash com bloco input_audio. Mantém o texto em pt-BR.
async function transcribeAudioUrl(
  mediaUrl: string,
  mime: string | null,
): Promise<string | null> {
  const key = Deno.env.get("LOVABLE_API_KEY");
  if (!key) return null;
  try {
    const audioRes = await fetch(mediaUrl);
    if (!audioRes.ok) {
      console.error("[transcribe] download failed", audioRes.status, mediaUrl);
      return null;
    }
    const buf = new Uint8Array(await audioRes.arrayBuffer());
    const contentType = (mime || audioRes.headers.get("content-type") || "audio/ogg").toLowerCase();
    const format =
      contentType.includes("mp3") || contentType.includes("mpeg") ? "mp3" :
      contentType.includes("wav") ? "wav" :
      contentType.includes("m4a") || contentType.includes("mp4") ? "m4a" :
      contentType.includes("webm") ? "webm" :
      contentType.includes("aac") ? "aac" :
      contentType.includes("flac") ? "flac" :
      "ogg";
    // base64 sem estourar stack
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
        messages: [
          {
            role: "user",
            content: [
              {
                type: "text",
                text: "Transcreva integralmente o áudio em português do Brasil. Responda APENAS com o texto transcrito, sem comentários, sem aspas, sem prefixos.",
              },
              { type: "input_audio", input_audio: { data: b64, format } },
            ],
          },
        ],
        temperature: 0,
      }),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      console.error("[transcribe] Gemini error", res.status, errText.slice(0, 200));
      return null;
    }
    const j = await res.json().catch(() => ({} as any));
    const text = (j?.choices?.[0]?.message?.content || "").toString().trim();
    console.log(`[transcribe] gemini ok ${Date.now() - t0}ms len=${text.length} fmt=${format}`);
    return text || null;
  } catch (e) {
    console.error("[transcribe] exception", e);
    return null;
  }
}

// Garante que toda mensagem com áudio ou imagem nos últimos 10 itens tenha transcription.
// Áudios: STT real. Imagens: marca processed (visão é resolvida no momento da chamada multimodal).
async function ensureMediaProcessed(
  supabase: any,
  history: any[],
): Promise<void> {
  const pending = history.filter(
    (m) =>
      m.is_from_contact &&
      m.media_url &&
      !m.transcription &&
      (m.message_type === "audio" || m.message_type === "image"),
  );
  for (const m of pending) {
    if (m.message_type === "audio") {
      const text = await transcribeAudioUrl(m.media_url, m.media_mime);
      if (text) {
        m.transcription = text;
        await supabase
          .from("whatsapp_messages")
          .update({
            transcription: text,
            media_processed_at: new Date().toISOString(),
            content: `🎙️ ${text}`,
          })
          .eq("id", m.id);
      } else {
        await supabase
          .from("whatsapp_messages")
          .update({ media_processed_at: new Date().toISOString() })
          .eq("id", m.id);
      }
    } else if (m.message_type === "image") {
      // Imagem é passada como image_url no chat completions (multimodal).
      // Apenas marca processed para não reprocessar.
      await supabase
        .from("whatsapp_messages")
        .update({ media_processed_at: new Date().toISOString() })
        .eq("id", m.id);
    }
  }
}


async function extractNameFromMessage(text: string): Promise<string | null> {
  const key = Deno.env.get("LOVABLE_API_KEY");
  if (!key) return null;
  try {
    const res = await fetch(
      "https://ai.gateway.lovable.dev/v1/chat/completions",
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "Lovable-API-Key": key },
        body: JSON.stringify({
          model: "google/gemini-3-flash-preview",
          messages: [
            {
              role: "system",
              content:
                "Extraia APENAS o primeiro nome (ou nome completo curto) que a pessoa informou. " +
                'Responda em JSON: {"name": "..."} ou {"name": null} se não houver nome claro.',
            },
            { role: "user", content: text },
          ],
          response_format: { type: "json_object" },
        }),
      },
    );
    if (!res.ok) return null;
    const j = await res.json();
    const raw = j.choices?.[0]?.message?.content || "{}";
    const parsed = JSON.parse(raw);
    const name = (parsed?.name || "").toString().trim();
    if (!name || name.length < 2 || name.length > 80) return null;
    return name;
  } catch {
    return null;
  }
}

// Cria o lead SE não existir (sempre na etapa inicial). Em lead existente NUNCA altera
// etapa/status (movimento de funil é manual). Busca por telefone usa igualdade
// normalizada (com/sem 55 e 9º dígito), nunca sufixo/ilike.
async function upsertCrmLead(
  supabase: any,
  payload: {
    phone: string;
    name: string | null;
    conversationId: string;
    userId: string;
  },
): Promise<{ id: string | null; pontuacao: number | null; observacoes: string | null }> {
  const phone = payload.phone;
  const cols = "id, nome, pontuacao, observacoes";
  const { data: existingByConversation } = await supabase
    .from("crm_leads")
    .select(cols)
    .eq("whatsapp_conversation_id", payload.conversationId)
    .maybeSingle();

  let existing = existingByConversation;
  if (!existing && phone) {
    const variantes = variantesTelefone(phone);
    if (variantes.length) {
      const { data: existingByPhone } = await supabase
        .from("crm_leads")
        .select(cols)
        .in("telefone", variantes)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      existing = existingByPhone;
    }
  }

  let leadId: string | null = existing?.id ?? null;
  let pontuacao: number | null = existing?.pontuacao ?? null;
  let observacoes: string | null = existing?.observacoes ?? null;

  if (leadId) {
    const patch: any = { updated_at: new Date().toISOString() };
    if (payload.name && (!existing?.nome || existing.nome.length < 2)) {
      patch.nome = payload.name;
    }
    patch.whatsapp_conversation_id = payload.conversationId;
    await supabase.from("crm_leads").update(patch).eq("id", leadId);
  } else {
    const { data: created } = await supabase
      .from("crm_leads")
      .insert({
        nome: payload.name || phone,
        telefone: phone,
        origem: "whatsapp_comercial",
        status: STATUS_INICIAL_LEAD,
        etapa: ETAPA_INICIAL_LEAD,
        whatsapp_conversation_id: payload.conversationId,
        created_by: payload.userId,
      })
      .select("id")
      .single();
    leadId = created?.id ?? null;
    pontuacao = 0;
  }

  if (leadId) {
    await supabase
      .from("whatsapp_conversations")
      .update({ lead_id: leadId, updated_at: new Date().toISOString() })
      .eq("id", payload.conversationId);
  }

  return { id: leadId, pontuacao, observacoes };
}

serve(async (req) => {
  if (req.method === "OPTIONS")
    return new Response(null, { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  try {
    const { conversation_id, message_id } = await req.json();
    if (!conversation_id || !message_id) {
      return new Response(JSON.stringify({ error: "missing ids" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Carrega conversa + mensagem
    const { data: conv } = await supabase
      .from("whatsapp_conversations")
      .select(
        "id, user_id, contact_phone, contact_name, sector, ai_disabled, conversation_state, lead_id, agent_id",
      )
      .eq("id", conversation_id)
      .single();
    if (!conv || conv.sector !== "comercial" || conv.ai_disabled) {
      return new Response(
        JSON.stringify({ skipped: "not-comercial-or-disabled" }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    const { data: msg } = await supabase
      .from("whatsapp_messages")
      .select("id, content, is_from_contact, created_at, message_type")
      .eq("id", message_id)
      .single();
    if (!msg || !msg.is_from_contact) {
      return new Response(JSON.stringify({ skipped: "not-inbound" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Guardião determinístico: antes de chamar IA, atualiza pipeline. Se já houver
    // interesse jurídico/agendamento, pausa aqui e NÃO manda nova resposta automática.
    const earlyTrigger = hasEarlyHumanIntent(msg.content || "");
    if (earlyTrigger) {
      const crm = await syncCrmPipeline(supabase, conversation_id, message_id, "comercial-auto-agent:early_handoff");
      await safeAudit(supabase, {
        conversation_id,
        contact_phone: conv?.contact_phone,
        event_type: "auto_agent:skipped_handoff_detected",
        ai_response_attempted: "false",
        metadata: { message_id, trigger: earlyTrigger, crm },
      });
      if (crm?.stage === "encaminhado_humano" || crm?.paused_ai === true) {
        return new Response(JSON.stringify({ ok: true, skipped: "handoff_detected", crm }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    const [
      { data: autoAgentSetting },
      { data: autoQualifySetting },
      { data: scheduleSetting },
    ] = await Promise.all([
      supabase
        .from("system_settings")
        .select("value")
        .eq("key", "comercial_auto_agent")
        .maybeSingle(),
      supabase
        .from("system_settings")
        .select("value")
        .eq("key", "comercial_auto_qualify")
        .maybeSingle(),
      supabase
        .from("system_settings")
        .select("value")
        .eq("key", "comercial_schedule_forwarding")
        .maybeSingle(),
    ]);
    const autoAgentCfg = normalizeSettingValue(autoAgentSetting?.value);
    const autoQualifyCfg = normalizeSettingValue(autoQualifySetting?.value);
    const scheduleCfg = normalizeSettingValue(scheduleSetting?.value);

    if (autoAgentCfg?.enabled === false) {
      await safeAudit(supabase, {
        conversation_id,
        contact_phone: conv.contact_phone,
        event_type: "auto_agent:disabled",
        ai_response_attempted: "false",
        metadata: {
          message_id,
          action: "disabled",
          reason: "Agente 24/7 desligado na configuração global",
        },
      });
      return new Response(JSON.stringify({ skipped: "auto_agent_disabled" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: alreadyHandled } = await supabase
      .from("whatsapp_ai_audit_log")
      .select("id")
      .eq("conversation_id", conversation_id)
      .contains("metadata", { message_id })
      .limit(1)
      .maybeSingle();
    if (alreadyHandled?.id) {
      return new Response(JSON.stringify({ skipped: "already_handled" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    await safeAudit(supabase, {
      conversation_id,
      contact_phone: conv.contact_phone,
      event_type: "auto_agent:processing",
      ai_response_attempted: "false",
      metadata: { message_id, action: "processing" },
    });

    const state = (conv.conversation_state as any) || {};
    const hasName = (conv.contact_name || "").trim().length >= 2;

    // Conta outbound anteriores
    const { count: outboundCount } = await supabase
      .from("whatsapp_messages")
      .select("id", { count: "exact", head: true })
      .eq("conversation_id", conversation_id)
      .eq("is_from_contact", false);

    let action = "none";
    let capturedName: string | null = null;

    // Captura silenciosa de nome (não interfere na resposta)
    if (!hasName) {
      try {
        const maybeName = await extractNameFromMessage(msg.content);
        if (maybeName) {
          capturedName = maybeName;
          await patchConversationState(
            supabase,
            conversation_id,
            null,
            { name_captured_at: new Date().toISOString() },
            { contact_name: maybeName },
          );
        }
      } catch (e) {
        console.error("silent name extract failed", e);
      }
    }

    // Estado do turno (usado após o envio para CRM/handoff/auditoria)
    let leadTextTurn: string = msg.content || "";
    let qualFinal: Qualificacao | null = null;
    let handoffFinal: DecisaoHandoff | null = null;
    let sinaisFinal = detectarSinais(msg.content || "");
    let formatoInfo: Record<string, unknown> | null = null;
    let finalReply = "";
    let acaoFormulario: AcaoFormulario = null;
    let linkFormularioTurn: string | null = null;

    // === EXECUÇÃO BASEADA NO AGENTE ATIVO EM /automacao/agentes (ou modelo padrão) ===
    {

    // Fonte única de verdade: o agente ATIVO em /automacao/agentes (sector=comercial, is_active=true).
    // Se houver mais de um ativo, o mais recente vence (last write wins na UI de Ativar/Desativar).
      let agent: any = null;
      {
        const { data } = await supabase
          .from("whatsapp_ai_agents_pack")
          .select("id, name, system_prompt, temperatura, modelo, updated_at, direcionamento")
          .eq("sector", "comercial")
          .eq("is_active", true)
          .order("updated_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        agent = data;
      }
      // Fallback defensivo: se nenhum agente ativo, tenta o agente vinculado à conversa/settings.
      if (!agent) {
        const fallbackId =
          conv.agent_id ||
          autoAgentCfg?.agent_id ||
          autoQualifyCfg?.agent_id ||
          null;
        if (fallbackId) {
          const { data } = await supabase
            .from("whatsapp_ai_agents_pack")
            .select("id, name, system_prompt, temperatura, modelo, direcionamento")
            .eq("id", fallbackId)
            .maybeSingle();
          agent = data;
        }
      }


      // Sem agente ativo ou sem prompt: usa o modelo padrão de qualificação (em vez de
      // deixar o lead sem resposta) e avisa o dono pelo audit log.
      const semPrompt = !agent || !agent.system_prompt || !String(agent.system_prompt).trim();
      if (semPrompt) {
        await safeAudit(supabase, {
          conversation_id,
          contact_phone: conv.contact_phone,
          event_type: "auto_agent:default_prompt_used",
          ai_response_attempted: "false",
          metadata: {
            message_id,
            reason: !agent ? "no_agent_available" : "agent_without_prompt",
            agent_id: agent?.id || null,
          },
        });
        agent = { ...(agent || {}), name: agent?.name || "Modelo padrão de qualificação", system_prompt: PROMPT_PADRAO_QUALIFICACAO };
      }
      {
        // Últimas 10 mensagens da conversa em ordem cronológica (com mídia)
        const { data: historyRaw } = await supabase
          .from("whatsapp_messages")
          .select("id, content, is_from_contact, created_at, message_type, media_url, media_mime, transcription")
          .eq("conversation_id", conversation_id)
          .order("created_at", { ascending: false })
          .limit(10);
        const history = (historyRaw || []).reverse();

        // Processa mídias pendentes (transcreve áudios; marca imagens)
        await ensureMediaProcessed(supabase, history);

        // ── Qualificação estruturada: extrai campos da mensagem atual e atualiza o estado ──
        const currentMessage0 = history.find((m: any) => m.id === message_id) || history[history.length - 1];
        leadTextTurn = inboundTextForAi(currentMessage0) || msg.content || "";
        const lovableKey = Deno.env.get("LOVABLE_API_KEY");
        const prevQ = lerQualificacao(state);
        const ultimoCampo = prevQ?.proximo_campo || null;
        let extraidos = extrairCamposPorRegras(leadTextTurn, { ultimoCampo });
        if (lovableKey && deveUsarIA(leadTextTurn, extraidos, prevQ?.campos || {})) {
          const ia = await extrairCamposPorIA(lovableKey, leadTextTurn, ultimoCampo);
          extraidos = { ...ia, ...extraidos }; // regras determinísticas vencem
        }
        let qual = atualizarQualificacao(prevQ, extraidos);
        sinaisFinal = detectarSinais(leadTextTurn);
        const handoffDec = decidirHandoff(qual, leadTextTurn);
        if (handoffDec.handoff) {
          if (handoffDec.motivo !== "ja_encaminhado") qual = marcarHandoff(qual, handoffDec.motivo!);
        } else {
          qual = registrarPergunta(qual);
        }
        handoffFinal = handoffDec;

        // Link do Formulário Geral (resolvido em runtime; null = não envia/nunca inventa).
        const linkFormulario = await resolverLinkFormulario(supabase, {
          telefone: conv.contact_phone,
          nome: qual.campos.nome || conv.contact_name || null,
        });
        const envio = decidirEnvioFormulario({
          qualificacao: qual,
          link: linkFormulario,
          leadText: leadTextTurn,
          handoff: handoffDec.handoff,
        });
        acaoFormulario = envio.acao;
        if (envio.recusou && !qual.formulario_recusado) qual = { ...qual, formulario_recusado: true };
        qualFinal = qual;

        const colunasConv: Record<string, unknown> = {};
        if (qual.campos.nome && !hasName && !capturedName) {
          capturedName = qual.campos.nome;
          colunasConv.contact_name = qual.campos.nome;
        }
        await patchConversationState(supabase, conversation_id, qual, {}, colunasConv);

        // Voz: só habilitada se a configuração permitir. Resposta com link vai SEMPRE em texto.
        const voz = msg.message_type === "audio"
          ? await configuracaoVoz(supabase, conv)
          : { habilitada: false, voiceId: null as string | null };
        const forcarTexto = !!envio.acao;
        const formatoCandidato = decidirFormato({
          tipoMensagemLead: msg.message_type,
          resposta: "x",
          voiceHabilitada: voz.habilitada,
          voiceId: voz.voiceId,
          forcarTexto,
        }).formato;

        // Dados do escritório (opcional) em system_settings.comercial_office_info.
        const { data: officeSetting } = await supabase
          .from("system_settings")
          .select("value")
          .eq("key", "comercial_office_info")
          .maybeSingle();
        const officeRaw = officeSetting?.value;
        const dadosEscritorio = typeof officeRaw === "string"
          ? officeRaw
          : officeRaw ? JSON.stringify(officeRaw) : null;

        // Detecta se há imagens no histórico — força modelo com visão
        const hasImage = history.some(
          (m: any) => m.is_from_contact && m.message_type === "image" && m.media_url,
        );

        // Prompt do agente (UI) + direcionamento
        const directiveBlock = agent.direcionamento
          ? `\n\n## DIRECIONAMENTO CONFIGURADO\n${String(agent.direcionamento)}`
          : "";
        const mediaInstructions =
          `\n\n## MÍDIAS — REGRA ABSOLUTA\n` +
          `- O lead PODE enviar áudios e imagens. O sistema JÁ transcreveu os áudios e JÁ anexou as imagens — você está vendo o conteúdo real.\n` +
          `- Trate qualquer mensagem do lead como TEXTO NORMAL, mesmo que tenha vindo de um áudio. NÃO mencione que era áudio, nem peça para o lead "escrever".\n` +
          `- Se uma mensagem de áudio transcrita for curta/teste, continue a qualificação normalmente perguntando o assunto do caso.\n` +
          `- Você NUNCA, em hipótese alguma, deve dizer frases como: "não consigo ouvir áudio", "não consigo ouvir áudios por aqui", "poderia escrever?", "manda por texto", "não tenho acesso ao áudio", "ainda não consigo ouvir". Essas frases são PROIBIDAS.\n` +
          `- Se receber uma imagem, descreva/interprete o que está vendo (documento, laudo, RG, comprovante etc.) e siga a conversa normalmente.\n`;
        const contextBlock =
          `\n\n## CONTEXTO DESTA CONVERSA\n` +
          `- Canal: WhatsApp Comercial (Meta Ads / Instagram / Facebook)\n` +
          `- Contato: ${conv.contact_name || "lead novo, sem nome capturado"}\n` +
          `- Telefone: ${conv.contact_phone}\n` +
          `- Já existem ${outboundCount || 0} mensagens enviadas pelo escritório nesta conversa.\n` +
          `- Se já houve resposta anterior, NÃO reinicie com saudação padrão; responda diretamente à última mensagem do lead.\n` +
          `- Responda em português brasileiro, curto, objetivo, acolhedor e com no máximo uma pergunta por mensagem.`;

        const blocoQualificacao = montarBlocoQualificacao({
          qualificacao: qual,
          handoff: handoffDec,
          nomeContatoWhatsApp: conv.contact_name || null,
          primeiraResposta: (outboundCount || 0) === 0,
          formatoSaida: formatoCandidato,
          dadosEscritorio,
          linkFormulario,
          acaoFormulario: envio.acao,
        });
        linkFormularioTurn = linkFormulario;
        const systemPrompt =
          aplicarLinkFormulario(String(agent.system_prompt), linkFormulario) +
          directiveBlock + mediaInstructions + contextBlock + blocoQualificacao;

        // Monta mensagens: para imagens, content vira array multimodal
        const chatMessages: any[] = [
          {
            role: "system",
            content: systemPrompt,
          },
          ...history.map((m: any) => {
            const role = m.is_from_contact ? "user" : "assistant";
            // Imagem do lead → bloco multimodal
            if (
              m.is_from_contact &&
              m.message_type === "image" &&
              m.media_url
            ) {
              const caption = (m.content && !m.content.startsWith("[")) ? m.content : "";
              return {
                role,
                content: [
                  { type: "text", text: caption || "[imagem enviada pelo lead — descreva e interprete]" },
                  { type: "image_url", image_url: { url: m.media_url } },
                ],
              };
            }
            // Áudio do lead → injeta a transcrição como mensagem de TEXTO normal,
            // SEM rótulo "(áudio transcrito)" — o modelo confunde isso com "não tenho áudio".
            if (m.is_from_contact && m.message_type === "audio") {
              const t = inboundTextForAi(m);
              return { role, content: t || "(o lead enviou uma mensagem)" };
            }
            return {
              role,
              content: m.is_from_contact ? inboundTextForAi(m) : sanitizeAssistantHistory(m.content),
            };
          }),
        ];



        const key = Deno.env.get("LOVABLE_API_KEY");
        if (!key) {
          action = "no_lovable_key";
        } else {
          // Se há imagem, força modelo com visão
          const baseModel = agent.modelo || "google/gemini-2.5-flash";
          const modelToUse = hasImage && !/gemini|gpt-5|gpt-4o/i.test(baseModel)
            ? "google/gemini-2.5-flash"
            : baseModel;
          try {
            const aiRes = await fetch(
              "https://ai.gateway.lovable.dev/v1/chat/completions",
              {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  "Lovable-API-Key": key,
                },
                body: JSON.stringify({
                  model: modelToUse,
                  messages: chatMessages,
                  ...paramsModelo(modelToUse, {
                    temperature:
                      typeof agent.temperatura === "number" ? agent.temperatura : 0.6,
                  }),
                }),
              },
            );
            if (!aiRes.ok) {
              const errText = await aiRes.text().catch(() => "");
              console.error("Lovable AI error", aiRes.status, errText);
              action = `ai_error_${aiRes.status}`;
            } else {
              const aiJson = await aiRes.json();
              let reply = (aiJson.choices?.[0]?.message?.content || "")
                .toString()
                .trim();
              const currentMessage = history.find((m: any) => m.id === message_id) || history[history.length - 1];
              const currentLeadText = inboundTextForAi(currentMessage);
              if (reply && isAudioRefusal(reply)) {
                await safeAudit(supabase, {
                  conversation_id,
                  contact_phone: conv.contact_phone,
                  event_type: "auto_agent:blocked_audio_refusal",
                  ai_response_attempted: "true",
                  metadata: {
                    message_id,
                    original_reply: reply.slice(0, 500),
                    lead_text: currentLeadText.slice(0, 500),
                  },
                });
                reply = await repairAudioRefusalReply({
                  key,
                  model: modelToUse,
                  agentPrompt: systemPrompt,
                  leadText: currentLeadText,
                  contactName: conv.contact_name || null,
                });
              }
              if (reply) {
                // Nunca repete CPF completo de volta ao lead.
                reply = mascararCpf(reply);
                // Garante o link inteiro quando o protocolo mandou enviá-lo (texto clicável).
                if (acaoFormulario && linkFormularioTurn && !reply.includes(linkFormularioTurn)) {
                  reply = `${reply}\n\n${linkFormularioTurn}`;
                }
                finalReply = reply;
                // Formato espelhado: áudio do lead → áudio (voz configurada, ≤900 chars);
                // texto → texto. Nunca áudio+texto no mesmo turno; falha → texto.
                const fmt = decidirFormato({
                  tipoMensagemLead: msg.message_type,
                  resposta: reply,
                  voiceHabilitada: voz.habilitada,
                  voiceId: voz.voiceId,
                  forcarTexto: !!acaoFormulario,
                });
                let motivoFormato: string = fmt.motivo;
                let enviado = false;
                let formatoFinal: "audio" | "texto" = "texto";
                const instanciaComercial = Deno.env.get("ZAPI_INSTANCE_ID_COMERCIAL") || null;

                if (fmt.formato === "audio") {
                  const voiceTts = await synthesizeSpeech(textoParaFala(reply), voz.voiceId);
                  if (!voiceTts) {
                    motivoFormato = "tts_falhou";
                  } else {
                    const sentAudio = await zapiSendAudio(conv.contact_phone, voiceTts.dataUri);
                    const zapiIdAudio = sentAudio.data?.messageId || sentAudio.data?.id || null;
                    if (!sentAudio.ok) {
                      await safeSendLog(supabase, {
                        phone: conv.contact_phone,
                        message: reply,
                        sent: sentAudio,
                        reason: `agent_reply_voice_failed:${agent.name || agent.id}`,
                      });
                      motivoFormato = `audio_envio_falhou_${sentAudio.status}`;
                    } else {
                      const { data: outMsgAudio } = await supabase
                        .from("whatsapp_messages")
                        .insert({
                          conversation_id,
                          user_id: conv.user_id,
                          message_type: "audio",
                          // Texto equivalente fica salvo para o atendente humano ler.
                          content: `🎙️ [Resposta por voz] ${reply}`,
                          transcription: reply,
                          media_url: voiceTts.dataUri,
                          media_mime: voiceTts.mime,
                          is_from_contact: false,
                          is_ai_response: true,
                          zapi_message_id: zapiIdAudio,
                          status: "sent",
                          channel: "whatsapp",
                          sector: "comercial",
                          zapi_instance_id: instanciaComercial,
                          sent_at: new Date().toISOString(),
                          persisted_at: new Date().toISOString(),
                        } as any)
                        .select("id")
                        .maybeSingle();
                      await safeSendLog(supabase, {
                        phone: conv.contact_phone,
                        message: reply,
                        sent: sentAudio,
                        reason: `agent_reply_voice:${agent.name || agent.id}`,
                        messageId: outMsgAudio?.id,
                      });
                      await supabase
                        .from("whatsapp_conversations")
                        .update({
                          last_message: `🎙️ ${reply.slice(0, 120)}`,
                          last_message_at: new Date().toISOString(),
                        })
                        .eq("id", conversation_id);
                      action = `agent_replied_voice:${agent.name || agent.id}`;
                      enviado = true;
                      formatoFinal = "audio";
                    }
                  }
                }

                if (!enviado) {
                  const sent = await zapiSendText(conv.contact_phone, reply);
                  const zapiId = sent.data?.messageId || sent.data?.id || null;
                  const { data: outMsg } = await supabase
                    .from("whatsapp_messages")
                    .insert({
                      conversation_id,
                      user_id: conv.user_id,
                      message_type: "text",
                      content: reply,
                      is_from_contact: false,
                      is_ai_response: true,
                      zapi_message_id: zapiId,
                      status: sent.ok ? "sent" : "failed",
                      channel: "whatsapp",
                      sector: "comercial",
                      zapi_instance_id: instanciaComercial,
                      sent_at: new Date().toISOString(),
                      persisted_at: new Date().toISOString(),
                    } as any)
                    .select("id")
                    .maybeSingle();
                  await safeSendLog(supabase, {
                    phone: conv.contact_phone,
                    message: reply,
                    sent,
                    reason: `agent_reply:${agent.name || agent.id}`,
                    messageId: outMsg?.id,
                  });
                  if (sent.ok) {
                    await supabase
                      .from("whatsapp_conversations")
                      .update({
                        last_message: reply,
                        last_message_at: new Date().toISOString(),
                      })
                      .eq("id", conversation_id);
                  }
                  action = sent.ok
                    ? `agent_replied:${agent.name || agent.id}`
                    : `zapi_send_failed:${sent.status}`;
                  if (sent.ok && acaoFormulario && qualFinal) {
                    qualFinal = registrarEnvioFormulario(qualFinal, acaoFormulario);
                    await patchConversationState(supabase, conversation_id, qualFinal);
                  }
                }
                formatoInfo = {
                  formato: formatoFinal,
                  motivo: motivoFormato,
                  lead_tipo: msg.message_type,
                  resposta_chars: reply.length,
                };
              } else {
                action = "ai_empty_reply";
              }
            }
          } catch (e) {
            console.error("AI call failed", e);
            action = "ai_exception";
          }
        }
      }
    }

    // SYNC CRM (sempre). Cria o lead se não existir (etapa inicial). Em lead existente
    // só grava pontuação/observações (sugestão da IA) — NUNCA etapa/status (movimento manual).
    const lead = await upsertCrmLead(supabase, {
      phone: conv.contact_phone,
      name: capturedName || conv.contact_name || null,
      conversationId: conversation_id,
      userId: conv.user_id,
    });
    const leadId = lead.id;

    if (leadId && qualFinal) {
      const patch = montarPatchLeadExistente({
        lead: { id: leadId, pontuacao: lead.pontuacao, observacoes: lead.observacoes },
        qualificacao: qualFinal,
        sinais: sinaisFinal,
        handoff: handoffFinal || { handoff: false, motivo: null },
        conversationId: conversation_id,
      });
      const { error: leadPatchError } = await supabase.from("crm_leads").update(patch).eq("id", leadId);
      if (leadPatchError) console.error("crm lead qualification patch failed", leadPatchError);
    }

    if (leadId) {
      const { error: interactionError } = await supabase
        .from("crm_lead_interacoes")
        .insert({
          lead_id: leadId,
          tipo: "whatsapp",
          descricao: mascararCpf(leadTextTurn || msg.content || "").slice(0, 280),
          responsavel_id: conv.user_id,
        });
      if (interactionError)
        console.error("crm interaction insert failed", interactionError);
    }

    const forwardPhone = onlyDigits(
      scheduleCfg?.phone || scheduleCfg?.employee_phone || "",
    );
    const replyOk = String(action).startsWith("agent_replied");
    // Handoff disparado pela resposta do agente (frase de encaminhamento) ou pela decisão do protocolo.
    const replyTriggeredHandoff =
      replyOk && (/encaminhei seu atendimento/i.test(finalReply) ||
        (!!handoffFinal?.handoff && handoffFinal.motivo !== "ja_encaminhado"));
    const resumoParaEquipe = qualFinal
      ? montarResumoCRM(qualFinal, {
          motivoHandoff: handoffFinal?.handoff ? handoffFinal.motivo : null,
        }).replace(/\[\/?QUALIFICACAO-IA\]/g, "").trim()
      : "";
    if (
      (wantsScheduling(leadTextTurn) || replyTriggeredHandoff) &&
      (scheduleCfg?.enabled ?? true) &&
      forwardPhone
    ) {
      const forwardMessage = [
        "📅 Lead pediu agendamento pelo WhatsApp Comercial.",
        `Cliente: ${capturedName || conv.contact_name || conv.contact_phone}`,
        `Telefone: ${conv.contact_phone}`,
        `Mensagem: ${mascararCpf(leadTextTurn || msg.content || "").slice(0, 500)}`,
        ...(resumoParaEquipe ? ["", "Resumo da qualificação:", resumoParaEquipe] : []),
      ].join("\n");
      const staffSent = await zapiSendText(forwardPhone, forwardMessage);
      await safeSendLog(supabase, {
        phone: forwardPhone,
        message: forwardMessage,
        sent: staffSent,
        reason: "schedule_forward",
      });
      await safeAudit(supabase, {
        conversation_id,
        contact_phone: conv.contact_phone,
        event_type: staffSent.ok
          ? "schedule_forward:sent"
          : `schedule_forward:failed_${staffSent.status}`,
        handoff_reason: "schedule_request",
        handoff_message: forwardMessage,
        ai_response_attempted: "false",
        metadata: {
          message_id,
          action: "schedule_forward",
          staff_phone: forwardPhone,
          zapi_status: staffSent.status,
          zapi_response: staffSent.data,
        },
      });
      // HANDOFF: após encaminhar para a secretária, PAUSA o agente.
      // Só atendente humano continua a conversa daqui em diante.
      if (staffSent.ok) {
        // Pausa só a IA (needs human); NÃO muda etapa/status do lead. Leitura fresca do estado.
        await patchConversationState(
          supabase,
          conversation_id,
          null,
          {
            handoff_at: new Date().toISOString(),
            handoff_reason: "schedule_forward",
            agent_active: false,
          },
          { ai_disabled: true },
        );
        if (resumoParaEquipe) {
          await supabase
            .from("whatsapp_chat_internal_notes")
            .insert({
              conversation_id,
              user_id: "00000000-0000-0000-0000-000000000000",
              user_name: "Automação Comercial",
              content: `Resumo da qualificação (IA) para o atendente:\n${resumoParaEquipe}`.slice(0, 3000),
            })
            .then(() => null, (e: unknown) => console.error("internal note failed", e));
        }
        await safeAudit(supabase, {
          conversation_id,
          contact_phone: conv.contact_phone,
          event_type: "auto_agent:paused_after_handoff",
          ai_response_attempted: "false",
          metadata: {
            message_id,
            reason: "Handoff concluído — atendimento humano assume",
          },
        });
      }
    } else if (wantsScheduling(leadTextTurn) && !forwardPhone) {
      await safeAudit(supabase, {
        conversation_id,
        contact_phone: conv.contact_phone,
        event_type: "schedule_forward:not_configured",
        handoff_reason: "schedule_request",
        ai_response_attempted: "false",
        metadata: {
          message_id,
          action: "schedule_forward_not_configured",
          reason: "Número do funcionário não configurado",
        },
      });
    }

    // Audit
    await safeAudit(supabase, {
      conversation_id,
      contact_phone: conv.contact_phone,
      event_type: `auto_agent:${action}`,
      ai_response_attempted: String(
        action.startsWith("agent_replied") ||
          action === "welcome_sent" ||
          action === "name_captured",
      ),
      metadata: {
        message_id,
        captured_name: capturedName,
        lead_id: leadId,
        action,
        qualificacao: qualFinal
          ? {
              completude: qualFinal.completude,
              etapa_qualificacao: qualFinal.etapa,
              proximo_campo: qualFinal.proximo_campo,
              handoff: handoffFinal?.motivo ?? null,
            }
          : null,
        formato: formatoInfo,
        formulario: acaoFormulario,
      },
    });

    return new Response(
      JSON.stringify({
        ok: true,
        action,
        lead_id: leadId,
        captured_name: capturedName,
      }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  } catch (e) {
    console.error("comercial-auto-agent error:", e);
    return new Response(JSON.stringify({ error: String(e) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
