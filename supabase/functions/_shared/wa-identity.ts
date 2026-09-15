/**
 * Identidade de contatos do WhatsApp (Z-API) — resolução única e determinística.
 *
 * Regras:
 * - LID (identificador interno do WhatsApp) NUNCA pode virar nome nem telefone.
 * - Todo LID conhecido é memorizado em `whatsapp_lid_map` (por setor).
 * - O nome exibido vem, nesta ordem: nome enviado pela Z-API → whatsapp_contacts
 *   → clientes ADVBox → leads do CRM → colaboradores.
 */

export type WaSector = "atendimento" | "comercial";

export const digits = (value: unknown) => String(value || "").replace(/[^0-9]/g, "");

/** Texto que é apenas telefone/código — não serve como nome. */
export const isNumericIdentity = (value: unknown) =>
  /^\+?[\d\s()\-.]{5,}$/.test(String(value || "").trim());

/** LID tem 13+ dígitos e não é telefone brasileiro (10 a 13 dígitos com DDI). */
export const looksLikeLid = (value: unknown) => /^[0-9]{14,}$/.test(digits(value));

export const isGroupId = (value: unknown) =>
  /@g\.us$|-group$/i.test(String(value || "")) || /^120363[0-9]+$/.test(digits(value));

export const trustedName = (...values: unknown[]) => {
  const found = values
    .map((item) => String(item || "").trim())
    .find((item) => item && !isNumericIdentity(item) && !/^carregando/i.test(item));
  return found || null;
};

/** Últimos 8 dígitos — usado para casar telefones com formatos diferentes (DDI/9º dígito). */
export const phoneKey = (value: unknown) => {
  const only = digits(value);
  return only.length >= 8 ? only.slice(-8) : "";
};

export interface LidLink {
  lid: string;
  phone: string | null;
  name: string | null;
}

export async function lookupLid(
  cloud: any,
  sector: WaSector,
  lid: string,
): Promise<LidLink | null> {
  const clean = digits(lid);
  if (!clean) return null;
  const { data } = await cloud
    .from("whatsapp_lid_map")
    .select("lid, phone, name")
    .eq("sector", sector)
    .eq("lid", clean)
    .maybeSingle();
  return (data as LidLink) || null;
}

export async function rememberLid(
  cloud: any,
  sector: WaSector,
  input: { lid: unknown; phone?: unknown; name?: unknown; source?: string },
) {
  const lid = digits(input.lid);
  if (!lid) return;
  // Um LID nunca pode ser gravado como telefone real.
  const candidate = digits(input.phone);
  const phone = candidate && candidate !== lid && !looksLikeLid(candidate) ? candidate : null;
  const name = trustedName(input.name);
  const { data: existing } = await cloud
    .from("whatsapp_lid_map")
    .select("id, phone, name")
    .eq("sector", sector)
    .eq("lid", lid)
    .maybeSingle();

  if (!existing) {
    await cloud.from("whatsapp_lid_map").insert({
      sector,
      lid,
      phone,
      name,
      source: input.source || "webhook",
    });
    return;
  }
  const patch: Record<string, unknown> = {};
  if (phone && !existing.phone) patch.phone = phone;
  if (name && !trustedName(existing.name)) patch.name = name;
  if (Object.keys(patch).length) {
    await cloud.from("whatsapp_lid_map").update(patch).eq("id", existing.id);
  }
}

/**
 * Nome real do contato a partir das bases já cadastradas (nunca inventa nome).
 * Casa pelos últimos 8 dígitos para tolerar variações de DDI/9º dígito.
 */
