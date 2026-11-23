// Regras puras do módulo NFS-e (sem dependências: testadas no Vitest).

/** Status em que a nota ainda "ocupa" a cobrança (não pode emitir outra). */
export const NF_STATUS_INATIVOS = ["CANCELED", "ERROR", "FALHA_ENVIO"];
export const NF_STATUS_EM_ANDAMENTO = ["PENDENTE_ENVIO", "SCHEDULED", "SYNCHRONIZED", "PROCESSING_CANCELLATION"];
export const PAGAMENTO_PAGO = ["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH"];

export function notaAtiva(status: string | null | undefined): boolean {
  return !!status && !NF_STATUS_INATIVOS.includes(status);
}

/** Pode emitir nova nota para a cobrança, dadas as notas já registradas para ela? */
export function podeEmitirParaCobranca(notasExistentes: { status: string }[]): boolean {
  return !notasExistentes.some((n) => notaAtiva(n.status));
}

export interface ConfigAuto {
  emissao_automatica: boolean;
  descricao_padrao: string | null;
  municipal_service_code: string | null;
  municipal_service_id: string | null;
}

/** Decide se a confirmação de pagamento deve gerar nota automática. */
export function deveEmitirAutomatico(
  cfg: ConfigAuto | null,
  statusPagamento: string,
  notasExistentes: { status: string }[],
): { emitir: boolean; motivo: string } {
  if (!cfg?.emissao_automatica) return { emitir: false, motivo: "emissão automática desligada" };
  if (!PAGAMENTO_PAGO.includes(statusPagamento)) return { emitir: false, motivo: "pagamento não confirmado" };
  if (!cfg.descricao_padrao?.trim()) return { emitir: false, motivo: "descrição padrão do serviço não configurada" };
  if (!cfg.municipal_service_code?.trim() && !cfg.municipal_service_id?.trim())
    return { emitir: false, motivo: "código de serviço não configurado" };
  if (!podeEmitirParaCobranca(notasExistentes)) return { emitir: false, motivo: "cobrança já possui nota" };
  return { emitir: true, motivo: "ok" };
}

/** Status do evento de webhook INVOICE_* → status da nota. */
export function statusDoEvento(evento: string, statusPayload?: string | null): string | null {
  const m: Record<string, string> = {
    INVOICE_AUTHORIZED: "AUTHORIZED",
    INVOICE_ERROR: "ERROR",
    INVOICE_CANCELED: "CANCELED",
    INVOICE_PROCESSING_CANCELLATION: "PROCESSING_CANCELLATION",
    INVOICE_CANCELLATION_DENIED: "CANCELLATION_DENIED",
    INVOICE_SYNCHRONIZED: "SYNCHRONIZED",
  };
  return m[evento] ?? statusPayload ?? null;
}
