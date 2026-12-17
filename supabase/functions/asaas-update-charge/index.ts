// Atualiza uma cobrança no Asaas e sincroniza no banco local.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireApprovedUser } from "../_shared/auth.ts";
import { emitirNotaDaBaixaAgora } from "../_shared/nfse-baixa-manual-deps.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const ASAAS_BASE = "https://api.asaas.com/v3";
const ASAAS_API_KEY = Deno.env.get("ASAAS_API_KEY");

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function asaasFetch(path: string, init: RequestInit = {}) {
  const res = await fetch(`${ASAAS_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      "User-Agent": "IntranetSCD/1.0",
      access_token: ASAAS_API_KEY!,
      ...(init.headers || {}),
    },
  });
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = { raw: text }; }
  return { ok: res.ok, status: res.status, data };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  let userId: string;
  try { userId = (await requireApprovedUser(req)).userId; }
  catch (resp) { if (resp instanceof Response) return resp; throw resp; }

  if (!ASAAS_API_KEY) return json({ error: "ASAAS_API_KEY não configurada" }, 500);

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Invalid JSON" }, 400); }

  const {
    asaas_id,
    customer_name,
    value,
    due_date,
    description,
    billing_type,
    observations,
    status, // se RECEIVED/CONFIRMED → tenta receiveInCash no Asaas
    payment_date, // data do pagamento manual (opcional, default hoje)
  } = body || {};

  if (!asaas_id) return json({ error: "asaas_id é obrigatório" }, 400);

  console.log("[asaas-update-charge] start", { asaas_id, status, payment_date });

  // Atualiza campos editáveis no Asaas
  const payload: any = {};
  if (value != null) payload.value = Number(value);
  if (due_date) payload.dueDate = due_date;
  if (description !== undefined) payload.description = description || null;
  if (billing_type) payload.billingType = billing_type;

  let asaasData: any = null;
  if (Object.keys(payload).length > 0) {
    const upd = await asaasFetch(`/payments/${asaas_id}`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    if (!upd.ok) {
      console.error("[asaas-update-charge] asaas update failed", upd);
      return json({ error: "Falha ao atualizar no Asaas", detail: upd.data }, 400);
    }
    asaasData = upd.data;
  }

  // Marca como recebido manualmente no Asaas (dinheiro/PIX externo etc.)
  let receivedInCash = false;
  let notaParaEmitir: string | null = null;
  if (status === "RECEIVED" || status === "CONFIRMED") {
    // Garante que temos os dados atuais da cobrança (valor, status)
    if (!asaasData) {
      const cur = await asaasFetch(`/payments/${asaas_id}`, { method: "GET" });
      if (!cur.ok) {
        console.error("[asaas-update-charge] fetch payment failed", cur);
        return json({ error: "Falha ao consultar cobrança no Asaas", detail: cur.data }, 400);
      }
      asaasData = cur.data;
    }
    const currentStatus = asaasData?.status;
    const alreadyPaid = currentStatus === "RECEIVED" || currentStatus === "CONFIRMED" || currentStatus === "RECEIVED_IN_CASH";
    if (!alreadyPaid) {
      const today = new Date().toISOString().slice(0, 10);
      const pd = payment_date || today;
      const pv = value != null ? Number(value) : Number(asaasData?.value);
      if (!pv || pv < 1) {
        return json({ error: "Valor inválido para baixa manual (mínimo R$ 1,00).", detail: { value: pv } }, 400);
      }
      // Nota fiscal por baixa manual (se a opção estiver ligada): entra na fila ANTES de avisar o Asaas,
      // para a confirmação dele nunca gerar uma segunda nota. Erro aqui não impede a baixa.
      const nfDb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
      let notaAgendada = false;
      let notaIdAgendada: string | null = null;
      try {
        const { data: lancNf } = await nfDb.from("fin_lancamentos").select("id").eq("asaas_charge_id", asaas_id).is("deleted_at", null).limit(1);
        const { data: ag } = await nfDb.rpc("nfse_agendar_baixa_manual", {
          p_lancamento_id: lancNf?.[0]?.id ?? null, p_payment_id: asaas_id, p_user_id: userId, p_valor: pv, p_previa: true,
        });
        notaAgendada = (ag as any)?.agendada === true;
        notaIdAgendada = notaAgendada ? ((ag as any)?.nota_id ?? null) : null;
      } catch (e) {
        console.error("[asaas-update-charge] nota não agendada", String(e));
      }
      let rec;
      try {
        rec = await asaasFetch(`/payments/${asaas_id}/receiveInCash`, {
          method: "POST",
          body: JSON.stringify({ paymentDate: pd, value: pv, notifyCustomer: false }),
        });
      } catch (e) {
        // Sem resposta do Asaas: a baixa não aconteceu, então a nota que ESTA chamada agendou sai da fila.
        if (notaAgendada) {
          await nfDb.rpc("nfse_remover_da_fila", { p_lancamento_id: null, p_payment_id: asaas_id, p_user_id: userId, p_motivo: "A baixa não foi concluída no Asaas." });
        }
        throw e;
      }
      if (!rec.ok) {
        // Só desfaz o que ESTA chamada agendou (a nota agendada pela própria baixa do lançamento continua valendo).
        if (notaAgendada) {
          await nfDb.rpc("nfse_remover_da_fila", { p_lancamento_id: null, p_payment_id: asaas_id, p_user_id: userId, p_motivo: "A baixa não foi aceita pelo Asaas." });
        }
        console.error("[asaas-update-charge] receiveInCash failed", rec);
        const msg = rec.data?.errors?.[0]?.description || "Falha ao marcar como recebida no Asaas";
        return json({ error: msg, detail: rec.data }, 400);
      }
      asaasData = rec.data;
      receivedInCash = true;
      notaParaEmitir = notaIdAgendada;
    }
  }

  // Atualiza no banco local
  const service = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } },
  );

  const updateRow: any = { updated_at: new Date().toISOString() };
  if (customer_name !== undefined) updateRow.customer_name = customer_name;
  if (value != null) updateRow.value = Number(value);
  if (due_date) updateRow.due_date = due_date;
  if (description !== undefined) updateRow.description = description || null;
  if (billing_type) updateRow.billing_type = billing_type;
  if (status) updateRow.status = status;
  if (status === "RECEIVED" || status === "CONFIRMED") {
    updateRow.payment_date = payment_date || new Date().toISOString().slice(0, 10);
  }
  if (asaasData) {
    updateRow.value = asaasData.value ?? updateRow.value;
    updateRow.due_date = asaasData.dueDate ?? updateRow.due_date;
    updateRow.status = asaasData.status ?? updateRow.status;
    if (asaasData.paymentDate || asaasData.clientPaymentDate) {
      updateRow.payment_date = asaasData.paymentDate || asaasData.clientPaymentDate;
    }
    updateRow.invoice_url = asaasData.invoiceUrl ?? null;
    updateRow.bank_slip_url = asaasData.bankSlipUrl ?? null;
    updateRow.raw_payload = asaasData;
  }

  // Observações: tenta gravar se a coluna existir; senão ignora
  if (observations !== undefined) {
    const { error: obsErr } = await service
      .from("asaas_charges")
      .update({ ...updateRow, observations })
      .eq("asaas_id", asaas_id);
    if (obsErr && /observations/i.test(obsErr.message)) {
      // coluna não existe — atualiza sem ela
      const { error: e2 } = await service
        .from("asaas_charges")
        .update(updateRow)
        .eq("asaas_id", asaas_id);
      if (e2) return json({ error: e2.message }, 500);
    } else if (obsErr) {
      return json({ error: obsErr.message }, 500);
    }
  } else {
    const { error: dbErr } = await service
      .from("asaas_charges")
      .update(updateRow)
      .eq("asaas_id", asaas_id);
    if (dbErr) return json({ error: dbErr.message }, 500);
  }

  // Nota fiscal da baixa: emitida na hora (sem espera). Falha aqui nunca desfaz a baixa; a nota fica em "Precisam de atenção".
  const emissao = await emitirNotaDaBaixaAgora(service, notaParaEmitir, { confiarNoAsaas: true });

  return json({ ok: true, received_in_cash: receivedInCash, asaas: asaasData, nota_fiscal: emissao ? { emissao: emissao.acao, aviso: emissao.acao !== "emitida" ? emissao.motivo : null } : null });
});
