/**
 * Tempo relativo em PT-BR.
 * "—" se null/undefined; "agora" < 1min; "há X min/h/dias/meses".
 */
export function formatRelativeTime(date: string | Date | null | undefined): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  if (isNaN(d.getTime())) return "—";

  const diffMs = Date.now() - d.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return "agora";
  if (diffMin < 60) return `há ${diffMin} min`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return `há ${diffH} h`;
  const diffD = Math.floor(diffH / 24);
  if (diffD < 30) return `há ${diffD} ${diffD === 1 ? "dia" : "dias"}`;
  const diffMo = Math.floor(diffD / 30);
  if (diffMo < 12) return `há ${diffMo} ${diffMo === 1 ? "mês" : "meses"}`;
  const diffY = Math.floor(diffMo / 12);
  return `há ${diffY} ${diffY === 1 ? "ano" : "anos"}`;
}

/** Retorna data ISO em America/Sao_Paulo no formato YYYY-MM-DD (para comparações de prazo) */
export function todayInSaoPaulo(): string {
  const now = new Date();
  const formatter = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" });
  return formatter.format(now);
}

/** True se a data fornecida for ANTES de hoje (em America/Sao_Paulo) */
export function isPastSaoPaulo(date: string | Date | null | undefined): boolean {
  if (!date) return false;
  const d = typeof date === "string" ? new Date(date) : date;
  if (isNaN(d.getTime())) return false;
  const dStr = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  return dStr < todayInSaoPaulo();
}
