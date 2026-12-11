// crm-analyze-lead
// Analisa as últimas mensagens do WhatsApp de um lead e decide:
//  - move automaticamente (confidence > 0.85)
//  - sugere mudança (0.60 - 0.84)
//  - apenas registra (< 0.60)
// Respeita override manual recente (< 10 min) e nunca regride (exceto encaminhado_humano).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");

const STAGES = [
  "novo_lead",
  "primeiro_contato",
  "em_qualificacao",
  "qualificado",
  "encaminhado_humano",
  "em_atendimento",
  "agendamento_marcado",
  "proposta_enviada",
  "cliente_fechado",
  "perdido",
] as const;
type Stage = typeof STAGES[number];

const ORDER: Record<Stage, number> = {
  novo_lead: 0,
  primeiro_contato: 1,
  em_qualificacao: 2,
  qualificado: 3,
  encaminhado_humano: 4,
  em_atendimento: 5,
  agendamento_marcado: 6,
  proposta_enviada: 7,
  cliente_fechado: 8,
  perdido: 9,
};

// === POLÍTICA NOVA (Rodada 30) ===
// Handoff humano SÓ ocorre quando:
//  (a) lead PEDE EXPLICITAMENTE humano/advogado/Dra. Sueli (EXPLICIT_HUMAN_TRIGGERS)
//  (b) URGÊNCIA real (URGENT_TRIGGERS): prazo vencendo, audiência, benefício cortado, ameaça, já é cliente
//  (c) lead CONFIRMA reunião com Dra. Sueli proposta pelo atendente (scheduling confirm)
//  (d) vulnerabilidade emocional grave (parte de URGENT_TRIGGERS)
// Mesmo nos casos (a)/(c), exige CONTEXTO MÍNIMO (≥4 msgs totais OU ≥2 respostas do lead).
// URGENT (b) e emocional (d) ignoram o gate para não bloquear casos críticos.

// 1) Pedido EXPLÍCITO de humano/advogado (precisa do gate de contexto)
const EXPLICIT_HUMAN_TRIGGERS = [
  "falar com humano", "falar com alguem", "falar com alguém",
  "atendente humano", "quero um atendente", "quero atendente",
  "quero falar com advogado", "quero falar com a advogada",
  "falar com advogada", "falar com advogado", "falar com a dra", "falar com o dr",
  "falar com a doutora", "falar com o doutor", "falar com a sueli", "falar com dra sueli",
  "falar com a dra sueli", "falar com dra. sueli",
  "preciso de advogado", "preciso de um advogado", "preciso de uma advogada",
  "preciso contratar", "quero contratar", "como faço pra contratar", "como contratar",
  "contratar advogado", "contratar advogada", "contratar voces", "contratar vocês",
  "fechar contrato", "fechar com voces", "fechar com vocês", "assinar contrato",
  "quero processar", "vou processar",
];

// 2) Urgência REAL: handoff imediato, ignora gate de contexto
const URGENT_TRIGGERS = [
  // prazo / audiência
  "prazo vencendo", "prazo vence hoje", "prazo vence amanha", "prazo vence amanhã",
  "audiencia amanha", "audiência amanhã", "audiencia hoje", "audiência hoje",
  "audiencia marcada", "audiência marcada", "intimacao", "intimação",
  // benefício cortado / bloqueio
  "beneficio cortado", "benefício cortado", "beneficio suspenso", "benefício suspenso",
  "bloqueio judicial", "conta bloqueada", "salario bloqueado", "salário bloqueado",
  "penhora", "penhorou", "cortaram meu beneficio", "cortaram meu benefício",
  // emocional grave
  "to desesperado", "tô desesperado", "estou desesperado", "estou desesperada",
  "to desesperada", "tô desesperada", "nao aguento mais", "não aguento mais",
  "pelo amor de deus", "socorro", "urgentissimo", "urgentíssimo", "muito urgente",
  // já é cliente
  "ja sou cliente", "já sou cliente", "sou cliente do escritorio", "sou cliente do escritório",
  "ja tenho processo com voces", "já tenho processo com vocês",
  // ameaça/risco
  "vou perder o prazo", "vou perder o direito", "vou perder tudo",
];

