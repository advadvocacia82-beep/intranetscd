// Cria/sincroniza cliente no Asaas e gera uma cobrança (BOLETO/PIX/CREDIT_CARD/UNDEFINED).
// Requer JWT do usuário autenticado.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireApprovedUser } from "../_shared/auth.ts";
import { asaasFetch, AsaasRateLimitError } from "../_shared/asaas-client.ts";
import {
  validarCobranca,
  buscarLinhaDigitavel,
  registrarHistorico,
  registrarInconsistencia,
  mask,
  PAID_GATEWAY,
} from "../_shared/asaas-cobranca.ts";
import { cobrancasIrmas } from "../_shared/cobranca-parcela.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const ASAAS_API_KEY = Deno.env.get("ASAAS_API_KEY");

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {

  // Onda 1 — guardião de autenticação centralizado (já valida JWT + approved)
  let userId: string;
  try {
    const ctx = await requireApprovedUser(req);
    userId = ctx.userId;
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  if (!ASAAS_API_KEY) {
    return json({ error: "ASAAS_API_KEY não configurada" }, 500);
  }

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Invalid JSON" }, 400); }

  const {
    customer_name,
    customer_cpf_cnpj,
    customer_email,
    customer_phone,
    billing_type = "UNDEFINED", // BOLETO | PIX | CREDIT_CARD | UNDEFINED
    value,
    due_date, // YYYY-MM-DD
    description,
    external_reference,
    interest_percent, // % ao mês
    fine_percent, // % multa
    discount_value,
    discount_due_days,
    installment_count,
    installment_value,
    lancamento_id,
    // Carnê: ids dos lançamentos JÁ gravados (1 por parcela, em ordem de vencimento). O servidor
    // liga cada parcela do Asaas ao seu lançamento ANTES de qualquer espelho ser criado pelo banco.
    lancamento_ids,
  } = body || {};

  if (!customer_name || !value || !due_date) {
    return json({ error: "Campos obrigatórios: customer_name, value, due_date" }, 400);
  }

  console.log("[asaas-create-charge] start", { value, due_date, billing_type, lancamento: mask(lancamento_id) });

  const service = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } }
  );

  // ── TRAVA DE SEGURANÇA ────────────────────────────────────────────────────
  // Nunca gerar cobrança nova para parcela já paga, e reaproveitar cobrança
  // pendente válida em vez de duplicar no provedor.
  const cpfDigitsTrava = String(customer_cpf_cnpj ?? "").replace(/\D+/g, "");
  const idempotencyKey = [
    lancamento_id || `${cpfDigitsTrava}|${description ?? ""}`,
    Number(value).toFixed(2),
    due_date,
    String(billing_type),
    installment_count ? `x${installment_count}` : "x1",
  ].join("::").slice(0, 200);

  if (lancamento_id) {
    const { data: parcela } = await service
      .from("fin_lancamentos")
      .select("id, status, asaas_charge_id")
      .eq("id", lancamento_id)
      .maybeSingle();

    if (parcela && ["recebido", "pago"].includes(String(parcela.status))) {
      console.warn("[asaas-create-charge] bloqueado: parcela já paga", mask(lancamento_id));
      return json({
        error: "Esta parcela já está paga. Não é possível gerar uma nova cobrança.",
        code: "PARCELA_JA_PAGA",
      }, 409);
    }

    if (parcela?.asaas_charge_id) {
      const validacao = await validarCobranca(service, {
        asaasId: parcela.asaas_charge_id,
        lancamentoId: parcela.id,
        origem: "create-charge:trava",
        userId,
      });
      if (validacao.paga) {
        return json({
          error: "O provedor financeiro confirmou o pagamento desta parcela. A baixa foi aplicada.",
          code: "PARCELA_JA_PAGA",
        }, 409);
      }
      if (validacao.valida && validacao.pode_pagar) {
        console.log("[asaas-create-charge] reaproveitando cobrança válida", mask(parcela.asaas_charge_id));
        return json({
          ok: true,
          reused: true,
          installment_charges: [],
          charge: {
            asaas_id: parcela.asaas_charge_id,
            status: validacao.status_gateway,
            value: validacao.value,
            due_date: validacao.due_date,
            invoice_url: validacao.url,
            pix_payload: validacao.pix_copia_cola,
            pix_image: validacao.pix_qr_image,
            digitable_line: validacao.linha_digitavel,
          },
        });
      }
      // Cobrança antiga inválida/cancelada → segue para regeneração vinculada.
      console.warn("[asaas-create-charge] cobrança anterior inválida, regenerando", mask(parcela.asaas_charge_id));
    }
  }

  // ── SÉRIE DE LANÇAMENTOS DO CARNÊ ──────────────────────────────────────────
  // Se o carnê nasce de lançamentos já gravados (1 por parcela), confere TUDO antes de criar
  // qualquer coisa no Asaas: quantidade, cliente livre de cobrança e nada pago/excluído.
  let idsSerie: string[] = [];
  if (Array.isArray(lancamento_ids) && lancamento_ids.length > 0) {
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const ids = lancamento_ids.map((v: unknown) => String(v));
    if (!ids.every((v: string) => uuid.test(v)) || new Set(ids).size !== ids.length) {
      return json({ error: "Lista de lançamentos do carnê inválida.", code: "LANCAMENTOS_INVALIDOS" }, 400);
    }
    if (Number(installment_count) !== ids.length) {
      return json({
        error: `O carnê tem ${Number(installment_count) || 1} parcela(s), mas foram informados ${ids.length} lançamento(s).`,
        code: "LANCAMENTOS_INVALIDOS",
      }, 409);
    }
    const { data: serie } = await service
      .from("fin_lancamentos")
      .select("id, tipo, status, asaas_charge_id, deleted_at, data_pagamento")
      .in("id", ids);
    const ok = (serie ?? []).length === ids.length && (serie ?? []).every((l: any) =>
      !l.deleted_at && l.tipo === "receita" && !l.asaas_charge_id && !l.data_pagamento &&
      !["recebido", "pago", "cancelado"].includes(String(l.status)));
    if (!ok) {
      return json({
        error: "Algum lançamento da série já tem cobrança, foi pago, cancelado ou excluído. Nenhum carnê foi criado.",
        code: "LANCAMENTOS_INVALIDOS",
      }, 409);
    }
    idsSerie = ids;
  }

  // ── TRAVA DE PARCELA (independe do lançamento) ─────────────────────────────
  // Impede duas cobranças para a MESMA parcela do mesmo contrato/cliente:
  // mesmo CPF + mesmo valor + mesma "Parcela X de Y" + vencimento no mesmo mês.
  {
    const irmas = await cobrancasIrmas(service, {
      customer_cpf_cnpj: cpfDigitsTrava,
      value: Number(value),
      due_date,
      description,
    });
    const paga = irmas.find((c: any) => PAID_GATEWAY.includes(String(c.status)));
    if (paga) {
      console.warn("[asaas-create-charge] bloqueado: parcela já paga em cobrança irmã", mask(paga.asaas_id));
      return json({
        error: "Esta parcela já foi paga em outra cobrança deste contrato. Nenhuma cobrança nova foi gerada.",
        code: "PARCELA_JA_PAGA",
        asaas_id: paga.asaas_id,
      }, 409);
    }
    const aberta = irmas.find(
      (c: any) =>
        ["PENDING", "OVERDUE", "AWAITING_RISK_ANALYSIS", "UNDEFINED"].includes(String(c.status)) &&
        !c.replaced_by_charge_id,
    );
    if (aberta) {
      const validacao = await validarCobranca(service, {
        asaasId: aberta.asaas_id,
        lancamentoId: lancamento_id ?? null,
        origem: "create-charge:trava-parcela",
        userId,
      });
      if (validacao.paga) {
        return json({
          error: "O provedor financeiro confirmou o pagamento desta parcela. Nenhuma cobrança nova foi gerada.",
          code: "PARCELA_JA_PAGA",
          asaas_id: aberta.asaas_id,
        }, 409);
      }
      if (validacao.valida && validacao.pode_pagar) {
        console.log("[asaas-create-charge] reaproveitando cobrança da mesma parcela", mask(aberta.asaas_id));
        if (lancamento_id) {
          await service
            .from("fin_lancamentos")
            .update({ asaas_charge_id: aberta.asaas_id, origem: "asaas" })
            .eq("id", lancamento_id);
        }
        return json({
          ok: true,
          reused: true,
          installment_charges: [],
          charge: {
            asaas_id: aberta.asaas_id,
            status: validacao.status_gateway,
            value: validacao.value,
            due_date: validacao.due_date,
            invoice_url: validacao.url,
            pix_payload: validacao.pix_copia_cola,
            pix_image: validacao.pix_qr_image,
            digitable_line: validacao.linha_digitavel,
          },
        });
      }
    }
  }

  // Idempotência: mesma solicitação repetida não cria cobrança nova.
  {
    const { data: jaExiste } = await service
      .from("asaas_charges")
      .select("asaas_id, status")
      .eq("idempotency_key", idempotencyKey)
      .maybeSingle();
    if (jaExiste?.asaas_id) {
      const validacao = await validarCobranca(service, {
        asaasId: jaExiste.asaas_id,
        lancamentoId: lancamento_id ?? null,
        origem: "create-charge:idempotencia",
        userId,
      });
      if (validacao.valida) {
        console.log("[asaas-create-charge] idempotência: devolvendo cobrança existente");
        return json({
          ok: true,
          reused: true,
          installment_charges: [],
          charge: {
            asaas_id: jaExiste.asaas_id,
            status: validacao.status_gateway,
            value: validacao.value,
            due_date: validacao.due_date,
            invoice_url: validacao.url,
            pix_payload: validacao.pix_copia_cola,
            pix_image: validacao.pix_qr_image,
            digitable_line: validacao.linha_digitavel,
          },
        });
      }
    }
  }

  // ── TRAVA DE CARNÊ DUPLICADO ───────────────────────────────────────────────
  // Carnês não gravam idempotency_key (cada parcela tem seu próprio payment).
  // Antes de criar outro parcelamento, procura um carnê ATIVO do mesmo CPF com
  // a mesma 1ª data e o mesmo valor de parcela. Se existir, não cria outro.
  if (Number(installment_count) > 1 && cpfDigitsTrava) {
    const valorParcela = Number(installment_value ?? value);
    const { data: existentes } = await service
      .from("asaas_charges")
      .select("asaas_id, status, value, due_date, raw_payload")
      .eq("customer_cpf_cnpj", cpfDigitsTrava)
      .eq("due_date", due_date)
      .limit(50);
    const ativo = (existentes ?? []).find((c: any) =>
      c?.raw_payload?.installment &&
      Math.abs(Number(c.value) - valorParcela) <= 0.01 &&
      !["DELETED", "REFUNDED", "CANCELLED", "CANCELED", "CHARGEBACK"].includes(String(c.status).toUpperCase())
    );
    if (ativo) {
      console.warn("[asaas-create-charge] bloqueado: carnê equivalente já existe", mask(ativo.asaas_id));
      return json({
        error: "Já existe um carnê ativo deste cliente com a mesma data e valor de parcela. Nenhum carnê novo foi criado — use \"Carnê\" para imprimir o existente.",
        code: "CARNE_JA_EXISTE",
        asaas_id: ativo.asaas_id,
        installment_id: ativo.raw_payload.installment,
      }, 409);
    }
  }

  // 1. Buscar/criar cliente — evita duplicar cadastro no Asaas.
  //    Prioridade de identidade: CPF/CNPJ → e-mail → nome exato.
  //    Regra de segurança: e-mail e nome NUNCA podem apontar para um cadastro
  //    de outra pessoa (e-mail compartilhado por familiares, homônimos). Um
  //    cadastro achado por e-mail/nome só é reaproveitado se o CPF/CNPJ dele
  //    for o mesmo informado, ou se ele não tiver CPF/CNPJ (e, no caso do
  //    e-mail, o nome também bater). Caso contrário, cria um cadastro novo.
  let asaasCustomerId: string | null = null;
  try {
    const cpfDigits = String(customer_cpf_cnpj ?? "").replace(/\D+/g, "");
    const norm = (v: unknown) =>
      String(v ?? "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-zA-Z0-9]+/g, " ")
        .trim()
        .toUpperCase();
    // Cadastro candidato é compatível quando não contradiz o CPF/CNPJ informado.
    const compativelComCpf = (c: any) => {
      const cand = String(c?.cpfCnpj ?? "").replace(/\D+/g, "");
      if (!cpfDigits) return true;
      return !cand || cand === cpfDigits;
    };
    if (cpfDigits) {
      const search = await asaasFetch(`/customers?cpfCnpj=${encodeURIComponent(cpfDigits)}`);
      if (search.ok && search.data?.data?.length > 0) {
        asaasCustomerId = search.data.data[0].id;
        console.log("[asaas-create-charge] existing customer by cpf", asaasCustomerId);
      }
    }
    if (!asaasCustomerId && customer_email) {
      const byEmail = await asaasFetch(`/customers?email=${encodeURIComponent(customer_email)}`);
      const candidates = Array.isArray(byEmail.data?.data) ? byEmail.data.data : [];
      const match = candidates.find(
        (c: any) => compativelComCpf(c) && norm(c.name) === norm(customer_name),
      );
      if (match) {
        asaasCustomerId = match.id;
        console.log("[asaas-create-charge] existing customer by email+name", asaasCustomerId);
      } else if (candidates.length > 0) {
        console.warn("[asaas-create-charge] e-mail já usado por outro cadastro — não reaproveitado");
      }
    }
    if (!asaasCustomerId && customer_name) {
      const byName = await asaasFetch(`/customers?name=${encodeURIComponent(customer_name)}`);
      const candidates = Array.isArray(byName.data?.data) ? byName.data.data : [];
      const exact = candidates.find((c: any) => norm(c.name) === norm(customer_name) && compativelComCpf(c));
      if (exact) {
        asaasCustomerId = exact.id;
        console.log("[asaas-create-charge] existing customer by name", asaasCustomerId);
      }
    }
    if (!asaasCustomerId) {
      const create = await asaasFetch("/customers", {
        method: "POST",
        body: JSON.stringify({
          name: customer_name,
          cpfCnpj: cpfDigits || undefined,
          email: customer_email || undefined,
          mobilePhone: customer_phone || undefined,
        }),
      });
      if (!create.ok) {
        console.error("[asaas-create-charge] customer create failed", create);
        return json({ error: "Falha ao criar cliente no Asaas", detail: create.data }, 400);
      }
      asaasCustomerId = create.data.id;
      console.log("[asaas-create-charge] created customer", asaasCustomerId);
    }
  } catch (e) {
    console.error("[asaas-create-charge] customer error", e);
    return json({ error: "Erro ao processar cliente", detail: String(e) }, 500);
  }

  // 2. Criar cobrança
  const payload: any = {
    customer: asaasCustomerId,
    billingType: billing_type,
    value: Number(value),
    dueDate: due_date,
    description: description || undefined,
    externalReference: external_reference || undefined,
  };
  if (interest_percent) payload.interest = { value: Number(interest_percent) };
  if (fine_percent) payload.fine = { value: Number(fine_percent) };
  if (discount_value && discount_due_days != null) {
    payload.discount = { value: Number(discount_value), dueDateLimitDays: Number(discount_due_days) };
  }
  if (installment_count && installment_value) {
    payload.installmentCount = Number(installment_count);
    payload.installmentValue = Number(installment_value);
  }

  const charge = await asaasFetch("/payments", {
    method: "POST",
    body: JSON.stringify(payload),
  });

  if (!charge.ok) {
    console.error("[asaas-create-charge] charge failed", charge.status);
    await registrarInconsistencia(service, {
      tipo: "falha_na_geracao",
      lancamento_id: lancamento_id ?? null,
      cliente_nome: customer_name,
      descricao: description ?? null,
      vencimento: due_date ?? null,
      valor_sistema: Number(value) || null,
      divergencia: "Provedor financeiro recusou a criação da cobrança",
      detalhes: { gateway_status: charge.status },
    });
    return json({
      error: "FALHA NA GERAÇÃO: o provedor financeiro não criou a cobrança. Não envie boleto/Pix ao cliente.",
      code: "FALHA_NA_GERACAO",
      detail: charge.data,
    }, 400);
  }

  const p = charge.data;
  console.log("[asaas-create-charge] created", p.id, p.status);

  // 3. Buscar QR PIX se aplicável
  let pixPayload: string | null = null;
  let pixEncodedImage: string | null = null;
  // Boleto também recebe o QR Pix da própria cobrança (o cliente pode pagar o boleto por Pix).
  if (billing_type === "PIX" || billing_type === "UNDEFINED" || billing_type === "BOLETO") {
    try {
      const pix = await asaasFetch(`/payments/${p.id}/pixQrCode`);
      if (pix.ok) {
        pixPayload = pix.data?.payload ?? null;
        pixEncodedImage = pix.data?.encodedImage ?? null;
      }
    } catch (e) {
      console.warn("[asaas-create-charge] pix qr fetch failed", e);
    }
  }

  // 3.1 Linha digitável / código de barras reais (boleto)
  let linhaDigitavel: string | null = null;
  let codigoBarras: string | null = null;
  if (billing_type === "BOLETO" || billing_type === "UNDEFINED") {
    const slip = await buscarLinhaDigitavel(p.id);
    linhaDigitavel = slip.identificationField;
    codigoBarras = slip.barCode;
  }

  // 4. Salvar no banco
  const installmentId = p.installment ?? null;
  // PDF nativo do carnê do Asaas (quando há parcelamento)
  const paymentBookUrl = installmentId
    ? `https://www.asaas.com/installment/paymentBook/${installmentId}`
    : null;

  const row = {
    asaas_id: p.id,
    asaas_customer_id: asaasCustomerId,
    customer_name,
    customer_cpf_cnpj: customer_cpf_cnpj || null,
    customer_email: customer_email || null,
    customer_phone: customer_phone || null,
    billing_type: p.billingType,
    value: p.value,
    net_value: p.netValue ?? null,
    due_date: p.dueDate,
    description: p.description ?? null,
    external_reference: p.externalReference ?? null,
    status: p.status ?? "PENDING",
    last_synced_status: p.status ?? "PENDING",
    last_sync_at: new Date().toISOString(),
    last_validated_at: new Date().toISOString(),
    payment_date: p.paymentDate ?? p.confirmedDate ?? null,
    invoice_url: p.invoiceUrl ?? null,
    bank_slip_url: p.bankSlipUrl ?? null,
    pix_qr_code: pixPayload,
    pix_copia_cola: pixPayload,
    pix_qr_image: pixEncodedImage,
    digitable_line: linhaDigitavel,
    bank_slip_barcode: codigoBarras ?? p.identificationField ?? null,
    generation_state: "CONFIRMADA",
    generation_error: null,
    gateway_missing: false,
    idempotency_key: installmentId ? null : idempotencyKey,
    raw_payload: p,
    created_by: userId,
  };

  // Liga o lançamento à cobrança ANTES de gravar a cobrança: o gatilho do banco cria um lançamento
  // "espelho" para cada cobrança nova, e sem esta ligação prévia a parcela aparecia em dobro
  // (o seu lançamento + o espelho), a duplicada ficando em aberto depois do pagamento.
  const ligarLancamento = async (lancId: string | null | undefined, chargeId: string) => {
    if (!lancId) return;
    const { error: linkErr } = await service
      .from("fin_lancamentos")
      .update({ asaas_charge_id: chargeId, origem: "asaas" })
      .eq("id", lancId)
      .is("asaas_charge_id", null)
      .is("deleted_at", null);
    if (linkErr) console.error("[asaas-create-charge] ligação prévia falhou", mask(lancId), linkErr.message);
  };
  if (!installmentId) await ligarLancamento(lancamento_id, p.id);
  else if (idsSerie.length > 0) await ligarLancamento(idsSerie[0], p.id);

  const { error: dbErr } = await service
    .from("asaas_charges")
    .upsert(row, { onConflict: "asaas_id" });

  if (dbErr) {
    // A cobrança existe no Asaas, mas não conseguimos confirmar o registro local.
    // Não liberamos boleto/Pix sem confirmação: marcamos FALHA NA GERAÇÃO.
    console.error("[asaas-create-charge] db error", dbErr.code, dbErr.message);
    await registrarInconsistencia(service, {
      tipo: "falha_na_geracao",
      asaas_id: p.id,
      lancamento_id: lancamento_id ?? null,
      cliente_nome: customer_name,
      descricao: description ?? null,
      vencimento: p.dueDate ?? null,
      valor_gateway: p.value ?? null,
      status_gateway: p.status ?? null,
      divergencia: "Cobrança criada no provedor mas não confirmada na Intranet",
      detalhes: { db_error_code: dbErr.code },
    });
    return json({
      error:
        "A cobrança foi criada no provedor, mas não foi possível confirmar o registro na Intranet. " +
        "Ela está marcada como FALHA NA GERAÇÃO — sincronize antes de enviar ao cliente.",
      code: "FALHA_NA_GERACAO",
      asaas_id: p.id,
    }, 502);
  }

  // Confirmação obrigatória: o registro precisa existir de fato no banco.
  {
    const { data: confirmada } = await service
      .from("asaas_charges")
      .select("asaas_id, status")
      .eq("asaas_id", p.id)
      .maybeSingle();
    if (!confirmada?.asaas_id) {
      console.error("[asaas-create-charge] confirmação local ausente", mask(p.id));
      return json({
        error: "Não foi possível confirmar o registro da cobrança. Sincronize com o gateway antes de imprimir.",
        code: "FALHA_NA_GERACAO",
        asaas_id: p.id,
      }, 502);
    }
  }

  await registrarHistorico(service, {
    asaas_id: p.id,
    lancamento_id: lancamento_id ?? null,
    status_anterior: null,
    status_novo: p.status ?? "PENDING",
    origem: "criacao",
    payment_method: p.billingType ?? null,
    detalhes: { installment_id: installmentId },
    created_by: userId,
  });


  // 5. Parcelamento (carnê): grava TODAS as parcelas reais do Asaas.
  //    Cada boleto entra com o SEU valor e o SEU vencimento — nunca o total.
  const installmentCharges: Array<{ asaas_id: string; due_date: string; value: number; installment_number: number | null; status: string }> = [];
  if (installmentId) {
    try {
      // A API pode levar alguns instantes para materializar todas as parcelas.
      // Nunca devolvemos um carnê parcial ao frontend: aguardamos a quantidade real.
      const expectedCount = Math.max(1, Number(installment_count) || 1);
      let items: any[] = [];
      for (let attempt = 0; attempt < 4; attempt += 1) {
        const list = await asaasFetch(`/payments?installment=${encodeURIComponent(installmentId)}&limit=100`);
        items = Array.isArray(list.data?.data) ? list.data.data : [];
        if (items.length >= expectedCount) break;
        await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
      }
      const sorted = items.slice().sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)));
      for (let i = 0; i < sorted.length; i++) {
        const ip = sorted[i];
        const parcelaRow = {
          ...row,
          asaas_id: ip.id,
          billing_type: ip.billingType,
          value: ip.value,
          net_value: ip.netValue ?? null,
          due_date: ip.dueDate,
          description: ip.description ?? null,
          status: ip.status ?? "PENDING",
          last_synced_status: ip.status ?? "PENDING",
          payment_date: ip.paymentDate ?? ip.confirmedDate ?? null,
          invoice_url: ip.invoiceUrl ?? null,
          bank_slip_url: ip.bankSlipUrl ?? null,
          pix_qr_code: null,
          pix_qr_image: null,
          raw_payload: ip,
        };
        // Série de lançamentos: parcela i (por vencimento) ↔ lançamento i. A 1ª já foi ligada acima.
        if (idsSerie.length > 0 && ip.id !== p.id) await ligarLancamento(idsSerie[i], ip.id);
        const { error: pErr } = await service
          .from("asaas_charges")
          .upsert(parcelaRow, { onConflict: "asaas_id" });
        if (pErr) console.error("[asaas-create-charge] parcela db error", ip.id, pErr);
        installmentCharges.push({
          asaas_id: ip.id,
          due_date: ip.dueDate,
          value: ip.value,
          installment_number: ip.installmentNumber ?? i + 1,
          status: ip.status ?? "PENDING",
        });
      }
      console.log("[asaas-create-charge] installment parcels saved", installmentCharges.length);
      if (installmentCharges.length !== expectedCount) {
        console.error("[asaas-create-charge] incomplete installment", {
          installmentId,
          expectedCount,
          received: installmentCharges.length,
        });
        return json({
          error: "O Asaas ainda não disponibilizou todas as parcelas do carnê. Tente sincronizar novamente.",
          installment_id: installmentId,
          expected: expectedCount,
          received: installmentCharges.length,
        }, 409);
      }
    } catch (e) {
      console.warn("[asaas-create-charge] falha ao listar parcelas do installment", e);
      return json({ error: "Falha ao confirmar as parcelas reais do carnê", detail: String(e) }, 502);
    }
  }

  return json({
    ok: true,
    installment_charges: installmentCharges,
    charge: {
      ...row,
      invoice_url: p.invoiceUrl,
      bank_slip_url: p.bankSlipUrl,
      pix_payload: pixPayload,
      pix_image: pixEncodedImage,
      digitable_line: linhaDigitavel,
      installment_id: installmentId,
      payment_book_url: paymentBookUrl,
    },
  });

  } catch (e) {
    if (e instanceof AsaasRateLimitError) {
      return json({ error: e.message }, 429);
    }
    console.error("[asaas-create-charge] fatal", e);
    return json({ error: "Erro inesperado", detail: String(e) }, 500);
  }
});
