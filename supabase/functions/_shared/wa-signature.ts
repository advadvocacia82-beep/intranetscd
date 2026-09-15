/**
 * Identificação do colaborador nas mensagens enviadas pela intranet.
 *
 * O mesmo número de WhatsApp é usado por vários colaboradores, então toda
 * mensagem manual precisa dizer quem está falando. A assinatura é aplicada
 * SEMPRE no backend, antes de enviar para a Z-API, e nunca duplicada.
 */

export interface SignatureSettings {
  enabled: boolean;
  template: string;
  use_full_name: boolean;
  include_cargo: boolean;
  ai_template: string;
}

export const DEFAULT_SIGNATURE: SignatureSettings = {
  enabled: true,
  template: "*{nome} disse:*",
  use_full_name: false,
  include_cargo: false,
  ai_template: "*Assistente Virtual disse:*",
};

export const FORTALEZA_TZ = "America/Fortaleza";

/** Horário do envio no fuso do escritório (America/Fortaleza). */
export function fortalezaTime(date = new Date()): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: FORTALEZA_TZ,
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export async function loadSignatureSettings(
  cloud: any,
  sector: string,
): Promise<SignatureSettings> {
  const { data } = await cloud
    .from("whatsapp_signature_settings")
    .select("enabled, template, use_full_name, include_cargo, ai_template")
    .eq("sector", sector)
    .maybeSingle();
  return { ...DEFAULT_SIGNATURE, ...(data || {}) };
}

export interface SenderProfile {
  user_id: string | null;
  full_name: string | null;
  cargo: string | null;
}

export async function loadSenderProfile(
  cloud: any,
  userId: string | null | undefined,
): Promise<SenderProfile> {
  if (!userId) return { user_id: null, full_name: null, cargo: null };
  const { data } = await cloud
    .from("profiles")
    .select("full_name, cargo")
    .eq("user_id", userId)
    .maybeSingle();
  return {
    user_id: userId,
    full_name: (data?.full_name || "").trim() || null,
    cargo: (data?.cargo || "").trim() || null,
  };
}

const firstName = (name: string) => name.trim().split(/\s+/)[0] || name.trim();

/**
 * Padrão único, igual ao WhatsApp de empresas: "*Sueli disse:*" + linha em
 * branco + texto. Sempre o primeiro nome de quem está logado.
 */
export function buildSignatureLine(
  settings: SignatureSettings,
  profile: SenderProfile,
  isAiResponse = false,
): string | null {
  if (!settings.enabled) return null;
  if (isAiResponse) return settings.ai_template.trim() || DEFAULT_SIGNATURE.ai_template;

  const full = (profile.full_name || "").trim();
  if (!full) return null;

  let nome = settings.use_full_name ? full : firstName(full);
  if (settings.include_cargo && profile.cargo) nome = `${nome} (${profile.cargo})`;
  const template = settings.template.includes("{nome}")
    ? settings.template
    : DEFAULT_SIGNATURE.template;
  return template.replace("{nome}", nome).trim() || null;
}

/** Assinatura já presente no texto? Evita duplicar em reenvio. */
export function hasSignature(text: string, signature: string): boolean {
  const norm = (v: string) => v.replace(/[*_~]/g, "").trim().toLowerCase();
  const head = norm(String(text || "").split("\n")[0]);
  return Boolean(head) && head === norm(signature);
}

/** Texto final enviado ao cliente: assinatura + linha em branco + conteúdo. */
export function applySignature(
  content: string,
  signature: string | null,
): string {
  const body = String(content ?? "");
  if (!signature) return body;
  if (hasSignature(body, signature)) return body;
  return body.trim() ? `${signature}\n\n${body}` : signature;
}
