// Reconcilia status local com Asaas: lançamentos pendentes cuja cobrança já foi recebida.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { validarCobranca } from "../_shared/asaas-cobranca.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(url, service);

    // Cron/self-invocation bypass: allow when caller declares cron mode.
    // Operation is idempotent (reconcile-only), not destructive.
    let bodyJson: any = {};
    try { bodyJson = await req.clone().json(); } catch {}
    const isCron =
      bodyJson?.cron === true ||
      req.headers.get("x-cron-source") === "pg_cron";

    if (!isCron) {
      const authHeader = req.headers.get("Authorization") || "";
      const jwt = authHeader.replace(/^Bearer\s+/i, "");
      if (!jwt) {
        return new Response(JSON.stringify({ error: "missing_jwt" }), {
          status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const userClient = createClient(url, anon, {
        global: { headers: { Authorization: `Bearer ${jwt}` } },
      });
      const { data: userData, error: userErr } = await userClient.auth.getUser();
      if (userErr || !userData.user) {
        return new Response(JSON.stringify({ error: "invalid_jwt" }), {
          status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const { data: approved } = await admin.rpc("is_approved", { _user_id: userData.user.id });
      if (!approved) {
        return new Response(JSON.stringify({ error: "not_approved" }), {
          status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }


    // 1) Consulta AO VIVO no Asaas as cobranças em aberto (vencidas e a vencer
    //    em 7 dias), as menos recentemente validadas primeiro. Camada extra caso
    //    algum webhook não chegue. Somente leitura no Asaas.
    let verificadas = 0, pagasAoVivo = 0;
    const limite = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
    const { data: abertas } = await admin.from("asaas_charges")
      .select("asaas_id").in("status", ["PENDING", "OVERDUE"]).lte("due_date", limite)
      .is("replaced_by_charge_id", null)
      .order("last_validated_at", { ascending: true, nullsFirst: true }).limit(Number(bodyJson?.lote) || 25);
    for (const c of abertas || []) {
      try {
        const v = await validarCobranca(admin, { asaasId: c.asaas_id, origem: "reconciliacao-30min" });
        verificadas++; if (v.paga) pagasAoVivo++;
      } catch (e) { console.warn("[reconciliar] asaas indisponível", String(e).slice(0, 120)); break; }
    }

    // Buscar cobranças pagas no Asaas
    const paidStatuses = ["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH"];
    const openLocal = ["pendente", "atrasado", "vencido", "a_vencer"];

    const { data: charges, error: cErr } = await admin
      .from("asaas_charges")
      .select("asaas_id, status, payment_date")
      .in("status", paidStatuses)
      .limit(20000);
    if (cErr) throw cErr;

    let updated = 0;
    const CHUNK = 300;
    const list = charges || [];
    for (let i = 0; i < list.length; i += CHUNK) {
      const slice = list.slice(i, i + CHUNK);
      const ids = slice.map((c: any) => c.asaas_id);
      const { data: lancs } = await admin
        .from("fin_lancamentos")
        .select("id, asaas_charge_id, status, data_pagamento")
        .in("asaas_charge_id", ids)
        .in("status", openLocal);

      for (const l of lancs || []) {
        const c = slice.find((x: any) => x.asaas_id === l.asaas_charge_id);
        if (!c) continue;
        const { error: uErr } = await admin
          .from("fin_lancamentos")
          .update({
            status: "recebido",
            data_pagamento: l.data_pagamento || c.payment_date || new Date().toISOString().slice(0, 10),
            updated_at: new Date().toISOString(),
          })
          .eq("id", l.id);
        if (!uErr) updated++;
      }
    }

    // Cópias vindas do ADVBox (advbox_transaction_id = externalReference do Asaas)
    const { data: refCharges } = await admin
      .from("asaas_charges")
      .select("external_reference, payment_date")
      .in("status", paidStatuses)
      .not("external_reference", "is", null)
      .limit(20000);
    const refList = (refCharges || []).filter((c: any) => /^\d+$/.test(String(c.external_reference)));
    for (let i = 0; i < refList.length; i += CHUNK) {
      const slice = refList.slice(i, i + CHUNK);
      const refs = slice.map((c: any) => Number(c.external_reference));
      const { data: lancs } = await admin
        .from("fin_lancamentos")
        .select("id, advbox_transaction_id, data_pagamento")
        .in("advbox_transaction_id", refs)
        .in("status", openLocal)
        .is("deleted_at", null);
      for (const l of lancs || []) {
        const c = slice.find((x: any) => String(x.external_reference) === String(l.advbox_transaction_id));
        if (!c) continue;
        const { error: uErr } = await admin
          .from("fin_lancamentos")
          .update({
            status: "recebido",
            data_pagamento: l.data_pagamento || c.payment_date || new Date().toISOString().slice(0, 10),
            updated_at: new Date().toISOString(),
          })
          .eq("id", l.id);
        if (!uErr) updated++;
      }
    }

    // Log em fin_audit_log (melhor esforço)
    try {
      await admin.from("fin_audit_log").insert({
        action: "reconciliar_status_asaas",
        details: { updated, cron: isCron, at: new Date().toISOString() } as any,
      });
    } catch (_) { /* tabela pode não aceitar o shape; ignore */ }

    return new Response(JSON.stringify({ updated, verificadas, pagasAoVivo, timestamp: new Date().toISOString() }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e: any) {
    console.error("fin-reconciliar-status error:", e);
    return new Response(JSON.stringify({ error: String(e?.message || e) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
