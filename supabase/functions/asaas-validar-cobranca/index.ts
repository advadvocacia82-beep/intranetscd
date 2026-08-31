// Valida uma cobrança AO VIVO no provedor antes de exibir/imprimir/enviar.
// Nada é liberado com base apenas no dado local.
//
// POST { asaas_id, lancamento_id? } → { valida, pode_pagar, paga, url, pix, ... }

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireApprovedUser, corsHeaders } from "../_shared/auth.ts";
import { AsaasRateLimitError } from "../_shared/asaas-client.ts";
import { validarCobranca, mask } from "../_shared/asaas-cobranca.ts";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  let userId: string;
  try {
    const ctx = await requireApprovedUser(req);
    userId = ctx.userId;
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Invalid JSON" }, 400); }

  const asaasId = String(body?.asaas_id ?? "").trim();
  const lancamentoId = body?.lancamento_id ? String(body.lancamento_id) : null;
  if (!asaasId || asaasId.length > 60) {
    return json({ error: "asaas_id obrigatório" }, 400);
  }

  const service = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } }
  );

  try {
    const resultado = await validarCobranca(service, {
      asaasId,
      lancamentoId,
      origem: "validacao-manual",
      userId,
    });
    console.log("[asaas-validar-cobranca]", mask(asaasId), {
      valida: resultado.valida,
      paga: resultado.paga,
      status: resultado.status_gateway,
    });
    return json(resultado);
  } catch (e) {
    if (e instanceof AsaasRateLimitError) return json({ error: e.message }, 429);
    console.error("[asaas-validar-cobranca] erro", mask(asaasId), String(e));
    return json({
      error: "Não foi possível confirmar a cobrança no provedor financeiro. Tente novamente em instantes.",
    }, 502);
  }
});
