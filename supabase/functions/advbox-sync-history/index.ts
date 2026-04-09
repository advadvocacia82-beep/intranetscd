import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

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

    // 1. Fetch all lawsuits
    const allLawsuits: any[] = [];
    const first = await advboxGet("lawsuits", advboxToken, { limit: "500", offset: "0" });
    allLawsuits.push(...(first.data || []));
    const total = first.totalCount || 0;
    const pages = Math.ceil(total / 500);
    for (let i = 1; i < pages && i < 6; i++) {
      const page = await advboxGet("lawsuits", advboxToken, { limit: "500", offset: String(i * 500) });
      allLawsuits.push(...(page.data || []));
    }

    console.log(`Syncing history for ${allLawsuits.length} lawsuits...`);

    // 2. Fetch history for each lawsuit in batches
    const CONCURRENCY = 20;
    let synced = 0;
    let errors = 0;

    for (let i = 0; i < allLawsuits.length; i += CONCURRENCY) {
      const batch = allLawsuits.slice(i, i + CONCURRENCY);
      const results = await Promise.allSettled(
        batch.map(async (lawsuit: any) => {
          try {
            const res = await advboxGet(`history/${lawsuit.id}`, advboxToken);
            const items = Array.isArray(res?.data || res) ? (res?.data || res) : [];
            if (!Array.isArray(items) || items.length === 0) return;

            const rows = items.map((item: any) => {
              const customers = typeof item.customers === "string"
                ? item.customers
                : Array.isArray(item.customers)
                  ? item.customers.map((c: any) => c.name || c.nome || c).filter(Boolean).join(", ")
                  : (lawsuit.customers?.[0]?.name || "");

              return {
                advbox_task_id: String(item.id || `${lawsuit.id}-${item.created_at || item.start || ""}-${item.task || ""}`),
                lawsuit_id: lawsuit.id,
                process_number: item.process_number || lawsuit.process_number || "",
                task: item.task || "",
                comments: item.comments || "",
                local: item.local || "",
                start: item.start || "",
                date_deadline: item.date_deadline || "",
                created_at_advbox: item.created_at || "",
                author: item.author || "",
                responsible: item.responsible || "",
                customers_display: customers,
                status: item.status || "pending",
                synced_at: new Date().toISOString(),
              };
            });

            // Upsert in chunks of 100
            for (let j = 0; j < rows.length; j += 100) {
              const chunk = rows.slice(j, j + 100);
              const { error } = await supabaseAdmin
                .from("advbox_tarefas_cache")
                .upsert(chunk, { onConflict: "lawsuit_id,advbox_task_id" });
              if (error) console.error(`Upsert error for lawsuit ${lawsuit.id}:`, error.message);
            }

            synced += rows.length;
          } catch (e) {
            errors++;
            console.error(`History fetch error for lawsuit ${lawsuit.id}:`, (e as Error).message);
          }
        })
      );
    }

    console.log(`Sync complete: ${synced} tasks synced, ${errors} errors`);

    return new Response(
      JSON.stringify({ success: true, synced, errors, lawsuits: allLawsuits.length }),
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
