// Sincroniza colaboradores para o módulo Jurídico > Tarefas.
// Cruzamento em cascata: advbox_user_id salvo -> e-mail -> CPF -> telefone -> nome normalizado.
// Quando o vínculo é encontrado por ID/e-mail/CPF/telefone ele é travado (vinculo_confirmado)
// e não é refeito por nome nas próximas sincronizações.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireApprovedUser } from "../_shared/auth.ts";
import {
  norm, normalizePhoneBR, normalizeCPF, melhorPorNome, type CritVinculo,
} from "../_shared/vinculo.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SETTINGS_URL = "https://app.advbox.com.br/api/v1/settings";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

const pick = (o: Record<string, unknown>, keys: string[]) => {
  for (const k of keys) {
    const v = o?.[k];
    if (typeof v === "string" && v.trim()) return v.trim();
    if (typeof v === "number" && v) return String(v);
  }
  return null;
};

type Prof = {
  user_id: string; full_name: string | null; phone: string | null;
  celular: string | null; cpf: string | null; approved: boolean | null; email: string | null;
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  let serviceCall = false;
  try {
    const ctx = await requireApprovedUser(req);
    serviceCall = ctx.isServiceRole;
    if (!ctx.isServiceRole && !ctx.isAdmin) {
      return json({ error: "Apenas administradores podem sincronizar colaboradores" }, 403);
    }
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  // reprocessar = ignora vínculos travados e refaz o cruzamento do zero
  let reprocessar = false;
  try {
    const body = await req.json();
    reprocessar = body?.reprocessar === true;
  } catch { /* sem body */ }

  try {
    const token = Deno.env.get("ADVBOX_API_TOKEN");
    if (!token) throw new Error("ADVBOX_API_TOKEN não configurado");

    const resp = await fetch(SETTINGS_URL, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
        "User-Agent": "Mozilla/5.0 LovableIntranet",
      },
    });
    if (!resp.ok) {
      const text = await resp.text();
      throw new Error(`ADVBOX /settings ${resp.status}: ${text.slice(0, 200)}`);
    }
    const data = await resp.json();
    const advUsers: Record<string, unknown>[] = Array.isArray(data?.users) ? data.users : [];
    if (advUsers.length === 0) throw new Error("ADVBOX não retornou usuários");

    // ── fontes auxiliares ────────────────────────────────────────────────
    const { data: profiles } = await supabase
      .from("profiles")
      .select("user_id, full_name, phone, celular, cpf, approved");
    const { data: authUsers } = await supabase.auth.admin.listUsers({ page: 1, perPage: 1000 });
    const emailByUser = new Map<string, string>();
    for (const u of authUsers?.users ?? []) if (u.email) emailByUser.set(u.id, u.email.toLowerCase());

    const profs: Prof[] = (profiles ?? []).map((p: Record<string, unknown>) => ({
      user_id: p.user_id as string,
      full_name: (p.full_name as string) ?? null,
      phone: (p.phone as string) ?? null,
      celular: (p.celular as string) ?? null,
      cpf: normalizeCPF(p.cpf as string),
      approved: (p.approved as boolean) ?? false,
      email: emailByUser.get(p.user_id as string) ?? null,
    }));
    const profById = new Map<string, Prof>();
    const profByEmail = new Map<string, Prof>();
    const profByCpf = new Map<string, Prof>();
    const profByPhone = new Map<string, Prof>();
    for (const p of profs) {
      profById.set(p.user_id, p);
      if (p.email) profByEmail.set(p.email, p);
      if (p.cpf) profByCpf.set(p.cpf, p);
      for (const t of [p.phone, p.celular]) {
        const n = normalizePhoneBR(t);
        if (n && !profByPhone.has(n)) profByPhone.set(n, p);
      }
    }

    const { data: rh } = await supabase
      .from("rh_colaboradores")
      .select("advbox_user_id, email_corporativo, email_pessoal, telefone, cpf, nome");
    type Rh = { tel: string | null; cpf: string | null };
    const rhById = new Map<number, Rh>();
    const rhByEmail = new Map<string, Rh>();
    for (const r of rh ?? []) {
      const info: Rh = { tel: (r.telefone as string) ?? null, cpf: normalizeCPF(r.cpf as string) };
      if (r.advbox_user_id) rhById.set(Number(r.advbox_user_id), info);
      for (const em of [r.email_corporativo, r.email_pessoal]) {
        const e = (em as string)?.toLowerCase();
        if (e && !rhByEmail.has(e)) rhByEmail.set(e, info);
      }
    }

    // registros existentes (vínculos já salvos)
    const { data: existentes } = await supabase
      .from("colaboradores_advbox")
      .select("id, advbox_user_id, intranet_user_id, vinculo_confirmado, vinculo_origem, cpf, whatsapp, whatsapp_origem");
    // Perfis já ligados com certeza (manual, e-mail, CPF ou telefone): o palpite por nome não pode reutilizá-los.
    const perfisUsados = new Set<string>();
    const rowByAdvId = new Map<number, Record<string, unknown>>();
    for (const r of existentes ?? []) if (r.advbox_user_id) rowByAdvId.set(Number(r.advbox_user_id), r);

    // ── sincronização ────────────────────────────────────────────────────
    const idsAtuais: number[] = [];
    const detalhes: Record<string, unknown>[] = [];
    let atualizados = 0, criados = 0;
    const porCriterio: Record<string, number> = { manual: 0, id: 0, email: 0, cpf: 0, telefone: 0, nome: 0, sem_vinculo: 0 };
    let telIntranet = 0, telAdvbox = 0, telInvalido = 0, semTel = 0;

    for (const u of advUsers) {
      const advboxId = Number(u.id ?? u.user_id);
      const nome = pick(u, ["name", "user_name", "nome"]);
      if (!advboxId || !nome) continue;
      idsAtuais.push(advboxId);

      const email = pick(u, ["email", "email_corporativo"]);
      const emailLc = email?.toLowerCase() ?? null;
      const cargo = pick(u, ["position", "role", "cargo", "office"]);
      const setor = pick(u, ["group", "sector", "department", "setor"]);
      const telAdvboxRaw = rhById.get(advboxId)?.tel
        ?? (emailLc ? rhByEmail.get(emailLc)?.tel ?? null : null)
        ?? pick(u, ["cellphone", "phone", "telefone", "whatsapp"]);
      const cpfAdvbox = normalizeCPF(pick(u, ["cpf", "document"]))
        ?? rhById.get(advboxId)?.cpf
        ?? (emailLc ? rhByEmail.get(emailLc)?.cpf ?? null : null);

      const existente = rowByAdvId.get(advboxId);

      // ── cascata de vínculo ──
      let prof: Prof | undefined;
      let criterio: CritVinculo | "manual" = null;

      // Vínculo manual feito pelo admin nunca é sobrescrito, nem no reprocessamento.
      const manual = existente?.vinculo_origem === "manual" && existente?.intranet_user_id;
      if ((manual || !reprocessar) && existente?.vinculo_confirmado && existente?.intranet_user_id) {
        prof = profById.get(existente.intranet_user_id as string);
        if (prof) criterio = manual ? "manual" : "id";
      }
      if (!prof && emailLc && profByEmail.has(emailLc)) {
        prof = profByEmail.get(emailLc); criterio = "email";
      }
      if (!prof && cpfAdvbox && profByCpf.has(cpfAdvbox)) {
        prof = profByCpf.get(cpfAdvbox); criterio = "cpf";
      }
      if (!prof) {
        const telNorm = normalizePhoneBR(telAdvboxRaw);
        if (telNorm && profByPhone.has(telNorm)) { prof = profByPhone.get(telNorm); criterio = "telefone"; }
      }
      if (!prof) {
        const best = melhorPorNome(nome, profs.filter((p) => !perfisUsados.has(p.user_id)), (p) => p.full_name);
        if (best) { prof = best.item; criterio = "nome"; }
      }
      if (prof) perfisUsados.add(prof.user_id);
      if (!prof) criterio = null;
      porCriterio[criterio ?? "sem_vinculo"]++;

      // telefone: Intranet -> ADVBox(RH/payload) -> mantém existente
      const telIntranetRaw = prof?.phone || prof?.celular || null;
      let whatsapp = normalizePhoneBR(telIntranetRaw);
      let origemTel: string | null = null;
      // WhatsApp editado à mão pelo administrador nunca é trocado pela sincronização.
      if (existente?.whatsapp_origem === "manual" && existente?.whatsapp) { whatsapp = null; }
      else if (whatsapp) { origemTel = "intranet"; telIntranet++; }
      else {
        whatsapp = normalizePhoneBR(telAdvboxRaw);
        if (whatsapp) { origemTel = "advbox"; telAdvbox++; }
        else if (telIntranetRaw || telAdvboxRaw) { telInvalido++; }
        else { semTel++; }
      }

      const patch: Record<string, unknown> = {
        nome,
        email: email ?? null,
        ativo: true,
        advbox_ativo: true,
        intranet_user_id: prof?.user_id ?? null,
        intranet_ativo: prof?.approved === true,
        vinculo_origem: criterio,
        advbox_vinculo_origem: criterio,
        vinculo_confirmado: criterio !== null && criterio !== "nome",
        cpf: cpfAdvbox ?? prof?.cpf ?? (existente?.cpf as string) ?? null,
        last_sync_at: new Date().toISOString(),
        ...(cargo ? { cargo } : {}),
        ...(setor ? { setor } : {}),
        ...(whatsapp ? { whatsapp, whatsapp_origem: origemTel } : {}),
      };

      if (existente) {
        const { error: eUp } = await supabase.from("colaboradores_advbox").update(patch).eq("id", existente.id as string);
        if (eUp) console.error("[tarefas-colaboradores-sync] atualizar", advboxId, eUp.message); else atualizados++;
      } else {
        const { error: eIns } = await supabase.from("colaboradores_advbox").insert({ advbox_user_id: advboxId, ...patch });
        if (eIns) console.error("[tarefas-colaboradores-sync] criar", advboxId, eIns.message); else criados++;
      }

      detalhes.push({
        advbox_user_id: advboxId,
        advbox_nome: nome,
        intranet_nome: prof?.full_name ?? null,
        intranet_email: prof?.email ?? null,
        criterio,
        intranet_ativo: prof?.approved === true,
        whatsapp,
      });
    }

    // desativa quem saiu do ADVBox (mantém histórico, apenas oculta)
    let desativados = 0;
    if (idsAtuais.length > 0) {
      const { data: off } = await supabase
        .from("colaboradores_advbox")
        .update({ ativo: false, advbox_ativo: false, intranet_ativo: false })
        .eq("advbox_ativo", true)
        .not("advbox_user_id", "in", `(${idsAtuais.join(",")})`)
        .select("id");
      desativados = off?.length ?? 0;
    }

    // revincula responsáveis das tarefas aos IDs do ADVBox
    let tarefasVinculadas = 0;
    try {
      const r = await supabase.functions.invoke("tarefas-responsaveis-vincular", {
        body: {},
        headers: { "x-service-role-key": Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")! },
      });
      tarefasVinculadas = (r.data as { atualizadas?: number })?.atualizadas ?? 0;
    } catch (e) {
      console.error("[colaboradores-sync] vincular responsáveis", (e as Error).message);
    }

    const { data: visiveis } = await supabase
      .from("colaboradores_advbox")
      .select("id")
      .eq("ativo", true)
      .eq("advbox_ativo", true)
      .eq("intranet_ativo", true);

    return json({
      ok: true,
      service_call: serviceCall,
      reprocessado: reprocessar,
      advbox_users: advUsers.length,
      criados,
      atualizados,
      desativados,
      visiveis: visiveis?.length ?? 0,
      tarefas_vinculadas: tarefasVinculadas,
      vinculo: {
        por_id: porCriterio.id,
        por_email: porCriterio.email,
        por_cpf: porCriterio.cpf,
        por_telefone: porCriterio.telefone,
        por_nome: porCriterio.nome,
        sem_vinculo: porCriterio.sem_vinculo,
      },
      telefones: { intranet: telIntranet, advbox: telAdvbox, invalidos: telInvalido, ausentes: semTel },
      detalhes,
    });
  } catch (e) {
    console.error("[tarefas-colaboradores-sync]", e);
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
});
