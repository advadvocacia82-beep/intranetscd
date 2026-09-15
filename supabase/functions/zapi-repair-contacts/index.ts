/**
 * Reparo de identidade dos contatos do WhatsApp (Z-API), por setor.
 *
 * O que faz (sempre aditivo — nunca apaga mensagens ou conversas):
 * 1. Memoriza cada LID em `whatsapp_lid_map` (LID -> telefone -> nome).
 * 2. Converte conversas criadas a partir de LID na conversa real do telefone,
 *    movendo as mensagens e escondendo a duplicada.
 * 3. Une conversas duplicadas do mesmo telefone.
 * 4. Preenche nomes/fotos ausentes com as bases já cadastradas.
 *
 * Nome e foto vindos do próprio WhatsApp são responsabilidade da função
 * `zapi-sync-profile` (mesma regra nas duas contas). Aqui não se lê agenda.
 * Executa em etapas ("lids", "nomes") e lotes para respeitar limites.
 */
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireApprovedUser } from "../_shared/auth.ts";
import {
  digits,
  isGroupId,
  isNumericIdentity,
  looksLikeLid,
  phoneKey,
  rememberLid,
  resolveKnownContactName,
  resolveSectorOwner,
  trustedName,
  type WaSector,
} from "../_shared/wa-identity.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body, null, 2), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    await requireApprovedUser(req);
  } catch (response) {
    if (response instanceof Response) return response;
    throw response;
  }

  try {
    const body = await req.json().catch(() => ({}));
    const sector: WaSector = body?.sector === "comercial" ? "comercial" : "atendimento";
    const lote = Math.min(Math.max(Number(body?.lote) || 150, 20), 300);
    const desde = Math.max(Number(body?.desde) || 0, 0);
    const primeiroLote = desde === 0;
    const etapa: "tudo" | "agenda" | "lids" | "nomes" =
      ["agenda", "lids", "nomes"].includes(body?.etapa) ? body.etapa : "tudo";
    const fazAgenda = etapa === "tudo" || etapa === "agenda";
    const fazLids = etapa === "tudo" || etapa === "lids";
    const fazNomes = etapa === "tudo" || etapa === "nomes";
    const suffix = sector === "comercial" ? "_COMERCIAL" : "";
    const instanceId = Deno.env.get(`ZAPI_INSTANCE_ID${suffix}`);
    const token = Deno.env.get(`ZAPI_TOKEN${suffix}`);
    const clientToken = Deno.env.get(`ZAPI_CLIENT_TOKEN${suffix}`);
    if (!instanceId || !token || !clientToken) {
      return json({ error: `Credenciais Z-API de ${sector} ausentes` }, 500);
    }

    const cloud = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );
    const ownerId = await resolveSectorOwner(cloud, sector, instanceId);
    if (!ownerId) return json({ error: "Setor sem responsável ativo" }, 409);
    const agent = { user_id: ownerId };


    const baseUrl = `https://api.z-api.io/instances/${instanceId}/token/${token}`;
    const headers = { "Client-Token": clientToken, "Content-Type": "application/json" };
    const report = {
      sector,
      ranAt: new Date().toISOString(),
      contatosZapi: 0,
      lidsMapeados: 0,
      conversasLidResolvidas: 0,
      conversasLidPendentes: 0,
      conversasUnidas: 0,
      nomesPreenchidos: 0,
      erros: [] as Array<{ etapa: string; erro: string }>,
    };

    // ─── 1. Agenda da Z-API (5 páginas por chamada, para não estourar o tempo) ─
    const contatos: any[] = [];
    const paginaInicial = Math.floor(desde / 50) + 1;
    let agendaCompleta = true;
    for (let page = paginaInicial; fazAgenda && page < paginaInicial + 5; page++) {
      let response = await fetch(`${baseUrl}/contacts?page=${page}&pageSize=50`, { headers });
      if (response.status === 400 && page === paginaInicial) {
        response = await fetch(`${baseUrl}/contacts`, { headers });
      }
      if (!response.ok) {
        const detalhe = (await response.text().catch(() => "")).slice(0, 200);
        report.erros.push({ etapa: "contatos", erro: `HTTP ${response.status} ${detalhe}` });
        break;
      }
      const payload = await response.json().catch(() => []);
      const chunk = Array.isArray(payload) ? payload : payload?.contacts || [];
      contatos.push(...chunk);
      if (chunk.length < 50) break;
      if (page === paginaInicial + 4) agendaCompleta = false;

    }
    report.contatosZapi = contatos.length;


    for (const contato of contatos) {
      const phone = digits(contato.phone || contato.id);
      if (!phone || isGroupId(phone)) continue;
      const nome = trustedName(contato.name, contato.vname, contato.short, contato.notify);
      const foto = contato.photo || contato.imgUrl || contato.profilePicture || null;
      const lid = digits(contato.lid || contato.lidPhone);

      const { data: existente } = await cloud
        .from("whatsapp_contacts")
        .select("id, name, profile_picture_url, lid")
        .eq("phone", phone)
        .limit(1)
        .maybeSingle();

      if (!existente) {
        await cloud.from("whatsapp_contacts").insert({
          user_id: agent.user_id,
          phone,
          name: nome,
          lid: lid || null,
          profile_picture_url: foto,
        });
      } else {
        const patch: Record<string, unknown> = {};
        if (nome && !trustedName(existente.name)) patch.name = nome;
        if (foto && !existente.profile_picture_url) patch.profile_picture_url = foto;
        if (lid && !existente.lid) patch.lid = lid;
        if (Object.keys(patch).length) {
          await cloud.from("whatsapp_contacts").update(patch).eq("id", existente.id);
        }
      }

      if (lid) {
        await rememberLid(cloud, sector, { lid, phone, name: nome, source: "agenda_zapi" });
        report.lidsMapeados++;
      }
    }

    // ─── Conversas visíveis do setor ──────────────────────────────────────────
    const conversas: any[] = [];
    for (let from = fazLids ? desde : 0; fazLids; from += lote) {
      const { data, error } = await cloud
        .from("whatsapp_conversations")
        .select(
          "id, contact_phone, contact_name, contact_lid, is_group, canonical_chat_id, profile_picture_url, hidden_due_to_merge, last_message_at",
        )
        .eq("sector", sector)
        .or("hidden_due_to_merge.is.null,hidden_due_to_merge.eq.false")
        .range(from, from + lote - 1);
      if (error) {
        report.erros.push({ etapa: "conversas", erro: error.message });
        break;
      }
      const page = data || [];
      conversas.push(...page);
      if (page.length < lote || etapa === "lids") break;
    }

    const contagemMensagens = async (id: string) => {
      const { count } = await cloud
        .from("whatsapp_messages")
        .select("id", { count: "exact", head: true })
        .eq("conversation_id", id);
      return count || 0;
    };

    const merge = async (source: string, target: string, reason: string) => {
      const { error } = await cloud.rpc("whatsapp_merge_conversations_by_id", {
        p_source: source,
        p_target: target,
        p_reason: reason,
      });
      if (error) {
        report.erros.push({ etapa: "uniao", erro: error.message });
        return false;
      }
      return true;
    };

    const porTelefone = new Map<string, any[]>();
    const registrar = (conversa: any) => {
      const key = phoneKey(conversa.contact_phone);
      if (!key) return;
      const lista = porTelefone.get(key) || [];
      lista.push(conversa);
      porTelefone.set(key, lista);
    };

    const conversasLid: any[] = [];
    for (const conversa of conversas) {
      if (conversa.is_group) continue;
      const ehLid =
        !!digits(conversa.contact_lid) &&
        (looksLikeLid(conversa.contact_phone) ||
          digits(conversa.contact_phone) === digits(conversa.contact_lid));
      if (ehLid || looksLikeLid(conversa.contact_phone)) conversasLid.push(conversa);
      else registrar(conversa);
    }

    // ─── 2. LID -> conversa real ──────────────────────────────────────────────
    for (const conversa of conversasLid) {
      const lid = digits(conversa.contact_lid) || digits(conversa.contact_phone);
      const { data: link } = await cloud
        .from("whatsapp_lid_map")
        .select("phone, name")
        .eq("sector", sector)
        .eq("lid", lid)
        .maybeSingle();
      let telefone = digits(link?.phone);
      if (telefone === lid || looksLikeLid(telefone)) telefone = "";

      if (!telefone) {
        const { data: contato } = await cloud
          .from("whatsapp_contacts")
          .select("phone, name")
          .eq("lid", lid)
          .limit(1)
          .maybeSingle();
        telefone = digits(contato?.phone);
        if (telefone === lid || looksLikeLid(telefone)) telefone = "";
        if (telefone) {
          await rememberLid(cloud, sector, {
            lid,
            phone: telefone,
            name: contato?.name,
            source: "contatos_locais",
          });
        }
      }

      if (!telefone) {
        report.conversasLidPendentes++;
        continue;
      }

      const key = phoneKey(telefone);
      const candidatos = porTelefone.get(key) || [];
      let alvo = candidatos.find((c) => c.id !== conversa.id);

      // Também procura no banco: a conversa real pode estar fora deste lote.
      if (!alvo) {
        const { data: existente } = await cloud
          .from("whatsapp_conversations")
          .select("id")
          .eq("sector", sector)
          .eq("contact_phone", telefone)
          .neq("id", conversa.id)
          .limit(1)
          .maybeSingle();
        if (existente?.id) alvo = existente;
      }

      if (alvo) {
        if (await merge(conversa.id, alvo.id, "lid_para_telefone")) {
          report.conversasLidResolvidas++;
          report.conversasUnidas++;
        }
        continue;
      }

      const nome =
        trustedName(conversa.contact_name, link?.name) ||
        (await resolveKnownContactName(cloud, telefone)).name;
      const { error } = await cloud
        .from("whatsapp_conversations")
        .update({
          contact_phone: telefone,
          contact_lid: lid,
          contact_name: nome,
          canonical_chat_id: `phone:${telefone}`,
          zapi_instance_id: instanceId,
        })
        .eq("id", conversa.id);
      if (error) report.erros.push({ etapa: "lid_para_telefone", erro: error.message });

      else {
        report.conversasLidResolvidas++;
        conversa.contact_phone = telefone;
        registrar(conversa);
      }
    }

    // ─── 3. Duplicidades do mesmo telefone ────────────────────────────────────
    for (const [, lista] of porTelefone) {
      if (lista.length < 2) continue;
      const comContagem: Array<{ conversa: any; total: number }> = [];
      for (const conversa of lista) {
        comContagem.push({ conversa, total: await contagemMensagens(conversa.id) });
      }
      comContagem.sort(
        (a, b) =>
          b.total - a.total ||
          new Date(b.conversa.last_message_at || 0).getTime() -
            new Date(a.conversa.last_message_at || 0).getTime(),
      );
      const principal = comContagem[0].conversa;
      for (const item of comContagem.slice(1)) {
        if (await merge(item.conversa.id, principal.id, "telefone_duplicado")) {
          report.conversasUnidas++;
        }
      }
    }

    // ─── 4. Nomes e fotos ausentes (em lotes, para não estourar o tempo) ──────
    const { data: semNome } = !fazNomes ? { data: [] as any[] } : await cloud
      .from("whatsapp_conversations")
      .select("id, contact_phone, contact_name, profile_picture_url, is_group")
      .eq("sector", sector)
      .or("hidden_due_to_merge.is.null,hidden_due_to_merge.eq.false")
      .eq("is_group", false)
      .order("last_message_at", { ascending: false, nullsFirst: false })
      .range(desde, desde + lote - 1);

    for (const conversa of semNome || []) {
      const nomeAtual = String(conversa.contact_name || "").trim();
      const precisaNome = !nomeAtual || isNumericIdentity(nomeAtual);
      if (!precisaNome && conversa.profile_picture_url) continue;
      const { name, picture } = await resolveKnownContactName(cloud, conversa.contact_phone);
      const patch: Record<string, unknown> = {};
      if (precisaNome && name) patch.contact_name = name;
      if (!conversa.profile_picture_url && picture) patch.profile_picture_url = picture;
      if (!Object.keys(patch).length) continue;
      const { error } = await cloud
        .from("whatsapp_conversations")
        .update(patch)
        .eq("id", conversa.id);
      if (error) report.erros.push({ etapa: "nomes", erro: error.message });
      else if (patch.contact_name) report.nomesPreenchidos++;
    }

    const analisadas = (semNome || []).length;
    return json({
      ok: report.erros.length === 0,
      ...report,
      etapa,
      lote,
      desde,
      proximoDesde:
        etapa === "agenda"
          ? (agendaCompleta ? null : desde + 250)
          : etapa === "lids"
          ? (conversas.length === lote ? desde + lote : null)
          : fazNomes && analisadas === lote
            ? desde + lote
            : null,
    });
  } catch (error) {
    console.error("[zapi-repair-contacts]", error);
    return json({ error: String(error) }, 500);

  }
});
