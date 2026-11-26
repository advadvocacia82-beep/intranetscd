// Recupera o vínculo de um lançamento com a cobrança real do Asaas.
// Usado quando o boleto aparece "sem ID Asaas" ou quando o link/PDF não abre.
// Estratégia:
//  1) Se já existe asaas_charge_id → reconsulta /payments/{id} e atualiza URLs/status.
//  2) Senão, procura a cobrança por CPF/CNPJ do cliente (customer) + valor + vencimento.
//  3) Como último recurso, procura por valor + vencimento entre as cobranças do período.
// Sempre grava/atualiza asaas_charges e vincula fin_lancamentos.asaas_charge_id.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireApprovedUser, corsHeaders } from "../_shared/auth.ts";
import { asaasFetch, AsaasRateLimitError } from "../_shared/asaas-client.ts";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

const onlyDigits = (v: unknown) => String(v ?? "").replace(/\D+/g, "");
const money = (v: unknown) => Number(Number(v ?? 0).toFixed(2));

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
  try {
    body = await req.json();
  } catch {
    return json({ error: "JSON inválido" }, 400);
  }

  const lancamentoId: string | null = body?.lancamento_id ?? null;
  let chargeId: string | null = body?.asaas_charge_id ?? null;
  const cpf = onlyDigits(body?.cliente_cpf_cnpj);
  const valor = money(body?.valor);
  const vencimento: string | null = body?.data_vencimento ?? null;

  const service = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } },
  );

  try {
    // Se veio somente o lançamento, tenta enriquecer os dados a partir do banco.
    let clienteNome: string | null = body?.cliente_nome ?? null;
    let cpfFinal = cpf;
    if (lancamentoId) {
      const { data: lanc } = await service
        .from("fin_lancamentos")
        .select("asaas_charge_id, cliente_nome, valor, data_vencimento, cliente_advbox_id")
        .eq("id", lancamentoId)
        .maybeSingle();
      if (lanc) {
        chargeId = chargeId || lanc.asaas_charge_id;
        clienteNome = clienteNome || lanc.cliente_nome;
        if (!cpfFinal && lanc.cliente_advbox_id) {
          const { data: cli } = await service
            .from("advbox_clients")
            .select("cpf_cnpj")
            .eq("advbox_id", lanc.cliente_advbox_id)
            .maybeSingle();
          cpfFinal = onlyDigits(cli?.cpf_cnpj);
        }
      }
    }

    let payment: any = null;

    // 1) Reconsulta direta
    if (chargeId) {
      const r = await asaasFetch(`/payments/${encodeURIComponent(chargeId)}`);
      if (r.ok && r.data?.id && r.data.deleted !== true) payment = r.data;
    }

    // 2) Busca por cliente (CPF/CNPJ) + valor + vencimento.
    //    Exige vencimento E valor iguais, e ignora cobrança excluída. Nunca
    //    aceita só o valor: outra parcela do mesmo cliente seria vinculada ao
    //    lançamento errado.
    if (!payment && cpfFinal && vencimento) {
      const cust = await asaasFetch(`/customers?cpfCnpj=${encodeURIComponent(cpfFinal)}`);
      const customers = Array.isArray(cust.data?.data) ? cust.data.data : [];
      for (const c of customers) {
        const list = await asaasFetch(`/payments?customer=${encodeURIComponent(c.id)}&limit=100`);
        const items = Array.isArray(list.data?.data) ? list.data.data : [];
        const iguais = items.filter(
          (p: any) => p.deleted !== true && money(p.value) === valor && p.dueDate === vencimento,
        );
        // Mais de uma candidata = ambíguo: não adivinhar, deixa para vínculo manual.
        if (iguais.length === 1) { payment = iguais[0]; break; }
      }
    }

    // (Removido) Busca só por vencimento + valor, sem cliente: pegava a cobrança
    // de QUALQUER cliente com o mesmo valor/data e a vinculava ao lançamento.

    if (!payment) {
      return json({
        linked: false,
        reason:
          "Não encontramos esta cobrança no Asaas. Gere o boleto pelo botão de cobrança para criar o vínculo.",
      });
    }

    if (lancamentoId) {
      const { data: jaVinculada } = await service
        .from("fin_lancamentos")
        .select("id")
        .eq("asaas_charge_id", payment.id)
        .is("deleted_at", null)
        .neq("id", lancamentoId)
        .limit(1);
      if (jaVinculada && jaVinculada.length > 0) {
        return json({
          linked: false,
          reason: "Esta cobrança do Asaas já está vinculada a outro lançamento.",
        });
      }
    }

    // Liga o lançamento à cobrança ANTES de gravar a cobrança: o gatilho do banco cria um lançamento
    // "espelho" para cada cobrança nova; ligando depois, o índice único barrava o vínculo (erro só logado) e a
    // parcela ficava duplicada (o seu lançamento + o espelho).
    if (lancamentoId) {
      const { data: ligado, error: preErr } = await service
        .from("fin_lancamentos")
        .update({ asaas_charge_id: payment.id, origem: "asaas" })
        .eq("id", lancamentoId)
        .is("asaas_charge_id", null)
        .is("deleted_at", null)
        .select("id");
      if (preErr) {
        console.error("[asaas-recover-charge] vínculo prévio falhou", preErr.message);
        return json({ linked: false, reason: "Não foi possível vincular a cobrança a este lançamento. Nada foi alterado." });
      }
      if (!ligado || ligado.length === 0) {
        // Já ligado à própria cobrança (reexecução) é ok; qualquer outro caso: não duplica.
        const { data: atual } = await service.from("fin_lancamentos").select("asaas_charge_id").eq("id", lancamentoId).maybeSingle();
        if (atual?.asaas_charge_id !== payment.id) {
          // Vínculo atual aponta para cobrança morta/inexistente? Então pode religar (lançamento "órfão").
          let orfao = false;
          if (atual?.asaas_charge_id) {
            const { data: ant } = await service.from("asaas_charges").select("status, gateway_missing").eq("asaas_id", atual.asaas_charge_id).maybeSingle();
            const st = String(ant?.status ?? "").toUpperCase();
            orfao = !ant || !!ant.gateway_missing || ["DELETED", "CANCELED", "CANCELLED", "REFUNDED", "REPROVED"].includes(st);
          }
          if (!orfao) {
            return json({ linked: false, reason: "Este lançamento já tem outra cobrança vinculada. Nada foi alterado." });
          }
          const { error: reErr } = await service.from("fin_lancamentos")
            .update({ asaas_charge_id: payment.id, origem: "asaas" }).eq("id", lancamentoId).eq("asaas_charge_id", atual.asaas_charge_id);
          if (reErr) return json({ linked: false, reason: "Não foi possível religar o lançamento. Nada foi alterado." });
        }
      }
    }

    // Grava/atualiza a cobrança
    const row = {
      asaas_id: payment.id,
      asaas_customer_id: payment.customer ?? null,
      customer_name: clienteNome || payment.customerName || "Cliente",
      customer_cpf_cnpj: cpfFinal || null,
      billing_type: payment.billingType ?? null,
      value: payment.value,
      net_value: payment.netValue ?? null,
      due_date: payment.dueDate,
      description: payment.description ?? null,
      status: payment.status ?? "PENDING",
      last_synced_status: payment.status ?? "PENDING",
      last_sync_at: new Date().toISOString(),
      payment_date: payment.paymentDate ?? payment.confirmedDate ?? null,
      invoice_url: payment.invoiceUrl ?? null,
      bank_slip_url: payment.bankSlipUrl ?? null,
      raw_payload: payment,
      created_by: userId,
    };
    const { error: upErr } = await service
      .from("asaas_charges")
      .upsert(row, { onConflict: "asaas_id" });
    if (upErr) {
      console.error("[asaas-recover-charge] upsert asaas_charges", upErr);
      // Desfaz o vínculo prévio: sem a cobrança gravada, o lançamento ficaria apontando para algo que o sistema não conhece.
      if (lancamentoId) {
        await service.from("fin_lancamentos").update({ asaas_charge_id: null }).eq("id", lancamentoId).eq("asaas_charge_id", payment.id);
      }
      return json({ linked: false, reason: "Não foi possível gravar a cobrança. Nada foi alterado." });
    }

    if (lancamentoId) {
      const { error: linkErr } = await service
        .from("fin_lancamentos")
        .update({ asaas_charge_id: payment.id, origem: "asaas" })
        .eq("id", lancamentoId)
        .eq("asaas_charge_id", payment.id);
      if (linkErr) console.error("[asaas-recover-charge] link fin_lancamentos", linkErr);
    }

    return json({
      linked: true,
      asaas_id: payment.id,
      status: payment.status,
      invoice_url: payment.invoiceUrl ?? null,
      bank_slip_url: payment.bankSlipUrl ?? null,
      due_date: payment.dueDate,
      value: payment.value,
    });
  } catch (e) {
    if (e instanceof AsaasRateLimitError) return json({ error: e.message }, 429);
    console.error("[asaas-recover-charge] fatal", e);
    return json({ error: "Erro inesperado", detail: String(e) }, 500);
  }
});
