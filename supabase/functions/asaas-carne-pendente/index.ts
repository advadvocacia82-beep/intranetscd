// CONFERÊNCIA E PDF DE CARNÊ — somente leitura no Asaas.
// Cada parcela é reconfirmada pelo próprio payment_id e o PDF final apenas une
// os boletos oficiais. Nenhum vencimento, cobrança, Pix ou notificação é criado.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { PDFDocument } from "https://esm.sh/pdf-lib@1.17.1";
import { requireApprovedUser, corsHeaders } from "../_shared/auth.ts";
import { AsaasRateLimitError } from "../_shared/asaas-client.ts";
import { asaasLerBinario, asaasLerUrlBinario } from "../_shared/asaas-leitura.ts";
import {
  buscarCustomer,
  buscarPayment,
  cpfMascarado,
  listarParcelasCarne,
  logDocumento,
  registrarInconsistencia,
} from "../_shared/asaas-documento.ts";

const PENDENTES = new Set(["PENDING", "OVERDUE"]);
const PAGAS = new Set(["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH"]);
const INVALIDAS = new Set([
  "DELETED", "CANCELED", "REFUNDED", "REFUND_REQUESTED", "CHARGEBACK",
  "CHARGEBACK_REQUESTED", "REPROVED",
]);

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function dataValida(value: unknown): value is string {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value ?? "").slice(0, 10));
}

function ordenarParcelas(a: Record<string, unknown>, b: Record<string, unknown>) {
  const na = Number(a.installmentNumber ?? 0);
  const nb = Number(b.installmentNumber ?? 0);
  if (na && nb && na !== nb) return na - nb;
  return String(a.dueDate ?? "").localeCompare(String(b.dueDate ?? ""));
}

function status(p: Record<string, unknown>) {
  return String(p.status ?? "").toUpperCase();
}

function validaCompleto(p: Record<string, unknown>) {
  return Boolean(p.id) && p.deleted !== true && !INVALIDAS.has(status(p)) && dataValida(p.dueDate);
}

