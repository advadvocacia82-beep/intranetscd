import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { requireApprovedUser } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try { await requireApprovedUser(req); } catch (r) { if (r instanceof Response) return r; throw r; }

  const which = new URL(req.url).searchParams.get("sector") === "comercial" ? "comercial" : "atendimento";
  const INSTANCE = which === "comercial"
    ? Deno.env.get("ZAPI_INSTANCE_ID_COMERCIAL")!
    : Deno.env.get("ZAPI_INSTANCE_ID")!;
  const TOKEN = which === "comercial"
    ? Deno.env.get("ZAPI_TOKEN_COMERCIAL")!
    : Deno.env.get("ZAPI_TOKEN")!;
  const CLIENT = which === "comercial"
    ? Deno.env.get("ZAPI_CLIENT_TOKEN_COMERCIAL")!
    : Deno.env.get("ZAPI_CLIENT_TOKEN")!;

  const r = await fetch(`https://api.z-api.io/instances/${INSTANCE}/token/${TOKEN}/me`, {
    headers: { "Client-Token": CLIENT },
  });
  const j = await r.json().catch(async () => ({ raw: await r.text() }));
  const mask = (s: any) => typeof s === "string" ? s.replace(/token=[a-f0-9]{32,}/gi, "token=***") : s;
  for (const k of Object.keys(j)) j[k] = mask(j[k]);

  return new Response(JSON.stringify({ sector: which, instance: INSTANCE, status: r.status, me: j }, null, 2), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});
