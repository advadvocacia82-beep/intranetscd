/**
 * Datas "YYYY-MM-DD" tratadas como DATA (sem hora/fuso). `new Date("2026-12-02")` é meia-noite UTC, que em
 * Fortaleza ainda é 01/12 — por isso prazos de hoje apareciam como atrasados e datas saíam um dia antes.
 */
export type SituacaoPrazo = "vencido" | "hoje" | "proximo" | "futuro" | "cumprido";

const STATUS_FECHADO = new Set(["cumprido", "concluido", "concluído", "cancelado", "arquivado", "protocolado"]);

/** Parte "YYYY-MM-DD" de uma data/timestamp em texto; "" se não reconhecer. */
export function isoDia(v: unknown): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v ?? ""));
  return m ? `${m[1]}-${m[2]}-${m[3]}` : "";
}

/** "2026-12-02" → "02/12/2026" sem passar por Date (nunca muda o dia). */
export function dataBrDeIso(v: unknown): string {
  const d = isoDia(v);
  if (!d) return "—";
  const [y, m, dd] = d.split("-");
  return `${dd}/${m}/${y}`;
}

/** Soma dias corridos a uma data "YYYY-MM-DD" (aritmética em UTC, sem efeito de fuso). */
export function somarDiasIso(iso: string, dias: number): string {
  const [y, m, d] = isoDia(iso).split("-").map(Number);
  if (!y) return "";
  const t = new Date(Date.UTC(y, m - 1, d + dias));
  const p2 = (n: number) => String(n).padStart(2, "0");
  return `${t.getUTCFullYear()}-${p2(t.getUTCMonth() + 1)}-${p2(t.getUTCDate())}`;
}

export function classificarPrazo(dataPrazo: unknown, status: unknown, hoje: string): SituacaoPrazo {
  if (STATUS_FECHADO.has(String(status ?? "").toLowerCase())) return "cumprido";
  const d = isoDia(dataPrazo);
  if (!d) return "futuro";
  if (d < hoje) return "vencido";
  if (d === hoje) return "hoje";
  if (d <= somarDiasIso(hoje, 7)) return "proximo";
  return "futuro";
}
