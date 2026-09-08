// CARNÊ COMPLETO — PDF único com todas as parcelas válidas do mesmo carnê.
//
// Regras (não afrouxar):
// - Nunca cria cobrança.
// - O carnê é resolvido AO VIVO a partir do payment_id selecionado (nada de
//   installment guardado no cache local, que pode estar desatualizado).
// - Todas as parcelas precisam ser do MESMO cliente; caso contrário bloqueia.
// - Cache invalidado por assinatura do conjunto de parcelas (status/vencimento/valor),
//   então a virada do mês nunca devolve um carnê velho.
// - Sem fallback para PDF antigo.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireApprovedUser, corsHeaders } from "../_shared/auth.ts";
// Compatibilidade: o fluxo novo usa asaas-carne-pendente para conferir cada
// payment_id. Esta rota antiga permanece somente como bloqueio explícito.

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function pdfResponse(bytes: ArrayBuffer | Uint8Array, filename: string, cacheStatus: "HIT" | "MISS") {
  return new Response(bytes, {
    status: 200,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${filename}"`,
      "Cache-Control": "no-store",
      "X-Cache": cacheStatus,
    },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    await requireApprovedUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  let body: {
    payment_id?: string;
    installment_id?: string;
    filename?: string;
    lancamento_id?: string | null;
  };
  try {
    body = await req.json();
  } catch {
    return json({ error: "JSON inválido" }, 400);
  }

  const paymentId = body?.payment_id?.trim() || "";
  const installmentId = body?.installment_id?.trim() || "";
  if (!paymentId && !installmentId) {
    return json({ error: "payment_id (parcela do carnê) é obrigatório" }, 400);
  }

  return json(
    {
      error: "Use a conferência do carnê antes de imprimir. Nenhuma cobrança foi criada ou alterada.",
      codigo: "CONFERENCIA_OBRIGATORIA",
    },
    409,
  );
});