// 3) Sinais de QUALIFICAÇÃO — NÃO encaminham para humano. Apenas movem o pipeline
//    para em_qualificacao / qualificado para que o agente continue qualificando.
const JURIDICAL_INTEREST_TRIGGERS = [
  // INSS / Previdenciário
  "quero dar entrada", "dar entrada no", "dar entrada em", "dar entrada na",
  "quero fazer um beneficio", "quero fazer um benefício",
  "fazer um beneficio", "fazer um benefício",
  "conseguir o beneficio", "conseguir o benefício", "pedir o beneficio", "pedir o benefício",
  "solicitar beneficio", "solicitar benefício", "requerer beneficio", "requerer benefício",
  "quero o bpc", "quero bpc", "bpc loas", "loas", "bpc",
  "aposentadoria", "me aposentar", "quero me aposentar",
  "aposentadoria por idade", "aposentadoria por tempo", "aposentadoria especial",
  "aposentadoria rural", "aposentadoria por invalidez", "invalidez",
  "auxilio doenca", "auxílio doença", "auxilio-doenca", "auxílio-doença",
  "auxilio acidente", "auxílio acidente", "auxilio reclusao", "auxílio reclusão",
  "auxilio maternidade", "auxílio maternidade", "salario maternidade", "salário maternidade",
  "pensao por morte", "pensão por morte",
  "negaram meu beneficio", "negaram meu benefício", "inss negou", "indeferiu",
  "recurso inss", "revisao da vida toda", "revisão da vida toda",
  "revisao de aposentadoria", "revisão de aposentadoria",
  // Autismo / PCD
  "meu filho é autista", "meu filho e autista", "minha filha é autista", "minha filha e autista",
  "filho com autismo", "filha com autismo", "filho tea", "filha tea",
  "diagnostico de autismo", "diagnóstico de autismo", "laudo de autismo",
  "cid f84", "cid 10 f84", "autismo", "autista",
  "beneficio para autista", "benefício para autista", "bpc autista", "bpc autismo",
  "passe livre", "isencao ipi", "isenção ipi", "isencao iptu", "isenção iptu",
  "ciptea", "pcd", "pessoa com deficiencia", "pessoa com deficiência",
  // Trabalhista
  "fui demitido", "fui demitida", "fui mandado embora", "fui mandada embora",
  "fui dispensado", "fui dispensada", "rescisao", "rescisão",
  "horas extras", "fgts", "verbas rescisorias", "verbas rescisórias",
  "assedio moral", "assédio moral", "acidente de trabalho",
  // Bancário / Consumidor
  "emprestimo consignado", "empréstimo consignado", "consignado indevido",
  "desconto indevido", "cobranca indevida", "cobrança indevida",
  "juros abusivos", "negativacao indevida", "negativação indevida",
  // Família
  "divorcio", "divórcio", "pensao alimenticia", "pensão alimentícia",
  "guarda do filho", "guarda da filha", "guarda compartilhada",
  "inventario", "inventário", "partilha de bens",
  // Interesse genérico / pedido de agendamento (NÃO basta para handoff)
  "tenho interesse", "estou interessado", "estou interessada",
  "quero saber mais", "quero saber valores", "quanto custa", "qual o valor", "qual valor",
  "preciso de ajuda juridica", "preciso de ajuda jurídica",
  "preciso de orientacao", "preciso de orientação", "como funciona",
  "quero agendar", "quero marcar", "marcar consulta", "marcar reuniao", "marcar reunião",
  "agendar consulta", "agendar reuniao", "agendar reunião", "tem horario", "tem horário",
  "quero falar com advogado", // movido para qualificação se contexto insuficiente
];

// Confirmações curtas que viram handoff QUANDO o atendente acabou de propor agendamento
const SCHEDULING_AFFIRMATIONS = [
  "qualquer horario", "qualquer horário", "qualquer hora",
  "qualquer dia", "qualquer um", "qualquer",
  "pode ser", "pode marcar", "pode agendar",
  "tudo bem", "ta bom", "tá bom", "ta certo", "tá certo",
  "sim", "sim pode", "sim claro", "claro", "claro pode", "perfeito",
  "isso", "isso mesmo", "exato", "exatamente",
  "confirmo", "confirmado", "fechado", "combinado", "ok", "okay", "blz", "beleza",
];
const SCHEDULING_CONTEXT = [
  "horario", "horário", "agendar", "marcar", "reuniao", "reunião",
  "consulta", "sexta", "segunda", "terca", "terça", "quarta",
  "quinta", "sabado", "sábado", "atendimento", "que dia",
  "melhor dia", "melhor horario", "melhor horário",
  "entrar em contato", "dra sueli", "dra. sueli", "doutora", "advogada",
];

