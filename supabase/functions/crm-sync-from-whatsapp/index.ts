// crm-sync-from-whatsapp
// Fonte determinística do CRM Comercial: cria/atualiza lead, lê o histórico real
// do WhatsApp e move o pipeline mesmo se o agente/auto-qualificação estiverem desligados.
// Body: { conversation_id: string, message_id?: string }
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

type Stage =
  | "novo_lead" | "primeiro_contato" | "em_qualificacao" | "qualificado"
  | "encaminhado_humano" | "em_atendimento" | "agendamento_marcado"
  | "proposta_enviada" | "cliente_fechado" | "perdido";

/** Ordem padrão (fallback). A ordem real vem de crm_pipeline_stages.position. */
const STAGE_ORDER: Stage[] = [
  "novo_lead", "primeiro_contato", "em_qualificacao", "qualificado",
  "encaminhado_humano", "em_atendimento", "agendamento_marcado",
  "proposta_enviada", "cliente_fechado", "perdido",
];

/** Ordem dinâmica carregada do banco (slug → posição). */
let STAGE_POSITIONS: Record<string, number> = {};

async function loadStageOrder(supabase: any) {
  const { data } = await supabase
    .from("crm_pipeline_stages")
    .select("slug,position")
    .eq("is_active", true)
    .order("position", { ascending: true });
  if (data?.length) {
    STAGE_POSITIONS = Object.fromEntries(data.map((s: any, i: number) => [s.slug, s.position ?? i]));
  }
}

/** Índice de ordenação da etapa, respeitando a ordem configurada pelo usuário. */
function ordIdx(stage: string) {
  if (stage in STAGE_POSITIONS) return STAGE_POSITIONS[stage];
  const i = STAGE_ORDER.indexOf(stage as Stage);
  return i >= 0 ? i : 0;
}

// === Gatilhos refinados (humanizados, contexto autismo/previdenciário/bancário) ===

// 1) Pedido EXPLÍCITO de humano → encaminhar imediatamente
const EXPLICIT_HUMAN_TRIGGERS = [
  "falar com humano", "falar com atendente", "quero um atendente", "atendente humano",
  "falar com advogado", "falar com advogada", "falar com a dra", "falar com dra sueli",
  "falar com doutora", "falar com o doutor", "preciso de advogado", "preciso de advogada",
  "quero falar com alguem", "quero falar com alguém", "atendimento humano", "pessoa de verdade",
];

// 2) Vulnerabilidade emocional intensa → encaminhar para humano
const EMOTIONAL_TRIGGERS = [
  "to desesperado", "tô desesperado", "estou desesperado", "estou desesperada",
  "to desesperada", "tô desesperada", "to chorando", "tô chorando", "nao aguento mais",
  "não aguento mais", "to sem saber o que fazer", "tô sem saber o que fazer",
  "nao sei mais o que fazer", "não sei mais o que fazer", "me ajude pelo amor de deus",
  "pelo amor de deus", "socorro", "urgentissimo", "urgentíssimo", "muito urgente",
  "tô angustiada", "to angustiada", "estou angustiada", "estou angustiado",
];

// 3) Proposta / contratação explícita → proposta_enviada (ou humano se complexo)
const PROPOSAL_TRIGGERS = [
  "quanto custa", "qual o valor", "qual valor", "qual é o valor", "quais os valores",
  "quero contratar", "contratar voces", "contratar vocês", "fechar contrato",
  "assinar contrato", "como contrato", "como faço pra contratar", "como faço para contratar",
  "manda a proposta", "envia a proposta", "manda o contrato", "envia o contrato",
  "quero fechar", "vamos fechar", "pode mandar o contrato", "pode enviar a proposta",
];

// 4) Confirmação de agendamento → agendamento_marcado (avança após handoff)
const SCHEDULING_AFFIRMATIONS = [
  "sim", "sim pode", "claro", "ok", "okay", "blz", "beleza", "pode ser", "pode marcar",
  "pode agendar", "confirmo", "confirmado", "combinado", "fechado", "perfeito", "qualquer hora",
  "qualquer horario", "qualquer horário", "qualquer dia", "tudo bem", "ta bom", "tá bom",
  "confirmo presença", "confirmo presenca", "estarei la", "estarei lá", "pode confirmar",
];

