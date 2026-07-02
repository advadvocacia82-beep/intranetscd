// Diagnostic: return raw ADVBox customer payload for a given advbox_id.
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const token = Deno.env.get("ADVBOX_API_TOKEN")!;
  const url = new URL(req.url);
  const id = url.searchParams.get("id") ?? "15987723";
  const r = await fetch(`https://app.advbox.com.br/api/v1/customers/${id}`, {
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
  });
  const body = await r.text();
  return new Response(JSON.stringify({ status: r.status, body: safeParse(body) }, null, 2), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});

function safeParse(t: string) { try { return JSON.parse(t); } catch { return t; } }
