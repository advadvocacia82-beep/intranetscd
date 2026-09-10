// Fuso único da agenda do escritório: America/Fortaleza (UTC-3, sem horário de verão).
export const AGENDA_TZ = "America/Fortaleza";
export const AGENDA_OFFSET = "-03:00";

const TEM_FUSO = /(Z|[+-]\d{2}:?\d{2})$/;

/**
 * Aceita "2026-09-10T14:30", "2026-09-10T14:30:00" (horário de Fortaleza)
 * ou qualquer ISO com fuso, e devolve sempre o instante correto.
 * Nunca aplica conversão dupla.
 */
export function normalizarInstante(valor: string | Date): Date {
  if (valor instanceof Date) return valor;
  const texto = String(valor).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(texto)) return new Date(`${texto}T00:00:00${AGENDA_OFFSET}`);
  if (TEM_FUSO.test(texto)) return new Date(texto);
  return new Date(`${texto}${AGENDA_OFFSET}`);
}

const partes = (d: Date) => {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: AGENDA_TZ,
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
    hour12: false,
  });
  const p: Record<string, string> = {};
  for (const { type, value } of fmt.formatToParts(d)) p[type] = value;
  if (p.hour === "24") p.hour = "00";
  return p;
};

/** Instante → "2026-09-10T14:30:00-03:00" (horário de parede de Fortaleza). */
export function paredeFortaleza(valor: string | Date): string {
  const p = partes(normalizarInstante(valor));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}${AGENDA_OFFSET}`;
}

/** ISO canônico (UTC) para gravar no banco. */
export const isoBanco = (valor: string | Date) => normalizarInstante(valor).toISOString();
