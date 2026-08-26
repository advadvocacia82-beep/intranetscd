// docai-search — busca no conteúdo real dos documentos de um cliente (usada pela UI e para testes).
import { requireApprovedUser, corsHeaders } from "../_shared/auth.ts";
import { buscarDocumentos, registrarConsulta } from "../_shared/docai/search.ts";
import { adminClient } from "../_shared/drive-global.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  let ctx;
  try { ctx = await requireApprovedUser(req); }
  catch (resp) { if (resp instanceof Response) return resp; throw resp; }

  try {
    const { clientId, query, limite, tipos } = await req.json();
    if (!clientId) throw new Error("clientId é obrigatório");
    if (!query || String(query).trim().length < 2) throw new Error("query é obrigatória");

    const { data: cliente } = await adminClient()
      .from("advbox_clients").select("name").eq("advbox_id", Number(clientId)).maybeSingle();

    const r = await buscarDocumentos(Number(clientId), String(query), { limite, tipos });
    await registrarConsulta({
      userId: ctx.userId, clientId: Number(clientId), agentId: null,
      query: String(query), fontes: r.fontes, trechos: r.trechosUsados,
    });

    return new Response(JSON.stringify({
      cliente: cliente?.name ?? null,
      fontes: r.fontes,
      trechosUsados: r.trechosUsados,
      totalArquivosIndexados: r.totalArquivosIndexados,
      totalTrechos: r.totalTrechos,
      vetorial: r.vetorial,
      previa: r.contexto.slice(0, 4000),
    }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (e) {
    return new Response(JSON.stringify({ error: (e as Error).message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
