import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { SQL } from "./sql.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const { error } = await supabase.rpc("doc_exec_import", { p_sql: SQL });
  if (error) {
    return new Response(JSON.stringify({ ok: false, error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const { count } = await supabase
    .from("doc_templates")
    .select("id", { count: "exact", head: true });

  return new Response(JSON.stringify({ ok: true, templates: count }), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});
