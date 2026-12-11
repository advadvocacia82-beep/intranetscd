/**
 * Busca de contatos do WhatsApp para a tela de conversas.
 *
 * - acao "buscar": procura pelo nome/telefone nos contatos e conversas do
 *   CELULAR (Z-API GET /contacts e /chats) — inclusive quem nunca mandou
 *   mensagem desde que o número foi conectado.
 * - acao "abrir": confirma o número na Z-API (phone-exists) e abre a conversa
 *   no sistema, reaproveitando a que já existir para o mesmo número (com ou
 *   sem o nono dígito) — nunca duplica e nunca envia mensagem.
 */
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireApprovedUser } from "../_shared/auth.ts";
import { getZapiCredentials, normalizeSector, phoneExists, zapiCall, ZapiConfigError, type ZapiSector } from "../_shared/zapi-client.ts";
import {
  type ContatoEncontrado,
  filtrarContatos,
  nomeContatoZapi,
  soDigitos,
  telefoneBR,
  unirContatos,
  variantesTelefone,
} from "../_shared/wa-contatos-core.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

// A agenda do celular muda pouco: guardamos por alguns minutos para cada
// letra digitada não virar dezenas de chamadas à Z-API.
const CACHE_MS = 5 * 60 * 1000;
const cache = new Map<ZapiSector, { em: number; lista: ContatoEncontrado[] }>();

