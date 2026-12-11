import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireApprovedUser } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

type SettingKey =
  | "comercial_auto_agent"
  | "comercial_auto_qualify"
  | "comercial_schedule_forwarding";

const DEFAULT_ATTENDANT_PROMPT = `Você é o Agente de Atendimento Comercial do escritório Dra. Sueli Pereira Dias.
Objetivo: responder leads no WhatsApp com acolhimento, clareza e rapidez.
Regras: responda curto, em português brasileiro, sem juridiquês; identifique necessidade principal; peça nome quando faltar; se a pessoa quiser agendar, confirme que vai encaminhar para a equipe.`;

const DEFAULT_QUALIFY_PROMPT = `Você é o Agente de Qualificação Comercial do escritório Dra. Sueli Pereira Dias.
Objetivo: qualificar leads de forma humana.
Colete, sem parecer formulário: nome, cidade/estado, assunto jurídico, urgência, se há processo/benefício/contrato, melhor horário para contato e preferência de atendimento.`;

function normalizeValue(value: any) {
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

async function ensureDefaultCommercialAgents(supabase: any) {
  let { data: instanceAgent } = await supabase
    .from("whatsapp_agents")
    .select("id")
    .eq("sector", "comercial")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!instanceAgent?.id) {
    const { data: userRow } = await supabase
      .from("profiles")
      .select("user_id")
      .limit(1)
      .maybeSingle();
    const { data: createdAgent, error: createAgentError } = await supabase
      .from("whatsapp_agents")
      .insert({
        user_id: userRow?.user_id,
        name: "WhatsApp Comercial",
        description: "Instância Z-API dedicada ao WhatsApp Comercial.",
        sector: "comercial",
        is_active: true,
        is_default: true,
      })
      .select("id")
      .single();
    if (createAgentError) throw createAgentError;
    instanceAgent = createdAgent;
  }

  const defaults = [
    {
      name: "Atendimento Comercial 24/7",
      description:
        "Responde leads automaticamente e mantém o atendimento inicial ativo.",
      purpose: "atendimento_24_7",
      system_prompt: DEFAULT_ATTENDANT_PROMPT,
      communication_style: "curto, acolhedor e objetivo",
      agent_color: "#2563EB",
      icon_name: "MessageCircle",
      org_role: "atendimento",
    },
    {
      name: "Qualificação Comercial",
      description: "Coleta dados do lead e classifica intenção/urgência.",
      purpose: "qualificacao_lead",
      system_prompt: DEFAULT_QUALIFY_PROMPT,
      communication_style: "consultivo e organizado",
      agent_color: "#16A34A",
      icon_name: "Sparkles",
      org_role: "qualificacao",
    },
    {
      name: "Agendamento Comercial",
      description:
        "Identifica pedidos de agendamento e orienta próximos passos.",
      purpose: "agendamento",
      system_prompt:
        "Você é o agente de agendamento. Quando o lead pedir horário, responda de forma breve informando que a equipe recebeu a solicitação e peça melhor dia/turno se ainda não informado.",
      communication_style: "direto e cordial",
      agent_color: "#F59E0B",
      icon_name: "Calendar",
      org_role: "agendamento",
    },
  ];

  const createdOrFound: Record<string, string> = {};
  for (const agent of defaults) {
    const { data: existing } = await supabase
      .from("whatsapp_ai_agents_pack")
      .select("id,is_active")
      .eq("sector", "comercial")
      .eq("purpose", agent.purpose)
      .maybeSingle();
    if (existing?.id) {
      createdOrFound[agent.purpose] = existing.id;
      continue;
    }
    const { data: inserted, error } = await supabase
      .from("whatsapp_ai_agents_pack")
      .insert({
        instance_agent_id: instanceAgent.id,
        sector: "comercial",
        name: agent.name,
        description: agent.description,
        modelo: "google/gemini-3-flash-preview",
        temperatura: 0.45,
        system_prompt: agent.system_prompt,
        is_active: true,
        purpose: agent.purpose,
        communication_style: agent.communication_style,
        use_emojis: true,
        sign_agent_name: false,
        restrict_to_training: false,
        split_long_messages: true,
        response_delay_seconds: 0,
        agent_color: agent.agent_color,
        icon_name: agent.icon_name,
        org_role: agent.org_role,
        is_public: true,
      })
      .select("id")
      .single();
    if (error) throw error;
    createdOrFound[agent.purpose] = inserted.id;
  }
  return createdOrFound;
}

