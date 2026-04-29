// ADVBox Health Check — usa /lawsuits?limit=1 (NÃO /users que dá 401)
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const ADVBOX_BASE = 'https://app.advbox.com.br/api/v1';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });

  const token = Deno.env.get('ADVBOX_API_TOKEN');
  if (!token) {
    return new Response(JSON.stringify({ ok: false, error: 'ADVBOX_API_TOKEN não configurado' }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500,
    });
  }

  const start = Date.now();
  try {
    const resp = await fetch(`${ADVBOX_BASE}/lawsuits?limit=1&offset=0`, {
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    });
    const latency_ms = Date.now() - start;
    const status = resp.status;
    const ok = resp.ok;
    let total_lawsuits = 0;
    if (ok) {
      const body = await resp.json();
      total_lawsuits = body?.totalCount ?? body?.total ?? body?.data?.length ?? 0;
    }
    return new Response(JSON.stringify({ ok, status, latency_ms, total_lawsuits }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e) {
    return new Response(JSON.stringify({ ok: false, error: (e as Error).message, latency_ms: Date.now() - start }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500,
    });
  }
});