const SCHEDULING_CONTEXT = [
  "horario", "horário", "sexta", "segunda", "terca", "terça", "quarta", "quinta", "sabado", "sábado",
  "agendar", "marcar", "consulta", "reuniao", "reunião", "dra sueli", "doutora", "advogada",
  "entrar em contato", "conversar com", "melhor horario", "melhor horário",
];

const SCHEDULING_REQUEST = [
  "quero agendar", "gostaria de agendar", "marcar consulta", "marcar atendimento", "marcar reuniao",
  "marcar reunião", "marcar horario", "marcar horário", "agendar consulta", "agendar reuniao",
  "agendar reunião", "agendar horario", "agendar horário", "tem horario", "tem horário",
  "quero conversar com", "preciso conversar com", "consulta com", "atendimento com",
];

// 5) Sinais de QUALIFICAÇÃO (avançam de primeiro_contato → em_qualificacao)
//    Menções de tema/serviço específico, dúvidas técnicas leigas, informações pessoais
const QUALIFICATION_TRIGGERS = [
  // Autismo / TEA / PCD
  "autismo", "autista", "tea", "ciptea", "espectro autista", "neurodivergente",
  "meu filho e autista", "meu filho é autista", "minha filha e autista", "minha filha é autista",
  "filho autista", "filha autista", "pcd", "pessoa com deficiencia", "pessoa com deficiência",
  "deficiente", "laudo medico", "laudo médico", "cid f84", "cid-f84",
  // INSS / Benefícios
  "bpc", "loas", "bpc loas", "beneficio assistencial", "benefício assistencial",
  "aposentadoria", "me aposentar", "aposentar meu pai", "aposentar minha mae", "aposentar minha mãe",
  "auxilio doenca", "auxílio doença", "auxilio-doenca", "auxílio-doença",
  "auxilio acidente", "auxílio acidente", "salario maternidade", "salário maternidade",
  "pensao por morte", "pensão por morte", "inss", "inss negou", "indeferido", "indeferiu",
  "pericia", "perícia", "laudo", "revisao", "revisão", "revisao da vida toda",
  "beneficio", "benefício", "beneficio para", "benefício para", "beneficio pro", "benefício pro",
  "quero fazer um beneficio", "quero fazer um benefício", "fazer um beneficio", "fazer um benefício",
  "quero dar entrada", "dar entrada", "aposentadoria do meu filho", "aposentadoria do filho",
  // Bancário / Consumidor
  "emprestimo consignado", "empréstimo consignado", "desconto indevido", "cobranca indevida",
  "cobrança indevida", "golpe do pix", "cai em golpe", "juros abusivos",
  "negativacao indevida", "negativação indevida", "banco descontou", "consignado indevido",
  // Trabalhista
  "fui demitido", "fui demitida", "mandado embora", "mandada embora", "rescisao", "rescisão",
  "fgts", "horas extras", "assedio", "assédio", "acidente de trabalho", "trabalho sem carteira",
  // Família
  "divorcio", "divórcio", "pensao alimenticia", "pensão alimentícia", "guarda", "inventario", "inventário",
  // Perguntas leigas de qualificação
  "como faço para", "como faço pra", "como faco para", "como faco pra", "como funciona",
  "o que preciso", "o que precisa", "quais documentos", "que documentos", "preciso enviar",
  "qual o prazo", "quanto tempo", "quais os prazos", "tem prazo", "qual prazo",
  "tenho direito", "ela tem direito", "ele tem direito", "meu filho tem direito",
  "minha mae tem direito", "minha mãe tem direito", "meu pai tem direito",
  "preciso de ajuda", "pode me ajudar", "podem me ajudar", "me ajude com meu filho",
  "me ajuda com meu filho", "me ajuda com minha filha", "preciso resolver",
  "orientacao juridica", "orientação jurídica", "ajuda juridica", "ajuda jurídica",
  "tenho interesse", "estou interessado", "estou interessada", "quero saber mais",
];

