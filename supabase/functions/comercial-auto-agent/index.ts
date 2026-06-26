// Agente automático do WhatsApp Comercial
// Acionado pelo trigger trg_comercial_auto_agent em INSERT de mensagem inbound.
// 1) Se contact_name vazio e nenhuma outbound anterior: envia boas-vindas + marca awaiting_name
// 2) Se awaiting_name: extrai nome via Lovable AI, atualiza conv + upsert crm_leads
// 3) Sempre faz upsert/update do crm_leads vinculado e registra crm_lead_interacoes
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const WELCOME =
  "Olá! Tudo bem? Seja bem-vindo ao atendimento do escritório. Me conta como posso te ajudar hoje?";

// AGENTE PRINCIPAL DE TRIAGEM JURÍDICA — 24/7
// Lead SEMPRE FRIO. Triagem curta. Encaminha humano APENAS em interesse jurídico real.
const COLD_LEAD_GUARDRAIL = [
  "REGRAS ABSOLUTAS (NÃO QUEBRE EM HIPÓTESE ALGUMA):",
  "1. Você é o AGENTE PRINCIPAL de TRIAGEM JURÍDICA do escritório, atendendo pelo WhatsApp. Atue como atendente humano(a). NUNCA diga que é IA, bot, agente, assistente, secretária ou robô. PT-BR, gentil, frases curtas (1-2 linhas), sem listas, sem jargão.",
  "2. TODO LEAD É FRIO. PROIBIDO 'olá novamente', 'seja bem-vindo de volta', 'como falamos antes', 'conforme conversamos'. PROIBIDO usar o nome do contato na PRIMEIRA mensagem.",
  "3. NUNCA invente caso, processo, valor ou contexto que o cliente não tenha dito AGORA.",
  "4. FLUXO OBRIGATÓRIO (uma pergunta por vez, conversa curta):",
  "   a) Avalie a mensagem do cliente.",
  "   b) Se NÃO JURÍDICO (brincadeira, assunto pessoal, mensagem aleatória): responda EXATAMENTE 'No momento, atendemos apenas demandas jurídicas. Se precisar de ajuda no futuro, estou à disposição.' e ENCERRE. Não peça nome. Não continue.",
  "   c) Se JURÍDICO (divórcio, INSS, BPC, pensão, trabalhista, bancário, contratos, qualquer dúvida legal): responda 'Entendi, posso te ajudar com isso. Para te direcionar corretamente, qual é seu nome completo?'",
  "   d) Quando o cliente informar o NOME: responda 'Perfeito, obrigado! Já encaminhei seu atendimento para nossa equipe jurídica. Em breve alguém vai entrar em contato com você por aqui.' e ENCERRE. A partir daí PARE de responder — o humano assume.",
  "5. NÃO faça consultoria jurídica, NÃO dê parecer, NÃO prometa resultado, NÃO confirme datas/horários. Apenas TRIAGEM.",
  "6. Seja objetivo. Conversa curta. Prioridade é encaminhar para humano sempre que houver dúvida jurídica real.",
  "7. Se a pessoa mandar algo curto ('oi', 'ok'): faça UMA pergunta gentil para entender o motivo do contato.",
  "8. Após encaminhamento, encerre com '🙏' e NÃO responda mais nada automaticamente.",
].join("\n");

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

