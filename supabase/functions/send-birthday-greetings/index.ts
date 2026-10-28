// Envia parabéns diariamente para todos os aniversariantes do dia.
// - Usa exclusivamente a instância ESCRITÓRIO via zapi-send-message.
// - Envia vídeo primeiro e texto depois quando há template com vídeo.
// - Dedup por client_id + sent_date.
// - Registra execução em birthday_daily_runs.
// - Ao final, envia relatório aos grupos configurados (birthday_report_groups).
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { BIRTHDAY_SECTOR } from "../_shared/birthday-routing.ts";
import { getZapiCredentials } from "../_shared/zapi-client.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-service-role-key, x-cron-source",
};

function formatPhone(phone: string): string {
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.startsWith("55") && digits.length >= 12) return digits;
  if (digits.length === 11 || digits.length === 10) return `55${digits}`;
  return digits;
}

function isBirthdayToday(birthdate: string | null | undefined, tz: string): boolean {
  if (!birthdate) return false;
  const nowStr = new Date().toLocaleString("en-US", { timeZone: tz });
  const now = new Date(nowStr);
  let day: number, month: number;
  if (birthdate.includes("/")) {
    const parts = birthdate.split("/");
    day = parseInt(parts[0]); month = parseInt(parts[1]) - 1;
  } else {
    const d = new Date(birthdate);
    day = d.getDate(); month = d.getMonth();
  }
  return month === now.getMonth() && day === now.getDate();
}

const FALLBACK_MESSAGE = `Prezado(a) {{NOME_DO_CLIENTE}},

Hoje é um dia especial! 🎉

O escritório SCD Advocacia & Consultoria Jurídica – Dra. Sueli Pereira Dias deseja a você um feliz aniversário, com muita saúde, paz e conquistas.

Conte sempre conosco!

Atenciosamente,

SCD – Sueli Advocacia Individual`;

async function notifyAdmins(supabase: any, title: string, body: string) {
  try {
    const { data: admins } = await supabase.from("user_roles").select("user_id").eq("role", "admin");
    if (!admins?.length) return;
    const rows = admins.map((a: any) => ({
      user_id: a.user_id,
      type: "birthday_cron_alert",
      title,
      body,
      link: "/juridico/aniversariantes",
      metadata: {},
    }));
    await supabase.from("notifications").insert(rows);
  } catch (e) {
    console.error("[notifyAdmins]", e);
  }
}

function buildReport(params: {
  dateStr: string;
  timeStr: string;
  sentList: Array<{ name: string; phone: string; time: string }>;
  noPhoneList: Array<{ name: string }>;
  failedList: Array<{ name: string; phone: string; error: string }>;
  total: number;
  cfg: any;
}): string {
  const { dateStr, timeStr, sentList, noPhoneList, failedList, total, cfg } = params;

  if (total === 0) {
    return `🎂 RELATÓRIO DIÁRIO DE ANIVERSARIANTES
📅 Data: ${dateStr}

Hoje não há aniversariantes cadastrados.

Relatório gerado automaticamente pela Intranet ScD Advocacia.`;
  }

  let msg = `🎂 RELATÓRIO DIÁRIO DE ANIVERSARIANTES
📅 Data: ${dateStr}
⏰ Horário da execução: ${timeStr}
👥 Total de aniversariantes: ${total}
✅ Mensagens enviadas: ${sentList.length}
⚠️ Sem telefone cadastrado: ${noPhoneList.length}
❌ Falhas no envio: ${failedList.length}
`;

  if (cfg.include_sent !== false && sentList.length) {
    msg += `\n✅ ENVIADOS\n`;
    sentList.forEach((s, i) => {
      msg += `${i + 1}. ${s.name}\nTelefone: ${s.phone}\nHorário: ${s.time}\nStatus: Enviado\n\n`;
    });
  }
  if (cfg.include_no_phone !== false && noPhoneList.length) {
    msg += `\n⚠️ NÃO ENVIADOS — SEM TELEFONE CADASTRADO\n`;
    noPhoneList.forEach((s, i) => {
      msg += `${i + 1}. ${s.name}\nMotivo: telefone não cadastrado no ADVBOX\n\n`;
    });
  }
  if (cfg.include_failures !== false) {
    if (failedList.length) {
      msg += `\n❌ FALHAS DE ENVIO\n`;
      failedList.forEach((s, i) => {
        msg += `${i + 1}. ${s.name}\nTelefone: ${s.phone}\nErro: ${s.error}\n\n`;
      });
    } else {
      msg += `\n❌ FALHAS DE ENVIO\nNenhuma falha registrada.\n`;
    }
  }
  msg += `\nRelatório gerado automaticamente pela Intranet ScD Advocacia.`;
  return msg;
}