// 6) Sinais de QUALIFICADO (avançam de em_qualificacao → qualificado)
//    Indicadores de engajamento concreto / passos processuais / urgência real
const QUALIFIED_TRIGGERS = [
  "ja tenho o laudo", "já tenho o laudo", "tenho o laudo", "tenho ciptea", "tenho a ciptea",
  "ja entrei com", "já entrei com", "ja protocolei", "já protocolei", "ja fui no inss",
  "já fui no inss", "fui negado", "fui indeferido", "ja tentei", "já tentei",
  "tenho todos os documentos", "tenho os documentos", "ja separei os documentos",
  "já separei os documentos", "posso enviar os documentos", "posso mandar os documentos",
  "vou enviar agora", "vou mandar agora", "segue em anexo", "segue anexo",
  "como entro com a acao", "como entro com a ação", "quero entrar com a acao",
  "quero entrar com a ação", "entrar com processo", "quais os passos", "quais os proximos passos",
  "quais os próximos passos", "qual o proximo passo", "qual o próximo passo",
  "qual a condicao", "qual a condição", "quais condicoes", "quais condições",
];

function norm(s: string) {
  return (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function findTrigger(text: string, triggers: string[]) {
  const n = norm(text);
  return triggers.find((k) => n.includes(norm(k))) || null;
}

function hasSchedulingConfirmation(lastInbound: string, recentOutbound: string) {
  const inbound = norm(lastInbound).trim();
  const outbound = norm(recentOutbound);
  if (!inbound || !outbound) return false;
  const proposed = SCHEDULING_CONTEXT.some((k) => outbound.includes(norm(k)));
  const confirmed = SCHEDULING_AFFIRMATIONS.some((k) => {
    const nk = norm(k);
    return inbound === nk || inbound.includes(nk);
  });
  return proposed && confirmed;
}

function isSystemHandoffNotification(content: string | null | undefined) {
  const text = norm(content || "");
  return text.includes("novo lead para atendimento humano") || text.includes("abrir crm:");
}

function extractName(text: string): string | null {
  if (!text) return null;
  const patterns = [
    /meu\s+nome\s+(?:é|eh|e)\s+([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ\s'.-]{1,40})/i,
    /sou\s+(?:o|a)\s+([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ\s'.-]{1,40})/i,
    /me\s+chamo\s+([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ\s'.-]{1,40})/i,
    /aqui\s+(?:é|eh|e)\s+(?:o|a)?\s*([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ\s'.-]{1,40})/i,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m?.[1]) {
      const name = m[1].trim().replace(/[,.;].*$/, "").trim();
      if (name.length >= 2 && name.length <= 60) return name;
    }
  }
  return null;
}

async function notifyHuman(leadId: string, reason: string, stage: Stage) {
  const url = Deno.env.get("SUPABASE_URL")!;
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  return fetch(`${url}/functions/v1/comercial-notify-human`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({ action: "notify", lead_id: leadId, reason, stage }),
  }).catch((e) => console.error("[crm-sync] notify-human failed", e));
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  let body: any = {};
  try { body = await req.json(); } catch { /* noop */ }
  const conversationId: string | undefined = body?.conversation_id;
  if (!conversationId) {
    return new Response(JSON.stringify({ error: "conversation_id required" }), {
      status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const { data: conv, error: convErr } = await supabase
    .from("whatsapp_conversations")
    .select("id, contact_phone, contact_name, profile_picture_url, sector, ai_disabled, last_message_at, unread_count, conversation_state, user_id")
    .eq("id", conversationId)
    .maybeSingle();
  if (convErr || !conv) {
    return new Response(JSON.stringify({ error: "conversation not found", details: convErr?.message }), {
      status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
  if (conv.sector !== "comercial") {
    return new Response(JSON.stringify({ skipped: "non-commercial sector" }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const { data: lastMsgs } = await supabase
    .from("whatsapp_messages")
    .select("id, content, is_from_contact, is_ai_response, created_at")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: false })
    .limit(30);

  const chronological = (lastMsgs || []).slice().reverse();
  const lastInbound = chronological.filter((m: any) => m.is_from_contact).slice(-1)[0];
  const lastOutbound = chronological.filter((m: any) => !m.is_from_contact).slice(-1)[0];
  const lastMsg = chronological[chronological.length - 1];
  if (!lastInbound) {
    return new Response(JSON.stringify({ skipped: "no_inbound" }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const inboundText = lastInbound.content || "";
  const allInboundText = chronological
    .filter((m: any) => m.is_from_contact)
    .map((m: any) => m.content || "")
    .join("\n");
  const outboundText = lastOutbound?.content || "";
  const hasBotReply = chronological.some((m: any) => !m.is_from_contact && m.is_ai_response);
  const hasHumanReply = chronological.some(
    (m: any) => !m.is_from_contact && !m.is_ai_response && !isSystemHandoffNotification(m.content),
  );
  const state = (conv.conversation_state as any) || {};
  const handoffSent = !!(state.handoff_sent_at || state.handoff_at || state.handoff_reason);
  const explicitHumanTrigger = findTrigger(allInboundText, EXPLICIT_HUMAN_TRIGGERS);
  const emotionalTrigger = findTrigger(allInboundText, EMOTIONAL_TRIGGERS);
  const proposalTrigger = findTrigger(allInboundText, PROPOSAL_TRIGGERS);
  const qualificationTrigger = findTrigger(allInboundText, QUALIFICATION_TRIGGERS);
  const qualifiedTrigger = findTrigger(allInboundText, QUALIFIED_TRIGGERS);
  const schedulingRequest = findTrigger(allInboundText, SCHEDULING_REQUEST);
  const scheduleConfirmed = hasSchedulingConfirmation(inboundText, outboundText);
  // Engajamento: número de mensagens inbound do lead (mensagens longas/contínuas indicam interesse real)
  const inboundCount = chronological.filter((m: any) => m.is_from_contact).length;
  const longInbound = inboundText.length >= 60;
  // Compat: motivo agregado para logs
  const interestTrigger = explicitHumanTrigger || emotionalTrigger || proposalTrigger
    || qualifiedTrigger || qualificationTrigger || schedulingRequest;

  const phone = (conv.contact_phone || "").replace(/\D/g, "");
  const extractedName = extractName(inboundText);
  const finalName = conv.contact_name || extractedName || null;

  let leadId: string | null = null;
  let previousStage: Stage = "novo_lead";
  let manualLock = false;

  await loadStageOrder(supabase);

  const { data: leadByConversation } = await supabase
    .from("crm_leads")
    .select("id, nome, etapa, manual_stage_override, profile_picture_url")
    .eq("whatsapp_conversation_id", conv.id)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  let existingLead = leadByConversation;
  if (!existingLead && phone) {
    const { data: leadByPhone } = await supabase
      .from("crm_leads")
      .select("id, nome, etapa, manual_stage_override, profile_picture_url, whatsapp_conversation_id, updated_at")
      .eq("telefone", phone)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    existingLead = leadByPhone;
  }

  if (existingLead) {
    leadId = existingLead.id;
    previousStage = (existingLead.etapa as Stage) || "novo_lead";
    // Movimentação manual é definitiva: automação nunca reverte o card.
    manualLock = !!existingLead.manual_stage_override;
  } else {
    const { data: admin } = await supabase
      .from("user_roles")
      .select("user_id")
      .eq("role", "admin")
      .limit(1)
      .maybeSingle();
    const createdBy = admin?.user_id || conv.user_id;

    const { data: created, error: insErr } = await supabase
      .from("crm_leads")
      .insert({
        nome: finalName || "Lead sem nome",
        telefone: phone,
        origem: "meta_ads",
        status: "novo",
        etapa: "novo_lead",
        whatsapp_conversation_id: conv.id,
        profile_picture_url: conv.profile_picture_url,
        last_message_at: lastInbound.created_at || conv.last_message_at,
        last_message_preview: inboundText.slice(0, 200),
        created_by: createdBy,
      })
      .select("id")
      .single();
    if (insErr) {
      console.error("crm_leads insert error", insErr);
      return new Response(JSON.stringify({ error: insErr.message }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    leadId = created!.id;
    await supabase.from("crm_pipeline_events").insert({
      lead_id: leadId, tipo: "lead_created", to_stage: "novo_lead",
      payload: { phone, source: "whatsapp_comercial" },
    });
  }

  // Trava permanente: nenhum gatilho de automação sobrepõe uma movimentação manual.
  const overrideRecent = manualLock;

  let nextStage: Stage = previousStage;
  let stageReason = "no_change";
  // Detecta se o agente já PERGUNTOU sobre reunião com Dra. Sueli em alguma
  // outbound recente. Só então uma "confirmação" do lead vira handoff.
  const meetingQuestionAsked = chronological.some((m: any) => {
    if (m.is_from_contact) return false;
    const n = norm(m.content || "");
    return n.includes("sueli") && /(agendar|marcar|reuni|conversar|atend|hor[aá]rio)/.test(n);
  });
  const meetingConfirmedByLead = meetingQuestionAsked
    && SCHEDULING_AFFIRMATIONS.some((k) => {
      const nk = norm(k);
      const nIn = norm(inboundText).trim();
      return nIn === nk || nIn.includes(nk);
    });

  if (!overrideRecent) {
    // Após handoff: humano responde → em_atendimento
    // (agendamento_marcado NUNCA é setado aqui — só em crm-analyze-lead quando
    // o atendente HUMANO confirmar data + hora específicas)
    if (hasHumanReply && (handoffSent || ordIdx(previousStage) >= ordIdx("encaminhado_humano"))) {
      nextStage = "em_atendimento";
      stageReason = "human_reply_after_handoff";
    }
    // Pedido EXPLÍCITO de humano → encaminhado_humano
    else if (explicitHumanTrigger) {
      nextStage = "encaminhado_humano";
      stageReason = `explicit_human_request:${explicitHumanTrigger}`;
    }
    // Vulnerabilidade emocional intensa → encaminhado_humano (sensibilidade)
    else if (emotionalTrigger) {
      nextStage = "encaminhado_humano";
      stageReason = `emotional_vulnerability:${emotionalTrigger}`;
    }
    // Lead CONFIRMOU a reunião com Dra. Sueli proposta pelo agente → encaminhado_humano
    else if (meetingConfirmedByLead || scheduleConfirmed) {
      nextStage = "encaminhado_humano";
      stageReason = meetingConfirmedByLead
        ? `meeting_with_sueli_confirmed:${inboundText.slice(0, 80)}`
        : `schedule_confirmed:${inboundText.slice(0, 80)}`;
    }
    // Pedido de proposta/valores → proposta_enviada APENAS se já qualificado
    // (não escala mais para humano se não-qualificado; agente continua qualificando)
    else if (proposalTrigger
      && ordIdx(previousStage) >= ordIdx("qualificado")) {
      nextStage = "proposta_enviada";
      stageReason = `proposal_requested:${proposalTrigger}`;
    }
    // Sinais fortes de QUALIFICADO: passos processuais, docs, urgência concreta,
    // engajamento contínuo + tema jurídico, OU pedido direto de agendar/proposta
    // (lead já demonstrou interesse concreto, agente fará a pergunta da reunião)
    else if (
      qualifiedTrigger
      || schedulingRequest
      || proposalTrigger
      || (qualificationTrigger && (inboundCount >= 3 || longInbound))
    ) {
      nextStage = "qualificado";
      stageReason = qualifiedTrigger
        ? `qualified_signal:${qualifiedTrigger}`
        : schedulingRequest
          ? `qualified_schedule_intent:${schedulingRequest}`
          : proposalTrigger
            ? `qualified_proposal_intent:${proposalTrigger}`
            : `engaged_qualification:${qualificationTrigger}`;
    }
    // Menção a tema específico (autismo/BPC/INSS/etc.) ou dúvida leiga sobre serviço → em_qualificacao
    else if (qualificationTrigger) {
      nextStage = "em_qualificacao";
      stageReason = `qualification_topic:${qualificationTrigger}`;
    }
    // Mantém handoff anterior
    else if (handoffSent) {
      nextStage = "encaminhado_humano";
      stageReason = "handoff_state";
    }
    // Lead se apresentou com nome + mensagem substantiva → em_qualificacao
    else if (finalName && inboundText.length > 20) {
      nextStage = "em_qualificacao";
      stageReason = "lead_explained_need";
    }
    // Bot já respondeu → primeiro_contato
    else if (hasBotReply || inboundCount >= 2) {
      nextStage = "primeiro_contato";
      stageReason = hasBotReply ? "bot_reply" : "multiple_inbound";
    } else {
      nextStage = "novo_lead";
      stageReason = "first_inbound";
    }

    if (ordIdx(nextStage) < ordIdx(previousStage)
        && !["perdido", "cliente_fechado"].includes(previousStage)) {
      nextStage = previousStage;
      stageReason = `no_regression:${stageReason}`;
    }
  } else {
    stageReason = "manual_stage_override";
  }

  // Proteção contra race condition: outra função pode ter movido o card enquanto
  // este sync calculava a etapa. Releia a etapa atual e nunca sobrescreva avanço
  // nem uma movimentação manual feita durante o processamento.
  const { data: currentLead } = await supabase
    .from("crm_leads")
    .select("etapa, manual_stage_override")
    .eq("id", leadId)
    .maybeSingle();
  const currentDbStage = (currentLead?.etapa as Stage) || previousStage;
  if (currentLead?.manual_stage_override) {
    manualLock = true;
    nextStage = currentDbStage;
    stageReason = "manual_stage_override";
  } else if (ordIdx(nextStage) < ordIdx(currentDbStage)
      && !["perdido", "cliente_fechado"].includes(currentDbStage)) {
    stageReason = `race_no_regression:${stageReason}`;
    nextStage = currentDbStage;
  }

  // Etapa precisa existir no funil configurado
  const stageKnown = Object.keys(STAGE_POSITIONS).length === 0 || nextStage in STAGE_POSITIONS;

  const patch: any = {
    last_message_at: lastInbound.created_at || conv.last_message_at,
    last_message_preview: inboundText.slice(0, 200),
    whatsapp_conversation_id: conv.id,
    updated_at: new Date().toISOString(),
  };
  if (finalName && (!existingLead?.nome || existingLead.nome === "Lead sem nome")) patch.nome = finalName;
  if (conv.profile_picture_url && !existingLead?.profile_picture_url) patch.profile_picture_url = conv.profile_picture_url;
  // REGRA DO NEGÓCIO: a automação NUNCA muda a etapa do lead (movimento 100% manual no CRM).
  // Quando as regras apontam outra etapa, isso vira apenas uma SUGESTÃO visível no card.
  let sugeridaEtapa: Stage | null = null;
  if (!manualLock && stageKnown && nextStage !== previousStage) {
    sugeridaEtapa = nextStage;
    patch.ai_suggestion = {
      to_stage: nextStage,
      confidence: 0.7,
      reason: stageReason,
      suggested_at: new Date().toISOString(),
    };
    if (nextStage === "encaminhado_humano") patch.ai_paused = true;
  }
  nextStage = previousStage; // etapa continua a que a equipe definiu

  await supabase.from("crm_leads").update(patch).eq("id", leadId);

  const convPatch: any = { updated_at: new Date().toISOString() };
  if (extractedName && !conv.contact_name) convPatch.contact_name = extractedName;
  if (sugeridaEtapa === "encaminhado_humano" && previousStage !== "encaminhado_humano") {
    convPatch.ai_disabled = true;
    convPatch.conversation_state = {
      ...state,
      handoff_at: new Date().toISOString(),
      handoff_reason: stageReason,
      agent_active: false,
    };
  }
  if (Object.keys(convPatch).length > 1) {
    await supabase.from("whatsapp_conversations").update(convPatch).eq("id", conv.id);
  }

  const events: any[] = [{
    lead_id: leadId, tipo: lastMsg?.is_from_contact ? "message_received" : "message_synced",
    payload: { preview: inboundText.slice(0, 120), at: lastInbound.created_at, reason: stageReason },
  }];
  if (sugeridaEtapa) {
    events.push({
      lead_id: leadId,
      tipo: "ai_suggestion",
      from_stage: previousStage,
      to_stage: sugeridaEtapa,
      payload: {
        reason: stageReason,
        trigger: interestTrigger,
        schedule_confirmed: scheduleConfirmed,
        source: body?.source || "crm-sync-from-whatsapp",
      },
    });
  }
  if (extractedName) events.push({ lead_id: leadId, tipo: "name_detected", payload: { name: extractedName } });
  if (events.length) await supabase.from("crm_pipeline_events").insert(events);

  if (sugeridaEtapa === "encaminhado_humano" && previousStage !== "encaminhado_humano" && leadId) {
    const notify = notifyHuman(leadId, stageReason, sugeridaEtapa);
    (globalThis as any).EdgeRuntime?.waitUntil?.(notify);
  }

  return new Response(JSON.stringify({
    ok: true,
    lead_id: leadId,
    previous_stage: previousStage,
    stage: nextStage,
    suggested_stage: sugeridaEtapa,
    stage_reason: stageReason,
    trigger: interestTrigger,
    schedule_confirmed: scheduleConfirmed,
    paused_ai: sugeridaEtapa === "encaminhado_humano" && previousStage !== "encaminhado_humano",
    name: finalName,
    override_respected: Boolean(overrideRecent),
  }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
});
