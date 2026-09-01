// Relatório de tarefas para o grupo (manual, automático diário) e por colaborador.
// Sempre gera o relatório na hora do envio — nunca reaproveita conteúdo antigo.
// Modos: { manual: true, groupId? } | { auto: true } (cron) | (sem body = manual da config)
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const TZ = "America/Fortaleza";

/** Data local (Fortaleza) no formato YYYY-MM-DD */
function hojeLocal(d = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

/** Hora local (Fortaleza) em minutos desde 00:00 */
function minutosLocal(d = new Date()): number {
  const p = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(d);
  const [h, m] = p.split(":").map(Number);
  return h * 60 + m;
}

/** Dia da semana local (0=domingo) */
function diaSemanaLocal(d = new Date()): number {
  const nome = new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "short" }).format(d);
  return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(nome);
}

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-service-role-key",
};

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

type Colab = { advbox_user_id: number; nome: string | null };

function buildMessage(overdue: any[], pending: any[], nomePorId: Map<number, string>) {
  const now = new Date();
  const fmtDate = (d: string | null) => (d ? new Date(d).toLocaleDateString("pt-BR", { timeZone: TZ }) : "sem prazo");
  const fmtDaysLate = (d: string) =>
    `${Math.floor((now.getTime() - new Date(d).getTime()) / 86400000)}d atraso`;

  const groupBy = (arr: any[]) => {
    const map: Record<string, any[]> = {};
    for (const t of arr) {
      for (const id of (t.responsible_user_ids || []) as number[]) {
        const nome = nomePorId.get(id) || `ID ${id}`;
        (map[nome] ||= []).push(t);
      }
    }
    return map;
  };
  const overdueByResp = groupBy(overdue);
  const pendingByResp = groupBy(pending);
  const allResps = new Set([...Object.keys(overdueByResp), ...Object.keys(pendingByResp)]);

  let msg = "";
  msg += `━━━━━━━━━━━━━━━━━━━━━━\n`;
  msg += `📊 *RELATÓRIO DE TAREFAS*\n`;
  msg += `📅 ${now.toLocaleDateString("pt-BR", { timeZone: TZ, weekday: "long", day: "2-digit", month: "long", year: "numeric" })}\n`;
  msg += `━━━━━━━━━━━━━━━━━━━━━━\n\n`;
  msg += `📋 *RESUMO GERAL*\n`;
  msg += `├ 🔴 Atrasadas: *${overdue.length}*\n`;
  msg += `├ 🟡 Pendentes: *${pending.length}*\n`;
  msg += `└ 👥 Colaboradores: *${allResps.size}*\n\n`;

  if (overdue.length > 0) {
    msg += `🔴 *TAREFAS ATRASADAS (${overdue.length})*\n─────────────────────\n`;
    for (const [resp, rTasks] of Object.entries(overdueByResp)) {
      msg += `\n👤 *${resp}* — ${rTasks.length} tarefa${rTasks.length > 1 ? "s" : ""}\n`;
      for (const t of rTasks.slice(0, 8)) {
        msg += `  ⚠️ ${t.task || "Tarefa"}\n`;
        msg += `     📁 ${t.customers_display || "—"}\n`;
        msg += `     📅 ${fmtDate(t.date_deadline)} _(${fmtDaysLate(t.date_deadline)})_\n`;
      }
      if (rTasks.length > 8) msg += `  _... e mais ${rTasks.length - 8} tarefas_\n`;
    }
    msg += "\n";
  }

  if (pending.length > 0) {
    msg += `🟡 *TAREFAS PENDENTES (${pending.length})*\n─────────────────────\n`;
    for (const [resp, rTasks] of Object.entries(pendingByResp)) {
      msg += `\n👤 *${resp}* — ${rTasks.length} tarefa${rTasks.length > 1 ? "s" : ""}\n`;
      for (const t of rTasks.slice(0, 8)) {
        msg += `  📌 ${t.task || "Tarefa"}\n`;
        msg += `     📁 ${t.customers_display || "—"}\n`;
        msg += `     📅 Prazo: ${fmtDate(t.date_deadline)}\n`;
      }
      if (rTasks.length > 8) msg += `  _... e mais ${rTasks.length - 8} tarefas_\n`;
    }
    msg += "\n";
  }

  if (overdue.length === 0 && pending.length === 0) {
    msg += "✅ *Parabéns!* Nenhuma tarefa atrasada ou pendente.\n\n";
  }
  msg += `━━━━━━━━━━━━━━━━━━━━━━\n_Relatório gerado automaticamente_`;
  return { msg, resps: allResps.size };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const INSTANCE_ID = Deno.env.get("ZAPI_INSTANCE_ID");
    const TOKEN = Deno.env.get("ZAPI_TOKEN");
    const CLIENT_TOKEN = Deno.env.get("ZAPI_CLIENT_TOKEN");
    if (!INSTANCE_ID || !TOKEN || !CLIENT_TOKEN) {
      return json({ error: "Z-API secrets not configured" }, 500);
    }

    let manual = false, auto = false, manualGroupId = "", manualGroupName = "";
    try {
      const body = await req.json();
      manual = body?.manual === true;
      auto = body?.auto === true;
      manualGroupId = body?.groupId || "";
      manualGroupName = body?.groupName || "";
    } catch { /* sem body */ }

    const hoje = hojeLocal();
    const agoraMin = minutosLocal();

    // ── configs de destino ──
    let configs: any[] = [];
    if (manual && manualGroupId) {
      configs = [{ group_id: manualGroupId, group_name: manualGroupName || manualGroupId, id: null }];
    } else {
      const { data, error } = await supabase.from("weekly_task_report_config").select("*");
      if (error) throw error;
      const todas = data || [];
      if (manual) {
        configs = todas.filter((c: any) => c.group_id);
      } else if (auto) {
        configs = todas.filter((c: any) => {
          if (!c.group_id || !(c.auto_enabled || c.enabled)) return false;
          if (c.last_sent_date === hoje) return false;
          if (c.frequency === "weekly" && (c.day_of_week ?? 1) !== diaSemanaLocal()) return false;
          const [h, m] = String(c.send_time || "09:00").split(":").map(Number);
          return agoraMin >= (h * 60 + (m || 0));
        });
      } else {
        configs = todas.filter((c: any) => c.enabled && c.group_id);
      }
    }

    if (configs.length === 0) return json({ message: "Nenhum destino elegível", sent: 0 });

    // trava anti-duplicidade no mesmo dia (exceto envio manual explícito)
    if (!manual) {
      const { data: logsHoje } = await supabase
        .from("weekly_report_logs")
        .select("group_id, sent_at, status")
        .eq("status", "sent")
        .gte("sent_at", `${hoje}T00:00:00`);
      const jaEnviados = new Set(
        (logsHoje || []).filter((l: any) => hojeLocal(new Date(l.sent_at)) === hoje).map((l: any) => l.group_id),
      );
      const antes = configs.length;
      configs = configs.filter((c: any) => !jaEnviados.has(c.group_id));
      if (configs.length === 0) return json({ message: "Relatório já enviado hoje", sent: 0, skipped: antes });
    }

    // ── sincroniza colaboradores e tarefas antes de gerar ──
    const svcHeaders = { "x-service-role-key": Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")! };
    for (const fn of ["tarefas-colaboradores-sync", "advbox-sync-history"]) {
      try {
        const r = await supabase.functions.invoke(fn, { body: { motivo: "relatorio-tarefas" }, headers: svcHeaders });
        console.log(`${fn}: ${r.error ? `falhou ${r.error.message}` : "ok"}`);
      } catch (e) { console.error(`${fn} falhou`, (e as Error).message); }
    }
    try {
      await supabase.functions.invoke("tarefas-responsaveis-vincular", { body: {}, headers: svcHeaders });
    } catch (e) { console.error("vincular responsáveis", (e as Error).message); }

    // ── colaboradores válidos (ativos nos dois sistemas) ──
    const { data: colabs } = await supabase
      .from("colaboradores_advbox")
      .select("advbox_user_id, nome")
      .eq("ativo", true).eq("advbox_ativo", true).eq("intranet_ativo", true);
    const validos = (colabs || []) as Colab[];
    const idsValidos = new Set(validos.map((c) => c.advbox_user_id));
    const nomePorId = new Map(validos.map((c) => [c.advbox_user_id, c.nome || `ID ${c.advbox_user_id}`]));

    // ── tarefas pendentes vinculadas por ID ──
    const { data: tasks, error: taskErr } = await supabase
      .from("advbox_tarefas_cache")
      .select("*")
      .eq("status", "pending")
      .limit(5000);
    if (taskErr) throw taskErr;

    const validas = (tasks || [])
      .map((t: any) => ({ ...t, responsible_user_ids: (t.responsible_user_ids || []).filter((id: number) => idsValidos.has(id)) }))
      .filter((t: any) => t.responsible_user_ids.length > 0);

    const now = new Date();
    const overdue: any[] = [];
    const pending: any[] = [];
    for (const t of validas) {
      if (t.date_deadline && new Date(t.date_deadline) < now) overdue.push(t);
      else pending.push(t);
    }
    overdue.sort((a, b) => new Date(a.date_deadline).getTime() - new Date(b.date_deadline).getTime());
    pending.sort((a, b) => (a.date_deadline ? new Date(a.date_deadline).getTime() : Infinity)
      - (b.date_deadline ? new Date(b.date_deadline).getTime() : Infinity));

    const { msg } = buildMessage(overdue, pending, nomePorId);

    // ── envio ──
    const BASE_URL = `https://api.z-api.io/instances/${INSTANCE_ID}/token/${TOKEN}`;
    const results: any[] = [];
    for (const cfg of configs) {
      const groupId = cfg.group_id;
      const groupName = cfg.group_name || groupId;
      try {
        const res = await fetch(`${BASE_URL}/send-text`, {
          method: "POST",
          headers: { "Client-Token": CLIENT_TOKEN, "Content-Type": "application/json" },
          body: JSON.stringify({ phone: groupId, message: msg, mentionedList: ["all"] }),
        });
        const data = await res.json();
        const ok = res.ok && !data?.error;

        await supabase.from("weekly_report_logs").insert({
          config_id: cfg.id || null, group_id: groupId, group_name: groupName,
          status: ok ? "sent" : "failed", message_preview: msg.substring(0, 500),
          tasks_overdue: overdue.length, tasks_upcoming: pending.length,
          error_message: ok ? null : JSON.stringify(data),
        });
        if (ok && cfg.id) {
          await supabase.from("weekly_task_report_config").update({ last_sent_date: hoje }).eq("id", cfg.id);
        }

        // Persiste a mensagem na conversa do grupo para permitir apagar pela intranet
        if (ok) {
          try {
            const digits = String(groupId).replace(/\D/g, "");
            const zapiId = data?.messageId || data?.id || null;
            const { data: conv } = await supabase
              .from("whatsapp_conversations")
              .select("id, user_id")
              .eq("contact_phone", digits)
              .order("last_message_at", { ascending: false })
              .limit(1)
              .maybeSingle();
            if (conv?.id && zapiId) {
              await supabase.from("whatsapp_messages").insert({
                conversation_id: conv.id,
                user_id: conv.user_id,
                content: msg,
                is_from_contact: false,
                zapi_message_id: zapiId,
                channel_message_id: zapiId,
              });
              await supabase
                .from("whatsapp_conversations")
                .update({ last_message_at: new Date().toISOString() })
                .eq("id", conv.id);
            }
          } catch (persistErr) {
            console.error("persist report message error:", persistErr);
          }
        }
        results.push({ group: groupName, ok, data });
      } catch (sendErr: any) {
        await supabase.from("weekly_report_logs").insert({
          config_id: cfg.id || null, group_id: groupId, group_name: groupName,
          status: "failed", message_preview: msg.substring(0, 500),
          tasks_overdue: overdue.length, tasks_upcoming: pending.length,
          error_message: sendErr.message || String(sendErr),
        });
        results.push({ group: groupName, ok: false, error: sendErr.message });
      }
    }

    return json({
      sent: results.filter((r) => r.ok).length,
      failed: results.filter((r) => !r.ok).length,
      total_overdue: overdue.length,
      total_upcoming: pending.length,
      colaboradores_validos: validos.length,
      results,
    });
  } catch (error) {
    console.error("report error:", error);
    return json({ error: String(error) }, 500);
  }
});
