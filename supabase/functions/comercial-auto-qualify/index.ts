// supabase/functions/comercial-auto-qualify/index.ts
// Auto-qualifica lead a partir de mensagem recebida no WhatsApp setor=comercial.
// Estratégia híbrida: regras por palavra-chave + fallback Lovable AI quando ambíguo.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");

// Palavras-chave (lowercase, sem acento)
const KW_QUALIFICADO = [
  "agendar",
  "marcar",
  "reuniao",
  "reunião",
  "contratar",
  "fechar",
  "assinar",
  "podemos comecar",
  "vamos comecar",
  "quero começar",
  "quero contratar",
];
const KW_QUENTE = [
  "preco",
  "preço",
  "valor",
  "quanto custa",
  "honorario",
  "honorário",
  "orcamento",
  "orçamento",
  "proposta",
];
const KW_FRIO = [
  "depois te falo",
  "vou pensar",
  "deixa pra depois",
  "agora nao",
  "agora não",
];

const KW_JURIDICO = [
  "bpc", "loas", "inss", "beneficio", "benefício", "aposentadoria", "auxilio", "auxílio",
  "autismo", "autista", "tea", "pcd", "laudo", "pericia", "perícia", "indeferido",
  "negado", "negou", "consignado", "desconto indevido", "emprestimo", "empréstimo",
  "trabalhista", "demitido", "fgts", "familia", "família", "divorcio", "divórcio",
  "pensao", "pensão", "guarda", "inventario", "inventário", "quero fazer um beneficio",
  "quero fazer um benefício", "dar entrada", "tenho direito", "como faço", "como faco",
];

