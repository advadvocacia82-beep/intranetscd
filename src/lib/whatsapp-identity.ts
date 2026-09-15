export function isWhatsAppNumericIdentity(value: string | null | undefined): boolean {
  return /^\+?[\d\s()-]{5,}$/.test(String(value || "").trim());
}

/** Identificador interno do WhatsApp (LID) — nunca é telefone nem nome. */
export function isWhatsAppLid(value: string | null | undefined): boolean {
  return /^[0-9]{14,}$/.test(String(value || "").replace(/\D/g, ""));
}

/** Telefone brasileiro legível: +55 98 98765-4321. */
export function formatBrPhone(value: string | null | undefined): string | null {
  const d = String(value || "").replace(/\D/g, "");
  if (!d || isWhatsAppLid(d)) return null;
  const local = d.startsWith("55") ? d.slice(2) : d;
  if (local.length < 10 || local.length > 11) {
    return d.length >= 8 && d.length <= 13 ? `+${d}` : null;
  }
  const ddd = local.slice(0, 2);
  const rest = local.slice(2);
  const meio = rest.length === 9 ? rest.slice(0, 5) : rest.slice(0, 4);
  const fim = rest.length === 9 ? rest.slice(5) : rest.slice(4);
  return `+55 ${ddd} ${meio}-${fim}`;
}

/**
 * Nome exibido na lista e no cabeçalho.
 * Ordem: nome real → telefone formatado. Nunca exibe LID nem texto de espera.
 */
export function whatsappDisplayName(
  name: string | null | undefined,
  phone: string | null | undefined,
  isGroup = false,
): string {
  const cleanName = String(name || "").trim();
  if (cleanName && !isWhatsAppNumericIdentity(cleanName)) return cleanName;

  const formatted = formatBrPhone(phone) || formatBrPhone(cleanName);
  if (formatted) return formatted;

  return isGroup ? "Grupo do WhatsApp" : "Contato do WhatsApp";
}
