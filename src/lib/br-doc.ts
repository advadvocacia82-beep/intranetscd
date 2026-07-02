// Utilitários de CPF/CNPJ para o Financeiro (Asaas rejeita documentos inválidos).

export function onlyDigits(v: any): string {
  return String(v ?? "").replace(/\D/g, "");
}

export function formatCpfCnpj(v: any): string {
  const d = onlyDigits(v);
  if (d.length === 11) {
    return d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
  }
  if (d.length === 14) {
    return d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5");
  }
  return d; // exibe cru quando comprimento é inválido
}

function calcCpfDigit(base: string, factor: number): number {
  let sum = 0;
  for (let i = 0; i < base.length; i++) sum += parseInt(base[i], 10) * (factor - i);
  const mod = (sum * 10) % 11;
  return mod === 10 ? 0 : mod;
}

export function isValidCpf(v: string): boolean {
  const d = onlyDigits(v);
  if (d.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(d)) return false;
  const d1 = calcCpfDigit(d.slice(0, 9), 10);
  const d2 = calcCpfDigit(d.slice(0, 10), 11);
  return d1 === parseInt(d[9], 10) && d2 === parseInt(d[10], 10);
}

function calcCnpjDigit(base: string): number {
  const weights = base.length === 12
    ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
    : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  let sum = 0;
  for (let i = 0; i < base.length; i++) sum += parseInt(base[i], 10) * weights[i];
  const mod = sum % 11;
  return mod < 2 ? 0 : 11 - mod;
}

export function isValidCnpj(v: string): boolean {
  const d = onlyDigits(v);
  if (d.length !== 14) return false;
  if (/^(\d)\1{13}$/.test(d)) return false;
  const d1 = calcCnpjDigit(d.slice(0, 12));
  const d2 = calcCnpjDigit(d.slice(0, 13));
  return d1 === parseInt(d[12], 10) && d2 === parseInt(d[13], 10);
}

export type DocStatus = "empty" | "invalid_length" | "invalid_digit" | "valid";

export function validateDoc(v: any): { status: DocStatus; formatted: string; digits: string } {
  const digits = onlyDigits(v);
  const formatted = formatCpfCnpj(digits);
  if (!digits) return { status: "empty", formatted, digits };
  if (digits.length !== 11 && digits.length !== 14) {
    return { status: "invalid_length", formatted, digits };
  }
  const ok = digits.length === 11 ? isValidCpf(digits) : isValidCnpj(digits);
  return { status: ok ? "valid" : "invalid_digit", formatted, digits };
}
