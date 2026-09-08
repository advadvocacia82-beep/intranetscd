/**
 * Regras puras (testáveis) da 2ª via/carnê no Financeiro.
 * Datas de negócio usam America/Fortaleza — nunca o fuso do navegador.
 */

export const STATUS_PAGO = ["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH"];
export const STATUS_MORTO = ["DELETED", "REFUNDED", "CHARGEBACK", "REPROVED", "REFUND_REQUESTED"];
export const STATUS_PENDENTE_CARNE = ["PENDING", "OVERDUE"];

export interface ParcelaGateway {
  id?: string | null;
  status?: string | null;
  dueDate?: string | null;
  installmentNumber?: number | null;
  deleted?: boolean | null;
  bankSlipUrl?: string | null;
}

export function dueDateAsaas(payment: ParcelaGateway): string | null {
  const dueDate = String(payment.dueDate ?? "").slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(dueDate) ? dueDate : null;
}

export function parcelasElegiveisCarne<T extends ParcelaGateway>(
  parcelas: T[],
  modo: "completo" | "pendente",
): T[] {
  const ids = new Set<string>();
  return [...parcelas]
    .sort((a, b) => {
      const numero = Number(a.installmentNumber ?? 0) - Number(b.installmentNumber ?? 0);
      return numero || String(a.dueDate ?? "").localeCompare(String(b.dueDate ?? ""));
    })
    .filter((p) => {
      const id = String(p.id ?? "");
      const status = String(p.status ?? "").toUpperCase();
      if (!id || ids.has(id) || p.deleted === true || !dueDateAsaas(p) || !p.bankSlipUrl) return false;
      if (STATUS_MORTO.includes(status) || status === "CANCELED") return false;
      if (modo === "pendente" && !STATUS_PENDENTE_CARNE.includes(status)) return false;
      ids.add(id);
      return true;
    });
}

/** Hoje em America/Fortaleza (YYYY-MM-DD). */
export function hojeFortaleza(base: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Fortaleza",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(base);
}

/** Competência atual (YYYY-MM) em America/Fortaleza. */
export function competenciaFortaleza(base: Date = new Date()): string {
  return hojeFortaleza(base).slice(0, 7);
}

export interface ParcelaCarne {
  asaas_charge_id?: string | null;
  data_vencimento?: string | null;
  valor?: number | null;
  descricao?: string | null;
}

/**
 * Parcela a imprimir "do mês": a que vence na competência atual; se nenhuma
 * vencer no mês, cai para a próxima a vencer (e, na falta, a última vencida).
 * Assim a virada do mês nunca deixa o botão sem parcela nem escolhe outra.
 */
export function selecionarParcelaDoMes<T extends ParcelaCarne>(
  parcelas: T[],
  hoje: string = hojeFortaleza(),
): { parcela: T | null; motivo: "mes_atual" | "proxima" | "ultima_vencida" | "nenhuma" } {
  const validas = parcelas
    .filter((p) => p.asaas_charge_id && typeof p.data_vencimento === "string")
    .sort((a, b) => String(a.data_vencimento).localeCompare(String(b.data_vencimento)));
  if (validas.length === 0) return { parcela: null, motivo: "nenhuma" };

  const competencia = hoje.slice(0, 7);
  const doMes = validas.find((p) => String(p.data_vencimento).startsWith(competencia));
  if (doMes) return { parcela: doMes, motivo: "mes_atual" };

  const proxima = validas.find((p) => String(p.data_vencimento) >= hoje);
  if (proxima) return { parcela: proxima, motivo: "proxima" };

  return { parcela: validas[validas.length - 1], motivo: "ultima_vencida" };
}

/** Situação exibida antes de emitir a 2ª via. */
export function situacaoParcela(status: string | null | undefined) {
  const s = String(status ?? "").toUpperCase();
  if (STATUS_PAGO.includes(s)) return { rotulo: "Paga", podeEmitir: false } as const;
  if (STATUS_MORTO.includes(s)) return { rotulo: "Cancelada/estornada", podeEmitir: false } as const;
  if (s === "OVERDUE") return { rotulo: "Vencida", podeEmitir: true } as const;
  if (s === "PENDING") return { rotulo: "Pendente", podeEmitir: true } as const;
  return { rotulo: s || "Desconhecida", podeEmitir: true } as const;
}

/** Nome de arquivo previsível e seguro para o PDF. */
export function nomeArquivoParcela(cliente: string | null | undefined, vencimento?: string | null) {
  const base = (cliente || "cliente")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase()
    .slice(0, 40);
  const venc = (vencimento || "").slice(0, 10).replace(/-/g, "");
  return `boleto-${base}${venc ? `-${venc}` : ""}.pdf`;
}

export function nomeArquivoCarne(cliente: string | null | undefined, qtd: number) {
  const base = (cliente || "cliente")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase()
    .slice(0, 40);
  return `carne-${base}-${Math.max(qtd, 0)}x.pdf`;
}
