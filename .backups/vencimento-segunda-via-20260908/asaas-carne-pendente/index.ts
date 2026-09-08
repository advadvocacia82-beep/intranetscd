// 2ª VIA DO CARNÊ PENDENTE — somente leitura.
//
// modo "preview": devolve a conferência do carnê (parcelas PENDING/OVERDUE reais).
// modo "pdf": junta as vias oficiais das parcelas selecionadas em um único PDF.
//
// Regras (não afrouxar):
// - Só GET na API do Asaas (trava em _shared/asaas-leitura.ts).
// - Nunca cria/altera cobrança, vencimento, Pix, boleto ou notificação.
// - Só entram parcelas PENDING/OVERDUE confirmadas no Asaas, do mesmo cliente.
// - Nada de recriar código de barras: usamos o PDF oficial de cada parcela.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { PDFDocument } from "https://esm.sh/pdf-lib@1.17.1";
import { requireApprovedUser, corsHeaders } from "../_shared/auth.ts";
import { AsaasRateLimitError } from "../_shared/asaas-client.ts";
import { asaasLerBinario } from "../_shared/asaas-leitura.ts";
import {
  buscarCustomer,
  buscarPayment,
  cpfMascarado,
  listarParcelasCarne,
  logDocumento,
  registrarInconsistencia,
} from "../_shared/asaas-documento.ts";