export async function resolveKnownContactName(
  cloud: any,
  phone: unknown,
): Promise<{ name: string | null; picture: string | null }> {
  const key = phoneKey(phone);
  if (!key) return { name: null, picture: null };
  const like = `%${key}`;

  const contact = await cloud
    .from("whatsapp_contacts")
    .select("name, profile_picture_url")
    .ilike("phone", like)
    .limit(1)
    .maybeSingle();
  const contactName = trustedName(contact.data?.name);
  if (contactName) {
    return { name: contactName, picture: contact.data?.profile_picture_url || null };
  }

  const advbox = await cloud
    .from("advbox_clients")
    .select("name")
    .ilike("phone", like)
    .limit(1)
    .maybeSingle();
  const advboxName = trustedName(advbox.data?.name);
  if (advboxName) return { name: advboxName, picture: contact.data?.profile_picture_url || null };

  const lead = await cloud
    .from("crm_leads")
    .select("nome")
    .ilike("telefone", like)
    .limit(1)
    .maybeSingle();
  const leadName = trustedName(lead.data?.nome);
  if (leadName) return { name: leadName, picture: contact.data?.profile_picture_url || null };

  const colaborador = await cloud
    .from("colaboradores_advbox")
    .select("nome")
    .ilike("whatsapp", like)
    .limit(1)
    .maybeSingle();
  const colaboradorName = trustedName(colaborador.data?.nome);
  if (colaboradorName) return { name: colaboradorName, picture: null };

  return { name: null, picture: contact.data?.profile_picture_url || null };
}

/**
 * Dono das conversas do setor. Ordem: agente ligado à instância → agente do
 * setor → dono das conversas já existentes → assistente ativo → admin mais
 * recente. Sem isso, sincronização e reparo falham com "sem responsável".
 */
export async function resolveSectorOwner(
  cloud: any,
  sector: WaSector,
  instanceId: string,
): Promise<string | null> {
  const byInstance = await cloud
    .from("whatsapp_agents")
    .select("user_id")
    .eq("zapi_instance_id", instanceId)
    .eq("is_active", true)
    .maybeSingle();
  if (byInstance.data?.user_id) return byInstance.data.user_id;

  // Determinístico: sempre o atendente mais ANTIGO do setor, para que o dono
  // das conversas não mude a cada evento (isso duplicava conversas).
  const bySector = await cloud
    .from("whatsapp_agents")
    .select("user_id")
    .eq("sector", sector)
    .eq("is_active", true)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (bySector.data?.user_id) return bySector.data.user_id;


  const byConversation = await cloud
    .from("whatsapp_conversations")
    .select("user_id")
    .eq("sector", sector)
    .not("user_id", "is", null)
    .order("last_message_at", { ascending: false, nullsFirst: false })
    .limit(1)
    .maybeSingle();
  if (byConversation.data?.user_id) return byConversation.data.user_id;

  const assistant = await cloud
    .from("ai_assistant_config")
    .select("user_id")
    .eq("is_active", true)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (assistant.data?.user_id) return assistant.data.user_id;

  const admin = await cloud
    .from("user_roles")
    .select("user_id")
    .eq("role", "admin")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return admin.data?.user_id || null;
}

/** Telefone válido para envio: só dígitos, com DDI 55, nunca LID. */
export function sendablePhone(value: unknown): string | null {
  const only = digits(value);
  if (!only || looksLikeLid(only)) return null;
  const local = only.startsWith("55") ? only.slice(2) : only;
  if (local.length < 10 || local.length > 11) return null;
  return `55${local}`;
}

export interface ZapiCreds {
  instanceId: string;
  token: string;
  clientToken: string;
}

/**
 * Metadados oficiais do chat/contato na Z-API — usados para descobrir
 * telefone e nome quando o webhook trouxe apenas o LID.
 */
export async function fetchZapiChatMeta(
  creds: ZapiCreds,
  chatId: string,
): Promise<{ phone: string | null; name: string | null }> {
  const base = `https://api.z-api.io/instances/${creds.instanceId}/token/${creds.token}`;
  const headers = { "Client-Token": creds.clientToken };
  const rotas = [
    `${base}/chats/${encodeURIComponent(chatId)}`,
    `${base}/contacts/${encodeURIComponent(chatId)}`,
  ];
  for (const url of rotas) {
    try {
      const res = await fetch(url, { headers });
      if (!res.ok) continue;
      const data = await res.json().catch(() => null);
      const item = Array.isArray(data) ? data[0] : data;
      if (!item || typeof item !== "object") continue;
      const phone = sendablePhone(
        (item as any).phone ?? (item as any).number ?? (item as any).id ??
          (item as any).wid,
      );
      const name = trustedName(
        (item as any).name,
        (item as any).short,
        (item as any).notify,
        (item as any).pushname,
        (item as any).vname,
      );
      if (phone || name) return { phone, name };
    } catch (error) {
      console.error("[wa-identity] fetchZapiChatMeta falhou", url, String(error));
    }
  }
  return { phone: null, name: null };
}
