import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Converte "DD/MM/YYYY" ou "YYYY-MM-DD" em DATE ISO (YYYY-MM-DD)
function parseBirthDate(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== "string") return null;
  const s = raw.trim();
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) {
    const [, d, mo, y] = m;
    return `${y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }
  return null;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const ADVBOX_API_TOKEN = Deno.env.get("ADVBOX_API_TOKEN");

    if (!ADVBOX_API_TOKEN) {
      return new Response(JSON.stringify({ error: "ADVBOX_API_TOKEN missing" }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // Lê todos os clientes já em advbox_clients (sync existente já mantém esta tabela atualizada)
    const all: any[] = [];
    const pageSize = 1000;
    let from = 0;
    while (true) {
      const { data, error } = await supabase
        .from("advbox_clients")
        .select("advbox_id, name, phone, email, raw")
        .range(from, from + pageSize - 1);
      if (error) throw error;
      if (!data || data.length === 0) break;
      all.push(...data);
      if (data.length < pageSize) break;
      from += pageSize;
    }

    const rows = all
      .map((c) => {
        const raw = c.raw || {};
        const bdRaw = raw.birthdate || null;
        const bdIso = parseBirthDate(bdRaw);
        if (!bdIso) return null;
        return {
          advbox_id: Number(c.advbox_id),
          customer_name: c.name || raw.name || "Cliente",
          birth_date: bdIso,
          birth_date_raw: bdRaw,
          phone: c.phone || raw.phone || null,
          whatsapp: raw.cellphone || raw.whatsapp || c.phone || raw.phone || null,
          email: c.email || raw.email || null,
          status: raw.status || null,
          created_at_advbox: raw.created_at || null,
          updated_at_advbox: raw.updated_at || null,
          synced_at: new Date().toISOString(),
        };
      })
      .filter((r) => r !== null) as any[];

    // upsert em chunks
    const chunkSize = 500;
    let upserted = 0;
    for (let i = 0; i < rows.length; i += chunkSize) {
      const chunk = rows.slice(i, i + chunkSize);
      const { error } = await supabase
        .from("advbox_birthdays")
        .upsert(chunk, { onConflict: "advbox_id" });
      if (error) throw error;
      upserted += chunk.length;
    }

    console.log(`[sync-advbox-birthdays] upserted=${upserted} de ${all.length} clientes`);

    return new Response(JSON.stringify({ ok: true, total_clients: all.length, upserted }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("[sync-advbox-birthdays] error", e);
    return new Response(JSON.stringify({ error: String(e) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
