/**
 * Nome e foto de perfil do contato, direto do WhatsApp (Z-API) — função única
 * para as duas contas. O setor vem da própria conversa, então cada conta usa
 * suas credenciais e nunca mistura contatos.
 *
 * Ações:
 * - { conversation_id }            → atualiza uma conversa (ao abrir na tela)
 * - { action: "backfill", sector } → preenche em lote o que está sem nome/foto
 *
 * Regras: nunca sobrescreve nome real por número/ID, nunca grava texto genérico
 * e nunca apaga foto/nome já existentes.
 */
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireApprovedUser } from "../_shared/auth.ts";
import {
  getZapiCredentials,
  normalizeSector,
  zapiCall,
  ZapiConfigError,
  type ZapiCredentials,
} from "../_shared/zapi-client.ts";
import { digits, isGroupId, looksLikeLid, trustedName } from "../_shared/wa-identity.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

interface Perfil {
  name: string | null;
  picture: string | null;
  /** Telefone real quando a conversa está gravada só com o ID interno. */
  phone?: string | null;
}

/**
 * Consulta os metadados oficiais do contato/grupo na Z-API.
 * A rota que devolve nome + foto + telefone real é GET /chats/{id}
 * (para identificadores internos do WhatsApp, GET /chats/{id}@lid).
 */
async function buscarPerfil(
  creds: ZapiCredentials,
  chatId: string,
  isGroup: boolean,
): Promise<Perfil> {
  let name: string | null = null;
  let picture: string | null = null;
  let phone: string | null = null;

  // Números do Brasil têm 12 ou 13 dígitos com DDI 55; qualquer outro formato
  // é identificador interno do WhatsApp e precisa ser consultado como "@lid".
  const pareceTelefone = /^55[0-9]{10,11}$/.test(chatId);
  const rotas = isGroup
    ? [`/chats/${chatId}`, `/group-metadata/${chatId}`]
    : pareceTelefone
      ? [`/chats/${chatId}`, `/phone-exists/${chatId}`]
      : [`/chats/${chatId}@lid`, `/chats/${chatId}`];

  for (const rota of rotas) {
    const r = await zapiCall(creds, rota);
    if (!r.data) continue;
    const d: any = Array.isArray(r.data) ? r.data[0] : r.data;
    if (!d || typeof d !== "object" || d.error) continue;
    name =
      name ||
      trustedName(d.name, d.subject, d.pushname, d.notify, d.short, d.vname, d.displayName,
        d.contact?.name, d.contact?.pushname);
    picture =
      picture ||
      d.profileThumbnail || d.imgUrl || d.photo || d.profilePicture || d.profilePictureUrl ||
      d.profilePicUrl || d.picture || d.image || d.contact?.photo || null;
    if (!phone && !isGroup && d.phone && !looksLikeLid(digits(d.phone))) {
      phone = digits(d.phone);
    }
    if (name && picture) break;
  }

  if (!picture && !isGroup) {
    const r = await zapiCall(creds, `/profile-picture?phone=${phone || chatId}`);
    const d: any = r.data || {};
    const link = d.link || d.photo || d.profilePicture || null;
    if (typeof link === "string" && link.startsWith("http")) picture = link;
  }

  return {
    name,
    picture: typeof picture === "string" && picture.startsWith("http") ? picture : null,
    phone,
  };
}

