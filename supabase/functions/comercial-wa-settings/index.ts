import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireApprovedUser } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

type SettingKey = "comercial_auto_agent" | "comercial_auto_qualify";

function normalizeValue(value: any) {
  if (!value) return {};
  if (typeof value === "string") {
    try {
      return JSON.parse(value);
    } catch {
      return {};
    }
  }
  return value;
}

serve(async (req) => {
  if (req.method === "OPTIONS")
    return new Response(null, { headers: corsHeaders });

  let auth: any;
  try {
    auth = await requireApprovedUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  try {
    const body = await req.json().catch(() => ({}));
    const action = (body?.action || "get").toString();

    if (action === "get") {
      const [{ data: settingsRows }, { data: agents }] = await Promise.all([
        supabase
          .from("system_settings")
          .select("key,value")
          .in("key", ["comercial_auto_agent", "comercial_auto_qualify"]),
        supabase
          .from("whatsapp_ai_agents_pack")
          .select("id,name,is_active,modelo,sector,updated_at")
          .eq("sector", "comercial")
          .order("created_at", { ascending: true }),
      ]);

      const settings: Record<string, any> = {
        comercial_auto_agent: { enabled: true },
        comercial_auto_qualify: { enabled: true, agent_id: null },
      };
      for (const row of settingsRows || [])
        settings[row.key] = normalizeValue(row.value);

      return new Response(
        JSON.stringify({ ok: true, settings, agents: agents || [] }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    if (action === "set_setting") {
      const key = body?.key as SettingKey;
      if (!["comercial_auto_agent", "comercial_auto_qualify"].includes(key)) {
        return new Response(JSON.stringify({ error: "invalid setting key" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data: currentRow } = await supabase
        .from("system_settings")
        .select("value")
        .eq("key", key)
        .maybeSingle();
      const current = normalizeValue(currentRow?.value);
      const next = { ...current, ...(body?.value || {}) };

      const { error } = await supabase
        .from("system_settings")
        .upsert(
          {
            key,
            value: next,
            updated_by: auth.userId,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "key" },
        );
      if (error) throw error;

      return new Response(JSON.stringify({ ok: true, key, value: next }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "toggle_agent") {
      const id = body?.agent_id as string | undefined;
      const isActive = body?.is_active;
      if (!id || typeof isActive !== "boolean") {
        return new Response(
          JSON.stringify({ error: "agent_id and is_active required" }),
          {
            status: 400,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          },
        );
      }

      const { error } = await supabase
        .from("whatsapp_ai_agents_pack")
        .update({ is_active: isActive, updated_at: new Date().toISOString() })
        .eq("id", id)
        .eq("sector", "comercial");
      if (error) throw error;

      return new Response(
        JSON.stringify({ ok: true, agent_id: id, is_active: isActive }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    return new Response(JSON.stringify({ error: "unknown action" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("comercial-wa-settings error", e);
    return new Response(JSON.stringify({ error: String(e?.message || e) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