async function baixarPdfOficial(payment: Record<string, unknown>) {
  const url = typeof payment.bankSlipUrl === "string" ? payment.bankSlipUrl : "";
  if (!url) return null;
  const response = url.startsWith("https://api.asaas.com/v3/")
    ? await asaasLerBinario(url.replace("https://api.asaas.com/v3", ""))
    : await asaasLerUrlBinario(url);
  if (!response.ok || !(response.headers.get("content-type") ?? "").includes("application/pdf")) {
    return null;
  }
  return response.arrayBuffer();
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  let ctx;
  try {
    ctx = await requireApprovedUser(req);
  } catch (response) {
    if (response instanceof Response) return response;
    throw response;
  }

  let body: {
    payment_id?: string;
    installment_id?: string;
    acao?: "preview" | "pdf";
    modo?: "completo" | "pendente";
    payment_ids?: string[];
    filename?: string;
    lancamento_id?: string | null;
  };
  try {
    body = await req.json();
  } catch {
    return json({ error: "JSON inválido" }, 400);
  }

  const acao = body.acao === "pdf" ? "pdf" : "preview";
  const modo = body.modo === "completo" ? "completo" : "pendente";
  const paymentId = body.payment_id?.trim() ?? "";
  let installmentId = body.installment_id?.trim() ?? "";
  const iniciou = Date.now();
  const service = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } },
  );

  const bloquear = async (statusHttp: number, codigo: string, mensagem: string) => {
    await logDocumento(service, {
      user_id: ctx.userId,
      operacao: "carne",
      asaas_id: paymentId || null,
      installment_id: installmentId || null,
      lancamento_id: body.lancamento_id ?? null,
      resultado: "bloqueado",
      motivo: codigo,
      duracao_ms: Date.now() - iniciou,
    });
    return json({ error: mensagem, codigo }, statusHttp);
  };

  if (!paymentId && !installmentId) {
    return bloquear(
      400,
      "PAYMENT_ID_AUSENTE",
      "Não foi possível confirmar a cobrança original no Asaas. Nenhum boleto foi criado ou alterado.",
    );
  }

  let referencia: Record<string, unknown> | null = null;
  if (paymentId) {
    try {
      referencia = await buscarPayment(paymentId);
    } catch (error) {
      if (error instanceof AsaasRateLimitError) return bloquear(429, "ASAAS_INDISPONIVEL", error.message);
      return bloquear(502, "ASAAS_ERRO", "Não foi possível consultar o carnê no Asaas agora.");
    }
    if (!referencia?.id) {
      await registrarInconsistencia(service, {
        tipo: "cobranca_inexistente",
        asaas_id: paymentId,
        lancamento_id: body.lancamento_id ?? null,
        divergencia: "Parcela do carnê não encontrada no Asaas — emissão bloqueada.",
      });
      return bloquear(
        409,
        "COBRANCA_INEXISTENTE",
        "Não foi possível confirmar a cobrança original no Asaas. Nenhum boleto foi criado ou alterado.",
      );
    }
    installmentId = typeof referencia.installment === "string" ? referencia.installment : "";
  }

  let listadas: Record<string, unknown>[];
  try {
    listadas = installmentId
      ? await listarParcelasCarne(installmentId)
      : referencia ? [referencia] : [];
  } catch (error) {
    if (error instanceof AsaasRateLimitError) return bloquear(429, "ASAAS_INDISPONIVEL", error.message);
    return bloquear(502, "ASAAS_ERRO", "Não foi possível listar as parcelas do carnê no Asaas.");
  }

  const idsUnicos = [...new Set(listadas.map((p) => String(p.id ?? "")).filter(Boolean))];
  const confirmadas: Record<string, unknown>[] = [];
  for (const id of idsUnicos) {
    const parcela = await buscarPayment(id);
    if (!parcela?.id) {
      await registrarInconsistencia(service, {
        tipo: "cobranca_inexistente",
        asaas_id: id,
        lancamento_id: body.lancamento_id ?? null,
        divergencia: "Parcela listada no carnê não foi confirmada pelo payment_id.",
      });
      continue;
    }
    if (!dataValida(parcela.dueDate)) {
      await registrarInconsistencia(service, {
        tipo: "vencimento_invalido_asaas",
        asaas_id: id,
        lancamento_id: body.lancamento_id ?? null,
        divergencia: "O Asaas não retornou um dueDate válido. Emissão bloqueada.",
      });
      continue;
    }
    confirmadas.push(parcela);
  }

  if (confirmadas.length !== idsUnicos.length || confirmadas.length === 0) {
    return bloquear(409, "CARNE_INCONSISTENTE", "Não foi possível confirmar todas as parcelas originais no Asaas. Nenhum boleto foi criado ou alterado.");
  }

  const clientes = new Set(confirmadas.map((p) => String(p.customer ?? "")));
  const installments = new Set(confirmadas.map((p) => String(p.installment ?? "")).filter(Boolean));
  if (clientes.size !== 1 || (installmentId && (installments.size !== 1 || !installments.has(installmentId)))) {
    await registrarInconsistencia(service, {
      tipo: "carne_inconsistente",
      asaas_id: paymentId || null,
      divergencia: "Parcelas com cliente ou parcelamento divergente no Asaas.",
      detalhes: { installment_id: installmentId, quantidade: confirmadas.length },
    });
    return bloquear(409, "CARNE_INCONSISTENTE", "As parcelas não pertencem ao mesmo cliente e parcelamento. Nada foi criado ou alterado.");
  }

  const ordenadas = [...confirmadas].sort(ordenarParcelas);
  const chaves = new Map<string, string[]>();
  for (const parcela of ordenadas) {
    const numero = Number(parcela.installmentNumber ?? 0);
    const chave = numero > 0
      ? `parcela:${numero}`
      : `vencimento:${String(parcela.dueDate).slice(0, 10)}|valor:${Number(parcela.value ?? 0).toFixed(2)}`;
    chaves.set(chave, [...(chaves.get(chave) ?? []), String(parcela.id)]);
  }
  const duplicadas = [...chaves.entries()].filter(([, ids]) => ids.length > 1);
  if (duplicadas.length > 0) {
    await registrarInconsistencia(service, {
      tipo: "duplicidade_parcela_carne",
      asaas_id: paymentId || null,
      lancamento_id: body.lancamento_id ?? null,
      divergencia: "Mais de uma cobrança representa a mesma parcela do carnê. Impressão bloqueada.",
      detalhes: { installment_id: installmentId, chaves: duplicadas.map(([chave]) => chave) },
    });
    return bloquear(409, "PARCELA_DUPLICADA", "Há cobranças duplicadas para a mesma parcela. Nada foi impresso, criado ou alterado; revise em Inconsistências.");
  }
  const cliente = ordenadas[0]?.customer ? await buscarCustomer(String(ordenadas[0].customer)) : null;
  const pendentes = ordenadas.filter((p) => PENDENTES.has(status(p)) && validaCompleto(p));
  const completas = ordenadas.filter(validaCompleto);
  const elegiveis = modo === "completo" ? completas : pendentes;
  const elegiveisIds = new Set(elegiveis.map((p) => String(p.id)));

  const mapear = (p: Record<string, unknown>) => ({
    payment_id: String(p.id),
    parcela_numero: Number(p.installmentNumber ?? 0) || null,
    valor: Number(p.value ?? 0),
    vencimento: String(p.dueDate).slice(0, 10),
    vencimento_original: String(p.originalDueDate ?? p.dueDate).slice(0, 10),
    status: status(p),
    tem_boleto: Boolean(p.bankSlipUrl),
    invoice_url: typeof p.invoiceUrl === "string" ? p.invoiceUrl : null,
    incluir: elegiveisIds.has(String(p.id)) && Boolean(p.bankSlipUrl),
  });

  if (acao === "preview") {
    await logDocumento(service, {
      user_id: ctx.userId,
      operacao: "carne",
      asaas_id: paymentId || null,
      installment_id: installmentId || null,
      lancamento_id: body.lancamento_id ?? null,
      installment_number: elegiveis.length,
      resultado: "ok",
      motivo: `preview_${modo}`,
      duracao_ms: Date.now() - iniciou,
    });
    return json({
      installment_id: installmentId || null,
      cliente_nome: cliente?.name ?? null,
      cliente_cpf_mascarado: cpfMascarado(cliente?.cpfCnpj),
      contrato: ordenadas[0]?.description ?? null,
      total_parcelas: ordenadas.length,
      qtd_pagas: ordenadas.filter((p) => PAGAS.has(status(p))).length,
      qtd_pendentes: pendentes.length,
      valor_total_pendente: Number(pendentes.reduce((sum, p) => sum + Number(p.value ?? 0), 0).toFixed(2)),
      modo,
      parcelas: ordenadas.map(mapear),
      parcelas_pendentes: pendentes.map(mapear),
    });
  }

  const solicitadas = Array.isArray(body.payment_ids) ? [...new Set(body.payment_ids)] : [];
  const invalidas = solicitadas.filter((id) => !elegiveisIds.has(id));
  if (invalidas.length > 0) {
    return bloquear(409, "PARCELA_NAO_ELEGIVEL", "Uma ou mais parcelas selecionadas não podem ser incluídas neste carnê.");
  }
  const selecionadas = elegiveis.filter((p) => solicitadas.includes(String(p.id)));
  if (selecionadas.length === 0) {
    return bloquear(409, "SEM_PARCELA_ELEGIVEL", "Não há parcela válida confirmada no Asaas para imprimir.");
  }

  const merged = await PDFDocument.create();
  for (const listada of selecionadas) {
    const id = String(listada.id);
    const atual = await buscarPayment(id);
    if (!atual?.id || String(atual.dueDate ?? "").slice(0, 10) !== String(listada.dueDate).slice(0, 10)) {
      return bloquear(409, "VENCIMENTO_DIVERGENTE", "O vencimento mudou durante a conferência. Atualize a tela antes de imprimir.");
    }
    if (modo === "pendente" && !PENDENTES.has(status(atual))) {
      return bloquear(409, "STATUS_DIVERGENTE", "A situação de uma parcela mudou. Atualize a tela antes de imprimir.");
    }
    const bytes = await baixarPdfOficial(atual);
    if (!bytes) return bloquear(502, "PDF_INDISPONIVEL", `O Asaas não devolveu o PDF oficial da parcela ${atual.installmentNumber ?? "?"}.`);
    const documento = await PDFDocument.load(bytes);
    const paginas = await merged.copyPages(documento, documento.getPageIndices());
    paginas.forEach((pagina) => merged.addPage(pagina));
    await logDocumento(service, {
      user_id: ctx.userId,
      operacao: "carne",
      asaas_id: id,
      installment_id: installmentId || null,
      lancamento_id: body.lancamento_id ?? null,
      customer_name: cliente?.name ?? null,
      installment_number: Number(atual.installmentNumber ?? 0) || null,
      due_date: String(atual.dueDate).slice(0, 10),
      value: Number(atual.value ?? 0),
      status_gateway: status(atual),
      resultado: "ok",
      motivo: `pdf_${modo}`,
      duracao_ms: Date.now() - iniciou,
    });
  }

  const pdfBytes = await merged.save();
  const safeFilename = (body.filename || `carne-${modo}-${installmentId || paymentId}.pdf`).replace(/[^a-zA-Z0-9._-]/g, "-");
  return new Response(pdfBytes, {
    status: 200,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${safeFilename}"`,
      "Cache-Control": "no-store",
      "X-Parcelas": String(selecionadas.length),
    },
  });
});
