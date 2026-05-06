// Cria uma transferência (PIX ou TED) no Asaas e persiste localmente.
// POST body: { transfer_type: 'PIX'|'TED', value, description?, ...campos específicos }

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { requireApprovedUser, corsHeaders } from "../_shared/auth.ts";

const ASAAS_BASE = "https://api.asaas.com/v3";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

interface TransferInput {
  transfer_type: "PIX" | "TED";
  value: number;
  description?: string;
  // PIX
  pix_subtype?: "KEY" | "QRCODE" | "CPF" | "EMAIL" | "PHONE" | "EVP";
  pix_key?: string;
  pix_key_type?: string;
  pix_qrcode_payload?: string;
  // Comum / TED
  recipient_name?: string;
  recipient_cpf_cnpj?: string;
  bank_code?: string;
  bank_name?: string;
  agency?: string;
  account?: string;
  account_digit?: string;
  account_type?: "CHECKING" | "SAVINGS";
  scheduled_date?: string;
}

function validate(body: TransferInput): string | null {
  if (!body) return "Payload vazio";
  if (!body.transfer_type || !["PIX", "TED"].includes(body.transfer_type)) return "transfer_type inválido";
  if (!body.value || body.value <= 0) return "value deve ser maior que zero";
  if (body.transfer_type === "TED") {
    if (!body.recipient_name) return "Nome do destinatário é obrigatório";
    if (!body.recipient_cpf_cnpj) return "CPF/CNPJ do destinatário é obrigatório";
    if (!body.bank_code) return "Código do banco é obrigatório";
    if (!body.agency) return "Agência é obrigatória";
    if (!body.account) return "Conta é obrigatória";
  }
  if (body.transfer_type === "PIX") {
    if (body.pix_subtype === "QRCODE") {
      if (!body.pix_qrcode_payload) return "QR Code (copia e cola) é obrigatório";
    } else {
      if (!body.pix_key) return "Chave PIX é obrigatória";
    }
  }
  return null;
}

function buildAsaasPayload(b: TransferInput) {
  if (b.transfer_type === "PIX") {
    if (b.pix_subtype === "QRCODE") {
      return {
        operationType: "PIX",
        value: b.value,
        description: b.description,
        pixAddressKey: undefined,
        pixQrCode: { payload: b.pix_qrcode_payload },
      };
    }
    return {
      operationType: "PIX",
      value: b.value,
      description: b.description,
      pixAddressKey: b.pix_key,
      pixAddressKeyType: b.pix_key_type, // CPF, CNPJ, EMAIL, PHONE, EVP
    };
  }
  // TED
  return {
    operationType: "TED",
    value: b.value,
    description: b.description,
    bankAccount: {
      bank: { code: b.bank_code },
      accountName: b.recipient_name,
      ownerName: b.recipient_name,
      ownerBirthDate: undefined,
      cpfCnpj: b.recipient_cpf_cnpj,
      agency: b.agency,
      account: b.account,
      accountDigit: b.account_digit,
      bankAccountType: b.account_type || "CHECKING",
    },
    scheduleDate: b.scheduled_date,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  let auth;
  try {
    auth = await requireApprovedUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  const apiKey = Deno.env.get("ASAAS_API_KEY");
  if (!apiKey) return json({ error: "ASAAS_API_KEY não configurada" }, 500);

  const admin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );

  // Verifica papel financeiro: operator ou manager
  const { data: roleData } = await admin.rpc("get_financial_role", { _user_id: auth.userId });
  if (!auth.isAdmin && roleData !== "operator" && roleData !== "manager") {
    return json({ error: "Sem permissão para enviar pagamentos (necessário Operador ou Gestor financeiro)" }, 403);
  }

  let body: TransferInput;
  try {
    body = await req.json();
  } catch {
    return json({ error: "JSON inválido" }, 400);
  }

  const validationErr = validate(body);
  if (validationErr) return json({ error: validationErr }, 400);

  // Insere registro local PENDING
  const { data: localTransfer, error: insErr } = await admin
    .from("asaas_transfers")
    .insert({
      transfer_type: body.transfer_type,
      pix_subtype: body.pix_subtype,
      recipient_name: body.recipient_name,
      recipient_cpf_cnpj: body.recipient_cpf_cnpj,
      bank_code: body.bank_code,
      bank_name: body.bank_name,
      agency: body.agency,
      account: body.account,
      account_digit: body.account_digit,
      account_type: body.account_type,
      pix_key: body.pix_key,
      pix_key_type: body.pix_key_type,
      pix_qrcode_payload: body.pix_qrcode_payload,
      value: body.value,
      description: body.description,
      scheduled_date: body.scheduled_date,
      status: "PENDING",
      created_by: auth.userId,
    })
    .select()
    .single();

  if (insErr || !localTransfer) {
    console.error("[asaas-create-transfer] insert error", insErr);
    return json({ error: insErr?.message || "Erro ao registrar transferência" }, 500);
  }

  const payload = buildAsaasPayload(body);
  console.log("[asaas-create-transfer] payload", JSON.stringify(payload));

  try {
    const res = await fetch(`${ASAAS_BASE}/transfers`, {
      method: "POST",
      headers: { access_token: apiKey, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    console.log("[asaas-create-transfer] asaas resp", res.status, JSON.stringify(data));

    if (!res.ok) {
      const errMsg = data?.errors?.[0]?.description || "Erro Asaas";
      await admin.from("asaas_transfers").update({
        status: "FAILED",
        error_message: errMsg,
        raw_response: data,
      }).eq("id", localTransfer.id);
      await admin.from("asaas_payment_logs").insert({
        transfer_id: localTransfer.id,
        event_type: "CREATE_FAILED",
        status: "FAILED",
        user_id: auth.userId,
        payload: data,
        error_message: errMsg,
      });
      return json({ error: errMsg, details: data }, res.status);
    }

    const mappedStatus = data.status === "DONE" ? "DONE"
      : data.status === "BANK_PROCESSING" ? "BANK_PROCESSING"
      : data.status === "FAILED" ? "FAILED"
      : data.status === "CANCELLED" ? "CANCELLED"
      : "PENDING";

    await admin.from("asaas_transfers").update({
      asaas_transfer_id: data.id,
      status: mappedStatus,
      effective_date: data.effectiveDate,
      raw_response: data,
    }).eq("id", localTransfer.id);

    await admin.from("asaas_payment_logs").insert({
      transfer_id: localTransfer.id,
      event_type: "CREATED",
      status: mappedStatus,
      user_id: auth.userId,
      payload: data,
    });

    return json({ ok: true, transfer: { ...localTransfer, asaas_transfer_id: data.id, status: mappedStatus }, asaas: data });
  } catch (e: any) {
    console.error("[asaas-create-transfer] exception", e);
    await admin.from("asaas_transfers").update({
      status: "FAILED",
      error_message: e.message,
    }).eq("id", localTransfer.id);
    return json({ error: e.message }, 500);
  }
});
