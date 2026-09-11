export function isWhatsAppNumericIdentity(value: string | null | undefined): boolean {
  return /^\+?[\d\s()-]{5,}$/.test(String(value || "").trim());
}

/** Identificador interno do WhatsApp (LID) — nunca é telefone nem nome. */
export function isWhatsAppLid(value: string | null | undefined): boolean {
  return /^[0-9]{14,}$/.test(String(value || "").replace(/\D/g, ""));
}

export function whatsappDisplayName(
  name: string | null | undefined,
  phone: string | null | undefined,
  isGroup = false,
): string {
  const cleanName = String(name || "").trim();
  if (cleanName && !isWhatsAppNumericIdentity(cleanName)) return cleanName;

  const cleanPhone = String(phone || "").trim();
  if (cleanPhone && !isWhatsAppLid(cleanPhone) && cleanPhone.replace(/\D/g, "").length <= 13) {
    return cleanPhone;
  }

  return isGroup ? "Grupo sem nome informado" : "Contato aguardando identificação";
}
