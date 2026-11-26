// Reconcilia status local com Asaas: lançamentos pendentes cuja cobrança já foi recebida.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { validarCobranca } from "../_shared/asaas-cobranca.ts";
import { authenticateCronRequest } from "../_shared/cron-auth.ts";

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

    // Modo cron SEM credencial de cron (Bearer do segredo do agendador): continua fazendo a reconciliação
    // LOCAL (idempotente, só olha o que já está em asaas_charges), mas NÃO consulta o Asaas ao vivo —
    // senão qualquer pessoa na internet gastaria a cota do Asaas com {cron:true}.
    let podeConsultarAsaas = true;
    if (isCron) {
      try { podeConsultarAsaas = authenticateCronRequest(req) === null; } catch { podeConsultarAsaas = false; }
      if (!podeConsultarAsaas) console.warn("[fin-reconciliar-status] modo cron sem credencial: só reconciliação local (confira o Bearer do agendador)");
    }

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
      .order("last_validated_at", { ascending: true, nullsFirst: true })
      // teto de 50 por chamada (antes o corpo da requisição definia o tamanho sem limite)
      .limit(podeConsultarAsaas ? Math.min(Math.max(Number(bodyJson?.lote) || 25, 1), 50) : 0);
    for (const c of abertas || []) {
      try {
        const v = await validarCobranca(admin, { asaasId: c.asaas_id, origem: "reconciliacao-30min" });
        verificadas++; if (v.paga) pagasAoVivo++;
      } catch (e) { console.warn("[reconciliar] asaas indisponível", String(e).slice(0, 120)); break; }
    }

    // Buscar cobranças pagas no Asaas
    const paidStatuses = ["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH", "DUNNING_RECEIVED"];
    const hojeFortaleza = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Fortaleza" }).format(new Date());
    // O PostgREST corta em 1000 linhas mesmo com .limit(20000): pagina de verdade (ordem estável).
    const paginar = async (montar: (from: number, to: number) => any) => {
      const out: any[] = [];
      for (let from = 0; from < 50000; from += 1000) {
        const { data, error } = await montar(from, from + 999);
        if (error) throw error;
        out.push(...(data ?? []));
        if (!data || data.length < 1000) break;
      }
      return out;
    };
    const openLocal = ["pendente", "atrasado", "vencido", "a_vencer"];

    const charges = await paginar((from, to) =>
      admin.from("asaas_charges").select("asaas_id, status, payment_date")
        .in("status", paidStatuses).order("asaas_id", { ascending: true }).range(from, to));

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
            data_pagamento: l.data_pagamento || c.payment_date || hojeFortaleza,
            updated_at: new Date().toISOString(),
          })
          .eq("id", l.id);
        if (!uErr) updated++;
      }
    }

    // Cópias vindas do ADVBox (advbox_transaction_id = externalReference do Asaas)
    const refCharges = await paginar((from, to) =>
      admin.from("asaas_charges").select("external_reference, payment_date")
        .in("status", paidStatuses).not("external_reference", "is", null)
        .order("asaas_id", { ascending: true }).range(from, to));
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
            data_pagamento: l.data_pagamento || c.payment_date || hojeFortaleza,
            updated_at: new Date().toISOString(),
          })
          .eq("id", l.id);
        if (!uErr) updated++;
      }
    }

    // Log em fin_audit_log (melhor esforço)
    try {
      if (isCron && !podeConsultarAsaas) throw new Error("skip-audit");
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
