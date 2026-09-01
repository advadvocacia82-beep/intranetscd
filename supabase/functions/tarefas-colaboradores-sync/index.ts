// Sincroniza colaboradores para o módulo Jurídico > Tarefas.
// Regras:
//  - ativo no ADVBox  = presente em /settings.users
//  - ativo na Intranet = possui profile aprovado (approved = true)
//  - WhatsApp = telefone da Intranet -> ADVBox (rh_colaboradores) -> payload /settings
//  - conciliação por e-mail (preferencial) e, em último caso, por nome normalizado
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireApprovedUser } from "../_shared/auth.ts";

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

const norm = (v: string | null | undefined) =>
  (v || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

/** Normaliza telefone BR para 55 + DDD + número. Retorna null se inválido. */
export function normalizePhoneBR(raw: string | null | undefined): string | null {
  let d = (raw || "").replace(/\D/g, "");
  if (!d) return null;
  d = d.replace(/^0+/, "");
  if (d.startsWith("55") && (d.length === 12 || d.length === 13)) d = d.slice(2);
  if (d.length === 10) {
    // celular antigo sem o 9 (3º dígito 6..9)
    const ddd = d.slice(0, 2);
    const rest = d.slice(2);
    if (/^[6-9]/.test(rest)) d = `${ddd}9${rest}`;
  }
  if (d.length !== 10 && d.length !== 11) return null;
  return `55${d}`;
}

/** Tokens fortes do nome (primeiro + último) para conciliação de fallback. */
function nameKey(n: string | null | undefined) {
  const parts = norm(n).split(" ").filter((p) => p.length > 2);
  if (parts.length === 0) return "";
  return `${parts[0]}|${parts[parts.length - 1]}`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const ctx = await requireApprovedUser(req);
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
      .select("user_id, full_name, phone, celular, approved");
    const { data: authUsers } = await supabase.auth.admin.listUsers({ page: 1, perPage: 1000 });
    const emailByUser = new Map<string, string>();
    for (const u of authUsers?.users ?? []) if (u.email) emailByUser.set(u.id, u.email.toLowerCase());

    type Prof = {
      user_id: string; full_name: string | null; phone: string | null;
      celular: string | null; approved: boolean | null; email: string | null;
    };
    const profs: Prof[] = (profiles ?? []).map((p: Record<string, unknown>) => ({
      user_id: p.user_id as string,
      full_name: (p.full_name as string) ?? null,
      phone: (p.phone as string) ?? null,
      celular: (p.celular as string) ?? null,
      approved: (p.approved as boolean) ?? false,
      email: emailByUser.get(p.user_id as string) ?? null,
    }));
    const profByEmail = new Map<string, Prof>();
    const profByName = new Map<string, Prof>();
    for (const p of profs) {
      if (p.email) profByEmail.set(p.email, p);
      const k = nameKey(p.full_name);
      if (k && !profByName.has(k)) profByName.set(k, p);
    }

    const { data: rh } = await supabase
      .from("rh_colaboradores")
      .select("advbox_user_id, email_corporativo, telefone");
    const rhById = new Map<number, string | null>();
    const rhByEmail = new Map<string, string | null>();
    for (const r of rh ?? []) {
      const tel = (r.telefone as string) ?? null;
      if (r.advbox_user_id) rhById.set(Number(r.advbox_user_id), tel);
      const em = (r.email_corporativo as string)?.toLowerCase();
      if (em) rhByEmail.set(em, tel);
    }

    // ── sincronização ────────────────────────────────────────────────────
    const idsAtuais: number[] = [];
    let atualizados = 0, criados = 0;
    let vinculadosEmail = 0, vinculadosNome = 0, semVinculo = 0;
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

      // 1) vínculo por e-mail, 2) por nome
      let prof: Prof | undefined;
      let origemVinculo: string | null = null;
      if (emailLc && profByEmail.has(emailLc)) {
        prof = profByEmail.get(emailLc);
        origemVinculo = "email";
        vinculadosEmail++;
      } else {
        const k = nameKey(nome);
        if (k && profByName.has(k)) {
          prof = profByName.get(k);
          origemVinculo = "nome";
          vinculadosNome++;
        } else {
          semVinculo++;
        }
      }

      // telefone: Intranet -> ADVBox(RH) -> payload
      const telIntranetRaw = prof?.phone || prof?.celular || null;
      const telAdvboxRaw = rhById.get(advboxId) ?? (emailLc ? rhByEmail.get(emailLc) ?? null : null)
        ?? pick(u, ["cellphone", "phone", "telefone", "whatsapp"]);
      let whatsapp = normalizePhoneBR(telIntranetRaw);
      let origemTel: string | null = null;
      if (whatsapp) { origemTel = "intranet"; telIntranet++; }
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
        vinculo_origem: origemVinculo,
        last_sync_at: new Date().toISOString(),
        ...(cargo ? { cargo } : {}),
        ...(setor ? { setor } : {}),
        ...(whatsapp ? { whatsapp, whatsapp_origem: origemTel } : {}),
      };

      const { data: existing } = await supabase
        .from("colaboradores_advbox")
        .select("id")
        .eq("advbox_user_id", advboxId)
        .maybeSingle();

      if (existing) {
        await supabase.from("colaboradores_advbox").update(patch).eq("id", existing.id);
        atualizados++;
      } else {
        await supabase.from("colaboradores_advbox").insert({ advbox_user_id: advboxId, ...patch });
        criados++;
      }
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

    const { data: visiveis } = await supabase
      .from("colaboradores_advbox")
      .select("id")
      .eq("ativo", true)
      .eq("advbox_ativo", true)
      .eq("intranet_ativo", true);

    return json({
      ok: true,
      advbox_users: advUsers.length,
      criados,
      atualizados,
      desativados,
      visiveis: visiveis?.length ?? 0,
      vinculo: { por_email: vinculadosEmail, por_nome: vinculadosNome, sem_vinculo: semVinculo },
      telefones: { intranet: telIntranet, advbox: telAdvbox, invalidos: telInvalido, ausentes: semTel },
    });
  } catch (e) {
    console.error("[tarefas-colaboradores-sync]", e);
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
});
