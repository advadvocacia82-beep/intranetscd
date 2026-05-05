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
  const trimmed = (nome ?? "").trim();
  if (!trimmed) return { id: null, missing: `${table}: nome vazio (preencha categoria/centro/conta/responsável no lançamento)` };
  const { data } = await supabase
    .from(table)
    .select("advbox_id")
    .eq("nome", trimmed)
    .maybeSingle();
  if (!data) {
    // auto-create stub for admin to fill later
    await supabase.from(table).insert({ nome: trimmed }).select().maybeSingle();
    return { id: null, missing: `${table}:${trimmed}` };
  }
  if (!data.advbox_id) return { id: null, missing: `${table}:${trimmed}` };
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
    console.log("[push-advbox] received ids:", ids);
    if (ids.length === 0) {
      return new Response(JSON.stringify({ success: true, processed: 0, pushed: 0, pending: 0, missing_summary: [] }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: lancs, error: lErr } = await supabase
      .from("fin_lancamentos")
      .select("*")
      .in("id", ids);
    if (lErr) throw lErr;

    let pushed = 0;
    let updated = 0;
    let pending = 0;
    const errors: any[] = [];
    const missingAll = new Set<string>();

    for (const l of lancs || []) {
      const isUpdate = !!l.advbox_transaction_id;

      // Buscar nome do centro de custo (a partir do FK) e da conta bancária
      let centroNome: string | null = null;
      if (l.centro_custo_id) {
        const { data: cc } = await supabase
          .from("centros_custo").select("nome").eq("id", l.centro_custo_id).maybeSingle();
        centroNome = cc?.nome ?? null;
      }
      let bankName: string | null = null;
      if (l.conta_origem_id) {
        const { data: conta } = await supabase
          .from("fin_contas").select("nome").eq("id", l.conta_origem_id).maybeSingle();
        bankName = conta?.nome ?? null;
      }

      // Responsável: tenta buscar pelo created_by (profile.full_name) com fallback no cliente_nome
      let responsavelNome: string | null = null;
      if (l.created_by) {
        const { data: prof } = await supabase
          .from("profiles").select("full_name").eq("user_id", l.created_by).maybeSingle();
        responsavelNome = prof?.full_name ?? null;
      }
      if (!responsavelNome) responsavelNome = l.cliente_nome ?? null;

      console.log(`[push-advbox] lanc=${l.id} cat=${l.categoria} cc=${centroNome} bank=${bankName} resp=${responsavelNome}`);

      const cat = await lookupId(supabase, "advbox_categories_map", l.categoria);
      const user = await lookupId(supabase, "advbox_users_map", responsavelNome);
      const cc = await lookupId(supabase, "advbox_cost_centers_map", centroNome);
      const bank = await lookupId(supabase, "advbox_bank_accounts_map", bankName);

      const missing = [cat.missing, user.missing, cc.missing, bank.missing].filter(Boolean) as string[];
      if (missing.length > 0) {
        missing.forEach((m) => missingAll.add(m));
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

      const url = isUpdate ? `${ADVBOX_URL}/${l.advbox_transaction_id}` : ADVBOX_URL;
      const method = isUpdate ? "PUT" : "POST";

      console.log(`[push-advbox] ${method} ${url} payload=`, JSON.stringify(payload));

      const resp = await fetch(url, {
        method,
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

      console.log(`[push-advbox] response ${resp.status}:`, respText.substring(0, 500));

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

      const advboxId = respJson?.id || respJson?.data?.id || l.advbox_transaction_id || null;
      await supabase.from("fin_lancamentos").update({
        pendente_sync_advbox: false,
        sync_error: null,
        sync_attempted_at: new Date().toISOString(),
        advbox_transaction_id: advboxId ? String(advboxId) : l.advbox_transaction_id,
        origem: l.origem === "asaas" ? "asaas+advbox" : (isUpdate ? l.origem : "intranet+advbox"),
      }).eq("id", l.id);

      if (isUpdate) updated++; else pushed++;
    }

    return new Response(
      JSON.stringify({
        success: true,
        pushed,
        updated,
        pending,
        errors,
        missing_summary: Array.from(missingAll),
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (e: any) {
    console.error("push-advbox-transaction error:", e);
    return new Response(JSON.stringify({ success: false, error: e.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
