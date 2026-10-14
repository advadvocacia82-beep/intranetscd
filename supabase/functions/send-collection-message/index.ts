import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { avaliarCobranca } from "../_shared/cobranca-parcela.ts";
import { obterBoletoPdf } from "../_shared/cobranca-envio.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const INSTANCE_ID = Deno.env.get("ZAPI_INSTANCE_ID");
    const TOKEN = Deno.env.get("ZAPI_TOKEN");
    const CLIENT_TOKEN = Deno.env.get("ZAPI_CLIENT_TOKEN");

    if (!INSTANCE_ID || !TOKEN || !CLIENT_TOKEN) {
      return new Response(JSON.stringify({ error: "Z-API secrets not configured" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const BASE_URL = `https://api.z-api.io/instances/${INSTANCE_ID}/token/${TOKEN}`;
    const ZAPI_HEADERS = { "Client-Token": CLIENT_TOKEN, "Content-Type": "application/json" };

    const body = await req.json();
    const { phone, clientName, amount, dueDate, message, sentBy, sentType, transactionId } = body;

    if (!phone || !clientName) {
      return new Response(JSON.stringify({ error: "phone and clientName are required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ── GUARDIÃO OBRIGATÓRIO ────────────────────────────────────────────────
    // Antes de qualquer cobrança manual, confirmar no provedor que a parcela
    // NÃO está paga (inclusive em cobrança duplicada do mesmo contrato).
    const service = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    let chargeId: string | null = body.asaasChargeId ?? body.asaas_charge_id ?? null;
    if (!chargeId && transactionId) {
      const { data: lanc } = await service
        .from("fin_lancamentos")
        .select("status, deleted_at, data_pagamento, asaas_charge_id")
        .eq("id", transactionId)
        .maybeSingle();
      if (lanc?.deleted_at) {
        return new Response(
          JSON.stringify({ error: "Lançamento excluído — cobrança não enviada.", code: "LANCAMENTO_EXCLUIDO" }),
          { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      if (lanc && (["pago", "recebido"].includes(String(lanc.status)) || lanc.data_pagamento)) {
        return new Response(
          JSON.stringify({ error: "Esta parcela já está paga — cobrança não enviada.", code: "PARCELA_JA_PAGA" }),
          { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      chargeId = lanc?.asaas_charge_id ?? null;
    }

    if (chargeId) {
      const { data: charge } = await service
        .from("asaas_charges")
        .select("asaas_id, status, value, due_date, description, customer_cpf_cnpj, replaced_by_charge_id, customer_name")
        .eq("asaas_id", chargeId)
        .maybeSingle();
      if (charge) {
        const guarda = await avaliarCobranca(service, charge as any, { origem: "cobranca-manual" });
        if (!guarda.permitido) {
          console.warn("[send-collection-message] bloqueado", guarda.codigo);
          return new Response(JSON.stringify({ error: guarda.motivo, code: guarda.codigo }), {
            status: 409,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
      }
    }

    // Format phone
    let formattedPhone = phone.replace(/\D/g, "");
    if (!formattedPhone.startsWith("55")) formattedPhone = "55" + formattedPhone;

    // Build message
    const formattedAmount = amount
      ? `R$ ${Number(amount).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`
      : "";
    const formattedDate = dueDate || "";

    const finalMessage = message || 
      `Olá, ${clientName}.\n\n` +
      `Identificamos um valor em aberto no sistema` +
      (formattedAmount ? ` no valor de ${formattedAmount}` : "") +
      (formattedDate ? `, com vencimento em ${formattedDate}` : "") +
      `.\n\n` +
      `Pedimos, por gentileza, que verifique e realize o pagamento.\n\n` +
      `Qualquer dúvida, estamos à disposição.`;

    // Trava contra clique duplo / rotinas simultâneas: mesmo telefone+transação em 2 min.
    if (transactionId) {
      const desde = new Date(Date.now() - 2 * 60 * 1000).toISOString();
      const { data: recente } = await service.from("collection_logs").select("id")
        .eq("transaction_id", transactionId).eq("status", "sent").gte("created_at", desde).limit(1);
      if (recente?.length) {
        return new Response(JSON.stringify({ error: "Cobrança já enviada há instantes — envio repetido bloqueado.", code: "ENVIO_DUPLICADO" }),
          { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
    }

    // Boleto: anexa o PDF oficial do Asaas (lido ao vivo). Sem PDF → texto com link oficial.
    let endpoint = "/send-text";
    let payload: Record<string, unknown> = { phone: formattedPhone, message: finalMessage };
    let tipoEnvio = "texto";
    if (chargeId && body.enviarPdf !== false) {
      try {
        const b = await obterBoletoPdf(chargeId);
        const legenda = finalMessage + (b.invoiceUrl ? `\n\nLink oficial para pagamento: ${b.invoiceUrl}` : "");
        if (b.ok) {
          endpoint = "/send-document/pdf";
          payload = { phone: formattedPhone, document: `data:application/pdf;base64,${b.base64}`, fileName: b.fileName, caption: legenda };
          tipoEnvio = "boleto_pdf";
        } else {
          console.warn("[send-collection-message] sem PDF:", b.motivo);
          payload = { phone: formattedPhone, message: legenda };
          tipoEnvio = b.invoiceUrl ? "link_oficial" : "texto";
        }
      } catch (e) {
        return new Response(JSON.stringify({ error: "Não foi possível confirmar a cobrança no Asaas agora — envio suspenso.", code: "ASAAS_INDISPONIVEL" }),
          { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
    }

    // Send via Z-API
    const zapiRes = await fetch(`${BASE_URL}${endpoint}`, {
      method: "POST",
      headers: ZAPI_HEADERS,
      body: JSON.stringify(payload),
    });

    const zapiText = await zapiRes.text();
    let zapiData: any;
    try { zapiData = JSON.parse(zapiText); } catch { zapiData = { raw: zapiText }; }

    console.log("Z-API collection response:", zapiData);

    // Log to collection_logs
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    await supabase.from("collection_logs").insert({
      client_name: clientName,
      client_phone: formattedPhone,
      amount: Number(amount) || 0,
      due_date: dueDate || null,
      status: zapiRes.ok ? "sent" : "failed",
      error_message: zapiRes.ok ? null : (zapiData?.error || zapiText),
      sent_by: sentBy || null,
      sent_type: sentType || "manual",
      transaction_id: transactionId || null,
    });

    return new Response(JSON.stringify({ success: zapiRes.ok, tipo_envio: tipoEnvio, data: zapiData }), {
      status: zapiRes.ok ? 200 : 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Send collection error:", error);
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
