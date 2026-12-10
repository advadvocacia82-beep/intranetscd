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

/**
 * Faixas da série da DPS no padrão nacional, conforme a recusa devolvida pela prefeitura
 * ("utilize uma série nova entre 00001 e 49999 se usar Certificado Digital, ou entre
 * 80000 e 89999 se emitir sem certificado"). Quem usa certificado A1 NÃO pode usar 8xxxx.
 */
export function faixaSerieDps(comCertificado: boolean): { min: number; max: number; rotulo: string } {
  return comCertificado
    ? { min: 1, max: 49999, rotulo: "00001 e 49999" }
    : { min: 80000, max: 89999, rotulo: "80000 e 89999" };
}

export function serieDpsValida(serie: unknown, comCertificado: boolean): boolean {
  const s = String(serie ?? "").trim();
  if (!/^\d{1,5}$/.test(s)) return false;
  const n = Number(s);
  const f = faixaSerieDps(comCertificado);
  return n >= f.min && n <= f.max;
}

export function avisoSerieDps(comCertificado: boolean): string {
  return comCertificado
    ? `Série da DPS entre ${faixaSerieDps(true).rotulo} (emissão com certificado digital A1)`
    : `Série da DPS entre ${faixaSerieDps(false).rotulo} (emissão sem certificado, com CNPJ e senha do Portal Nacional)`;
}

/**
 * Nota com erro que continua presa à cobrança no Asaas. Enquanto ela existir, o Asaas recusa
 * uma nota nova ("Já existe uma nota fiscal agendada para essa cobrança"); por isso ela deve
 * ser reenviada (ou cancelada) em vez de criar outra. Devolve a mais recente.
 */
export function notaComErroDaCobranca<T extends { status?: string | null; dateCreated?: string | null; effectiveDate?: string | null }>(
  invoices: T[],
): T | null {
  const comErro = invoices.filter((i) => i.status === "ERROR");
  if (!comErro.length) return null;
  const quando = (i: T) => String(i.dateCreated ?? i.effectiveDate ?? "");
  return [...comErro].sort((a, b) => quando(b).localeCompare(quando(a)))[0];
}

export function erroDeNotaJaVinculada(msg: string | null | undefined): boolean {
  return /j[aá] existe (uma )?nota fiscal/i.test(String(msg ?? ""));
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
