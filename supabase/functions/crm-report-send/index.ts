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

    // ── RELATÓRIO DIÁRIO DE LEADS ─────────────────────────────────────────────
    let dailyMsg: string | null = null;
    const stats: { leads_novos: number | null; respondidos: number | null; nao_respondidos: number | null } =
      { leads_novos: null, respondidos: null, nao_respondidos: null };

    if (frequency === "diario_leads") {
      const dayStartIso = new Date(`${z.ymd}T00:00:00-03:00`).toISOString();
      const dayEndIso = new Date(`${z.ymd}T23:59:59-03:00`).toISOString();

      const { data: todayLeads, error: tlErr } = await supabase
        .from("crm_leads")
        .select("id, nome, telefone, created_at, whatsapp_conversation_id")
        .gte("created_at", dayStartIso)
        .lte("created_at", dayEndIso)
        .order("created_at", { ascending: true })
        .limit(5000);
      if (tlErr) throw tlErr;
      const novos = todayLeads || [];

      // conversas vinculadas ao lead (campo direto + vínculo reverso)
      const convByLead = new Map<string, Set<string>>();
      const addConv = (leadId: string, convId?: string | null) => {
        if (!convId) return;
        if (!convByLead.has(leadId)) convByLead.set(leadId, new Set());
        convByLead.get(leadId)!.add(convId);
      };
      for (const l of novos) addConv(l.id, l.whatsapp_conversation_id as string | null);
      if (novos.length) {
        const ids = novos.map((l) => l.id);
        for (let i = 0; i < ids.length; i += 200) {
          const { data: convs } = await supabase
            .from("whatsapp_conversations")
            .select("id, lead_id")
            .in("lead_id", ids.slice(i, i + 200));
          for (const c of convs || []) addConv(c.lead_id as string, c.id as string);
        }
      }

      // mensagens reais das conversas (do dia)
      const allConvIds = [...new Set([...convByLead.values()].flatMap((s) => [...s]))];
      const msgsByConv = new Map<string, { from_contact: boolean; at: number }[]>();
      for (let i = 0; i < allConvIds.length; i += 150) {
        const { data: msgs } = await supabase
          .from("whatsapp_messages")
          .select("conversation_id, is_from_contact, created_at")
          .in("conversation_id", allConvIds.slice(i, i + 150))
          .gte("created_at", dayStartIso)
          .order("created_at", { ascending: true })
          .limit(20000);
        for (const m of msgs || []) {
          const arr = msgsByConv.get(m.conversation_id as string) || [];
          arr.push({ from_contact: !!m.is_from_contact, at: new Date(m.created_at as string).getTime() });
          msgsByConv.set(m.conversation_id as string, arr);
        }
      }

      type LeadRow = { label: string; tel: string; chegada: string; resposta: string | null; mins: number | null };
      const respondidosList: LeadRow[] = [];
      const pendentes: LeadRow[] = [];
      const tempos: number[] = [];

      const fmt = (ms: number, withDate = false) =>
        new Intl.DateTimeFormat("pt-BR", {
          timeZone: cfg?.timezone || TZ,
          ...(withDate ? { day: "2-digit", month: "2-digit" } : {}),
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        }).format(new Date(ms));

      for (const l of novos) {
        const events = [...(convByLead.get(l.id) || [])]
          .flatMap((cid) => msgsByConv.get(cid) || [])
          .sort((a, b) => a.at - b.at);
        const firstInbound = events.find((e) => e.from_contact)?.at ?? new Date(l.created_at as string).getTime();
        const firstReply = events.find((e) => !e.from_contact && e.at >= firstInbound)?.at;
        const nome = (l.nome || "").trim();
        const label = nome && !/^cliente|^lead|^sem nome/i.test(nome) ? nome : (l.telefone || "Sem identificação");
        const tel = (l.telefone || "").trim();
        const chegada = fmt(new Date(l.created_at as string).getTime(), true);
        if (firstReply) {
          const mins = Math.max(0, Math.round((firstReply - firstInbound) / 60000));
          tempos.push(mins);
          respondidosList.push({ label, tel, chegada, resposta: fmt(firstReply, true), mins });
        } else {
          pendentes.push({ label, tel, chegada, resposta: null, mins: null });
        }
      }

      const respondidos = respondidosList.length;
      const total = novos.length;
      const naoRespondidos = total - respondidos;
      const taxa = total ? Math.round((respondidos / total) * 100) : 0;
      const tempoMedio = tempos.length ? Math.round(tempos.reduce((a, b) => a + b, 0) / tempos.length) : null;

      stats.leads_novos = total;
      stats.respondidos = respondidos;
      stats.nao_respondidos = naoRespondidos;

      const line = (r: LeadRow) =>
        `• *${r.label}*${r.tel ? ` (${r.tel})` : ""}\n   🕐 Chegou: ${r.chegada}` +
        (r.resposta ? `\n   ✅ Respondido: ${r.resposta} (${r.mins} min)` : `\n   ❌ Sem resposta`);

      dailyMsg = [
        `📊 *RELATÓRIO DIÁRIO DE LEADS — SCD ADVOCACIA*`,
        ``,
        `📅 Data: ${periodLabel}`,
        ``,
        `👥 Novos leads recebidos hoje: ${total}`,
        `✅ Leads respondidos: ${respondidos}`,
        `❌ Leads ainda não respondidos: ${naoRespondidos}`,
        `📈 Taxa de resposta: ${taxa}%`,
        `⏱️ Tempo médio para primeira resposta: ${tempoMedio === null ? "—" : `${tempoMedio} minutos`}`,
        ``,
        ...(respondidosList.length
          ? [
              `✅ *LEADS RESPONDIDOS*`,
              ``,
              ...respondidosList.slice(0, 40).map(line),
              ...(respondidosList.length > 40 ? [`• ... e mais ${respondidosList.length - 40}`] : []),
              ``,
            ]
          : []),
        ...(pendentes.length
          ? [
              `❌ *LEADS NÃO RESPONDIDOS*`,
              ``,
              ...pendentes.slice(0, 40).map(line),
              ...(pendentes.length > 40 ? [`• ... e mais ${pendentes.length - 40}`] : []),
            ]
          : [`✅ Todos os novos leads de hoje foram respondidos.`]),
        ``,
        `_Gerado automaticamente pelo CRM SCD._`,
      ].join("\n");
    }



    // ── dados reais do CRM ────────────────────────────────────────────────────
    // Paginado: o banco devolve no máximo 1000 linhas por consulta.
    const all: any[] = [];
    for (let de = 0; ; de += 1000) {
      const { data: pag, error: leadsErr } = await supabase
        .from("crm_leads")
        .select("id, etapa, created_at, updated_at, last_message_at")
        .order("id", { ascending: true })
        .range(de, de + 999);
      if (leadsErr) throw leadsErr;
      all.push(...(pag || []));
      if (!pag || pag.length < 1000) break;
    }

    // Etapas do funil vêm do banco (as mesmas do CRM); a lista fixa fica só de reserva.
    const { data: etapasDb } = await supabase
      .from("crm_pipeline_stages").select("slug, name, emoji, position").eq("is_active", true).order("position");
    const ETAPAS = (etapasDb && etapasDb.length)
      ? (etapasDb as any[]).map((e) => ({ id: e.slug, label: e.name, emoji: e.emoji || "•" }))
      : STAGES;
    const FECHADOS = ["contrato_assinado", "protocolado_inss", "cliente_fechado"];
    const ENCERRADOS = [...FECHADOS, "desqualificado", "reativacao", "perdido"];

    const byStage: Record<string, number> = {};
    for (const s of ETAPAS) byStage[s.id] = 0;
    for (const l of all) {
      const key = l.etapa && l.etapa in byStage ? l.etapa : (ETAPAS[0]?.id || "novo_lead");
      byStage[key] = (byStage[key] || 0) + 1;
    }

    const total = all.length;
    const ativos = all.filter((l) => l.etapa && !ENCERRADOS.includes(l.etapa)).length;
    const fechados = FECHADOS.reduce((s2, k) => s2 + (byStage[k] || 0), 0);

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
    const fechadosPeriodo = new Set(evs.filter((e) => FECHADOS.includes(e.to_stage)).map((e) => e.lead_id)).size;
    const perdidosPeriodo = new Set(evs.filter((e) => ["perdido", "desqualificado", "reativacao"].includes(e.to_stage)).map((e) => e.lead_id)).size;
    const emFollowup = ["followup_1", "followup_2", "followup_3"].reduce((s2, k) => s2 + (byStage[k] || 0), 0);

    const nowMs = now.getTime();
    const ref = (l: any) => new Date(l.last_message_at || l.updated_at || l.created_at).getTime();
    const abertos = all.filter((l) => l.etapa && !ENCERRADOS.includes(l.etapa));
    const sem24h = abertos.filter((l) => nowMs - ref(l) > 24 * 3600000).length;
    const parados3d = abertos.filter((l) => nowMs - ref(l) > 3 * 86400000).length;

    const periodoNome = frequency === "semanal" ? "Semanal" : frequency === "mensal" ? "Mensal" : "Diário";

    const fullMsg = [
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
      ...ETAPAS.map((s) => `${s.emoji} ${s.label}: ${byStage[s.id] || 0}`),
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
      `• Leads em follow-up (pararam de responder): ${emFollowup}`,
      `• Leads parados há mais de 3 dias: ${parados3d}`,
      ``,
      `_Gerado automaticamente pelo CRM SCD._`,
    ].join("\n");

    const msg = dailyMsg ?? fullMsg;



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
      leads_novos: stats.leads_novos,
      respondidos: stats.respondidos,
      nao_respondidos: stats.nao_respondidos,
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