function norm(s: string) {
  return (s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}
function matchAny(s: string, kws: string[]) {
  const n = norm(s);
  return kws.some((k) => n.includes(norm(k)));
}

function cleanMessageText(m: any) {
  const raw = (m?.transcription || m?.content || "").toString().trim();
  if (!raw || /^\[.*recebido\]$/i.test(raw)) return "";
  return raw.replace(/^🎙️\s*/, "").trim();
}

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

type Classification = {
  status: "novo" | "em_qualificacao" | "qualificado" | "frio";
  score_delta: number;
  reason: string;
  intent: string;
};

function classifyByRules(text: string): Classification | null {
  if (matchAny(text, KW_QUALIFICADO)) {
    return {
      status: "qualificado",
      score_delta: 30,
      reason: "intenção de contratar/agendar",
      intent: "agendamento_ou_fechamento",
    };
  }
  if (matchAny(text, KW_QUENTE)) {
    return {
      status: "em_qualificacao",
      score_delta: 15,
      reason: "pergunta sobre preço/proposta",
      intent: "preco",
    };
  }
  if (matchAny(text, KW_JURIDICO)) {
    return {
      status: "em_qualificacao",
      score_delta: 15,
      reason: "tema jurídico identificado na mensagem do lead",
      intent: "assunto_juridico",
    };
  }
  if (matchAny(text, KW_FRIO)) {
    return {
      status: "frio",
      score_delta: -10,
      reason: "sinal de desinteresse",
      intent: "desinteresse",
    };
  }
  return null;
}

async function classifyByAi(
  text: string,
  context: string,
): Promise<Classification | null> {
  if (!LOVABLE_API_KEY) return null;
  const prompt = `Você qualifica leads jurídicos a partir de mensagens de WhatsApp.
Contexto da conversa: ${context.slice(0, 800)}
Última mensagem do lead: "${text.slice(0, 400)}"

Responda APENAS um JSON com:
{"status":"novo|em_qualificacao|qualificado|frio","score_delta":-20..30,"intent":"breve descrição","reason":"motivo curto"}

Critérios:
- "qualificado": quer contratar, agendar reunião, fechar
- "em_qualificacao": pede preço, faz perguntas técnicas, demonstra interesse, fala de BPC/LOAS/INSS/autismo/TEA/aposentadoria/desconto indevido/trabalhista/família
- "frio": desinteresse, vai pensar, não responde objetivamente
- "novo": saudação, primeira mensagem genérica

Regra de mídia:
- Se a mensagem veio de áudio, ela já chega transcrita como texto. Nunca classifique como frio só porque houve áudio.
- Ignore mensagens antigas do atendente dizendo que não consegue ouvir áudio; isso era falha técnica antiga e não representa desinteresse do lead.`;
  try {
    const r = await fetch(
      "https://ai.gateway.lovable.dev/v1/chat/completions",
      {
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
      },
    );
    if (!r.ok) return null;
    const j = await r.json();
    const content = j?.choices?.[0]?.message?.content;
    const parsed = JSON.parse(content);
    if (!parsed?.status) return null;
    return parsed as Classification;
  } catch (e) {
    console.error("[auto-qualify] ai error", e);
    return null;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS")
    return new Response(null, { headers: corsHeaders });

  try {
    const body = await req.json();
    const conversation_id: string = body.conversation_id;
    if (!conversation_id) {
      return new Response(
        JSON.stringify({ error: "conversation_id required" }),
        { status: 400, headers: corsHeaders },
      );
    }

    const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

    // Verifica flag global
    const { data: setting } = await supabase
      .from("system_settings")
      .select("value")
      .eq("key", "comercial_auto_qualify")
      .maybeSingle();
    const enabled = normalizeSettingValue(setting?.value)?.enabled !== false;
    if (!enabled) {
      await supabase
        .from("whatsapp_ai_audit_log")
        .insert({
          conversation_id,
          event_type: "auto_qualify:disabled",
          ai_response_attempted: "false",
          metadata: { action: "disabled" },
        })
        .then(
          () => null,
          () => null,
        );
      return new Response(
        JSON.stringify({ skipped: "auto_qualify_disabled" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Pega a conversa
    const { data: conv, error: ce } = await supabase
      .from("whatsapp_conversations")
      .select(
        "id, sector, lead_status, contact_name, contact_phone, ai_disabled, user_id",
      )
      .eq("id", conversation_id)
      .maybeSingle();
    if (ce || !conv) {
      return new Response(JSON.stringify({ error: "conv not found" }), {
        status: 404,
        headers: corsHeaders,
      });
    }
    if (conv.sector !== "comercial") {
      return new Response(JSON.stringify({ skipped: "not_comercial" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    // Mesmo com IA pausada, a QUALIFICAÇÃO/PIPELINE deve continuar lendo mensagens.
    // ai_disabled bloqueia só respostas automáticas, não o Kanban.

    // Última mensagem do contato + histórico curto
    const { data: msgs } = await supabase
      .from("whatsapp_messages")
      .select("content, transcription, message_type, is_from_contact, created_at")
      .eq("conversation_id", conversation_id)
      .order("created_at", { ascending: false })
      .limit(10);
    const lastInbound = (msgs || []).find((m) => m.is_from_contact);
    if (!lastInbound) {
      return new Response(JSON.stringify({ skipped: "no_inbound" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const context = (msgs || [])
      .reverse()
      .map((m) => `${m.is_from_contact ? "Lead" : "Atendente"}: ${cleanMessageText(m)}`)
      .filter((line) => !/nao consigo ouvir|não consigo ouvir|poderia escrever|manda por texto/i.test(line))
      .join("\n");
    const lastInboundText = cleanMessageText(lastInbound);

    // Classifica: regras → IA
    let cls = classifyByRules(lastInboundText);
    let usedAi = false;
    if (!cls) {
      cls = await classifyByAi(lastInboundText, context);
      usedAi = !!cls;
    }
    if (!cls) {
      return new Response(JSON.stringify({ skipped: "unclassified" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Atualiza lead_status só se mudar pra cima ou se status anterior era novo/em_qualificacao
    const order: Record<string, number> = {
      novo: 0,
      frio: 1,
      em_qualificacao: 2,
      qualificado: 3,
    };
    const cur = order[conv.lead_status || "novo"] ?? 0;
    const nxt = order[cls.status] ?? 0;
    const shouldUpdate = nxt >= cur || cls.status === "frio";
    if (shouldUpdate) {
      await supabase
        .from("whatsapp_conversations")
        .update({
          lead_status: cls.status,
          updated_at: new Date().toISOString(),
        })
        .eq("id", conversation_id);
    }

    // Upsert lead em crm_leads (chave: telefone + responsavel = user_id da conversa)
    const phone = (conv.contact_phone || "").replace(/\D/g, "");
    const { data: leadByConversation } = await supabase
      .from("crm_leads")
      .select("id, pontuacao, status")
      .eq("whatsapp_conversation_id", conv.id)
      .maybeSingle();

    let existingLead = leadByConversation;
    if (!existingLead && phone) {
      const { data: leadByPhone } = await supabase
        .from("crm_leads")
        .select("id, pontuacao, status")
        .eq("telefone", phone)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      existingLead = leadByPhone;
    }

    let leadIdForAnalysis: string | null = existingLead?.id ?? null;

    if (existingLead) {
      const newScore = Math.max(
        0,
        Math.min(100, (existingLead.pontuacao || 0) + cls.score_delta),
      );
      await supabase
        .from("crm_leads")
        .update({
          pontuacao: newScore,
          status: cls.status,
          whatsapp_conversation_id: conv.id,
          updated_at: new Date().toISOString(),
        })
        .eq("id", existingLead.id);
    } else {
      const { data: inserted } = await supabase
        .from("crm_leads")
        .insert({
          nome: conv.contact_name || phone || "Lead WhatsApp",
          telefone: phone,
          origem: "whatsapp_comercial",
          status: cls.status,
          etapa: cls.status === "qualificado" ? "qualificado" : "novo_lead",
          pontuacao: Math.max(0, cls.score_delta),
          responsavel_id: conv.user_id,
          created_by: conv.user_id,
          whatsapp_conversation_id: conv.id,
          observacoes: `Auto-criado via WhatsApp. Intent: ${cls.intent}. Motivo: ${cls.reason}`,
        })
        .select("id")
        .maybeSingle();
      leadIdForAnalysis = inserted?.id ?? null;
    }

    // Dispara análise de pipeline (fire-and-forget)
    if (leadIdForAnalysis) {
      fetch(`${SUPABASE_URL}/functions/v1/crm-analyze-lead`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${SERVICE_KEY}`,
        },
        body: JSON.stringify({ leadId: leadIdForAnalysis }),
      }).catch((e) => console.error("[auto-qualify] analyze-lead dispatch failed", e));
    }

    // Logs visíveis no diagnóstico
    await supabase
      .from("whatsapp_ai_audit_log")
      .insert({
        conversation_id,
        contact_phone: conv.contact_phone,
        event_type: `auto_qualify:${cls.status}`,
        ai_response_attempted: String(usedAi),
        metadata: {
          classification: cls,
          used_ai: usedAi,
          updated: shouldUpdate,
        },
      })
      .then(
        () => null,
        () => null,
      );

    await supabase
      .from("agent_logs")
      .insert({
        user_id: conv.user_id,
        conversation_id,
        action: "auto_qualify",
        status: "info",
        details: `${cls.status} (${cls.intent}) — ${cls.reason}${usedAi ? " [IA]" : " [regra]"}`,
        api_name: usedAi ? "lovable-gemini" : "rules",
        api_response: JSON.stringify({
          classification: cls,
          used_ai: usedAi,
          updated: shouldUpdate,
        }),
      } as any)
      .then(
        () => {},
        () => {},
      );

    return new Response(
      JSON.stringify({
        ok: true,
        classification: cls,
        used_ai: usedAi,
        updated: shouldUpdate,
      }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  } catch (e: any) {
    console.error("[comercial-auto-qualify] error", e);
    return new Response(JSON.stringify({ error: e.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
