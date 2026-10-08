import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

import { paginateAll } from "../_shared/advbox.ts";

const ADVBOX_BASE = "https://app.advbox.com.br/api/v1";

async function advboxGet(endpoint: string, token: string, params?: Record<string, string>) {
  const url = new URL(`${ADVBOX_BASE}/${endpoint}`);
  if (params) Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  const res = await fetch(url.toString(), {
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`ADVBOX ${endpoint}: ${res.status} ${text.slice(0, 200)}`);
  }
  return res.json();
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Auth check
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Verify user
    const supabaseUser = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );
    const token = authHeader.replace("Bearer ", "");
    const { data: claimsData, error: claimsError } = await supabaseUser.auth.getClaims(token);
    if (claimsError || !claimsData?.claims) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const advboxToken = Deno.env.get("ADVBOX_API_TOKEN");
    if (!advboxToken) {
      return new Response(JSON.stringify({ error: "ADVBOX_API_TOKEN not configured" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Fonte única: listagem de tarefas do ADVBox (/posts). A antiga varredura de
    // history/{processo} estourava o limite da API (milhares de erros) e não trazia nada.
    const { items: posts } = await paginateAll("posts", advboxToken);
    console.log(`[sync-history] ${posts.length} tarefas recebidas de /posts`);
    let synced = 0;
    let errors = 0;
    const agora = new Date().toISOString();
    const rows = posts.map((p: any) => {
      const users = Array.isArray(p.users) ? p.users : [];
      const concluida = users.length > 0 && users.every((u: any) => !!u?.completed);
      const lw = p.lawsuit || {};
      return {
        advbox_task_id: String(p.id),
        lawsuit_id: p.lawsuits_id ?? lw.id ?? 0,
        process_number: lw.process_number || "",
        task: p.task || "",
        comments: p.notes || "",
        local: p.local || "",
        start: p.date || "",
        date_deadline: p.date_deadline || "",
        created_at_advbox: p.created_at || "",
        author: "",
        responsible: users.map((u: any) => u?.name).filter(Boolean).join(", "),
        responsible_user_ids: users.map((u: any) => Number(u?.user_id)).filter((n: number) => n > 0),
        customers_display: (lw.customers || []).map((c: any) => c?.name).filter(Boolean).join(", "),
        status: concluida ? "completed" : "pending",
        synced_at: agora,
      };
    });
    for (let j = 0; j < rows.length; j += 200) {
      const chunk = rows.slice(j, j + 200);
      const { error } = await supabaseAdmin
        .from("advbox_tarefas_cache")
        .upsert(chunk, { onConflict: "lawsuit_id,advbox_task_id" });
      if (error) { errors++; console.error("[sync-history] upsert:", error.message); }
      else synced += chunk.length;
    }
    const allLawsuits = new Set(rows.map((r) => r.lawsuit_id));

    console.log(`Sync complete: ${synced} tasks synced, ${errors} errors`);

    return new Response(
      JSON.stringify({ success: true, synced, errors, lawsuits: allLawsuits.size, tasks_found: posts.length }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("advbox-sync-history error:", error);
    return new Response(
      JSON.stringify({ error: (error as Error).message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
