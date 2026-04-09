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

    // Get configs
    let configs: any[] = [];
    if (manual && manualGroupId) {
      configs = [{ group_id: manualGroupId, group_name: manualGroupName || manualGroupId, id: null }];
    } else {
      const { data, error: cfgErr } = await supabase
        .from("weekly_prazos_report_config")
        .select("*")
        .eq("enabled", true);
      if (cfgErr) throw cfgErr;
      configs = data || [];
    }

    if (configs.length === 0) {
      return new Response(JSON.stringify({ message: "No active configs", sent: 0 }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Fetch prazos from ADVBOX via edge function proxy
    const ADVBOX_TOKEN = Deno.env.get("ADVBOX_API_TOKEN");
    let allLawsuits: any[] = [];
    
    if (ADVBOX_TOKEN) {
      // Fetch lawsuits from ADVBOX API v1 with limit/offset pagination
      let offset = 0;
      const limit = 500;
      let hasMore = true;
      while (hasMore) {
        try {
          const res = await fetch(
            `https://app.advbox.com.br/api/v1/lawsuits?limit=${limit}&offset=${offset}`,
            { headers: { "Authorization": `Bearer ${ADVBOX_TOKEN}`, "Content-Type": "application/json" } }
          );
          if (!res.ok) { console.log(`ADVBOX API error offset ${offset}: ${res.status}`); break; }
          const json = await res.json();
          const items = json.data || json || [];
          if (!Array.isArray(items) || items.length === 0) { hasMore = false; break; }
          allLawsuits.push(...items);
          if (items.length < limit) hasMore = false;
          else offset += limit;
        } catch (e) { console.error("ADVBOX fetch error:", e); break; }
      }
    }

    console.log(`Fetched ${allLawsuits.length} lawsuits from ADVBOX`);

    const now = new Date();
    const today = new Date(now); today.setHours(0, 0, 0, 0);

    // Parse and classify prazos
    const atrasados: any[] = [];
    const pendentes: any[] = [];
    const aCumprir: any[] = [];

    for (const l of allLawsuits) {
      const customers = Array.isArray(l.customers)
        ? l.customers.map((c: any) => c.name || c.nome || c).filter(Boolean).join(", ")
        : l.customers || "";
      const step = l.step || l.stage_step || "";
      const stage = l.stage || l.stage_name || "";
      const stepLower = (step + " " + stage).toLowerCase();

      // Determine status
      let status = "pendente";
      if (stepLower.includes("conclu") || stepLower.includes("encerrad") || stepLower.includes("arquivad") || stepLower.includes("baixad") || stepLower.includes("trânsito")) {
        status = "a_cumprir";
      }
      if (status === "pendente" && l.process_date) {
        const pDate = new Date(l.process_date);
        if (pDate < today) status = "atrasado";
      }

      const prazo = {
        process_number: l.process_number || "",
        customers,
        responsible: l.responsible || "",
        stage,
        step,
        process_date: l.process_date || "",
        status,
      };

      if (status === "atrasado") atrasados.push(prazo);
      else if (status === "a_cumprir") aCumprir.push(prazo);
      else pendentes.push(prazo);
    }

    // Sort by date
    const sortByDate = (a: any, b: any) => {
      const da = a.process_date ? new Date(a.process_date).getTime() : Infinity;
      const db = b.process_date ? new Date(b.process_date).getTime() : Infinity;
      return da - db;
    };
    atrasados.sort(sortByDate);
    pendentes.sort(sortByDate);

    console.log(`Atrasados: ${atrasados.length}, Pendentes: ${pendentes.length}, A cumprir: ${aCumprir.length}`);

    // Group by responsible
    const groupBy = (arr: any[]) => {
      const map: Record<string, any[]> = {};
      for (const p of arr) {
        const resp = (p.responsible || "Sem responsável").trim();
        if (!map[resp]) map[resp] = [];
        map[resp].push(p);
      }
      return map;
    };

    const fmtDate = (d: string | null) => {
      if (!d) return "sem prazo";
      return new Date(d).toLocaleDateString("pt-BR");
    };

    const fmtDaysLate = (d: string) => {
      const diff = Math.floor((now.getTime() - new Date(d).getTime()) / (1000 * 60 * 60 * 24));
      return `${diff}d atraso`;
    };

    // Build message
    let msg = "";
    msg += `━━━━━━━━━━━━━━━━━━━━━━\n`;
    msg += `⚖️ *RELATÓRIO SEMANAL DE PRAZOS*\n`;
    msg += `📅 ${now.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long", year: "numeric" })}\n`;
    msg += `━━━━━━━━━━━━━━━━━━━━━━\n\n`;

    // Summary
    msg += `📋 *RESUMO GERAL*\n`;
    msg += `├ 🔴 Atrasados: *${atrasados.length}*\n`;
    msg += `├ 🟡 Pendentes: *${pendentes.length}*\n`;
    msg += `├ 🟢 A cumprir: *${aCumprir.length}*\n`;
    msg += `└ 📊 Total: *${allLawsuits.length}*\n\n`;

    // OVERDUE
    if (atrasados.length > 0) {
      const grouped = groupBy(atrasados);
      msg += `🔴 *PRAZOS ATRASADOS (${atrasados.length})*\n`;
      msg += `─────────────────────\n`;
      for (const [resp, items] of Object.entries(grouped)) {
        msg += `\n👤 *${resp}* — ${items.length} prazo${items.length > 1 ? "s" : ""}\n`;
        for (const p of items.slice(0, 8)) {
          msg += `  ⚠️ ${p.process_number || "S/N"}\n`;
          msg += `     👤 ${p.customers || "—"}\n`;
          msg += `     📌 ${p.stage || "—"} / ${p.step || "—"}\n`;
          msg += `     📅 ${fmtDate(p.process_date)} _(${fmtDaysLate(p.process_date)})_\n`;
        }
        if (items.length > 8) msg += `  _... e mais ${items.length - 8} prazos_\n`;
      }
      msg += "\n";
    }

    // PENDING
    if (pendentes.length > 0) {
      const grouped = groupBy(pendentes);
      msg += `🟡 *PRAZOS PENDENTES (${pendentes.length})*\n`;
      msg += `─────────────────────\n`;
      for (const [resp, items] of Object.entries(grouped)) {
        msg += `\n👤 *${resp}* — ${items.length} prazo${items.length > 1 ? "s" : ""}\n`;
        for (const p of items.slice(0, 8)) {
          msg += `  📌 ${p.process_number || "S/N"}\n`;
          msg += `     👤 ${p.customers || "—"}\n`;
          msg += `     📌 ${p.stage || "—"} / ${p.step || "—"}\n`;
          msg += `     📅 Prazo: ${fmtDate(p.process_date)}\n`;
        }
        if (items.length > 8) msg += `  _... e mais ${items.length - 8} prazos_\n`;
      }
      msg += "\n";
    }

    if (atrasados.length === 0 && pendentes.length === 0) {
      msg += "✅ *Parabéns!* Nenhum prazo atrasado ou pendente.\n\n";
    }

    msg += `━━━━━━━━━━━━━━━━━━━━━━\n`;
    msg += `_Relatório gerado automaticamente_`;

    console.log("Message preview:", msg.substring(0, 300));

    // Send to each group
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
        const ok = res.ok;

        console.log(`Z-API response for ${groupName}:`, JSON.stringify({ ok, status: res.status, data }));

        await supabase.from("weekly_prazos_report_logs").insert({
          config_id: cfg.id || null,
          group_id: groupId,
          group_name: groupName,
          status: ok ? "sent" : "failed",
          message_preview: msg.substring(0, 500),
          prazos_atrasados: atrasados.length,
          prazos_pendentes: pendentes.length,
          error_message: ok ? null : JSON.stringify(data),
        });

        results.push({ group: groupName, ok, data });
      } catch (sendErr: any) {
        console.error(`Error sending to ${groupName}:`, sendErr);

        await supabase.from("weekly_prazos_report_logs").insert({
          config_id: cfg.id || null,
          group_id: groupId,
          group_name: groupName,
          status: "failed",
          message_preview: msg.substring(0, 500),
          prazos_atrasados: atrasados.length,
          prazos_pendentes: pendentes.length,
          error_message: sendErr.message || String(sendErr),
        });

        results.push({ group: groupName, ok: false, error: sendErr.message });
      }
    }

    const response = {
      sent: results.filter(r => r.ok).length,
      failed: results.filter(r => !r.ok).length,
      total_atrasados: atrasados.length,
      total_pendentes: pendentes.length,
      total_a_cumprir: aCumprir.length,
      results,
    };

    return new Response(JSON.stringify(response), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Weekly prazos report error:", error);
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