async function carregarContatosDoCelular(sector: ZapiSector): Promise<ContatoEncontrado[]> {
  const guardado = cache.get(sector);
  if (guardado && Date.now() - guardado.em < CACHE_MS) return guardado.lista;

  const creds = getZapiCredentials(sector);
  const daAgenda: ContatoEncontrado[] = [];
  for (let page = 1; page <= 10; page++) {
    const r = await zapiCall<any[]>(creds, `/contacts?page=${page}&pageSize=1000`);
    const itens = Array.isArray(r.data) ? r.data : [];
    for (const c of itens) {
      const telefone = telefoneBR(c?.phone);
      if (telefone) daAgenda.push({ nome: nomeContatoZapi(c), telefone, origem: "whatsapp" });
    }
    if (itens.length < 1000) break;
  }

  const dasConversas: ContatoEncontrado[] = [];
  for (let page = 1; page <= 10; page++) {
    const r = await zapiCall<any[]>(creds, `/chats?page=${page}&pageSize=100`);
    const itens = Array.isArray(r.data) ? r.data : [];
    for (const c of itens) {
      if (c?.isGroup === true) continue;
      const telefone = telefoneBR(c?.phone);
      if (telefone) dasConversas.push({ nome: nomeContatoZapi(c), telefone, origem: "whatsapp" });
    }
    if (itens.length < 100) break;
  }

  const lista = unirContatos(daAgenda, dasConversas);
  // Só guarda quando veio algo: uma falha momentânea não pode "esvaziar" a busca por 5 minutos.
  if (lista.length) cache.set(sector, { em: Date.now(), lista });
  return lista;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Use POST" }, 405);

  let auth;
  try {
    auth = await requireApprovedUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  try {
    const body = await req.json().catch(() => ({}));
    const acao = String(body?.acao || "");
    const sector = normalizeSector(body?.sector);

    if (acao === "buscar") {
      const q = String(body?.q || "").slice(0, 80);
      if (q.trim().length < 2) return json({ contatos: [] });
      const lista = await carregarContatosDoCelular(sector);
      return json({ contatos: filtrarContatos(lista, q, 30), total_agenda: lista.length });
    }

    if (acao === "abrir") {
      if (auth.isServiceRole || !auth.userId) return json({ error: "Abra a conversa pela intranet." }, 403);
      const informado = telefoneBR(body?.telefone);
      if (!informado) return json({ error: "Telefone inválido. Use DDD + número." }, 400);
      const nome = String(body?.nome || "").trim().slice(0, 120) || null;

      const creds = getZapiCredentials(sector);
      // O WhatsApp pode registrar o número sem o nono dígito: testamos as variações
      // e usamos exatamente o número que a Z-API confirmar.
      let canonico: string | null = null;
      let lid: string | null = null;
      let verificado = false;
      for (const tentativa of variantesTelefone(informado)) {
        const r = await phoneExists(creds, tentativa);
        if (r.checked) verificado = true;
        if (r.exists === true) {
          canonico = telefoneBR(r.data?.phone) || tentativa;
          lid = soDigitos(r.data?.lid) || null;
          break;
        }
      }
      if (verificado && !canonico) {
        return json({ error: "Este número não tem WhatsApp." }, 422);
      }
      // Sem resposta da Z-API seguimos com o número informado (o envio volta a conferir).
      const telefone = canonico || informado;

      const supabase = createClient(
        Deno.env.get("SUPABASE_URL")!,
        Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      );

      const candidatos = [...new Set([...variantesTelefone(telefone), ...variantesTelefone(informado)])];
      const { data: existentes } = await supabase
        .from("whatsapp_conversations")
        .select("id, contact_phone, hidden_due_to_merge, merged_into_id")
        .eq("sector", sector)
        .eq("channel", "whatsapp")
        .in("contact_phone", candidatos)
        .is("merged_into_id", null)
        .order("created_at", { ascending: true })
        .limit(5);
      let conversa: any = (existentes || []).find((c: any) => !c.hidden_due_to_merge) || null;

      if (!conversa && lid) {
        const { data: porLid } = await supabase
          .from("whatsapp_conversations")
          .select("id")
          .eq("sector", sector)
          .eq("contact_lid", lid)
          .is("merged_into_id", null)
          .or("hidden_due_to_merge.is.null,hidden_due_to_merge.eq.false")
          .limit(1);
        conversa = porLid?.[0] || null;
      }

      if (conversa) {
        if (nome) {
          // Só preenche o nome se a conversa ainda não tiver um.
          await supabase.from("whatsapp_conversations").update({ contact_name: nome })
            .eq("id", conversa.id).is("contact_name", null);
        }
        return json({ conversation_id: conversa.id, criada: false });
      }

      // Mesmos campos que o webhook grava: quando o cliente responder, a mensagem cai nesta conversa.
      const payload: Record<string, unknown> = {
        user_id: auth.userId,
        contact_phone: telefone,
        contact_name: nome,
        channel: "whatsapp",
        sector,
        unread_count: 0,
        is_group: false,
        canonical_chat_id: `phone:${telefone}`,
        contact_lid: lid,
        zapi_instance_id: creds.instanceId,
      };
      if (sector === "comercial") payload.ai_disabled = false;

      const { data: nova, error } = await supabase
        .from("whatsapp_conversations")
        .insert(payload)
        .select("id")
        .single();
      if (error) {
        // Corrida com o webhook: outra requisição criou a conversa ao mesmo tempo.
        const { data: deNovo } = await supabase
          .from("whatsapp_conversations")
          .select("id")
          .eq("sector", sector)
          .in("contact_phone", candidatos)
          .is("merged_into_id", null)
          .limit(1);
        if (deNovo?.[0]) return json({ conversation_id: deNovo[0].id, criada: false });
        console.error("[zapi-contatos] falha ao criar conversa", error.code, error.message);
        return json({ error: "Não foi possível abrir a conversa." }, 500);
      }
      return json({ conversation_id: nova.id, criada: true });
    }

    return json({ error: "Ação inválida" }, 400);
  } catch (e) {
    if (e instanceof ZapiConfigError) {
      return json({ error: `WhatsApp ${e.sector === "comercial" ? "Comercial" : "do Escritório"} não está configurado.`, missing_secrets: e.missing }, 503);
    }
    console.error("[zapi-contatos]", e);
    return json({ error: String((e as Error)?.message || e) }, 500);
  }
});