serve(async (req) => {
  if (req.method === "OPTIONS")
    return new Response(null, { headers: corsHeaders });

  let auth: any;
  try {
    auth = await requireApprovedUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  try {
    const body = await req.json().catch(() => ({}));
    const action = (body?.action || "get").toString();

    if (action === "get") {
      const defaultAgentIds = await ensureDefaultCommercialAgents(supabase);

      const [{ data: settingsRows }, { data: agents }] = await Promise.all([
        supabase
          .from("system_settings")
          .select("key,value")
          .in("key", [
            "comercial_auto_agent",
            "comercial_auto_qualify",
            "comercial_schedule_forwarding",
          ]),
        supabase
          .from("whatsapp_ai_agents_pack")
          .select("id,name,is_active,modelo,sector,purpose,updated_at")
          .eq("sector", "comercial")
          .order("created_at", { ascending: true }),
      ]);

      const settings: Record<string, any> = {
        comercial_auto_agent: {
          enabled: true,
          agent_id: defaultAgentIds.atendimento_24_7 || null,
        },
        comercial_auto_qualify: {
          enabled: true,
          agent_id: defaultAgentIds.qualificacao_lead || null,
        },
        comercial_schedule_forwarding: { enabled: true, phone: "" },
      };
      for (const row of settingsRows || [])
        settings[row.key] = normalizeValue(row.value);

      const activeAgents = (agents || []).filter((a: any) => a.is_active);
      const activeAgentIds = new Set(activeAgents.map((a: any) => a.id));
      const activeByPurpose = (purpose: string) =>
        activeAgents.find((a: any) => a.purpose === purpose)?.id || null;

      if (
        (!settings.comercial_auto_agent?.agent_id ||
          !activeAgentIds.has(settings.comercial_auto_agent.agent_id)) &&
        defaultAgentIds.atendimento_24_7
      ) {
        settings.comercial_auto_agent = {
          ...settings.comercial_auto_agent,
          agent_id:
            activeByPurpose("atendimento_24_7") ||
            activeByPurpose("qualificacao_lead") ||
            activeAgents[0]?.id ||
            defaultAgentIds.atendimento_24_7,
        };
      }
      if (
        (!settings.comercial_auto_qualify?.agent_id ||
          !activeAgentIds.has(settings.comercial_auto_qualify.agent_id)) &&
        defaultAgentIds.qualificacao_lead
      ) {
        settings.comercial_auto_qualify = {
          ...settings.comercial_auto_qualify,
          agent_id:
            activeByPurpose("qualificacao_lead") ||
            activeAgents[0]?.id ||
            defaultAgentIds.qualificacao_lead,
        };
      }

      return new Response(
        JSON.stringify({ ok: true, settings, agents: agents || [] }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    if (action === "set_setting") {
      const key = body?.key as SettingKey;
      if (
        ![
          "comercial_auto_agent",
          "comercial_auto_qualify",
          "comercial_schedule_forwarding",
        ].includes(key)
      ) {
        return new Response(JSON.stringify({ error: "invalid setting key" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data: currentRow } = await supabase
        .from("system_settings")
        .select("value")
        .eq("key", key)
        .maybeSingle();
      const current = normalizeValue(currentRow?.value);
      const next = { ...current, ...(body?.value || {}) };

      const { error } = await supabase.from("system_settings").upsert(
        {
          key,
          value: JSON.stringify(next),
          updated_by: auth.userId,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "key" },
      );
      if (error) throw error;

      return new Response(JSON.stringify({ ok: true, key, value: next }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "toggle_agent") {
      const id = body?.agent_id as string | undefined;
      const isActive = body?.is_active;
      if (!id || typeof isActive !== "boolean") {
        return new Response(
          JSON.stringify({ error: "agent_id and is_active required" }),
          {
            status: 400,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          },
        );
      }

      const { error } = await supabase
        .from("whatsapp_ai_agents_pack")
        .update({ is_active: isActive, updated_at: new Date().toISOString() })
        .eq("id", id)
        .eq("sector", "comercial");
      if (error) throw error;

      return new Response(
        JSON.stringify({ ok: true, agent_id: id, is_active: isActive }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    return new Response(JSON.stringify({ error: "unknown action" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e: any) {
    console.error("comercial-wa-settings error", e);
    return new Response(JSON.stringify({ error: String(e?.message || e) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