async function safeAudit(supabase: any, payload: Record<string, any>) {
  const { error } = await supabase
    .from("whatsapp_ai_audit_log")
    .insert(payload);
  if (error) console.error("audit insert failed", error);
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

async function upsertCrmLead(
  supabase: any,
  payload: {
    phone: string;
    name: string | null;
    conversationId: string;
    userId: string;
  },
) {
  const phone = payload.phone;
  // Procura por telefone
  const { data: existing } = await supabase
    .from("crm_leads")
    .select("id, nome")
    .eq("telefone", phone)
    .maybeSingle();

  let leadId: string | null = existing?.id ?? null;

  if (leadId) {
    const patch: any = { updated_at: new Date().toISOString() };
    if (payload.name && (!existing?.nome || existing.nome.length < 2)) {
      patch.nome = payload.name;
    }
    await supabase.from("crm_leads").update(patch).eq("id", leadId);
  } else {
    const { data: created } = await supabase
      .from("crm_leads")
      .insert({
        nome: payload.name || phone,
        telefone: phone,
        origem: "whatsapp_comercial",
        status: "novo",
        created_by: payload.userId,
      })
      .select("id")
      .single();
    leadId = created?.id ?? null;
  }

  if (leadId) {
    await supabase
      .from("whatsapp_conversations")
      .update({ lead_id: leadId, updated_at: new Date().toISOString() })
      .eq("id", payload.conversationId);
  }

  return leadId;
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
      .select("id, content, is_from_contact, created_at")
      .eq("id", message_id)
      .single();
    if (!msg || !msg.is_from_contact) {
      return new Response(JSON.stringify({ skipped: "not-inbound" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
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

    // FLUXO 1 — primeira mensagem (sem nenhum outbound anterior): manda boas-vindas
    if ((outboundCount ?? 0) === 0) {
      const sent = await zapiSendText(conv.contact_phone, WELCOME);
      const zapiId = sent.data?.messageId || sent.data?.id || null;
      const { data: outMsg } = await supabase
        .from("whatsapp_messages")
        .insert({
          conversation_id,
          user_id: conv.user_id,
          message_type: "text",
          content: WELCOME,
          is_from_contact: false,
          is_ai_response: true,
          zapi_message_id: zapiId,
          status: sent.ok ? "sent" : "failed",
          channel: "whatsapp",
        })
        .select("id")
        .maybeSingle();
      await safeSendLog(supabase, {
        phone: conv.contact_phone,
        message: WELCOME,
        sent,
        reason: "welcome",
        messageId: outMsg?.id,
      });
      await supabase
        .from("whatsapp_conversations")
        .update({
          last_message: WELCOME,
          last_message_at: new Date().toISOString(),
          conversation_state: {
            ...state,
            welcome_sent_at: new Date().toISOString(),
            agent_active: true,
            funnel_stage: "qualificacao",
          },
        })
        .eq("id", conversation_id);
      action = "welcome_sent";
    }
    // FLUXO 2 — qualificação progressiva via agente humanizado (Gemini)
    else {
      // Captura de nome silenciosa em paralelo (não bloqueia resposta)
      if (!hasName) {
        try {
          const maybeName = await extractNameFromMessage(msg.content);
          if (maybeName) {
            capturedName = maybeName;
            await supabase
              .from("whatsapp_conversations")
              .update({
                contact_name: maybeName,
                conversation_state: {
                  ...state,
                  name_captured_at: new Date().toISOString(),
                },
                updated_at: new Date().toISOString(),
              })
              .eq("id", conversation_id);
          }
        } catch (e) {
          console.error("silent name extract failed", e);
        }
      }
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


      if (!agent) {
        action = "no_agent_available";
      } else if (!agent.system_prompt || !String(agent.system_prompt).trim()) {
        // Sem prompt configurado em /automacao/agentes — não improvisa.
        action = "agent_without_prompt";
      } else {
        // Últimas 10 mensagens da conversa em ordem cronológica
        const { data: historyRaw } = await supabase
          .from("whatsapp_messages")
          .select("content, is_from_contact, created_at")
          .eq("conversation_id", conversation_id)
          .order("created_at", { ascending: false })
          .limit(10);
        const history = (historyRaw || []).reverse();

        // FONTE ÚNICA DE VERDADE: prompt + direcionamento configurados em /automacao/agentes
        const directiveBlock = agent.direcionamento
          ? `\n\n## DIRECIONAMENTO CONFIGURADO\n${String(agent.direcionamento)}`
          : "";
        const contextBlock =
          `\n\n## CONTEXTO DESTA CONVERSA\n` +
          `- Canal: WhatsApp Comercial (Meta Ads / Instagram / Facebook)\n` +
          `- Contato: ${conv.contact_name || "lead novo, sem nome capturado"}\n` +
          `- Telefone: ${conv.contact_phone}\n` +
          `- Responda em português brasileiro, curto e objetivo.`;

        const chatMessages = [
          {
            role: "system",
            content:
              String(agent.system_prompt) +
              directiveBlock +
              contextBlock +
              "\n\n---\n## GUARDRAIL OBRIGATÓRIO (não sobrescreve o prompt acima)\n" +
              COLD_LEAD_GUARDRAIL,
          },
          ...history.map((m: any) => ({
            role: m.is_from_contact ? "user" : "assistant",
            content: m.content || "",
          })),
        ];


        const key = Deno.env.get("LOVABLE_API_KEY");
        if (!key) {
          action = "no_lovable_key";
        } else {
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
                  model: agent.modelo || "google/gemini-3-flash-preview",
                  messages: chatMessages,
                  temperature:
                    typeof agent.temperatura === "number"
                      ? agent.temperatura
                      : 0.6,
                }),
              },
            );
            if (!aiRes.ok) {
              const errText = await aiRes.text().catch(() => "");
              console.error("Lovable AI error", aiRes.status, errText);
              action = `ai_error_${aiRes.status}`;
            } else {
              const aiJson = await aiRes.json();
              const reply = (aiJson.choices?.[0]?.message?.content || "")
                .toString()
                .trim();
              if (reply) {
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
                  })
                  .select("id")
                  .maybeSingle();
                await safeSendLog(supabase, {
                  phone: conv.contact_phone,
                  message: reply,
                  sent,
                  reason: `agent_reply:${agent.name || agent.id}`,
                  messageId: outMsg?.id,
                });
                await supabase
                  .from("whatsapp_conversations")
                  .update({
                    last_message: reply,
                    last_message_at: new Date().toISOString(),
                  })
                  .eq("id", conversation_id);
                action = sent.ok
                  ? `agent_replied:${agent.name || agentId}`
                  : `zapi_send_failed:${sent.status}`;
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

    // SYNC CRM (sempre)
    const leadId = await upsertCrmLead(supabase, {
      phone: conv.contact_phone,
      name: capturedName || conv.contact_name || null,
      conversationId: conversation_id,
      userId: conv.user_id,
    });

    if (leadId) {
      const { error: interactionError } = await supabase
        .from("crm_lead_interacoes")
        .insert({
          lead_id: leadId,
          tipo: "whatsapp",
          descricao: (msg.content || "").slice(0, 280),
          responsavel_id: conv.user_id,
        });
      if (interactionError)
        console.error("crm interaction insert failed", interactionError);
    }

    const forwardPhone = onlyDigits(
      scheduleCfg?.phone || scheduleCfg?.employee_phone || "",
    );
    // Detecta handoff disparado pela própria resposta do agente (frase de encaminhamento)
    const replyTriggeredHandoff = /encaminhei seu atendimento/i.test(
      String(action).startsWith("agent_replied") ? (await supabase
        .from("whatsapp_messages")
        .select("content")
        .eq("conversation_id", conversation_id)
        .eq("is_from_contact", false)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle()).data?.content || "" : "",
    );
    if (
      (wantsScheduling(msg.content) || replyTriggeredHandoff) &&
      (scheduleCfg?.enabled ?? true) &&
      forwardPhone
    ) {
      const forwardMessage = [
        "📅 Lead pediu agendamento pelo WhatsApp Comercial.",
        `Cliente: ${capturedName || conv.contact_name || conv.contact_phone}`,
        `Telefone: ${conv.contact_phone}`,
        `Mensagem: ${(msg.content || "").slice(0, 500)}`,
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
        await supabase
          .from("whatsapp_conversations")
          .update({
            ai_disabled: true,
            conversation_state: {
              ...(state || {}),
              handoff_at: new Date().toISOString(),
              handoff_reason: "schedule_forward",
              agent_active: false,
            },
            updated_at: new Date().toISOString(),
          })
          .eq("id", conversation_id);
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
    } else if (wantsScheduling(msg.content) && !forwardPhone) {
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
