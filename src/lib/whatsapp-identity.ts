export function isWhatsAppNumericIdentity(value: string | null | undefined): boolean {
  return /^\+?[\d\s()-]{5,}$/.test(String(value || "").trim());
}

export function whatsappDisplayName(
  name: string | null | undefined,
  phone: string | null | undefined,
  isGroup = false,
): string {
  const cleanName = String(name || "").trim();
  if (cleanName && !isWhatsAppNumericIdentity(cleanName)) return cleanName;

  const cleanPhone = String(phone || "").trim();
  if (cleanPhone && cleanPhone.replace(/\D/g, "").length <= 13) return cleanPhone;

  return isGroup ? "Grupo sem nome informado" : "Contato sem nome informado";
}