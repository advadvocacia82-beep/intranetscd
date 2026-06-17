// Utilitários de moeda BRL — entrada do usuário em pt-BR e parse robusto.
// Idempotente: aceita "2.500,00", "2500,00", "2500", "R$ 2.500,00", "2500.00", "2,500.00".

/** Formata centavos (number inteiro) como "2.500,00" */
export function formatCentsBRL(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(Math.trunc(cents));
  const reais = Math.floor(abs / 100);
  const cent = abs % 100;
  const reaisStr = reais.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${sign}${reaisStr},${cent.toString().padStart(2, "0")}`;
}

/** Formata número decimal (2500.5) como "2.500,50" */
export function formatBRL(value: number): string {
  if (!isFinite(value)) return "0,00";
  return formatCentsBRL(Math.round(value * 100));
}

/**
 * Máscara durante digitação: lê apenas dígitos do input e devolve
 * o valor formatado como BRL tratando como centavos (padrão de input financeiro).
 *  - "" -> ""
 *  - "2" -> "0,02"
 *  - "250000" -> "2.500,00"
 */
export function maskBRLInput(raw: string): string {
  const digits = (raw || "").replace(/\D/g, "");
  if (!digits) return "";
  const cents = parseInt(digits, 10);
  return formatCentsBRL(cents);
}

/**
 * Parse robusto de string BR para number decimal.
 * Aceita formatos mistos. Retorna 0 para inválido/vazio.
 *  - "2.500,00" -> 2500
 *  - "2500,5"   -> 2500.5
 *  - "2500"     -> 2500
 *  - "2,500.00" -> 2500 (formato EN)
 *  - "R$ 2.500,00" -> 2500
 */
export function parseBRL(input: string | number | null | undefined): number {
  if (input == null) return 0;
  if (typeof input === "number") return isFinite(input) ? input : 0;
  let s = String(input).trim();
  if (!s) return 0;
  s = s.replace(/[^\d.,-]/g, ""); // remove R$, espaços, letras
  if (!s) return 0;
  const hasComma = s.includes(",");
  const hasDot = s.includes(".");
  if (hasComma && hasDot) {
    // separador decimal é o que aparece por último
    if (s.lastIndexOf(",") > s.lastIndexOf(".")) {
      // formato BR: pontos = milhar, vírgula = decimal
      s = s.replace(/\./g, "").replace(",", ".");
    } else {
      // formato EN: vírgulas = milhar, ponto = decimal
      s = s.replace(/,/g, "");
    }
  } else if (hasComma) {
    // só vírgula: assume decimal BR
    s = s.replace(/\./g, "").replace(",", ".");
  }
  // só ponto OU só dígitos: parseFloat direto
  const n = parseFloat(s);
  return isFinite(n) ? n : 0;
}
