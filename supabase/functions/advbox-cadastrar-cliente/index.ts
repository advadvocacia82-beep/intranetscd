// Cadastro de cliente no ADVBox a partir de uma resposta de formulário.
// Ações: "opcoes" (responsáveis/origens), "consultar" (CPF), "cadastrar" (POST, só com confirmação).
// Nunca cria duplicado: consulta o CPF no ADVBox imediatamente antes de criar.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireApprovedUser, corsHeaders } from "../_shared/auth.ts";

const BASE = "https://app.advbox.com.br/api/v1";
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const digits = (s: unknown) => String(s ?? "").replace(/\D/g, "");

function lista(p: any): any[] {
  if (Array.isArray(p)) return p;
  for (const k of ["data", "customers", "items", "results"]) if (Array.isArray(p?.[k])) return p[k];
  return [];
}

async function adv(path: string, init: RequestInit = {}) {
  const token = Deno.env.get("ADVBOX_API_TOKEN");
  if (!token) throw new Error("Conexão com o ADVBox não configurada");
  const r = await fetch(`${BASE}/${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json", "Content-Type": "application/json" },
  });
  const t = await r.text();
  let body: any = null;
  try { body = JSON.parse(t); } catch { body = t; }
  return { ok: r.ok, status: r.status, body };
}

async function buscarPorCpf(cpf: string) {
  const d = digits(cpf);
  if (d.length !== 11 && d.length !== 14) return [];
  const mask = d.length === 11 ? d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4") : d;
  const achados = new Map<number, any>();
  for (const v of [d, mask]) {
    const r = await adv(`customers?identification=${encodeURIComponent(v)}&limit=50`);
    if (!r.ok) throw new Error(`Falha ao consultar CPF no ADVBox (HTTP ${r.status})`);
    for (const c of lista(r.body)) {
      if (digits(c.identification ?? c.cpf ?? c.document_number) === d && c.id) achados.set(Number(c.id), c);
    }
  }
  return [...achados.values()].map((c) => ({
    id: Number(c.id), name: c.name ?? "", email: c.email ?? "", phone: c.cellphone ?? c.phone ?? "",
    city: c.city ?? "", state: c.state ?? "", birthdate: c.birthdate ?? "",
  }));
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  let ctx;
  try { ctx = await requireApprovedUser(req); } catch (r) { if (r instanceof Response) return r; throw r; }
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  let body: any = {};
  try { body = await req.json(); } catch { /* vazio */ }
  const acao = body.acao;

  async function log(resposta_id: string, a: string, resultado: string, extra: Record<string, unknown>) {
    const { error } = await admin.from("form_advbox_cadastros").insert({
      resposta_id, acao: a, resultado, user_id: ctx.userId, user_email: ctx.email, ...extra,
    });
    if (error) console.error("[advbox-cadastrar-cliente] registro não gravado:", a, resultado, error.message);
  }

  try {
    if (acao === "opcoes") {
      const r = await adv("settings");
      if (!r.ok) return json({ error: `ADVBox indisponível (HTTP ${r.status})` }, 502);
      const s = r.body ?? {};
      const users = (s.users ?? s.data?.users ?? []).map((u: any) => ({ id: Number(u.id), nome: u.name ?? u.nome ?? `#${u.id}` }));
      const origens = (s.customers_origins ?? s.origins ?? s.data?.customers_origins ?? [])
        .map((o: any) => ({ id: Number(o.id), nome: o.origin ?? o.name ?? o.nome ?? `#${o.id}` }));
      const { data: map } = await admin.from("advbox_users_map").select("advbox_id").eq("user_id", ctx.userId).maybeSingle();
      return json({ users, origens, meu_advbox_id: map?.advbox_id ?? null });
    }

    if (acao === "consultar") {
      return json({ existentes: await buscarPorCpf(body.cpf) });
    }

    if (acao === "cadastrar") {
      const { resposta_id, dados, confirmado } = body;
      if (!resposta_id || !confirmado) return json({ error: "Confirmação do usuário é obrigatória" }, 400);
      const { data: resp } = await admin.from("form_respostas").select("id").eq("id", resposta_id).maybeSingle();
      if (!resp) return json({ error: "Resposta não encontrada" }, 404);
      const cpf = digits(dados?.identification);
      if (!dados?.name?.trim()) return json({ error: "Nome é obrigatório" }, 400);
      if (cpf.length !== 11 && cpf.length !== 14) return json({ error: "CPF inválido" }, 400);
      if (!dados?.users_id || !dados?.customers_origins_id) return json({ error: "Escolha o responsável e a origem" }, 400);

      // Trava por CPF ANTES de reconsultar e criar: dois envios simultâneos (duplo clique, duas abas)
      // passavam juntos pela reconsulta e criavam o cliente duas vezes — e o ADVBox não deixa desfazer.
      await admin.from("form_advbox_cadastros").delete()
        .eq("acao", "criando").eq("cpf_digits", cpf).lt("created_at", new Date(Date.now() - 5 * 60_000).toISOString());
      const { data: trava, error: errTrava } = await admin.from("form_advbox_cadastros").insert({
        resposta_id, acao: "criando", resultado: "em_andamento", cpf_digits: cpf, user_id: ctx.userId, user_email: ctx.email,
        mensagem: "Cadastro em andamento",
      }).select("id").single();
      if (errTrava || !trava) {
        return json({ error: "Já existe um cadastro deste CPF em andamento. Aguarde alguns segundos e consulte de novo." }, 409);
      }
      try {
      const existentes = await buscarPorCpf(cpf);
      if (existentes.length) {
        await log(resposta_id, "vinculado", "sucesso", { advbox_customer_id: existentes[0].id, cpf_digits: cpf,
          mensagem: "CPF já existia no ADVBox; vinculado ao cadastro existente sem criar outro" });
        return json({ ok: true, ja_existia: true, customers_id: existentes[0].id });
      }

      const payload: Record<string, unknown> = {};
      for (const k of ["users_id", "customers_origins_id", "name", "email", "identification", "cellphone", "phone",
        "birthdate", "occupation", "document", "street", "region", "city", "state", "postalcode", "notes"]) {
        const v = dados[k];
        if (v !== undefined && v !== null && String(v).trim() !== "") payload[k] = typeof v === "string" ? v.trim() : v;
      }
      payload.country = "Brasil";
      const r = await adv("customers", { method: "POST", body: JSON.stringify(payload) });
      if (!r.ok || !r.body?.customers_id) {
        const det = r.body?.errors ? Object.values(r.body.errors).flat().join("; ") : (r.body?.message ?? r.body?.error ?? "");
        await log(resposta_id, "criar", "erro", { cpf_digits: cpf, mensagem: `HTTP ${r.status} ${det}`.slice(0, 500) });
        return json({ error: `ADVBox recusou o cadastro: ${det || `HTTP ${r.status}`}` }, 422);
      }
      const id = Number(r.body.customers_id);
      await log(resposta_id, "criado", "sucesso", { advbox_customer_id: id, cpf_digits: cpf, mensagem: "Cliente criado no ADVBox" });
      await admin.from("advbox_clients").upsert({
        advbox_id: id, name: payload.name, document: cpf, cpf: cpf.length === 11 ? cpf : null,
        cnpj: cpf.length === 14 ? cpf : null, email: payload.email ?? null, phone: payload.cellphone ?? null,
        person_type: cpf.length === 11 ? "PF" : "PJ", raw: { origem: "formulario", resposta_id },
      }, { onConflict: "advbox_id" });
      return json({ ok: true, ja_existia: false, customers_id: id });
      } finally {
        await admin.from("form_advbox_cadastros").delete().eq("id", trava.id);
      }
    }

    return json({ error: "Ação inválida" }, 400);
  } catch (e) {
    console.error("[advbox-cadastrar-cliente]", e);
    if (body?.resposta_id && acao === "cadastrar")
      await log(body.resposta_id, "criar", "erro", { mensagem: String((e as Error).message).slice(0, 500) });
    return json({ error: (e as Error).message }, 500);
  }
});