async function sendGroupReport(baseUrl: string, clientToken: string, groupId: string, message: string) {
  const res = await fetch(`${baseUrl}/send-text`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Client-Token": clientToken },
    body: JSON.stringify({ phone: groupId, message }),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const { instanceId: INSTANCE_ID, token: TOKEN, clientToken: CLIENT_TOKEN } = getZapiCredentials(BIRTHDAY_SECTOR);

    if (!INSTANCE_ID || !TOKEN || !CLIENT_TOKEN) {
      return new Response(JSON.stringify({ error: "Instância Escritório não configurada" }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(SUPABASE_URL, SERVICE_KEY);
    const body = await req.json().catch(() => ({}));
    const triggeredBy = body?.triggered_by || (req.headers.get("x-cron-source") ? "cron" : "manual");

    const BASE_URL_EARLY = `https://api.z-api.io/instances/${INSTANCE_ID}/token/${TOKEN}`;

    // Short-circuit: teste do relatório para os grupos configurados
    if (body?.test_report === true) {
      const { data: groups } = await supabase
        .from("birthday_report_groups")
        .select("group_id, group_name")
        .eq("active", true);
      const list = (groups || []).filter((g: any) => g.group_id);
      if (list.length === 0) {
        return new Response(
          JSON.stringify({ ok: false, error: "Nenhum grupo selecionado para o relatório." }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      const now = new Date().toLocaleString("pt-BR", { timeZone: "America/Fortaleza" });
      const msg = `🧪 TESTE — Automação de Aniversariantes\n📅 ${now}\n\nEste é um envio de teste do relatório diário. Se você recebeu esta mensagem, a integração com este grupo está funcionando corretamente. ✅\n\nRelatório gerado automaticamente pela Intranet ScD Advocacia.`;
      const results: any[] = [];
      for (const g of list) {
        const r = await sendGroupReport(BASE_URL_EARLY, CLIENT_TOKEN!, g.group_id, msg);
        results.push({ group_id: g.group_id, group_name: g.group_name, ok: r.ok, status: r.status });
        await new Promise((r) => setTimeout(r, 1200));
      }
      return new Response(
        JSON.stringify({ ok: true, test_report: true, groups: results }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // 0) Configurações
    const { data: cfgRow } = await supabase
      .from("birthday_automation_settings")
      .select("*")
      .limit(1)
      .maybeSingle();
    const cfg = cfgRow || {
      auto_enabled: true, timezone: "America/Fortaleza", report_enabled: true,
      report_when_empty: true, include_sent: true, include_no_phone: true, include_failures: true,
    };

    if (triggeredBy === "cron" && cfg.auto_enabled === false) {
      return new Response(JSON.stringify({ skipped: true, reason: "auto_disabled" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const tz = cfg.timezone || "America/Fortaleza";
    const nowTz = new Date(new Date().toLocaleString("en-US", { timeZone: tz }));
    const today = nowTz.toISOString().split("T")[0];
    const dateStr = nowTz.toLocaleDateString("pt-BR");
    const timeStr = nowTz.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

    // Cria run
    const { data: runRow } = await supabase
      .from("birthday_daily_runs")
      .insert({ run_date: today, triggered_by: triggeredBy, status: "running" })
      .select()
      .single();
    const runId = runRow?.id;

    const BASE_URL = `https://api.z-api.io/instances/${INSTANCE_ID}/token/${TOKEN}`;

    // 1) Status
    const statusRes = await fetch(`${BASE_URL}/status`, {
      headers: { "Client-Token": CLIENT_TOKEN, "Content-Type": "application/json" },
    });
    const statusData = await statusRes.json().catch(() => ({}));
    const connected = statusData?.connected === true || statusData?.status === "connected";
    if (!connected) {
      await supabase.from("birthday_daily_runs").update({
        status: "failed", finished_at: new Date().toISOString(),
        details: { error: "instance_disconnected", statusData },
      }).eq("id", runId);
      await notifyAdmins(supabase, "🚨 Aniversariantes: instância WhatsApp Escritório desconectada",
        "O cron diário não conseguiu rodar porque a instância Escritório está desconectada.");
      return new Response(
        JSON.stringify({ error: "Instância Escritório do WhatsApp está desconectada.", status: statusData }),
        { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // 2) Template padrão
    const { data: tpl } = await supabase
      .from("birthday_message_templates")
      .select("message, video_url")
      .eq("is_default", true)
      .maybeSingle();
    const messageTemplate = tpl?.message || FALLBACK_MESSAGE;
    const videoUrl = tpl?.video_url || null;

    // 3) Aniversariantes do dia — força refresh do cache advbox_birthdays antes de ler
    //    (garante que qualquer cliente novo/atualizado no ADVBox seja considerado)
    try {
      const syncRes = await fetch(`${SUPABASE_URL}/functions/v1/sync-advbox-birthdays`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${SERVICE_KEY}`,
          apikey: SERVICE_KEY,
        },
        body: "{}",
      });
      const syncData = await syncRes.json().catch(() => ({}));
      console.log(`[birthday] sync-advbox-birthdays status=${syncRes.status} upserted=${syncData?.upserted ?? "?"}`);
    } catch (e) {
      console.error("[birthday] sync-advbox-birthdays falhou (seguindo com cache atual):", e);
    }

    // Filtro server-side por DD/MM (evita default 1000-row cap do PostgREST).
    const dd = String(nowTz.getDate()).padStart(2, "0");
    const mm = String(nowTz.getMonth() + 1).padStart(2, "0");
    const { data: birthdays, error: bdErr } = await supabase
      .from("advbox_birthdays")
      .select("advbox_id, customer_name, whatsapp, phone, birth_date, birth_date_raw")
      .like("birth_date_raw", `${dd}/${mm}/%`)
      .limit(2000);
    if (bdErr) console.error("[birthday] select advbox_birthdays erro:", bdErr);

    const todayList = (birthdays || []).filter((c: any) => {
      const raw = c.birth_date_raw || (c.birth_date ? c.birth_date.split("-").reverse().join("/") : null);
      return isBirthdayToday(raw, tz);
    });

    // 4) Dedup
    const ids = todayList.map((c: any) => c.advbox_id).filter(Boolean);
    let alreadySent = new Set<number>();
    if (ids.length > 0) {
      const { data: logs } = await supabase
        .from("birthday_greetings_log")
        .select("client_id")
        .eq("sent_date", today)
        .eq("status", "sent")
        .in("client_id", ids);
      if (logs) alreadySent = new Set(logs.map((l: any) => l.client_id));
    }

    const sentList: Array<{ name: string; phone: string; time: string }> = [];
    const noPhoneList: Array<{ name: string }> = [];
    const failedList: Array<{ name: string; phone: string; error: string }> = [];
    let sentCount = 0, failCount = 0, noPhoneCount = 0, skippedCount = 0;

    // Invoca zapi-send-message com retry em 502/503/504 e erros de rede.
    async function invokeWithRetry(payload: any, maxAttempts = 4) {
      let lastErr = "";
      let lastStatus = 0;
      let lastData: any = null;
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 45000);
          const res = await fetch(`${SUPABASE_URL}/functions/v1/zapi-send-message`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Authorization": `Bearer ${SERVICE_KEY}`,
              "apikey": SERVICE_KEY,
              "x-service-role-key": SERVICE_KEY,
            },
            body: JSON.stringify(payload),
            signal: controller.signal,
          }).finally(() => clearTimeout(timer));
          const data = await res.json().catch(() => ({}));
          lastStatus = res.status;
          lastData = data;
          // 502/503/504 do gateway → retry
          if ([502, 503, 504].includes(res.status) && attempt < maxAttempts) {
            const wait = 1500 * attempt;
            console.log(`[birthday] HTTP ${res.status} tentativa ${attempt}, aguardando ${wait}ms`);
            await new Promise((r) => setTimeout(r, wait));
            continue;
          }
          return { ok: res.ok, status: res.status, data };
        } catch (e: any) {
          lastErr = String(e?.message || e);
          console.error(`[birthday] fetch erro tentativa ${attempt}:`, lastErr);
          if (attempt < maxAttempts) {
            await new Promise((r) => setTimeout(r, 1500 * attempt));
            continue;
          }
        }
      }
      return { ok: false, status: lastStatus || 0, data: lastData || { error: lastErr || "network_error" } };
    }

    for (const client of todayList) {
      const clientId = Number(client.advbox_id);
      const name = client.customer_name || "Cliente";

      if (alreadySent.has(clientId)) {
        skippedCount++;
        continue;
      }

      const rawPhone = client.whatsapp || client.phone;
      if (!rawPhone) {
        noPhoneCount++;
        noPhoneList.push({ name });
        await supabase.from("birthday_greetings_log").insert({
          client_name: name, client_phone: "N/A", client_id: clientId,
          sent_date: today, status: "no_phone",
          error_message: "Sem telefone cadastrado", sent_type: "automatic",
        });
        continue;
      }

      const phone = formatPhone(rawPhone);
      const firstName = name.split(" ")[0];
      const age = client.birth_date
        ? Math.max(0, new Date().getFullYear() - new Date(client.birth_date).getFullYear())
        : "";
      const msg = messageTemplate
        .replace(/\{\{NOME_DO_CLIENTE\}\}/g, name)
        .replace(/\{\{nome\}\}/g, name)
        .replace(/\{\{primeiro_nome\}\}/g, firstName)
        .replace(/\{\{data_nascimento\}\}/g, client.birth_date_raw || "")
        .replace(/\{\{data_aniversario\}\}/g, today)
        .replace(/\{\{DATA\}\}/g, today)
        .replace(/\{\{idade\}\}/g, String(age))
        .replace(/\{\{escritorio\}\}/g, "SCD Advocacia");

      const invokeRes = await invokeWithRetry({
        phone, content: msg,
        sector: BIRTHDAY_SECTOR,
        messageType: videoUrl ? "video" : "text",
        ...(videoUrl ? { fileUrl: videoUrl } : {}),
        birthdayLog: {
          clientId, clientName: name, clientPhone: phone,
          sentBy: null, sentType: "automatic",
        },
      });

      const nowTimeStr = new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: tz });
      if (invokeRes.ok) {
        sentCount++;
        sentList.push({ name, phone, time: nowTimeStr });
      } else if (invokeRes.status === 409) {
        skippedCount++;
      } else {
        failCount++;
        const errMsg = invokeRes.data?.error
          || (invokeRes.status ? `HTTP ${invokeRes.status}` : "Erro de rede/gateway");
        failedList.push({ name, phone, error: errMsg });
        // Garante log mesmo quando o zapi-send-message caiu antes de logar (ex.: 502)
        try {
          const { data: existingLog } = await supabase
            .from("birthday_greetings_log")
            .select("id")
            .eq("client_id", clientId)
            .eq("sent_date", today)
            .in("status", ["sent", "failed"])
            .maybeSingle();
          if (!existingLog) {
            await supabase.from("birthday_greetings_log").insert({
              client_name: name, client_phone: phone, client_id: clientId,
              sent_date: today, status: "failed",
              error_message: errMsg.slice(0, 1000),
              sent_type: "automatic",
            });
          }
        } catch (e) {
          console.error("[birthday] fallback log insert falhou", e);
        }
      }
      await new Promise((r) => setTimeout(r, 2500));
    }

    // 5) Relatório para grupos
    let reportSent = false;
    let reportGroupIds: string[] = [];
    if (cfg.report_enabled !== false && (todayList.length > 0 || cfg.report_when_empty !== false)) {
      const { data: groups } = await supabase
        .from("birthday_report_groups")
        .select("group_id")
        .eq("active", true);
      reportGroupIds = (groups || []).map((g: any) => g.group_id).filter(Boolean);

      if (reportGroupIds.length > 0) {
        const report = buildReport({
          dateStr, timeStr, sentList, noPhoneList, failedList,
          total: todayList.length, cfg,
        });
        for (const gid of reportGroupIds) {
          try {
            await sendGroupReport(BASE_URL, CLIENT_TOKEN, gid, report);
            await new Promise((r) => setTimeout(r, 1500));
          } catch (e) {
            console.error("[report-group-send]", gid, e);
          }
        }
        reportSent = true;
      }
    }

    // 6) Finaliza run
    await supabase.from("birthday_daily_runs").update({
      status: failCount > 0 ? "completed_with_failures" : "completed",
      finished_at: new Date().toISOString(),
      total_found: todayList.length,
      total_sent: sentCount,
      total_no_phone: noPhoneCount,
      total_failed: failCount,
      report_sent: reportSent,
      report_group_ids: reportGroupIds,
      details: { skipped: skippedCount },
    }).eq("id", runId);

    if (failCount > 0) {
      await notifyAdmins(supabase, `⚠️ Aniversariantes: ${failCount} envio(s) falharam hoje`,
        `Total: ${todayList.length} · Enviados: ${sentCount} · Falhas: ${failCount} · Sem telefone: ${noPhoneCount}.`);
    }

    return new Response(
      JSON.stringify({
        total: todayList.length,
        sent: sentCount,
        failures: failCount,
        no_phone: noPhoneCount,
        skipped: skippedCount,
        report_sent: reportSent,
        report_group_count: reportGroupIds.length,
        run_id: runId,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (error) {
    console.error("[send-birthday-greetings]", error);
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