function norm(s: string) {
  return (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

async function classifyAi(history: string, currentStage: Stage): Promise<{
  new_stage: Stage;
  confidence: number;
  reason: string;
} | null> {
  if (!LOVABLE_API_KEY) return null;
  const prompt = `Você é um analista comercial de um escritório de advocacia. Classifique a etapa do funil para este lead.

ETAPAS (ordem):
- novo_lead: ainda sem resposta do lead
- primeiro_contato: lead respondeu (cumprimento/curiosidade) mas ainda não disse o que precisa
- em_qualificacao: lead começou a explicar o caso OU mencionou tema jurídico (BPC, autismo, INSS, trabalhista, bancário) OU disse algo genérico como "tenho interesse" / "quero saber valores" / "quero agendar"
- qualificado: lead já explicou minimamente o problema E demonstrou interesse real (respondeu pelo menos 2 perguntas de qualificação, deu contexto do caso)
- proposta_enviada: atendente enviou proposta/honorários
- agendamento_marcado: ⚠️ SÓ se ATENDENTE HUMANO confirmou DATA + HORA específicas. NUNCA escolha sem isso.
- encaminhado_humano: APENAS se (a) lead pediu humano/advogado EXPLICITAMENTE, (b) URGÊNCIA real (prazo, audiência, benefício cortado, ameaça), (c) lead CONFIRMOU reunião proposta com Dra. Sueli, ou (d) vulnerabilidade emocional intensa
- em_atendimento: humano já assumiu
- cliente_fechado: contrato/honorários confirmados
- perdido: desinteresse/inatividade

POLÍTICA CRÍTICA (NOVA — RODADA 30):
1) QUALIFIQUE PRIMEIRO. Mensagens curtas como "tenho interesse", "quero agendar", "BPC", "aposentadoria", "é sobre autismo", "quanto custa", "preciso de ajuda" NÃO encaminham para humano. Elas movem para em_qualificacao (e qualificado se já houver contexto).
2) Para 'encaminhado_humano' EXIGE contexto mínimo: pelo menos 4 mensagens trocadas no total OU 2 respostas substantivas do lead, exceto em urgência real / vulnerabilidade / pedido explícito por advogado/humano.
3) HUMANO ASSUMIU = em_atendimento.
4) Pipeline continua avançando durante em_atendimento (proposta, fechamento).
5) NUNCA regrida.
6) Se em dúvida entre qualificado e encaminhado_humano, escolha qualificado.

ETAPA ATUAL: ${currentStage}

HISTÓRICO (mais recente embaixo):
${history.slice(-3000)}

Responda APENAS JSON: {"new_stage":"...","confidence":0.0-1.0,"reason":"..."}`;

  try {
    const r = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [{ role: "user", content: prompt }],
        response_format: { type: "json_object" },
      }),
    });
    if (!r.ok) {
      console.error("[crm-analyze-lead] AI error", r.status, await r.text());
      return null;
    }
    const j = await r.json();
    const parsed = JSON.parse(j?.choices?.[0]?.message?.content || "{}");
    if (!parsed?.new_stage || !STAGES.includes(parsed.new_stage)) return null;
    const confidence = Math.max(0, Math.min(1, Number(parsed.confidence) || 0));
    return { new_stage: parsed.new_stage, confidence, reason: String(parsed.reason || "") };
  } catch (e) {
    console.error("[crm-analyze-lead] AI exception", e);
    return null;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const body = await req.json().catch(() => ({}));
    const leadId: string | undefined = body.leadId || body.lead_id;
    if (!leadId) {
      return new Response(JSON.stringify({ error: "leadId required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

    const { data: lead, error: le } = await supabase
      .from("crm_leads")
      .select("id, etapa, telefone, whatsapp_conversation_id, manual_override_at, manual_stage_override")
      .eq("id", leadId)
      .maybeSingle();
    if (le || !lead) {
      return new Response(JSON.stringify({ error: "lead not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Funil novo (BPC/LOAS): a análise segue raciocinando nas etapas clássicas; a etapa real do
    // lead é traduzida para a equivalente e a sugestão volta traduzida para o funil novo (applyMove).
    const currentStage = paraEtapaClassica(lead.etapa);
    etapaRealPorLead.set(lead.id, String(lead.etapa || "novo_lead"));

    // A movimentação manual tem prioridade ABSOLUTA e permanente:
    // se um humano moveu o lead, a IA nunca mais muda a etapa dele.
    if (lead.manual_stage_override) {
      return new Response(
        JSON.stringify({ skipped: "manual_stage_override", stage: currentStage }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Pega conversa do lead
    let convId = lead.whatsapp_conversation_id as string | null;
    if (!convId && lead.telefone) {
      const phone = String(lead.telefone).replace(/\D/g, "");
      const { data: conv } = await supabase
        .from("whatsapp_conversations")
        .select("id")
        .eq("contact_phone", phone)
        .eq("sector", "comercial")
        .maybeSingle();
      convId = conv?.id || null;
    }
    if (!convId) {
      return new Response(JSON.stringify({ skipped: "no_conversation" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: msgs } = await supabase
      .from("whatsapp_messages")
      .select("content, is_from_contact, is_ai_response, created_at")
      .eq("conversation_id", convId)
      .order("created_at", { ascending: false })
      .limit(20);
    const ordered = (msgs || []).slice().reverse();
    const history = ordered
      .map((m) => `${m.is_from_contact ? "Lead" : "Atendente"}: ${m.content || ""}`)
      .join("\n");
    const lastInbound = ordered.filter((m) => m.is_from_contact).slice(-1)[0];
    const lastOutbound = ordered.filter((m) => !m.is_from_contact).slice(-1)[0];
    const lastMsg = ordered[ordered.length - 1];

    // 0) Se está em encaminhado_humano e o humano respondeu (última msg outbound personalizada) → em_atendimento
    if (currentStage === "encaminhado_humano" && lastOutbound && lastMsg && !lastMsg.is_from_contact) {
      const txt = (lastOutbound.content || "").trim();
      // Heurística: msg do atendente longa o suficiente para parecer humano (não saudação automática)
      if (txt.length > 15) {
        const decision = {
          new_stage: "em_atendimento" as Stage,
          confidence: 0.95,
          reason: "Atendente humano assumiu a conversa",
        };
        await applyMove(supabase, lead.id, currentStage, decision, "rule_human_took_over");
        return new Response(JSON.stringify({ ok: true, action: "move_stage", decision }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // 1) Regras determinísticas — POLÍTICA NOVA (Rodada 30)
    const last = norm(lastInbound?.content || "");
    const lastOut = norm(lastOutbound?.content || "");

    // Contexto mínimo para handoff não-urgente: ≥4 msgs OU ≥2 respostas substantivas do lead
    const inboundMsgs = ordered.filter((m) => m.is_from_contact);
    const totalMsgs = ordered.length;
    const substantiveInbound = inboundMsgs.filter((m) => (m.content || "").trim().length >= 15).length;
    const hasMinContext = totalMsgs >= 4 || substantiveInbound >= 2;

    const explicitHumanMatch = last && EXPLICIT_HUMAN_TRIGGERS.find((k) => last.includes(k));
    const urgentMatch = last && URGENT_TRIGGERS.find((k) => last.includes(k));
    const juridicalInterestMatch = last && JURIDICAL_INTEREST_TRIGGERS.find((k) => last.includes(k));

    // 1a) Confirmação de agendamento: atendente propôs horário/dia e lead confirmou (mesmo curto)
    const agentProposedSchedule = lastOut && SCHEDULING_CONTEXT.some((k) => lastOut.includes(k));
    const leadConfirmedSchedule = last && SCHEDULING_AFFIRMATIONS.some((k) => last === k || last.startsWith(k + " ") || last.endsWith(" " + k) || last.includes(" " + k + " ") || last.includes(k));
    const isSchedulingConfirm = agentProposedSchedule && leadConfirmedSchedule;

    // URGÊNCIA → handoff imediato (sem gate de contexto)
    if (urgentMatch && ORDER[currentStage] < ORDER["encaminhado_humano"]) {
      const decision = {
        new_stage: "encaminhado_humano" as Stage,
        confidence: 0.99,
        reason: `URGÊNCIA detectada (gatilho: "${urgentMatch}")`,
      };
      await applyMove(supabase, lead.id, currentStage, decision, "rule_urgent");
      return new Response(JSON.stringify({ ok: true, action: "move_stage", decision }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // PEDIDO EXPLÍCITO de humano OU confirmação de agendamento → handoff SE contexto mínimo
    if ((explicitHumanMatch || isSchedulingConfirm) && ORDER[currentStage] < ORDER["encaminhado_humano"]) {
      if (hasMinContext) {
        const decision = {
          new_stage: "encaminhado_humano" as Stage,
          confidence: 0.98,
          reason: isSchedulingConfirm
            ? `Lead confirmou agendamento proposto pelo atendente`
            : `Lead pediu humano/advogado explicitamente (gatilho: "${explicitHumanMatch}")`,
        };
        await applyMove(supabase, lead.id, currentStage, decision, isSchedulingConfirm ? "rule_schedule_confirm" : "rule_explicit_human");
        return new Response(JSON.stringify({ ok: true, action: "move_stage", decision }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      } else {
        // Sem contexto mínimo → qualificar primeiro
        await supabase.from("crm_pipeline_events").insert({
          lead_id: lead.id,
          tipo: "handoff_blocked_min_context",
          from_stage: currentStage,
          payload: { trigger: explicitHumanMatch || "scheduling_confirm", total_msgs: totalMsgs, substantive: substantiveInbound },
        });
        if (ORDER[currentStage] < ORDER["em_qualificacao"]) {
          const decision = {
            new_stage: "em_qualificacao" as Stage,
            confidence: 0.85,
            reason: `Lead pediu humano mas sem contexto mínimo — qualificando primeiro`,
          };
          await applyMove(supabase, lead.id, currentStage, decision, "rule_qualify_before_handoff");
          return new Response(JSON.stringify({ ok: true, action: "move_stage", decision, blocked: "min_context" }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
      }
    }

    // INTERESSE JURÍDICO genérico (BPC, autismo, INSS, "tenho interesse", "quero agendar")
    // → NÃO encaminha para humano. Move para em_qualificacao (ou qualificado se já tem contexto)
    if (juridicalInterestMatch && ORDER[currentStage] < ORDER["qualificado"]) {
      const targetStage: Stage = hasMinContext ? "qualificado" : "em_qualificacao";
      if (ORDER[targetStage] > ORDER[currentStage]) {
        const decision = {
          new_stage: targetStage,
          confidence: 0.9,
          reason: `Interesse jurídico detectado ("${juridicalInterestMatch}") — ${hasMinContext ? "qualificado" : "em qualificação"}`,
        };
        await applyMove(supabase, lead.id, currentStage, decision, "rule_juridical_interest");
        return new Response(JSON.stringify({ ok: true, action: "move_stage", decision }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }


    // 1b) Avanço automático durante atendimento manual / pós-handoff
    // Detecta proposta enviada, agendamento confirmado e fechamento de contrato
    // a partir das mensagens trocadas entre humano e lead.
    if (ORDER[currentStage] >= ORDER["encaminhado_humano"] && ORDER[currentStage] < ORDER["cliente_fechado"]) {
      // Janela: últimas 6 mensagens
      const recent = ordered.slice(-6);
      const recentOutText = recent.filter(m => !m.is_from_contact).map(m => norm(m.content || "")).join(" \n ");
      const recentInText = recent.filter(m => m.is_from_contact).map(m => norm(m.content || "")).join(" \n ");
      const lastInText = norm(lastInbound?.content || "");
      const lastOutText = norm(lastOutbound?.content || "");

      // ---- CLIENTE FECHADO (prioridade máxima) ----
      const CLOSE_INBOUND = [
        "aceito a proposta", "aceito proposta", "aceito os valores", "aceito o valor",
        "pode enviar o contrato", "pode mandar o contrato", "manda o contrato", "envia o contrato",
        "quero fechar", "vamos fechar", "fechado", "fechamos", "topo", "pode fechar",
        "estou de acordo", "concordo com os valores", "concordo com a proposta",
        "pode prosseguir", "pode dar andamento", "pode iniciar",
        "ja paguei", "já paguei", "fiz o pix", "pagamento feito", "comprovante",
        "assinei o contrato", "contrato assinado",
      ];
      const closeMatch = CLOSE_INBOUND.find(k => lastInText.includes(k) || recentInText.includes(k));
      if (closeMatch && ORDER[currentStage] < ORDER["cliente_fechado"]) {
        const decision = {
          new_stage: "cliente_fechado" as Stage,
          confidence: 0.95,
          reason: `Lead confirmou fechamento ("${closeMatch}")`,
        };
        await applyMove(supabase, lead.id, currentStage, decision, "rule_close_won");
        return new Response(JSON.stringify({ ok: true, action: "move_stage", decision }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // ---- PROPOSTA ENVIADA ----
      const PROPOSAL_OUT = [
        "segue a proposta", "segue proposta", "envio a proposta", "enviando a proposta",
        "valor dos honorarios", "valor dos honorários", "valor do honorario", "valor do honorário",
        "honorarios serao", "honorários serão", "honorarios ficam", "honorários ficam",
        "ficaria em r$", "fica em r$", "valor total r$", "valor: r$", "investimento de r$",
        "minuta do contrato", "minuta de contrato", "segue a minuta", "envio a minuta",
        "segue o contrato", "envio o contrato", "envio do contrato",
        "proposta de honorarios", "proposta de honorários",
        "entrada de r$", "parcelado em",
      ];
      const proposalMatch = PROPOSAL_OUT.find(k => lastOutText.includes(k) || recentOutText.includes(k));
      if (proposalMatch && ORDER[currentStage] < ORDER["proposta_enviada"]) {
        const decision = {
          new_stage: "proposta_enviada" as Stage,
          confidence: 0.9,
          reason: `Atendente enviou proposta/honorários ("${proposalMatch}")`,
        };
        await applyMove(supabase, lead.id, currentStage, decision, "rule_proposal_sent");
        return new Response(JSON.stringify({ ok: true, action: "move_stage", decision }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // ---- AGENDAMENTO MARCADO ----
      // REGRA ESTRITA: SÓ marca quando um ATENDENTE HUMANO (is_ai_response=false)
      // confirma DATA + HORA específicos. Confirmação genérica do lead ("sim",
      // "pode marcar") nunca basta. IA propor agendamento nunca basta.
      const humanOutMsgs = recent.filter(m => !m.is_from_contact && !m.is_ai_response);
      const lastHumanOut = humanOutMsgs.slice(-1)[0];
      const lastHumanOutText = norm(lastHumanOut?.content || "");
      const humanOutWindowText = humanOutMsgs.map(m => norm(m.content || "")).join(" \n ");

      const DATE_RE = /\b\d{1,2}[\/\-]\d{1,2}(?:[\/\-]\d{2,4})?\b|\b(?:segunda|terca|terça|quarta|quinta|sexta|sabado|sábado|domingo)(?:-feira)?\b|\bamanha|\bamanhã|\bhoje\b|\bdepois de amanha|\bdepois de amanhã/;
      const TIME_RE = /\b\d{1,2}h(?:\d{2})?\b|\b\d{1,2}:\d{2}\b|\b(?:as|às)\s+\d{1,2}\b/;

      const humanConfirmedDate = DATE_RE.test(lastHumanOutText) || DATE_RE.test(humanOutWindowText);
      const humanConfirmedTime = TIME_RE.test(lastHumanOutText) || TIME_RE.test(humanOutWindowText);

      const EXPLICIT_SCHEDULE_LOCK = [
        "agendado para", "agendada para", "marcado para", "marcada para",
        "confirmado para", "confirmada para", "fica marcado para", "fica marcada para",
        "reuniao marcada para", "reunião marcada para",
        "consulta marcada para", "atendimento marcado para",
      ];
      const explicitLock = EXPLICIT_SCHEDULE_LOCK.find(k => humanOutWindowText.includes(k));

      // Só avança se: HUMANO mandou + (frase explícita de bloqueio OU data+hora)
      const scheduleConfirmedByHuman = !!lastHumanOut && (
        !!explicitLock || (humanConfirmedDate && humanConfirmedTime)
      );

      if (scheduleConfirmedByHuman && ORDER[currentStage] < ORDER["agendamento_marcado"]) {
        const decision = {
          new_stage: "agendamento_marcado" as Stage,
          confidence: 0.92,
          reason: explicitLock
            ? `Atendente humano confirmou agendamento ("${explicitLock}")`
            : `Atendente humano confirmou data + horário`,
        };
        await applyMove(supabase, lead.id, currentStage, decision, "rule_schedule_set_by_human");
        return new Response(JSON.stringify({ ok: true, action: "move_stage", decision }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // 2) Se há resposta do lead e ainda está em novo_lead → primeiro_contato (alta confiança)
    if (currentStage === "novo_lead" && lastInbound) {
      const decision = {
        new_stage: "primeiro_contato" as Stage,
        confidence: 0.95,
        reason: "Lead respondeu pela primeira vez",
      };
      await applyMove(supabase, lead.id, currentStage, decision, "rule_first_reply");
      // Continua para análise IA (pode evoluir mais ainda)
    }

    // 3) Classificação IA
    const ai = await classifyAi(history, currentStage);
    if (!ai) {
      return new Response(JSON.stringify({ skipped: "ai_unavailable" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // POLÍTICA NOVA: handoff humano só ocorre quando o lead CONFIRMA a reunião
    // com Dra. Sueli (tratado em crm-sync-from-whatsapp) ou pedir humano explicitamente.
    // 'agendamento_marcado' SÓ pode ser setado pelas regras determinísticas acima
    // (atendente humano confirma data + hora). A IA NUNCA pode escolher essa etapa.
    if (ai.new_stage === "agendamento_marcado") {
      await supabase.from("crm_pipeline_events").insert({
        lead_id: lead.id,
        tipo: "ai_no_op_schedule_blocked",
        from_stage: currentStage,
        to_stage: ai.new_stage,
        payload: { ...ai, blocked: "schedule_requires_human_datetime" },
      });
      return new Response(JSON.stringify({ ok: true, action: "no_op", decision: ai, blocked: "schedule_requires_human_datetime" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // GATE NOVO: se IA escolher encaminhado_humano SEM trigger explícito/urgente
    // e SEM contexto mínimo, faz downgrade para qualificado (qualifica primeiro).
    if (ai.new_stage === "encaminhado_humano" && !explicitHumanMatch && !urgentMatch && !isSchedulingConfirm && !hasMinContext) {
      await supabase.from("crm_pipeline_events").insert({
        lead_id: lead.id,
        tipo: "ai_handoff_downgraded_min_context",
        from_stage: currentStage,
        to_stage: ai.new_stage,
        payload: { ...ai, downgraded_to: "qualificado", total_msgs: totalMsgs, substantive: substantiveInbound },
      });
      ai.new_stage = "qualificado";
      ai.reason = `[downgrade min_context] ${ai.reason}`;
    }

    const curOrder = ORDER[currentStage];
    const newOrder = ORDER[ai.new_stage];

    // Nunca regredir (exceto humano, que já foi tratado acima)
    if (newOrder < curOrder && ai.new_stage !== "encaminhado_humano") {
      await supabase.from("crm_pipeline_events").insert({
        lead_id: lead.id,
        tipo: "ai_no_op_regression",
        from_stage: currentStage,
        to_stage: ai.new_stage,
        payload: { ...ai, blocked: "no_regression" },
      });
      return new Response(JSON.stringify({ ok: true, action: "no_op", decision: ai }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Mesma etapa → nada a fazer
    if (newOrder === curOrder) {
      return new Response(JSON.stringify({ ok: true, action: "no_change", decision: ai }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (ai.confidence >= 0.85) {
      await applyMove(supabase, lead.id, currentStage, ai, "ai_auto");
      return new Response(JSON.stringify({ ok: true, action: "move_stage", decision: ai }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (ai.confidence >= 0.6) {
      // Sugestão
      await supabase
        .from("crm_leads")
        .update({
          ai_suggestion: {
            to_stage: ai.new_stage,
            confidence: ai.confidence,
            reason: ai.reason,
            suggested_at: new Date().toISOString(),
          },
          updated_at: new Date().toISOString(),
        })
        .eq("id", lead.id);
      await supabase.from("crm_pipeline_events").insert({
        lead_id: lead.id,
        tipo: "ai_suggestion",
        from_stage: currentStage,
        to_stage: ai.new_stage,
        payload: ai,
      });
      return new Response(JSON.stringify({ ok: true, action: "suggest", decision: ai }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Baixa confiança → apenas log
    await supabase.from("crm_pipeline_events").insert({
      lead_id: lead.id,
      tipo: "ai_low_confidence",
      from_stage: currentStage,
      to_stage: ai.new_stage,
      payload: ai,
    });
    return new Response(JSON.stringify({ ok: true, action: "low_confidence", decision: ai }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e: any) {
    console.error("[crm-analyze-lead] fatal", e);
    return new Response(JSON.stringify({ error: e?.message || String(e) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

/**
 * REGRA DO NEGÓCIO: a IA NUNCA move o lead de etapa. O movimento no CRM é 100% manual.
 * Esta função (mantida com o nome antigo para não mexer nos chamadores) só REGISTRA uma SUGESTÃO
 * (crm_leads.ai_suggestion, exibida no card como "Sugestão IA") e, no caso de handoff, pausa a IA
 * e avisa o atendente. A etapa (etapa/stage_change_source) não é alterada.
 */
/** Etapa real do lead (funil novo) guardada por lead para a tradução da sugestão. */
const etapaRealPorLead = new Map<string, string>();

/** Funil novo → etapa clássica equivalente (usada só no raciocínio da análise). */
function paraEtapaClassica(etapa: string | null | undefined): Stage {
  const e = String(etapa || "novo_lead");
  if ((STAGES as readonly string[]).includes(e)) return e as Stage;
  const mapa: Record<string, Stage> = {
    nao_respondeu: "primeiro_contato",
    cadunico_pendente: "em_atendimento",
    aguardando_documentacao: "em_atendimento",
    documentacao_analise: "em_atendimento",
    contrato_enviado: "proposta_enviada",
    contrato_assinado: "cliente_fechado",
    protocolado_inss: "cliente_fechado",
    followup_1: "primeiro_contato",
    followup_2: "primeiro_contato",
    followup_3: "primeiro_contato",
    reativacao: "perdido",
    desqualificado: "perdido",
  };
  return mapa[e] || "novo_lead";
}

/** Etapa clássica sugerida → etapa do funil novo (as clássicas estão desativadas no CRM). */
function paraFunilNovo(etapa: Stage): string {
  const mapa: Partial<Record<Stage, string>> = {
    primeiro_contato: "em_qualificacao",
    encaminhado_humano: "em_qualificacao",
    em_atendimento: "em_qualificacao",
    agendamento_marcado: "em_qualificacao",
    proposta_enviada: "contrato_enviado",
    cliente_fechado: "contrato_assinado",
    perdido: "reativacao",
  };
  return mapa[etapa] || etapa;
}

async function applyMove(
  supabase: ReturnType<typeof createClient>,
  leadId: string,
  fromStage: Stage,
  decision: { new_stage: Stage; confidence: number; reason: string },
  trigger: string,
) {
  const destino = paraFunilNovo(decision.new_stage);
  const atual = etapaRealPorLead.get(leadId) ?? fromStage;
  // Nunca sugere "voltar" um lead já avançado no funil novo para a qualificação por causa da tradução.
  const avancado = ["cadunico_pendente", "aguardando_documentacao", "documentacao_analise", "contrato_enviado",
    "contrato_assinado", "protocolado_inss"].includes(atual) && destino === "em_qualificacao";
  if (decision.new_stage !== fromStage && destino !== atual && !avancado) {
    const patch: Record<string, unknown> = {
      ai_suggestion: {
        to_stage: destino,
        confidence: decision.confidence,
        reason: decision.reason,
        suggested_at: new Date().toISOString(),
      },
      updated_at: new Date().toISOString(),
    };
    // Pedido de humano/urgência: a IA para de responder, mas a etapa continua como está.
    if (decision.new_stage === "encaminhado_humano") patch.ai_paused = true;
    await supabase.from("crm_leads").update(patch).eq("id", leadId);

    await supabase.from("crm_pipeline_events").insert({
      lead_id: leadId,
      tipo: "ai_suggestion",
      from_stage: atual,
      to_stage: destino,
      is_manual: false,
      payload: { ...decision, trigger },
    });
  }

  // Handoff humano → dispara notificação para o número configurado (fire-and-forget)
  if (decision.new_stage === "encaminhado_humano" && fromStage !== "encaminhado_humano") {
    try {
      fetch(`${SUPABASE_URL}/functions/v1/comercial-notify-human`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${SERVICE_KEY}`,
        },
        body: JSON.stringify({
          action: "notify",
          lead_id: leadId,
          reason: decision.reason,
          stage: decision.new_stage,
        }),
      }).catch((e) => console.error("[notify-human dispatch]", e));
    } catch (e) {
      console.error("[notify-human fire]", e);
    }
  }
}
