// Cron sync: lê dje_advogados_monitorados (ativos) e dispara
// search-comunicapje para cada advogado e search-api para cada tribunal único.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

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

  console.log("[sync-pje-publicacoes] start");
  const admin = createClient(SUPABASE_URL, SERVICE_KEY);

  // Lê advogados ativos
  const { data: advs, error } = await admin
    .from("dje_advogados_monitorados")
    .select("nome, oab, tribunais")
    .eq("ativo", true);

  if (error) {
    console.error("[sync-pje-publicacoes] erro lendo tabela:", error.message);
    return new Response(JSON.stringify({ ok: false, error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const advogados = advs ?? [];
  if (advogados.length === 0) {
    console.log("[sync-pje-publicacoes] nenhum advogado ativo");
    return new Response(JSON.stringify({ ok: true, message: "Nenhum advogado ativo cadastrado", results: [] }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const today = new Date();
  const inicio = new Date(today.getTime() - 7 * 86400000).toISOString().slice(0, 10);
  const fim = today.toISOString().slice(0, 10);

  const results: any[] = [];

  // 1) Por advogado: ComunicaPJe
  for (const adv of advogados) {
    try {
      const r = await callAction({
        action: "search-comunicapje",
        filters: { nomeAdvogado: adv.nome, dataInicio: inicio, dataFim: fim },
      });
      results.push({
        source: "ComunicaPJe",
        advogado: adv.nome,
        status: r.status,
        novas: r.json?.novas ?? 0,
        cached: r.json?.cached ?? 0,
        errors: r.json?.errors ?? [],
      });
    } catch (e: any) {
      results.push({ source: "ComunicaPJe", advogado: adv.nome, status: 0, errors: [e?.message ?? String(e)] });
    }
  }

  // 2) Tribunais únicos: DataJud
  const tribunaisSet = new Set<string>();
  for (const adv of advogados) {
    for (const t of adv.tribunais ?? []) {
      if (t && typeof t === "string") tribunaisSet.add(t.toUpperCase());
    }
  }

  for (const trib of tribunaisSet) {
    try {
      const r = await callAction({
        action: "search-api",
        filters: { tribunal: trib, dataInicio: inicio },
      });
      results.push({
        source: "DataJud",
        tribunal: trib,
        status: r.status,
        novas: r.json?.novas ?? 0,
        cached: r.json?.cached ?? 0,
        errors: r.json?.errors ?? [],
      });
    } catch (e: any) {
      results.push({ source: "DataJud", tribunal: trib, status: 0, errors: [e?.message ?? String(e)] });
    }
  }

  const totalNovas = results.reduce((s, r) => s + (r.novas ?? 0), 0);
  console.log(`[sync-pje-publicacoes] done. advogados=${advogados.length} tribunais=${tribunaisSet.size} novas=${totalNovas}`);

  return new Response(
    JSON.stringify({
      ok: true,
      ranAt: new Date().toISOString(),
      advogados: advogados.length,
      tribunais: tribunaisSet.size,
      totalNovas,
      results,
    }),
    { headers: { ...corsHeaders, "Content-Type": "application/json" } },
  );
});
