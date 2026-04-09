import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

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
      return new Response(JSON.stringify({ error: "Z-API secrets not configured" }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Get all enabled configs
    const { data: configs, error: cfgErr } = await supabase
      .from("weekly_task_report_config")
      .select("*")
      .eq("enabled", true);

    if (cfgErr) throw cfgErr;
    if (!configs || configs.length === 0) {
      return new Response(JSON.stringify({ message: "No active configs" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Get all pending/overdue tasks from cache
    const { data: tasks, error: taskErr } = await supabase
      .from("advbox_tarefas_cache")
      .select("*")
      .eq("status", "pending")
      .limit(5000);

    if (taskErr) throw taskErr;

    const now = new Date();
    const overdue: any[] = [];
    const upcoming: any[] = [];

    for (const t of tasks || []) {
      if (!t.date_deadline) continue;
      const dl = new Date(t.date_deadline);
      if (dl < now) {
        overdue.push(t);
      } else {
        const diffDays = Math.ceil((dl.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
        if (diffDays <= 7) upcoming.push(t);
      }
    }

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
    const upcomingByResp = groupBy(upcoming);
    const allResps = new Set([...Object.keys(overdueByResp), ...Object.keys(upcomingByResp)]);

    // Build message
    let msg = `📊 *RELATÓRIO SEMANAL DE TAREFAS*\n📅 ${now.toLocaleDateString("pt-BR")}\n\n`;

    if (overdue.length > 0) {
      msg += `🔴 *TAREFAS ATRASADAS: ${overdue.length}*\n\n`;
      for (const [resp, tasks] of Object.entries(overdueByResp)) {
        msg += `👤 *${resp}* (${tasks.length} atrasada${tasks.length > 1 ? "s" : ""}):\n`;
        for (const t of tasks.slice(0, 10)) {
          const dl = t.date_deadline ? new Date(t.date_deadline).toLocaleDateString("pt-BR") : "—";
          msg += `  • ${t.task || "Tarefa"} — ${t.customers_display || "—"} — Prazo: ${dl}\n`;
        }
        if (tasks.length > 10) msg += `  ... e mais ${tasks.length - 10}\n`;
        msg += "\n";
      }
    }

    if (upcoming.length > 0) {
      msg += `🟡 *TAREFAS A CUMPRIR (7 dias): ${upcoming.length}*\n\n`;
      for (const [resp, tasks] of Object.entries(upcomingByResp)) {
        msg += `👤 *${resp}* (${tasks.length}):\n`;
        for (const t of tasks.slice(0, 10)) {
          const dl = t.date_deadline ? new Date(t.date_deadline).toLocaleDateString("pt-BR") : "—";
          msg += `  • ${t.task || "Tarefa"} — ${t.customers_display || "—"} — Prazo: ${dl}\n`;
        }
        if (tasks.length > 10) msg += `  ... e mais ${tasks.length - 10}\n`;
        msg += "\n";
      }
    }

    if (overdue.length === 0 && upcoming.length === 0) {
      msg += "✅ Nenhuma tarefa atrasada ou próxima do prazo!";
    }

    msg += `\n_Colaboradores monitorados: ${allResps.size}_`;

    // Send to each configured group
    const BASE_URL = `https://api.z-api.io/instances/${INSTANCE_ID}/token/${TOKEN}`;
    const results: any[] = [];

    for (const cfg of configs) {
      const res = await fetch(`${BASE_URL}/send-text`, {
        method: "POST",
        headers: { "Client-Token": CLIENT_TOKEN, "Content-Type": "application/json" },
        body: JSON.stringify({ phone: cfg.group_id, message: msg }),
      });
      const data = await res.json();
      results.push({ group: cfg.group_name || cfg.group_id, ok: res.ok, data });
    }

    return new Response(JSON.stringify({ sent: results.length, results }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Weekly report error:", error);
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
