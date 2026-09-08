/**
 * Conferência e 2ª via — SOMENTE LEITURA.
 * Nenhuma função deste arquivo cria, altera, cancela cobrança ou envia mensagem
 * ao cliente. A cobrança é sempre localizada pelo payment_id exato.
 */
import { supabase } from "@/integrations/supabase/client";
import { getEdgeFunctionErrorMessage } from "@/lib/edge-function-error";
import {
  openPdfFromEdgeFunction,
  previewPdfFromEdgeFunction,
  printPdfFromEdgeFunction,
} from "@/lib/asaas-pdf";
import { nomeArquivoCarne } from "@/lib/asaas-parcela";

export interface ConferenciaCobranca {
  payment_id: string;
  cliente_nome: string | null;
  cliente_cpf_mascarado: string | null;
  contrato: string | null;
  external_reference: string | null;
  installment_id: string | null;
  parcela_numero: number | null;
  parcela_total: number | null;
  valor: number | null;
  vencimento: string | null;
  vencimento_original: string | null;
  status_gateway: string | null;
  billing_type: string | null;
  tem_boleto: boolean;
  invoice_url: string | null;
  comprovante_url: string | null;
  paga: boolean;
  pode_emitir: boolean;
  bloqueio: string | null;
  mensagem: string | null;
  divergencias: string[];
  vencimento_local: string | null;
  valor_local: number | null;
}

/** Consulta a cobrança original no Asaas (GET) para a janela de conferência. */
export async function conferirCobranca(input: {
  paymentId: string;
  lancamentoId?: string | null;
  expect?: { due_date?: string | null; value?: number | null } | null;
}): Promise<ConferenciaCobranca> {
  const { data, error } = await supabase.functions.invoke("asaas-conferir-cobranca", {
    body: {
      payment_id: input.paymentId,
      lancamento_id: input.lancamentoId ?? null,
      expect: input.expect ?? null,
    },
  });
  if (error) {
    throw new Error(
      await getEdgeFunctionErrorMessage(
        error,
        "Não foi possível consultar esta cobrança no Asaas agora.",
      ),
    );
  }
  return data as ConferenciaCobranca;
}

export interface ParcelaPendente {
  payment_id: string;
  parcela_numero: number | null;
  valor: number | null;
  vencimento: string | null;
  vencimento_original: string | null;
  status: string | null;
  tem_boleto: boolean;
  invoice_url: string | null;
  incluir: boolean;
}

export interface CarnePendentePreview {
  installment_id: string | null;
  cliente_nome: string | null;
  cliente_cpf_mascarado: string | null;
  contrato: string | null;
  total_parcelas: number;
  qtd_pagas: number;
  qtd_pendentes: number;
  valor_total_pendente: number;
  modo: "completo" | "pendente";
  parcelas: ParcelaPendente[];
  parcelas_pendentes: ParcelaPendente[];
}

/** Conferência do carnê: parcelas realmente pendentes/vencidas no Asaas. */
export async function preverCarnePendente(input: {
  paymentId?: string | null;
  installmentId?: string | null;
  lancamentoId?: string | null;
  modo?: "completo" | "pendente";
}): Promise<CarnePendentePreview> {
  const { data, error } = await supabase.functions.invoke("asaas-carne-pendente", {
    body: {
      acao: "preview",
      modo: input.modo ?? "pendente",
      payment_id: input.paymentId ?? undefined,
      installment_id: input.installmentId ?? undefined,
      lancamento_id: input.lancamentoId ?? null,
    },
  });
  if (error) {
    throw new Error(
      await getEdgeFunctionErrorMessage(error, "Não foi possível conferir o carnê no Asaas agora."),
    );
  }
  return data as CarnePendentePreview;
}

/** PDF único com as vias oficiais das parcelas pendentes selecionadas. */
export async function baixarCarnePendente(input: {
  paymentId?: string | null;
  installmentId?: string | null;
  paymentIds: string[];
  clienteNome?: string | null;
  lancamentoId?: string | null;
  modo?: "completo" | "pendente";
  acao?: "abrir" | "baixar" | "imprimir";
}) {
  const filename = nomeArquivoCarne(input.clienteNome, input.paymentIds.length).replace(
    "carne-",
    "carne-pendente-",
  );
  const invoke = input.acao === "abrir"
    ? previewPdfFromEdgeFunction
    : input.acao === "imprimir"
      ? printPdfFromEdgeFunction
      : openPdfFromEdgeFunction;
  await invoke(
    "asaas-carne-pendente",
    {
      acao: "pdf",
      modo: input.modo ?? "pendente",
      payment_id: input.paymentId ?? undefined,
      installment_id: input.installmentId ?? undefined,
      payment_ids: input.paymentIds,
      lancamento_id: input.lancamentoId ?? null,
      filename,
    },
    filename,
  );
}
