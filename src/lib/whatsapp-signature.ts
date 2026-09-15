/** Identificação do colaborador nas mensagens do WhatsApp (prévia na tela). */

export interface SignatureSettings {
  enabled: boolean;
  template: string;
  use_full_name: boolean;
  include_cargo: boolean;
  ai_template: string;
}

export const DEFAULT_SIGNATURE: SignatureSettings = {
  enabled: true,
  template: "*{nome} | Equipe Dra. Sueli:*",
  use_full_name: false,
  include_cargo: false,
  ai_template: "*Assistente Virtual | Equipe Dra. Sueli:*",
};

const firstName = (name: string) => name.trim().split(/\s+/)[0] || name.trim();
const isSueli = (name: string) => /sueli/i.test(name) && /dias/i.test(name);

export function buildSignatureLine(
  settings: SignatureSettings,
  profile: { full_name?: string | null; cargo?: string | null },
  isAiResponse = false,
): string | null {
  if (!settings.enabled) return null;
  if (isAiResponse) return settings.ai_template.trim() || null;
  const full = String(profile.full_name || "").trim();
  if (!full) return null;
  if (isSueli(full)) return "*Dra. Sueli Pereira Dias:*";
  let nome = settings.use_full_name ? full : firstName(full);
  if (settings.include_cargo && profile.cargo) nome = `${nome} (${profile.cargo})`;
  const line = settings.template.includes("{nome}")
    ? settings.template.replace("{nome}", nome)
    : `*${nome}:* ${settings.template}`;
  return line.trim() || null;
}

export function hasSignature(text: string, signature: string): boolean {
  const norm = (v: string) => v.replace(/[*_~]/g, "").trim().toLowerCase();
  const head = norm(String(text || "").split("\n")[0]);
  return Boolean(head) && head === norm(signature);
}

/** Como a mensagem chegará ao cliente. */
export function applySignature(content: string, signature: string | null): string {
  const body = String(content ?? "");
  if (!signature) return body;
  if (hasSignature(body, signature)) return body;
  return body.trim() ? `${signature}\n\n${body}` : signature;
}

/** Horário do envio no fuso do escritório. */
export function fortalezaTime(date: Date | string = new Date()): string {
  const value = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Fortaleza",
    hour: "2-digit",
    minute: "2-digit",
  }).format(value);
}
