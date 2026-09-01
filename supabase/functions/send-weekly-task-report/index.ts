import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const TZ = "America/Fortaleza";

/** Data local (Fortaleza) no formato YYYY-MM-DD */
function hojeLocal(d = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

const norm = (s: string) =>
  (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const INSTANCE_ID = Deno.env.get("ZAPI_INSTANCE_ID");
    const TOKEN = Deno.env.get("ZAPI_TOKEN");
    const CLIENT_TOKEN = Deno.env.get("ZAPI_CLIENT_TOKEN");

    if (!INSTANCE_ID || !TOKEN || !CLIENT_TOKEN) {
      console.error("Z-API secrets not configured");
      return new Response(JSON.stringify({ error: "Z-API secrets not configured" }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Parse body for manual mode
    let manual = false;
    let manualGroupId = "";
    let manualGroupName = "";
    try {
      const body = await req.json();
      manual = body?.manual === true;
      manualGroupId = body?.groupId || "";
      manualGroupName = body?.groupName || "";
      console.log("Request body:", JSON.stringify(body));
    } catch { /* no body = cron call */ }

    console.log(`Mode: ${manual ? "MANUAL" : "AUTOMATIC"}`);

    // Get configs - for manual mode, don't require enabled=true
    let configs: any[] = [];
    if (manual && manualGroupId) {
      // Manual: use the provided group directly
      configs = [{ group_id: manualGroupId, group_name: manualGroupName || manualGroupId, id: null }];
      console.log("Manual mode with group:", manualGroupId);
    } else {
      // Automatic: only enabled configs
      const { data, error: cfgErr } = await supabase
        .from("weekly_task_report_config")
        .select("*")
        .eq("enabled", true);
      if (cfgErr) throw cfgErr;
      configs = data || [];
      console.log(`Found ${configs.length} enabled configs`);
    }

    if (configs.length === 0) {
      console.log("No active configs found");
      return new Response(JSON.stringify({ message: "No active configs", sent: 0 }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Atualiza o cache antes de montar o relatório (evita enviar dado antigo)
    try {
      const rs = await supabase.functions.invoke("advbox-sync-history", { body: { motivo: "relatorio-tarefas" } });
      console.log("Resync cache antes do relatório:", rs.error ? `falhou: ${rs.error.message}` : "ok");
    } catch (e) {
      console.error("Resync cache falhou (segue com cache atual):", (e as Error).message);
    }

    // Colaboradores válidos (ativos) — só tarefas deles entram no relatório
    const { data: colabs } = await supabase
      .from("colaboradores_advbox")
      .select("nome, ativo")
      .eq("ativo", true);
    const nomesAtivos = new Set((colabs || []).map((c: any) => norm(c.nome || "")).filter(Boolean));
    console.log(`Colaboradores ativos: ${nomesAtivos.size}`);

    // Idempotência: no modo automático, não reenvia se já houve envio hoje
    const hoje = hojeLocal();
    if (!manual) {
      const { data: enviadosHoje } = await supabase
        .from("weekly_report_logs")
        .select("group_id, sent_at, status")
        .eq("status", "sent")
        .gte("sent_at", `${hoje}T00:00:00`);
      const jaEnviados = new Set(
        (enviadosHoje || []).filter((l: any) => hojeLocal(new Date(l.sent_at)) === hoje).map((l: any) => l.group_id),
      );
      const antes = configs.length;
      configs = configs.filter((c: any) => !jaEnviados.has(c.group_id));
      console.log(`Idempotência: ${antes - configs.length} grupo(s) já receberam o relatório hoje (${hoje})`);
      if (configs.length === 0) {
        return new Response(JSON.stringify({ message: "Relatório já enviado hoje", sent: 0, skipped: antes }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // Get all pending tasks from cache
    // Get ALL pending tasks (overdue + pending)
    const { data: tasks, error: taskErr } = await supabase
      .from("advbox_tarefas_cache")
      .select("*")
      .eq("status", "pending")
      .limit(5000);

    if (taskErr) throw taskErr;
    console.log(`Found ${(tasks || []).length} pending tasks`);

    // Só tarefas de responsáveis que são colaboradores ativos
    const tarefasValidas = nomesAtivos.size
      ? (tasks || []).filter((t: any) => {
          const resp = norm(t.responsible || "");
          if (!resp) return false;
          return resp.split(/[,;\/]+/).some((nome) => nomesAtivos.has(nome.trim()));
        })
      : (tasks || []);
    console.log(`Tarefas de colaboradores ativos: ${tarefasValidas.length}`);

    const now = new Date();
    const overdue: any[] = [];
    const pendingTasks: any[] = [];

    for (const t of tarefasValidas) {
      if (!t.date_deadline) {
        pendingTasks.push(t);
        continue;
      }
      const dl = new Date(t.date_deadline);
      if (dl < now) {
        overdue.push(t);
      } else {
        pendingTasks.push(t);
      }
    }

    // Sort by deadline
    overdue.sort((a, b) => new Date(a.date_deadline).getTime() - new Date(b.date_deadline).getTime());
    pendingTasks.sort((a, b) => {
      const da = a.date_deadline ? new Date(a.date_deadline).getTime() : Infinity;
      const db = b.date_deadline ? new Date(b.date_deadline).getTime() : Infinity;
      return da - db;
    });

    console.log(`Overdue: ${overdue.length}, Pending: ${pendingTasks.length}`);

    // Group by responsible
    const groupBy = (arr: any[]) => {
      const map: Record<string, any[]> = {};
      for (const t of arr) {
        const resp = (t.responsible || "Sem responsável").trim();
        if (!map[resp]) map[resp] = [];
        map[resp].push(t);
      }
      return map;
    };

    const overdueByResp = groupBy(overdue);
    const pendingByResp = groupBy(pendingTasks);
    const allResps = new Set([...Object.keys(overdueByResp), ...Object.keys(pendingByResp)]);

    // Build clean formatted message
    const fmtDate = (d: string | null) => {
      if (!d) return "sem prazo";
      return new Date(d).toLocaleDateString("pt-BR", { timeZone: TZ });
    };

    const fmtDaysLate = (d: string) => {
      const diff = Math.floor((now.getTime() - new Date(d).getTime()) / (1000 * 60 * 60 * 24));
      return `${diff}d atraso`;
    };

    let msg = "";
    msg += `━━━━━━━━━━━━━━━━━━━━━━\n`;
    msg += `📊 *RELATÓRIO DE TAREFAS*\n`;
    msg += `📅 ${now.toLocaleDateString("pt-BR", { timeZone: TZ, weekday: "long", day: "2-digit", month: "long", year: "numeric" })}\n`;
    msg += `━━━━━━━━━━━━━━━━━━━━━━\n\n`;

    // Summary
    msg += `📋 *RESUMO GERAL*\n`;
    msg += `├ 🔴 Atrasadas: *${overdue.length}*\n`;
    msg += `├ 🟡 Pendentes: *${pendingTasks.length}*\n`;
    msg += `└ 👥 Colaboradores: *${allResps.size}*\n\n`;

    // OVERDUE section
    if (overdue.length > 0) {
      msg += `🔴 *TAREFAS ATRASADAS (${overdue.length})*\n`;
      msg += `─────────────────────\n`;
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

    // PENDING section
    if (pendingTasks.length > 0) {
      msg += `🟡 *TAREFAS PENDENTES (${pendingTasks.length})*\n`;
      msg += `─────────────────────\n`;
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

    if (overdue.length === 0 && pendingTasks.length === 0) {
      msg += "✅ *Parabéns!* Nenhuma tarefa atrasada ou pendente.\n\n";
    }

    msg += `━━━━━━━━━━━━━━━━━━━━━━\n`;
    msg += `_Relatório gerado automaticamente_`;

    console.log("Message preview:", msg.substring(0, 200));

    // Send to each configured group
    const BASE_URL = `https://api.z-api.io/instances/${INSTANCE_ID}/token/${TOKEN}`;
    const results: any[] = [];

    for (const cfg of configs) {
      const groupId = cfg.group_id;
      const groupName = cfg.group_name || groupId;

      console.log(`Sending to group: ${groupName} (${groupId})`);

      try {
        const res = await fetch(`${BASE_URL}/send-text`, {
          method: "POST",
          headers: { "Client-Token": CLIENT_TOKEN, "Content-Type": "application/json" },
          body: JSON.stringify({ phone: groupId, message: msg, mentionedList: ["all"] }),
        });
        const data = await res.json();
        const ok = res.ok;

        console.log(`Z-API response for ${groupName}:`, JSON.stringify({ ok, status: res.status, data }));

        // Log to database
        await supabase.from("weekly_report_logs").insert({
          config_id: cfg.id || null,
          group_id: groupId,
          group_name: groupName,
          status: ok ? "sent" : "failed",
          message_preview: msg.substring(0, 500),
          tasks_overdue: overdue.length,
          tasks_upcoming: pendingTasks.length,
          error_message: ok ? null : JSON.stringify(data),
        });

        results.push({ group: groupName, ok, data });
      } catch (sendErr: any) {
        console.error(`Error sending to ${groupName}:`, sendErr);

        await supabase.from("weekly_report_logs").insert({
          config_id: cfg.id || null,
          group_id: groupId,
          group_name: groupName,
          status: "failed",
          message_preview: msg.substring(0, 500),
          tasks_overdue: overdue.length,
          tasks_upcoming: pendingTasks.length,
          error_message: sendErr.message || String(sendErr),
        });

        results.push({ group: groupName, ok: false, error: sendErr.message });
      }
    }

    const response = {
      sent: results.filter(r => r.ok).length,
      failed: results.filter(r => !r.ok).length,
      total_overdue: overdue.length,
      total_upcoming: pendingTasks.length,
      results,
    };

    console.log("Final response:", JSON.stringify(response));

    return new Response(JSON.stringify(response), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Weekly report error:", error);
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
