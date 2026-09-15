export function isWhatsAppNumericIdentity(value: string | null | undefined): boolean {
  return /^\+?[\d\s()-]{5,}$/.test(String(value || "").trim());
}

/**
 * Identificador interno do WhatsApp (LID) — nunca é telefone nem nome.
 * Também cobre IDs de grupo (120363...) e números longos sem DDI válido.
 */
export function isWhatsAppLid(value: string | null | undefined): boolean {
  const d = String(value || "").replace(/\D/g, "");
  if (!d) return false;
  if (d.length >= 14) return true;
  // Telefone real do Brasil: 10/11 dígitos, ou 12/13 com DDI 55.
  if (d.startsWith("55") && (d.length === 12 || d.length === 13)) return false;
  return d.length > 11;
}

/** Telefone brasileiro legível: +55 98 98765-4321. */
export function formatBrPhone(value: string | null | undefined): string | null {
  const d = String(value || "").replace(/\D/g, "");
  if (!d || isWhatsAppLid(d)) return null;
  const local = d.startsWith("55") && d.length > 11 ? d.slice(2) : d;
  if (local.length < 10 || local.length > 11) return null;
  const ddd = local.slice(0, 2);
  const rest = local.slice(2);
  const meio = rest.length === 9 ? rest.slice(0, 5) : rest.slice(0, 4);
  const fim = rest.length === 9 ? rest.slice(5) : rest.slice(4);
  return `+55 ${ddd} ${meio}-${fim}`;
}

/**
 * Nome exibido na lista e no cabeçalho.
 * Ordem: nome real → telefone formatado (+55 DD XXXXX-XXXX).
 * Nunca exibe LID, ID de grupo nem texto genérico de espera: quando não há
 * nome nem telefone real, devolve string vazia e a tela mostra só o avatar.
 */
export function whatsappDisplayName(
  name: string | null | undefined,
  phone: string | null | undefined,
  _isGroup = false,
): string {
  const cleanName = String(name || "").trim();
  if (cleanName && !isWhatsAppNumericIdentity(cleanName)) return cleanName;

  return formatBrPhone(phone) || formatBrPhone(cleanName) || "";
}

/**
 * Telefone para exibir sob o nome. Nunca mostra LID nem ID de grupo:
 * quando não há telefone real, retorna string vazia.
 */
export function whatsappPhoneLabel(
  phone: string | null | undefined,
  isGroup = false,
): string {
  if (isGroup) return "";
  return formatBrPhone(phone) || "";
}
