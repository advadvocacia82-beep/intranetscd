// Relatório automático do CRM (Comercial) enviado para grupo do WhatsApp via Z-API.
// Reutiliza a mesma integração/estrutura de grupos usada nos aniversariantes.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const STAGES: { id: string; label: string; emoji: string }[] = [
  { id: "novo_lead", label: "Novo Lead", emoji: "🟡" },
  { id: "primeiro_contato", label: "Primeiro Contato", emoji: "🟠" },
  { id: "em_qualificacao", label: "Em Qualificação", emoji: "🟠" },
  { id: "qualificado", label: "Qualificado", emoji: "🔵" },
  { id: "encaminhado_humano", label: "Encaminhado p/ Humano", emoji: "🟣" },
  { id: "em_atendimento", label: "Em Atendimento", emoji: "🟢" },
  { id: "agendamento_marcado", label: "Agendamento Marcado", emoji: "📅" },
  { id: "proposta_enviada", label: "Proposta Enviada", emoji: "🧾" },
  { id: "cliente_fechado", label: "Cliente Fechado", emoji: "🟢" },
  { id: "perdido", label: "Perdido / Sem Resposta", emoji: "⚫" },
];

const TZ = "America/Sao_Paulo";

/** partes de data/hora no fuso do escritório */
function zoned(date: Date, tz: string) {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", weekday: "short", hour12: false,
  });
  const p: Record<string, string> = {};
  for (const part of fmt.formatToParts(date)) p[part.type] = part.value;
  const wdMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return {
    ymd: `${p.year}-${p.month}-${p.day}`,
    dmy: `${p.day}/${p.month}/${p.year}`,
    hour: Number(p.hour === "24" ? "0" : p.hour),
    minute: Number(p.minute),
    day: Number(p.day),
    month: p.month,
    year: p.year,
    weekday: wdMap[p.weekday] ?? 0,
  };
}