/** Aplica o perfil na conversa e no contato, sem sobrescrever dado bom. */
async function aplicar(
  cloud: any,
  creds: ZapiCredentials,
  conv: any,
): Promise<{ atualizou: boolean; nome: string | null; foto: string | null }> {
  const isGroup = Boolean(conv.is_group) || isGroupId(conv.contact_phone);
  const chatId = isGroup
    // Grupos gravados como "group:<id>" precisam voltar ao id puro do WhatsApp.
    ? String(conv.canonical_chat_id || conv.contact_phone || "").replace(/^group:/, "")
    : digits(conv.contact_phone);
  if (!chatId) return { atualizou: false, nome: null, foto: null };

  const perfil = await buscarPerfil(creds, chatId, isGroup);
  const nomeAtual = trustedName(conv.contact_name);
  const patch: Record<string, unknown> = {};
  if (perfil.name && perfil.name !== nomeAtual) patch.contact_name = perfil.name;
  if (perfil.picture && perfil.picture !== conv.profile_picture_url) {
    patch.profile_picture_url = perfil.picture;
  }
  // Conversa gravada só com o ID interno: guarda o telefone real encontrado.
  if (!isGroup && perfil.phone && perfil.phone !== chatId && !conv.canonical_chat_id) {
    patch.canonical_chat_id = perfil.phone;
  }

  if (Object.keys(patch).length) {
    patch.updated_at = new Date().toISOString();
    await cloud
      .from("whatsapp_conversations")
      .update(patch)
      .eq("id", conv.id)
      .eq("sector", conv.sector);
  }

  const nomeFinal = (patch.contact_name as string) || nomeAtual || null;
  const fotoFinal = (patch.profile_picture_url as string) || conv.profile_picture_url || null;

  if (!isGroup && conv.user_id && (nomeFinal || fotoFinal)) {
    const payload = {
      user_id: conv.user_id,
      phone: chatId,
      name: nomeFinal || chatId,
      profile_picture_url: fotoFinal,
      updated_at: new Date().toISOString(),
    };
    const { data: existente } = await cloud
      .from("whatsapp_contacts")
      .select("id")
      .eq("user_id", conv.user_id)
      .eq("phone", chatId)
      .maybeSingle();
    if (existente?.id) {
      await cloud.from("whatsapp_contacts").update(payload).eq("id", existente.id);
    } else {
      await cloud.from("whatsapp_contacts").insert(payload);
    }
  }

  return { atualizou: Object.keys(patch).length > 1, nome: nomeFinal, foto: fotoFinal };
}

const CAMPOS =
  "id,user_id,sector,contact_phone,contact_name,profile_picture_url,is_group,canonical_chat_id";

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    await requireApprovedUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  const cloud = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  try {
    const body = await req.json().catch(() => ({} as any));
    const action = String(body?.action || "").toLowerCase();


    // ─── Lote: preenche nome/foto das conversas que estão sem ────────────────
    if (action === "backfill") {
      const sector = normalizeSector(body?.sector);
      let creds: ZapiCredentials;
      try {
        creds = getZapiCredentials(sector);
      } catch (e) {
        if (e instanceof ZapiConfigError) {
          return json({ ok: false, sector, error: e.message, missing: e.missing });
        }
        throw e;
      }

      const limite = Math.min(Number(body?.limite) || 40, 60);
      // "desde" avança na lista: contatos sem foto no WhatsApp continuariam
      // aparecendo no mesmo lote e travariam o preenchimento.
      const desde = Math.max(Number(body?.desde) || 0, 0);
      const { data: pendentes, error } = await cloud
        .from("whatsapp_conversations")
        .select(CAMPOS)
        .eq("sector", sector)
        .or("contact_name.is.null,profile_picture_url.is.null")
        .order("last_message_at", { ascending: false, nullsFirst: false })
        .range(desde, desde + limite - 1);
      if (error) throw error;

      let atualizadas = 0;
      let comNome = 0;
      let comFoto = 0;
      for (const conv of pendentes || []) {
        const r = await aplicar(cloud, creds, conv).catch(() => null);
        if (!r) continue;
        if (r.atualizou) atualizadas++;
        if (r.nome) comNome++;
        if (r.foto) comFoto++;
      }

      return json({
        ok: true,
        sector,
        analisadas: pendentes?.length || 0,
        atualizadas,
        comNome,
        comFoto,
        temMais: (pendentes?.length || 0) === limite,
        proximoDesde: desde + (pendentes?.length || 0),
      });
    }

    // ─── Uma conversa (ao abrir na tela) ─────────────────────────────────────
    const conversationId = body?.conversation_id;
    if (!conversationId) {
      return json({ error: "conversation_id obrigatório" }, 400);
    }

    const { data: conv, error: convErr } = await cloud
      .from("whatsapp_conversations")
      .select(CAMPOS)
      .eq("id", conversationId)
      .maybeSingle();
    if (convErr) throw convErr;
    if (!conv) return json({ error: "Conversa não encontrada" }, 404);

    let creds: ZapiCredentials;
    try {
      creds = getZapiCredentials(conv.sector);
    } catch (e) {
      if (e instanceof ZapiConfigError) {
        return json({ ok: false, sector: conv.sector, error: e.message, missing: e.missing });
      }
      throw e;
    }

    const r = await aplicar(cloud, creds, conv);
    return json({ ok: true, sector: conv.sector, ...r });
  } catch (e) {
    console.error("[zapi-sync-profile]", e);
    return json({ error: String((e as Error)?.message || e) }, 500);
  }
});
