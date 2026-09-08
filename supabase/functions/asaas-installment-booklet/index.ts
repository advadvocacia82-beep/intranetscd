// ROTA ANTIGA DE CARNÊ — bloqueada por segurança.
// O fluxo atual usa asaas-carne-pendente, que confere cada payment_id antes de
// montar o PDF. Esta rota não consulta, cria, altera ou envia cobranças.
import { requireApprovedUser, corsHeaders } from "../_shared/auth.ts";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    await requireApprovedUser(req);
  } catch (response) {
    if (response instanceof Response) return response;
    throw response;
  }

  return json(
    {
      error: "Use a conferência do carnê antes de imprimir. Nenhuma cobrança foi criada ou alterada.",
      codigo: "CONFERENCIA_OBRIGATORIA",
    },
    409,
  );
});