function fmtDate(iso: string) {
  return zoned(new Date(iso), TZ).dmy;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  try {
    let body: any = {};
    try { body = await req.json(); } catch { /* cron */ }
    const manual = body?.manual === true;

    const { data: cfg } = await supabase
      .from("crm_report_config")
      .select("*")
      .limit(1)
      .maybeSingle();

    const frequency: string = body?.frequency || cfg?.frequency || "diario";
    const groupId: string = body?.groupId || cfg?.group_id || "";
    const groupName: string = body?.groupName || cfg?.group_name || groupId;

    if (!groupId) {
      return new Response(JSON.stringify({ ok: false, error: "Nenhum grupo do WhatsApp configurado" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const now = new Date();
    const z = zoned(now, cfg?.timezone || TZ);

    // ── janela do período ─────────────────────────────────────────────────────
    let periodStart = new Date(now);
    let periodKey = "";
    let periodLabel = "";
    if (frequency === "semanal") {
      periodStart = new Date(now.getTime() - 7 * 86400000);
      periodKey = `${z.ymd}-semanal`;
      periodLabel = `${fmtDate(periodStart.toISOString())} a ${z.dmy}`;
    } else if (frequency === "mensal") {
      periodStart = new Date(now.getTime() - 30 * 86400000);
      periodKey = `${z.year}-${z.month}-mensal`;
      periodLabel = `${fmtDate(periodStart.toISOString())} a ${z.dmy}`;
    } else if (frequency === "diario_leads") {
      periodStart = new Date(`${z.ymd}T00:00:00-03:00`);
      periodKey = `${z.ymd}-leads`;
      periodLabel = z.dmy;
    } else {
      periodStart = new Date(`${z.ymd}T00:00:00-03:00`);
      periodKey = z.ymd;
      periodLabel = z.dmy;
    }

    // ── agendamento (chamada automática do cron) ──────────────────────────────
    if (!manual) {
      if (!cfg?.enabled) {
        return new Response(JSON.stringify({ ok: true, skipped: "desativado" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const [h, m] = String(cfg.send_time || "09:00").split(":").map(Number);
      const nowMin = z.hour * 60 + z.minute;
      const targetMin = (h || 0) * 60 + (m || 0);
      // janela de 59 min após o horário alvo (cron de 30 em 30 min)
      const dueTime = nowMin >= targetMin && nowMin - targetMin <= 59;
      const dueDay =
        frequency === "diario" || frequency === "diario_leads" ? true :
        frequency === "semanal" ? z.weekday === (cfg.weekday ?? 1) :
        z.day === (cfg.month_day ?? 1);
      if (!dueTime || !dueDay) {
        return new Response(JSON.stringify({ ok: true, skipped: "fora do horário agendado" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      // evita disparo duplicado no mesmo período
      const { data: already } = await supabase
        .from("crm_report_log")
        .select("id")
        .eq("frequency", frequency)
        .eq("period_key", periodKey)
        .eq("group_id", groupId)
        .eq("status", "enviado")
        .eq("manual", false)
        .maybeSingle();
      if (already) {
        return new Response(JSON.stringify({ ok: true, skipped: "já enviado neste período" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // ── dados reais do CRM ────────────────────────────────────────────────────
    const { data: leads, error: leadsErr } = await supabase
      .from("crm_leads")
      .select("id, etapa, created_at, updated_at, last_message_at")
      .limit(20000);
    if (leadsErr) throw leadsErr;
    const all = leads || [];

    const byStage: Record<string, number> = {};
    for (const s of STAGES) byStage[s.id] = 0;
    for (const l of all) {
      const key = l.etapa && l.etapa in byStage ? l.etapa : "novo_lead";
      byStage[key] = (byStage[key] || 0) + 1;
    }

    const total = all.length;
    const ativos = all.filter((l) => l.etapa && !["cliente_fechado", "perdido"].includes(l.etapa)).length;
    const fechados = byStage["cliente_fechado"] || 0;

    const startIso = periodStart.toISOString();
    const novosPeriodo = all.filter((l) => l.created_at && l.created_at >= startIso).length;

    const { data: eventos } = await supabase
      .from("crm_pipeline_events")
      .select("tipo, to_stage, lead_id, created_at")
      .gte("created_at", startIso)
      .limit(20000);
    const evs = eventos || [];
    const avancaram = new Set(evs.filter((e) => e.to_stage).map((e) => e.lead_id)).size;
    const paraHumano = new Set(evs.filter((e) => e.to_stage === "encaminhado_humano").map((e) => e.lead_id)).size;
    const fechadosPeriodo = new Set(evs.filter((e) => e.to_stage === "cliente_fechado").map((e) => e.lead_id)).size;
    const perdidosPeriodo = new Set(evs.filter((e) => e.to_stage === "perdido").map((e) => e.lead_id)).size;

    const nowMs = now.getTime();
    const ref = (l: any) => new Date(l.last_message_at || l.updated_at || l.created_at).getTime();
    const abertos = all.filter((l) => l.etapa && !["cliente_fechado", "perdido"].includes(l.etapa));
    const sem24h = abertos.filter((l) => nowMs - ref(l) > 24 * 3600000).length;
    const aguardandoHumano = (byStage["encaminhado_humano"] || 0);
    const parados3d = abertos.filter((l) => nowMs - ref(l) > 3 * 86400000).length;

    const periodoNome = frequency === "semanal" ? "Semanal" : frequency === "mensal" ? "Mensal" : "Diário";

    const msg = [
      `📊 *RELATÓRIO COMERCIAL — SCD ADVOCACIA*`,
      `_${periodoNome}_`,
      ``,
      `📅 Período: ${periodLabel}`,
      ``,
      `👥 Total de leads: ${total}`,
      `🔥 Leads ativos no funil: ${ativos}`,
      `✅ Clientes fechados: ${fechados}`,
      ``,
      `📌 *FUNIL COMERCIAL*`,
      ``,
      ...STAGES.map((s) => `${s.emoji} ${s.label}: ${byStage[s.id] || 0}`),
      ``,
      `📈 *MOVIMENTAÇÃO DO PERÍODO*`,
      ``,
      `• Novos leads recebidos: ${novosPeriodo}`,
      `• Leads que avançaram de etapa: ${avancaram}`,
      `• Leads encaminhados para atendimento humano: ${paraHumano}`,
      `• Clientes fechados: ${fechadosPeriodo}`,
      `• Leads perdidos/descartados: ${perdidosPeriodo}`,
      ``,
      `⚠️ *ATENÇÃO*`,
      ``,
      `• Leads sem movimentação há mais de 24h: ${sem24h}`,
      `• Leads aguardando atendimento humano: ${aguardandoHumano}`,
      `• Leads parados há mais de 3 dias: ${parados3d}`,
      ``,
      `_Gerado automaticamente pelo CRM SCD._`,
    ].join("\n");

    // ── envio via Z-API (mesma integração dos aniversariantes) ────────────────
    const INSTANCE_ID = Deno.env.get("ZAPI_INSTANCE_ID");
    const TOKEN = Deno.env.get("ZAPI_TOKEN");
    const CLIENT_TOKEN = Deno.env.get("ZAPI_CLIENT_TOKEN");
    if (!INSTANCE_ID || !TOKEN || !CLIENT_TOKEN) {
      throw new Error("Credenciais Z-API ausentes");
    }
    const BASE_URL = `https://api.z-api.io/instances/${INSTANCE_ID}/token/${TOKEN}`;

    let status = "enviado";
    let errorMessage: string | null = null;
    try {
      const res = await fetch(`${BASE_URL}/send-text`, {
        method: "POST",
        headers: { "Client-Token": CLIENT_TOKEN, "Content-Type": "application/json" },
        body: JSON.stringify({ phone: groupId, message: msg }),
      });
      const txt = await res.text();
      if (!res.ok) {
        status = "erro";
        errorMessage = `[${res.status}] ${txt}`.slice(0, 500);
        console.error("[crm-report-send] Z-API falhou:", errorMessage);
      }
    } catch (e) {
      status = "erro";
      errorMessage = String(e).slice(0, 500);
      console.error("[crm-report-send] erro de envio:", errorMessage);
    }

    await supabase.from("crm_report_log").insert({
      frequency,
      period_key: periodKey,
      group_id: groupId,
      group_name: groupName,
      status,
      error_message: errorMessage,
      message: msg,
      manual,
    });

    return new Response(
      JSON.stringify({ ok: status === "enviado", status, error: errorMessage, preview: msg }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (e) {
    console.error("[crm-report-send]", e);
    return new Response(JSON.stringify({ ok: false, error: String(e) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
