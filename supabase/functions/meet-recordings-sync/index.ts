// Sincronização agendada (1x/hora) das gravações do Google Meet.
import { getGlobalDriveAccessToken, adminClient } from "../_shared/drive-global.ts";
import { listarGravacoesMeet, salvarGravacoes } from "../_shared/meet-recordings.ts";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    const token = await getGlobalDriveAccessToken();
    const r = await listarGravacoesMeet(token);
    const n = await salvarGravacoes(adminClient(), r.files);
    console.log(`[meet-sync] pastas=${r.folders} gravacoes=${n}`);
    return new Response(JSON.stringify({ ok: true, pastas: r.folders, gravacoes: n }), { headers: { ...cors, "Content-Type": "application/json" } });
  } catch (e) {
    console.error("[meet-sync] erro", e);
    return new Response(JSON.stringify({ ok: false, error: (e as Error).message }), { status: 500, headers: { ...cors, "Content-Type": "application/json" } });
  }
});
