// Auditoria + reconciliação da base financeira contra o provedor.
// - Compara cada cobrança com o status real no Asaas.
// - Dá baixa em parcelas pagas que continuam pendentes.
// - Marca FALHA NA GERAÇÃO para cobranças inexistentes no provedor.
// - Registra tudo em fin_inconsistencias e asaas_charge_status_history.
//
// POST { escopo?: "pendentes" | "inconsistentes" | "tudo", limite?: number, asaas_ids?: string[] }
// Aceita chamada de cron (x-cron-source: pg_cron ou { cron: true }).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireApprovedUser, corsHeaders } from "../_shared/auth.ts";
import { AsaasRateLimitError } from "../_shared/asaas-client.ts";
import { validarCobranca, mask, PAID_GATEWAY, OPEN_LOCAL } from "../_shared/asaas-cobranca.ts";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  let body: any = {};
  try { body = await req.clone().json(); } catch { /* corpo opcional */ }

  // Autenticação obrigatória. Chamadas de cron usam o header interno
  // `x-service-role-key`, já validado pelo guardião compartilhado — não existe
  // bypass por corpo da requisição.
  let userId: string | null = null;
  let isCron = false;
  try {
    const ctx = await requireApprovedUser(req);
    isCron = ctx.isServiceRole;
    userId = ctx.isServiceRole ? null : ctx.userId;
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  const service = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } }
  );

  const escopo = String(body?.escopo ?? "pendentes");
  const limite = Math.min(Math.max(Number(body?.limite) || 120, 1), 400);
  const idsExplicitos: string[] = Array.isArray(body?.asaas_ids)
    ? body.asaas_ids.map((v: unknown) => String(v)).slice(0, 400)
    : [];

  try {
    let alvos: string[] = idsExplicitos;

    if (alvos.length === 0) {
      let q = service.from("asaas_charges").select("asaas_id, status, last_validated_at");
      if (escopo === "pendentes") {
        q = q.in("status", ["PENDING", "OVERDUE", "AWAITING_RISK_ANALYSIS"]);
      } else if (escopo === "inconsistentes") {
        q = q.or("generation_state.neq.CONFIRMADA,gateway_missing.eq.true,invoice_url.is.null");
      }
      const { data, error } = await q
        .order("last_validated_at", { ascending: true, nullsFirst: true })
        .limit(limite);
      if (error) throw error;
      alvos = (data ?? []).map((c: any) => c.asaas_id).filter(Boolean);
    }

    const resumo = {
      analisadas: 0,
      confirmadas: 0,
      baixadas: 0,
      inexistentes: 0,
      canceladas: 0,
      divergentes: 0,
      erros: 0,
    };
    const detalhes: Array<Record<string, unknown>> = [];

    for (const asaasId of alvos) {
      resumo.analisadas += 1;
      try {
        const antes = await service
          .from("fin_lancamentos")
          .select("id, status")
          .eq("asaas_charge_id", asaasId)
          .maybeSingle();

        const r = await validarCobranca(service, {
          asaasId,
          lancamentoId: antes.data?.id ?? null,
          origem: isCron ? "auditoria-cron" : "auditoria-manual",
          userId,
        });

        if (r.status_gateway === "INEXISTENTE") {
          resumo.inexistentes += 1;
          detalhes.push({ asaas_id: asaasId, resultado: "inexistente" });
          continue;
        }
        if (!r.valida) {
          resumo.canceladas += 1;
          detalhes.push({ asaas_id: asaasId, resultado: "cancelada", status: r.status_gateway });
          continue;
        }
        if (
          r.paga &&
          antes.data?.status &&
          OPEN_LOCAL.includes(String(antes.data.status))
        ) {
          resumo.baixadas += 1;
          detalhes.push({ asaas_id: asaasId, resultado: "baixa_aplicada", status: r.status_gateway });
          continue;
        }
        if (r.motivos.some((m) => m.includes("valor"))) resumo.divergentes += 1;
        resumo.confirmadas += 1;
      } catch (e) {
        if (e instanceof AsaasRateLimitError) {
          console.warn("[asaas-auditoria] rate limit — interrompendo lote");
          break;
        }
        resumo.erros += 1;
        console.error("[asaas-auditoria] erro em", mask(asaasId), String(e));
      }
    }

    // Pagamentos confirmados no provedor sem baixa local (parcela não vinculada)
    const { data: pagasSemBaixa } = await service
      .from("asaas_charges")
      .select("asaas_id, customer_name, value, due_date, status, payment_date")
      .in("status", PAID_GATEWAY)
      .limit(1000);
    let semBaixa = 0;
    for (const c of pagasSemBaixa ?? []) {
      const { data: l } = await service
        .from("fin_lancamentos")
        .select("id, status")
        .eq("asaas_charge_id", c.asaas_id)
        .maybeSingle();
      if (!l) semBaixa += 1;
    }

    const relatorio = { ...resumo, pagamentos_sem_baixa: semBaixa, escopo, timestamp: new Date().toISOString() };
    console.log("[asaas-auditoria] relatório", relatorio);

    try {
      await service.from("fin_audit_log").insert({
        action: "auditoria_cobrancas_asaas",
        user_id: userId,
        details: relatorio as any,
      });
    } catch { /* melhor esforço */ }

    return json({ ok: true, relatorio, detalhes: detalhes.slice(0, 100) });
  } catch (e) {
    console.error("[asaas-auditoria] fatal", String(e));
    return json({ error: "Falha na auditoria de cobranças", detail: String(e) }, 500);
  }
});