const EMITIVEIS = ["PENDING", "OVERDUE"];
const PAGAS = ["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH"];

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  let ctx;
  try {
    ctx = await requireApprovedUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  let body: {
    payment_id?: string;
    installment_id?: string;
    modo?: "preview" | "pdf";
    payment_ids?: string[];
    filename?: string;
    lancamento_id?: string | null;
  };
  try {
    body = await req.json();
  } catch {
    return json({ error: "JSON inválido" }, 400);
  }

  const modo = body?.modo === "pdf" ? "pdf" : "preview";
  const paymentId = body?.payment_id?.trim() || "";
  let installmentId = body?.installment_id?.trim() || "";
  if (!paymentId && !installmentId) {
    return json({ error: "Informe a parcela (payment_id) ou o carnê (installment_id)." }, 400);
  }

  const iniciou = Date.now();
  const service = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } },
  );

  const bloquear = async (status: number, codigo: string, mensagem: string) => {
    await logDocumento(service, {
      user_id: ctx.userId,
      operacao: "carne",
      asaas_id: paymentId || null,
      installment_id: installmentId || null,
      lancamento_id: body?.lancamento_id ?? null,
      resultado: "bloqueado",
      motivo: codigo,
      duracao_ms: Date.now() - iniciou,
    });
    return json({ error: mensagem, codigo }, status);
  };

  // 1) Resolve o carnê ao vivo pela parcela informada
  let referencia: Record<string, any> | null = null;
  if (paymentId) {
    try {
      referencia = await buscarPayment(paymentId);
    } catch (e) {
      if (e instanceof AsaasRateLimitError) return bloquear(429, "ASAAS_INDISPONIVEL", e.message);
      return bloquear(502, "ASAAS_ERRO", "Não foi possível consultar o carnê no Asaas agora.");
    }
    if (!referencia?.id) {
      await registrarInconsistencia(service, {
        tipo: "cobranca_inexistente",
        asaas_id: paymentId,
        lancamento_id: body?.lancamento_id ?? null,
        divergencia: "Parcela do carnê não encontrada no Asaas — emissão bloqueada.",
      });
      return bloquear(
        409,
        "COBRANCA_INEXISTENTE",
        "Esta cobrança não existe no Asaas. Nenhum boleto foi criado ou alterado. O registro foi enviado para Inconsistências.",
      );
    }
    if (referencia.installment) installmentId = String(referencia.installment);
  }

  // 2) Parcelas reais
  let parcelas: Record<string, any>[];
  if (installmentId) {
    try {
      parcelas = await listarParcelasCarne(installmentId);
    } catch (e) {
      if (e instanceof AsaasRateLimitError) return bloquear(429, "ASAAS_INDISPONIVEL", e.message);
      return bloquear(502, "ASAAS_ERRO", "Não foi possível listar as parcelas do carnê no Asaas.");
    }
  } else {
    // Cobrança avulsa: o "carnê pendente" é a própria parcela.
    parcelas = referencia ? [referencia] : [];
  }
  if (parcelas.length === 0) return bloquear(409, "CARNE_VAZIO", "Nenhuma parcela encontrada no Asaas.");

  const clientes = new Set(parcelas.map((p) => String(p.customer ?? "")));
  if (clientes.size > 1) {
    await registrarInconsistencia(service, {
      tipo: "carne_clientes_diferentes",
      asaas_id: paymentId || null,
      divergencia: "Parcelas do mesmo carnê vinculadas a clientes diferentes no Asaas.",
      detalhes: { installment_id: installmentId },
    });
    return bloquear(
      409,
      "CARNE_INCONSISTENTE",
      "As parcelas deste carnê estão vinculadas a clientes diferentes no Asaas. Nada foi criado ou alterado — o caso foi enviado para Inconsistências.",
    );
  }

  const ordenadas = [...parcelas].sort((a, b) => {
    const na = Number(a.installmentNumber ?? 0);
    const nb = Number(b.installmentNumber ?? 0);
    if (na && nb && na !== nb) return na - nb;
    return String(a.dueDate ?? "").localeCompare(String(b.dueDate ?? ""));
  });

  const pendentes = ordenadas.filter(
    (p) => EMITIVEIS.includes(String(p.status ?? "").toUpperCase()) && p.deleted !== true,
  );
  const pagas = ordenadas.filter((p) => PAGAS.includes(String(p.status ?? "").toUpperCase()));

  const cliente = ordenadas[0]?.customer ? await buscarCustomer(String(ordenadas[0].customer)) : null;

  const mapear = (p: Record<string, any>) => ({
    payment_id: String(p.id),
    parcela_numero: p.installmentNumber ?? null,
    valor: p.value ?? null,
    vencimento: String(p.dueDate ?? "").slice(0, 10) || null,
    vencimento_original: String(p.originalDueDate ?? p.dueDate ?? "").slice(0, 10) || null,
    status: String(p.status ?? "") || null,
    tem_boleto: Boolean(p.bankSlipUrl),
    invoice_url: p.invoiceUrl ?? null,
  });

  if (modo === "preview") {
    await logDocumento(service, {
      user_id: ctx.userId,
      operacao: "carne",
      asaas_id: paymentId || null,
      installment_id: installmentId || null,
      lancamento_id: body?.lancamento_id ?? null,
      installment_number: pendentes.length,
      resultado: "ok",
      motivo: "preview",
      duracao_ms: Date.now() - iniciou,
    });
    return json({
      installment_id: installmentId || null,
      cliente_nome: cliente?.name ?? null,
      cliente_cpf_mascarado: cpfMascarado(cliente?.cpfCnpj),
      contrato: ordenadas[0]?.description ?? null,
      total_parcelas: ordenadas.length,
      qtd_pagas: pagas.length,
      qtd_pendentes: pendentes.length,
      valor_total_pendente: Number(
        pendentes.reduce((s, p) => s + Number(p.value ?? 0), 0).toFixed(2),
      ),
      parcelas_pendentes: pendentes.map(mapear),
    });
  }

  // 3) PDF: só parcelas confirmadas como pendentes/vencidas no Asaas
  const selecionadas = Array.isArray(body?.payment_ids) && body!.payment_ids!.length > 0
    ? pendentes.filter((p) => body!.payment_ids!.includes(String(p.id)))
    : pendentes;

  if (selecionadas.length === 0) {
    return bloquear(
      409,
      "SEM_PARCELA_PENDENTE",
      "Não há parcela pendente ou vencida confirmada no Asaas para imprimir.",
    );
  }

  const merged = await PDFDocument.create();
  const falhas: string[] = [];
  for (const p of selecionadas) {
    const url: string | null = p.bankSlipUrl ?? null;
    if (!url) {
      falhas.push(`parcela ${p.installmentNumber ?? "?"} sem boleto`);
      continue;
    }
    let bytes: ArrayBuffer | null = null;
    try {
      const res = await asaasLerBinario(url.replace("https://api.asaas.com/v3", ""));
      if (res.ok && (res.headers.get("content-type") ?? "").includes("application/pdf")) {
        bytes = await res.arrayBuffer();
      } else {
        const direct = await fetch(url, {
          headers: { Accept: "application/pdf", "User-Agent": "IntranetSCD/1.0" },
          redirect: "follow",
        });
        if (direct.ok && (direct.headers.get("content-type") ?? "").includes("application/pdf")) {
          bytes = await direct.arrayBuffer();
        }
      }
    } catch (e) {
      if (e instanceof AsaasRateLimitError) return bloquear(429, "ASAAS_INDISPONIVEL", e.message);
      console.error("[asaas-carne-pendente] download falhou", String(e));
    }
    if (!bytes) {
      falhas.push(`parcela ${p.installmentNumber ?? "?"}`);
      continue;
    }
    try {
      const doc = await PDFDocument.load(bytes);
      const paginas = await merged.copyPages(doc, doc.getPageIndices());
      paginas.forEach((pg) => merged.addPage(pg));
    } catch (e) {
      console.error("[asaas-carne-pendente] merge falhou", String(e));
      falhas.push(`parcela ${p.installmentNumber ?? "?"}`);
    }
  }

  if (merged.getPageCount() === 0) {
    return bloquear(
      502,
      "PDF_INDISPONIVEL",
      "O Asaas não devolveu os PDFs destas parcelas agora. Tente novamente em alguns instantes.",
    );
  }

  const pdfBytes = await merged.save();
  const safeFilename = (body?.filename || `carne-pendente-${installmentId || paymentId}.pdf`).replace(
    /[^a-zA-Z0-9._-]/g,
    "-",
  );

  await logDocumento(service, {
    user_id: ctx.userId,
    operacao: "carne",
    asaas_id: paymentId || null,
    installment_id: installmentId || null,
    lancamento_id: body?.lancamento_id ?? null,
    customer_name: cliente?.name ?? null,
    installment_number: selecionadas.length,
    value: Number(selecionadas.reduce((s, p) => s + Number(p.value ?? 0), 0).toFixed(2)),
    resultado: falhas.length > 0 ? "erro" : "ok",
    motivo: falhas.length > 0 ? `parciais: ${falhas.join(", ")}` : "carne_pendente",
    duracao_ms: Date.now() - iniciou,
  });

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
