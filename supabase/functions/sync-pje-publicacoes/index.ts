// Cron sync: chama pje-publicacoes para advogados configurados e tribunais prioritários
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const ADVOGADOS = [
  "Sueli Pereira Dias",
  "Rafael Egg Nunes",
  "Guilherme Zardo Rocha",
];
const TRIBUNAIS_PRIORITARIOS = ["TJMA", "TRF1", "TRT16"];

async function callAction(body: unknown) {
  const res = await fetch(`${SUPABASE_URL}/functions/v1/pje-publicacoes`, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${SERVICE_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  return { status: res.status, json: await res.json().catch(() => ({})) };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const today = new Date();
  const inicio = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const fim = today.toISOString().slice(0, 10);

  const results: any[] = [];

  for (const adv of ADVOGADOS) {
    const r = await callAction({
      action: "search-comunicapje",
      filters: { nomeAdvogado: adv, dataInicio: inicio, dataFim: fim },
    });
    results.push({ source: "ComunicaPJe", advogado: adv, status: r.status, novas: r.json?.novas ?? 0, errors: r.json?.errors ?? [] });
  }

  for (const trib of TRIBUNAIS_PRIORITARIOS) {
    const r = await callAction({
      action: "search-api",
      filters: { tribunal: trib },
    });
    results.push({ source: "DataJud", tribunal: trib, status: r.status, novas: r.json?.novas ?? 0, errors: r.json?.errors ?? [] });
  }

  return new Response(JSON.stringify({ ok: true, ranAt: new Date().toISOString(), results }), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});
