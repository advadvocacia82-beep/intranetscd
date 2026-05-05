import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const ADVBOX_URL = "https://app.advbox.com.br/api/v1/transactions";

interface PushBody {
  lancamento_ids: string[];
}

async function lookupId(
  supabase: any,
  table: string,
  nome: string | null | undefined,
): Promise<{ id: number | null; missing: string | null }> {
  if (!nome) return { id: null, missing: `${table}: nome vazio` };
  const { data } = await supabase
    .from(table)
    .select("advbox_id")
    .eq("nome", nome)
    .maybeSingle();
  if (!data) {
    // auto-create stub for admin to fill later
    await supabase.from(table).insert({ nome }).select().maybeSingle();
    return { id: null, missing: `${table}:${nome}` };
  }
  if (!data.advbox_id) return { id: null, missing: `${table}:${nome}` };
  return { id: Number(data.advbox_id), missing: null };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  try {
    const token = Deno.env.get("ADVBOX_API_TOKEN");
    if (!token) throw new Error("ADVBOX_API_TOKEN não configurado");

    const body = (await req.json().catch(() => ({}))) as Partial<PushBody>;
    const ids = Array.isArray(body.lancamento_ids) ? body.lancamento_ids : [];
    if (ids.length === 0) {
      return new Response(JSON.stringify({ success: true, processed: 0 }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: lancs, error: lErr } = await supabase
      .from("fin_lancamentos")
      .select("*")
      .in("id", ids);
    if (lErr) throw lErr;

    let pushed = 0;
    let pending = 0;
    const errors: any[] = [];

    for (const l of lancs || []) {
      // Skip if already synced to advbox
      if (l.advbox_transaction_id) {
        continue;
      }

      const cat = await lookupId(supabase, "advbox_categories_map", l.categoria);
      const user = await lookupId(supabase, "advbox_users_map", l.responsavel_nome || l.cliente_nome);
      // cost center: try from raw or fallback to a default field if exists
      const cc = await lookupId(supabase, "advbox_cost_centers_map", l.centro_custo);
      // bank account: from fin_contas
      let bankName: string | null = null;
      if (l.conta_origem_id) {
        const { data: conta } = await supabase
          .from("fin_contas").select("nome").eq("id", l.conta_origem_id).maybeSingle();
        bankName = conta?.nome ?? null;
      }
      const bank = await lookupId(supabase, "advbox_bank_accounts_map", bankName);

      const missing = [cat.missing, user.missing, cc.missing, bank.missing].filter(Boolean);
      if (missing.length > 0) {
        await supabase.from("fin_lancamentos").update({
          pendente_sync_advbox: true,
          sync_error: `Mapeamento faltando: ${missing.join(" | ")}`,
          sync_attempted_at: new Date().toISOString(),
        }).eq("id", l.id);
        pending++;
        continue;
      }

      const payload = {
        name: l.cliente_nome || l.descricao || "Lançamento Intranet",
        amount: Number(l.valor),
        date_due: l.data_vencimento,
        date_payment: l.data_pagamento || null,
        entry_type: l.tipo === "receita" ? "income" : "expense",
        description: l.descricao || "",
        users_id: user.id,
        categories_id: cat.id,
        cost_centers_id: cc.id,
        debit_account: bank.id,
        ...(l.processo_id && /^\d+$/.test(String(l.processo_id))
          ? { lawsuit_id: Number(l.processo_id) }
          : {}),
      };

      const resp = await fetch(ADVBOX_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "User-Agent": "Mozilla/5.0 LovableIntranet",
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });
      const respText = await resp.text();
      let respJson: any = null;
      try { respJson = JSON.parse(respText); } catch {}

      if (!resp.ok) {
        await supabase.from("fin_lancamentos").update({
          pendente_sync_advbox: true,
          sync_error: `ADVBox ${resp.status}: ${respText.substring(0, 500)}`,
          sync_attempted_at: new Date().toISOString(),
        }).eq("id", l.id);
        pending++;
        errors.push({ id: l.id, status: resp.status, body: respText.substring(0, 300) });
        continue;
      }

      const advboxId = respJson?.id || respJson?.data?.id || null;
      await supabase.from("fin_lancamentos").update({
        pendente_sync_advbox: false,
        sync_error: null,
        sync_attempted_at: new Date().toISOString(),
        advbox_transaction_id: advboxId ? String(advboxId) : l.advbox_transaction_id,
        origem: l.origem === "asaas" ? "asaas+advbox" : "intranet+advbox",
      }).eq("id", l.id);
      pushed++;
    }

    return new Response(JSON.stringify({ success: true, pushed, pending, errors }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e: any) {
    console.error("push-advbox-transaction error:", e);
    return new Response(JSON.stringify({ success: false, error: e.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
