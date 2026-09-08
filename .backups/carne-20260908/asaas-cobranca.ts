/**
 * Fonte única do frontend para boleto/Pix: NUNCA confiamos no dado local.
 * Antes de abrir, imprimir ou enviar, a cobrança é validada ao vivo no provedor
 * pela função `asaas-validar-cobranca` (busca pelo ID exato da cobrança).
 */
import { supabase } from "@/integrations/supabase/client";
import { getEdgeFunctionErrorMessage } from "@/lib/edge-function-error";

export interface ValidacaoCobranca {
  valida: boolean;
  pode_pagar: boolean;
  paga: boolean;
  motivos: string[];
  status_gateway: string | null;
  url: string | null;
  pix_copia_cola: string | null;
  pix_qr_image: string | null;
  linha_digitavel: string | null;
  due_date: string | null;
  value: number | null;
  billing_type: string | null;
}

export class CobrancaInvalidaError extends Error {
  validacao: ValidacaoCobranca;
  constructor(message: string, validacao: ValidacaoCobranca) {
    super(message);
    this.name = "CobrancaInvalidaError";
    this.validacao = validacao;
  }
}

/** Consulta a cobrança real no provedor e sincroniza o banco. */
export async function validarCobranca(
  asaasChargeId: string,
  lancamentoId?: string | null,
): Promise<ValidacaoCobranca> {
  const chargeId = String(asaasChargeId || "").trim();
  if (!chargeId) throw new Error("Esta transação não possui cobrança vinculada.");

  const { data, error } = await supabase.functions.invoke("asaas-validar-cobranca", {
    body: { asaas_id: chargeId, lancamento_id: lancamentoId ?? null },
  });
  if (error) {
    throw new Error(
      await getEdgeFunctionErrorMessage(error, "Não foi possível confirmar a cobrança no provedor."),
    );
  }
  return data as ValidacaoCobranca;
}

function urlSegura(url: string | null): string {
  if (!url) throw new Error("O provedor não devolveu um link de pagamento para esta cobrança.");
  let parsed: URL;
  try {
    parsed = new URL(String(url));
  } catch {
    throw new Error("O provedor retornou um endereço inválido para esta cobrança.");
  }
  if (parsed.protocol !== "https:") {
    throw new Error("O provedor retornou um endereço inseguro para esta cobrança.");
  }
  return parsed.toString();
}

export interface CobrancaAberturaResult {
  url: string;
  validacao: ValidacaoCobranca;
}

/**
 * Valida e devolve a URL oficial para visualizar/imprimir.
 * Lança `CobrancaInvalidaError` quando a cobrança não existe, foi cancelada
 * ou não é pagável — nesse caso a UI deve oferecer "Regenerar cobrança".
 */
export async function obterCobrancaParaImpressao(
  asaasChargeId: string,
  lancamentoId?: string | null,
): Promise<CobrancaAberturaResult> {
  const validacao = await validarCobranca(asaasChargeId, lancamentoId);

  if (validacao.status_gateway === "INEXISTENTE") {
    throw new CobrancaInvalidaError(
      "Esta cobrança não existe no provedor financeiro. Regenere a cobrança antes de enviar ao cliente.",
      validacao,
    );
  }
  if (!validacao.valida) {
    throw new CobrancaInvalidaError(
      "Esta cobrança foi cancelada/estornada no provedor. Regenere a cobrança para poder cobrar.",
      validacao,
    );
  }

  // Cobrança paga: mantemos a informação de pagamento e permitimos consulta
  // (comprovante/segunda via) sem alterar o status.
  const url = urlSegura(validacao.url);
  return { url, validacao };
}

/** Compatibilidade com o fluxo antigo de 2ª via. */
export async function obterSegundaViaBoleto(asaasChargeId: string, lancamentoId?: string | null) {
  const { url, validacao } = await obterCobrancaParaImpressao(asaasChargeId, lancamentoId);
  return { url, status: validacao.status_gateway };
}

/** Sincroniza uma cobrança específica com o gateway (botão "Sincronizar"). */
export async function sincronizarComGateway(asaasChargeId: string, lancamentoId?: string | null) {
  return validarCobranca(asaasChargeId, lancamentoId);
}

/**
 * Regenera a cobrança de uma parcela: a trava do backend bloqueia parcela paga,
 * reaproveita cobrança válida e só cria nova quando a anterior é inválida.
 */
export async function regenerarCobranca(input: {
  lancamento_id: string;
  valor: number;
  vencimento: string;
  descricao?: string | null;
  cliente_nome: string;
  cliente_cpf_cnpj?: string | null;
  cliente_email?: string | null;
  cliente_phone?: string | null;
  billing_type?: "BOLETO" | "PIX" | "UNDEFINED";
}) {
  const { data, error } = await supabase.functions.invoke("asaas-create-charge", {
    body: {
      lancamento_id: input.lancamento_id,
      customer_name: input.cliente_nome || "Cliente",
      customer_cpf_cnpj: input.cliente_cpf_cnpj || undefined,
      customer_email: input.cliente_email || undefined,
      customer_phone: input.cliente_phone || undefined,
      billing_type: input.billing_type ?? "BOLETO",
      value: input.valor,
      due_date: input.vencimento,
      description: input.descricao || undefined,
    },
  });
  if (error) {
    throw new Error(await getEdgeFunctionErrorMessage(error, "Falha ao regenerar a cobrança."));
  }
  const novoId = (data as any)?.charge?.asaas_id;
  if (!novoId) throw new Error("O provedor não confirmou a nova cobrança.");

  const { error: upErr } = await supabase
    .from("fin_lancamentos")
    .update({ asaas_charge_id: novoId, origem: "asaas" })
    .eq("id", input.lancamento_id);
  if (upErr) throw new Error("Cobrança criada, mas não foi possível vinculá-la à parcela.");

  return { asaas_id: novoId as string, reused: Boolean((data as any)?.reused) };
}
