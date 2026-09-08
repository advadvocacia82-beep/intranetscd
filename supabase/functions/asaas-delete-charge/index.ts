// Retira/cancela uma parcela: primeiro no Asaas, só depois na Intranet.
//
// Regras (não afrouxar):
// - Parcela paga/confirmada/recebida/estornada NUNCA é cancelada ou excluída.
// - Se o Asaas recusar o cancelamento, a parcela continua ativa na Intranet.
// - Nada é apagado: cancelamento é lógico, com auditoria (usuário, data, motivo,
//   resposta do Asaas), e a parcela sai imediatamente do carnê e da 2ª via.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireApprovedUser, corsHeaders } from "../_shared/auth.ts";
import { asaasFetch } from "../_shared/asaas-client.ts";
import { PAID_GATEWAY } from "../_shared/asaas-cobranca.ts";
import { buscarPayment, logDocumento } from "../_shared/asaas-documento.ts";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  let ctx;
  try {
    ctx = await requireApprovedUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  let body: any;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }
  const asaasId = String(body?.asaas_id ?? "").trim();
  const motivo = String(body?.motivo ?? "retirada de parcela pelo Financeiro").slice(0, 300);
  if (!asaasId) return json({ error: "asaas_id é obrigatório" }, 400);

  const iniciou = Date.now();
  const service = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } },
  );

  const bloquear = async (status: number, codigo: string, mensagem: string, statusGateway?: string | null) => {
    await logDocumento(service, {
      user_id: ctx.userId,
      operacao: "cancelar_parcela",
      asaas_id: asaasId,
      status_gateway: statusGateway ?? null,
      resultado: "bloqueado",
      motivo: codigo,
      duracao_ms: Date.now() - iniciou,
    });
    return json({ error: mensagem, codigo }, status);
  };

  // 1) Situação real no Asaas
  let payment: Record<string, any> | null = null;
  try {
    payment = await buscarPayment(asaasId);
  } catch (_) {
    return bloquear(502, "ASAAS_ERRO", "Não foi possível confirmar esta cobrança no Asaas agora.");
  }

  const statusGateway = payment?.status ? String(payment.status).toUpperCase() : null;
  if (statusGateway && PAID_GATEWAY.includes(statusGateway)) {
    return bloquear(
      409,
      "PARCELA_PAGA",
      "Esta parcela já foi paga no Asaas e por isso não pode ser retirada nem cancelada.",
      statusGateway,
    );
  }
  if (statusGateway === "REFUNDED" || statusGateway === "REFUND_REQUESTED") {
    return bloquear(
      409,
      "PARCELA_ESTORNADA",
      "Esta parcela foi estornada no Asaas. Ela não pode ser retirada — trate o estorno primeiro.",
      statusGateway,
    );
  }

  // 2) Cancela primeiro no Asaas (404 = já não existe lá)
  let asaasResult: any = null;
  if (payment?.id) {
    const res = await asaasFetch(`/payments/${encodeURIComponent(asaasId)}`, { method: "DELETE" });
    asaasResult = res.data;
    if (!res.ok && res.status !== 404) {
      await logDocumento(service, {
        user_id: ctx.userId,
        operacao: "cancelar_parcela",
        asaas_id: asaasId,
        status_gateway: statusGateway,
        resultado: "erro",
        motivo: "asaas_recusou",
        duracao_ms: Date.now() - iniciou,
      });
      return json(
        {
          error: "O Asaas recusou o cancelamento. A parcela continua ativa na Intranet.",
          codigo: "ASAAS_RECUSOU",
          detail: asaasResult,
        },
        400,
      );
    }
  }

  // 3) Cancelamento lógico na Intranet (histórico preservado)
  const agora = new Date().toISOString();
  const { data: cobranca } = await service
    .from("asaas_charges")
    .update({
      status: "DELETED",
      canceled_at: agora,
      canceled_by: ctx.userId !== "service-role" ? ctx.userId : null,
      cancel_reason: motivo,
      cancel_gateway_response: asaasResult ?? null,
      last_validated_at: agora,
      last_synced_status: "DELETED",
    })
    .eq("asaas_id", asaasId)
    .select("customer_name, value, due_date, installment_number")
    .maybeSingle();

  try {
    await service.from("asaas_charge_status_history").insert({
      asaas_id: asaasId,
      status_anterior: statusGateway,
      status_novo: "DELETED",
      origem: "cancelamento_manual",
      observacao: motivo,
    });
  } catch (e) {
    console.warn("[asaas-delete-charge] histórico falhou", String(e));
  }

  const { data: espelhos } = await service
    .from("fin_lancamentos")
    .update({ deleted_at: agora, deleted_reason: `cobrança Asaas cancelada: ${motivo}` })
    .eq("asaas_charge_id", asaasId)
    .is("deleted_at", null)
    .select("id, cliente_nome, valor, data_vencimento");

  await service.from("fin_sync_exclusions").upsert(
    {
      source: "asaas",
      external_id: asaasId,
      reason: `cobrança Asaas cancelada: ${motivo}`,
      cliente_nome: espelhos?.[0]?.cliente_nome ?? cobranca?.customer_name ?? null,
      valor: espelhos?.[0]?.valor ?? cobranca?.value ?? null,
      data_referencia: espelhos?.[0]?.data_vencimento ?? cobranca?.due_date ?? null,
      lancamento_id: espelhos?.[0]?.id ?? null,
    },
    { onConflict: "source,external_id" },
  );

  await logDocumento(service, {
    user_id: ctx.userId,
    operacao: "cancelar_parcela",
    asaas_id: asaasId,
    customer_name: cobranca?.customer_name ?? null,
    installment_number: cobranca?.installment_number ?? null,
    due_date: cobranca?.due_date ?? null,
    value: cobranca?.value ?? null,
    status_gateway: statusGateway,
    resultado: "ok",
    motivo,
    duracao_ms: Date.now() - iniciou,
  });

  return json({ ok: true, asaas: asaasResult });
});
