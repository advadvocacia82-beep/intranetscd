// crm-sync-from-whatsapp
// Cria/atualiza lead no CRM a partir de uma mensagem do WhatsApp Comercial.
// Idempotente. Respeita manual_override_at (regra de ouro).
//
// Body: { conversation_id: string, message_id?: string }
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Heurística de etapa baseada em sinais
type Stage =
  | "novo_lead" | "primeiro_contato" | "qualificacao" | "qualificado"
  | "aguardando_agendamento" | "agendado" | "em_atendimento_humano"
  | "proposta_enviada" | "fechado_ganho" | "fechado_perdido";

const STAGE_ORDER: Stage[] = [
  "novo_lead","primeiro_contato","qualificacao","qualificado",
  "aguardando_agendamento","agendado","em_atendimento_humano",
  "proposta_enviada","fechado_ganho","fechado_perdido",
];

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

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  let body: any = {};
  try { body = await req.json(); } catch {}
  const conversationId: string | undefined = body?.conversation_id;
  if (!conversationId) {
    return new Response(JSON.stringify({ error: "conversation_id required" }), {
      status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // 1) Carrega conversa
  const { data: conv, error: convErr } = await supabase
    .from("whatsapp_conversations")
    .select("id, contact_phone, contact_name, profile_picture_url, sector, ai_disabled, last_message_at, unread_count, conversation_state, user_id")
    .eq("id", conversationId).maybeSingle();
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

  // 2) Última mensagem inbound + qualquer outbound para detectar handoff
  const { data: lastMsgs } = await supabase
    .from("whatsapp_messages")
    .select("id, content, is_from_contact, is_ai_response, created_at")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: false })
    .limit(20);

  const lastInbound = lastMsgs?.find((m: any) => m.is_from_contact);
  const hasBotReply = lastMsgs?.some((m: any) => !m.is_from_contact && m.is_ai_response) ?? false;
  const hasHumanReply = lastMsgs?.some((m: any) => !m.is_from_contact && !m.is_ai_response) ?? false;
  const handoffSent = !!(conv.conversation_state as any)?.handoff_sent_at;

  const phone = conv.contact_phone;
  const inboundText = lastInbound?.content || "";
  const extractedName = extractName(inboundText);
  const finalName = conv.contact_name || extractedName || null;

  // 3) Upsert lead por telefone
  let leadId: string | null = null;
  let previousStage: Stage = "novo_lead";
  let manualOverrideAt: string | null = null;

  const { data: existingLead } = await supabase
    .from("crm_leads")
    .select("id, nome, etapa, manual_override_at, profile_picture_url")
    .eq("telefone", phone).maybeSingle();

  if (existingLead) {
    leadId = existingLead.id;
    previousStage = (existingLead.etapa as Stage) || "novo_lead";
    manualOverrideAt = existingLead.manual_override_at;
  } else {
    // Pegar um user_id válido (admin) para created_by
    const { data: admin } = await supabase
      .from("user_roles").select("user_id").eq("role", "admin").limit(1).maybeSingle();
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
        last_message_at: lastInbound?.created_at || conv.last_message_at,
        last_message_preview: inboundText.slice(0, 200),
        created_by: createdBy,
      })
      .select("id").single();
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

  // 4) Decide nova etapa (respeitando override manual recente <24h)
  const overrideRecent = manualOverrideAt
    && (Date.now() - new Date(manualOverrideAt).getTime() < 24 * 3600 * 1000);

  let nextStage: Stage = previousStage;
  if (!overrideRecent) {
    if (handoffSent) nextStage = "aguardando_agendamento";
    else if (hasHumanReply) nextStage = "em_atendimento_humano";
    else if (finalName && inboundText.length > 20) nextStage = "qualificacao";
    else if (hasBotReply) nextStage = "primeiro_contato";
    else nextStage = "novo_lead";

    // Não regredir
    if (STAGE_ORDER.indexOf(nextStage) < STAGE_ORDER.indexOf(previousStage)
        && !["fechado_perdido","fechado_ganho"].includes(previousStage)) {
      nextStage = previousStage;
    }
  }

  // 5) Update lead
  const patch: any = {
    last_message_at: lastInbound?.created_at || conv.last_message_at,
    last_message_preview: inboundText.slice(0, 200),
    whatsapp_conversation_id: conv.id,
    updated_at: new Date().toISOString(),
  };
  if (finalName && (!existingLead?.nome || existingLead.nome === "Lead sem nome")) patch.nome = finalName;
  if (conv.profile_picture_url && !existingLead?.profile_picture_url) patch.profile_picture_url = conv.profile_picture_url;
  if (nextStage !== previousStage) patch.etapa = nextStage;

  await supabase.from("crm_leads").update(patch).eq("id", leadId);

  // Atualiza nome na conversa se descobrimos
  if (extractedName && !conv.contact_name) {
    await supabase.from("whatsapp_conversations")
      .update({ contact_name: extractedName }).eq("id", conv.id);
  }

  // 6) Eventos
  const events: any[] = [{
    lead_id: leadId, tipo: "message_received",
    payload: { preview: inboundText.slice(0, 120), at: lastInbound?.created_at },
  }];
  if (nextStage !== previousStage) {
    events.push({
      lead_id: leadId, tipo: "stage_updated_auto",
      from_stage: previousStage, to_stage: nextStage,
      payload: { reason: handoffSent ? "handoff" : hasHumanReply ? "human_reply" : hasBotReply ? "bot_reply" : "inbound" },
    });
  }
  if (extractedName) {
    events.push({ lead_id: leadId, tipo: "name_detected", payload: { name: extractedName } });
  }
  if (events.length) await supabase.from("crm_pipeline_events").insert(events);

  return new Response(JSON.stringify({
    ok: true, lead_id: leadId, previous_stage: previousStage, stage: nextStage,
    name: finalName, override_respected: overrideRecent,
  }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
});
