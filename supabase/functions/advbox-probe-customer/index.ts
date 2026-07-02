const corsHeaders = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const token = Deno.env.get("ADVBOX_API_TOKEN")!;
  const r = await fetch("https://app.advbox.com.br/api/v1/customers?limit=5&offset=0", {
    headers: { Authorization: `Bearer ${token}` },
  });
  const j = await r.json();
  const sample = (j?.data ?? [])[0] ?? {};
  return new Response(JSON.stringify({ keys: Object.keys(sample), sample, total: j?.totalCount ?? j?.total }, null, 2), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
});
