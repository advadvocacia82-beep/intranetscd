// Fuso único da agenda do escritório: America/Fortaleza (UTC-3, sem horário de verão).
export const AGENDA_TZ = "America/Fortaleza";
export const AGENDA_OFFSET = "-03:00";

const partes = (iso: string | Date) => {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: AGENDA_TZ,
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
    hour12: false,
  });
  const p: Record<string, string> = {};
  for (const { type, value } of fmt.formatToParts(d)) p[type] = value;
  return {
    ano: Number(p.year), mes: Number(p.month), dia: Number(p.day),
    hora: Number(p.hour === "24" ? "0" : p.hour), minuto: Number(p.minute), segundo: Number(p.second),
  };
};

/** "2026-09-10" + "14:30" → "2026-09-10T14:30:00-03:00" (sem conversão dupla). */
export function isoFortaleza(data: string, hora: string): string {
  const hhmm = (hora || "00:00").slice(0, 5);
  return `${data}T${hhmm}:00${AGENDA_OFFSET}`;
}

/** Data (yyyy-MM-dd) do instante, já em Fortaleza. */
export function dataFortaleza(iso: string | Date): string {
  const p = partes(iso);
  return `${p.ano}-${String(p.mes).padStart(2, "0")}-${String(p.dia).padStart(2, "0")}`;
}

/** Hora (HH:mm) do instante, já em Fortaleza. */
export function horaFortaleza(iso: string | Date): string {
  const p = partes(iso);
  return `${String(p.hora).padStart(2, "0")}:${String(p.minuto).padStart(2, "0")}`;
}

/**
 * Date com o "horário de parede" de Fortaleza, para uso em grades/formatações
 * do date-fns sem sofrer influência do fuso do navegador.
 */
export function dataParedeFortaleza(iso: string | Date): Date {
  const p = partes(iso);
  return new Date(p.ano, p.mes - 1, p.dia, p.hora, p.minuto, p.segundo);
}

/** Início do dia em Fortaleza, em ISO com offset. */
export const inicioDiaFortaleza = (data: string) => isoFortaleza(data, "00:00");
/** Fim do dia em Fortaleza, em ISO com offset. */
export const fimDiaFortaleza = (data: string) => `${data}T23:59:59${AGENDA_OFFSET}`;
