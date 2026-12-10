// Configuração fiscal da empresa no Asaas: GET/POST /v3/fiscalInfo, opções municipais e serviços.
// Senhas (Portal Nacional / prefeitura / certificado) vão direto ao Asaas e nunca são gravadas aqui.
import { createClient } from "npm:@supabase/supabase-js@2";
import { z } from "npm:zod@3";
import { requireApprovedUser } from "../_shared/auth.ts";
import { asaasFetch } from "../_shared/asaas-client.ts";
import { avisoSerieDps, serieDpsValida } from "../_shared/nfse-regras.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

const Salvar = z.object({
  action: z.literal("salvar"),
  email: z.string().email(),
  simplesNacional: z.boolean(),
  municipalInscription: z.string().max(30).optional().nullable(),
  cnae: z.string().max(20).optional().nullable(),
  specialTaxRegime: z.string().max(50).optional().nullable(),
  serviceListItem: z.string().max(50).optional().nullable(),
  nbsCode: z.string().max(20).optional().nullable(),
  rpsSerie: z.string().max(10).optional().nullable(),
  rpsNumber: z.number().int().min(0).optional().nullable(),
  loteNumber: z.number().int().min(0).optional().nullable(),
  culturalProjectsPromoter: z.boolean().optional().nullable(),
  nationalPortalTaxCalculationRegime: z.string().max(50).optional().nullable(),
  serviceProvisionCityDefaultType: z.enum(["MY_ACCOUNT_CITY", "CUSTOMER_CITY", "CUSTOMER_CITY_WHEN_ISS_IS_RETAINED"]).optional().nullable(),
  username: z.string().max(100).optional().nullable(),   // Portal Nacional: CNPJ do contribuinte
  password: z.string().max(200).optional().nullable(),   // nunca registrada
  accessToken: z.string().max(500).optional().nullable(),
});

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    let ctx;
    try { ctx = await requireApprovedUser(req); } catch (r) { if (r instanceof Response) return r; throw r; }
    const { data: papel } = await sb.rpc("get_financial_role", { _user_id: ctx.userId });
    const role = ctx.isAdmin ? "manager" : String(papel ?? "none");
    if (role === "none") return json({ error: "Sem acesso financeiro." }, 403);

    const raw = await req.json().catch(() => ({}));
    const action = raw?.action ?? "consultar";

    if (action === "consultar") {
      const [info, opcoes, servicos] = await Promise.all([
        asaasFetch("/fiscalInfo/"),
        asaasFetch("/fiscalInfo/municipalOptions"),
        asaasFetch("/fiscalInfo/services?limit=100"),
      ]);
      return json({
        info: info.ok ? info.data : null,
        info_status: info.status,
        info_erro: info.ok ? null : info.data?.errors ?? null,
        opcoes: opcoes.ok ? opcoes.data : null,
        servicos: servicos.ok ? servicos.data?.data ?? [] : [],
      });
    }

    if (action === "nbs") {
      // Códigos NBS exatamente no formato aceito pelo Asaas (GET /v3/fiscalInfo/nbsCodes).
      const termos = ["1.1301", "11301", "jurídic"];
      const vistos = new Map<string, any>();
      let ultimoErro: unknown = null;
      for (const t of termos) {
        const r = await asaasFetch(`/fiscalInfo/nbsCodes?limit=100&codeDescription=${encodeURIComponent(t)}`);
        if (!r.ok) { ultimoErro = r.data?.errors ?? r.data; continue; }
        for (const c of r.data?.data ?? []) {
          const codigo = String(c.code ?? c.nbsCode ?? c.id ?? "");
          if (codigo && !vistos.has(codigo)) vistos.set(codigo, { codigo, descricao: c.description ?? c.name ?? "", bruto: c });
        }
      }
      return json({ codigos: [...vistos.values()], erro: vistos.size ? null : ultimoErro });
    }

    if (action === "salvar") {
      if (role !== "manager") return json({ error: "Só o gestor financeiro altera os dados fiscais." }, 403);
      const p = Salvar.safeParse(raw);
      if (!p.success) return json({ error: p.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") }, 400);
      // Campos que o Asaas exige para salvar a configuração fiscal (resposta oficial do /fiscalInfo).
      const d = p.data;
      // Senha do Portal Nacional pode vir do cofre seguro do backend (nunca do chat nem registrada).
      if ((d.password === null || d.password === undefined || String(d.password).trim() === "") && Deno.env.get("NFSE_PORTAL_SENHA")) {
        d.password = Deno.env.get("NFSE_PORTAL_SENHA")!;
      }
      const vazio = (v: unknown) => v === null || v === undefined || String(v).trim() === "";
      // Senha vinda do cofre sem CNPJ digitado: reaproveita o CNPJ do Portal Nacional já cadastrado no Asaas.
      if (vazio(d.username) && !vazio(d.password)) {
        const atual = await asaasFetch("/fiscalInfo/");
        if (atual.ok && !vazio(atual.data?.username)) d.username = String(atual.data.username);
      }
      const pendentes: string[] = [];
      if (vazio(d.municipalInscription)) pendentes.push("Inscrição municipal");
      if (vazio(d.rpsSerie)) pendentes.push("Série da DPS/NF");
      if (vazio(d.rpsNumber)) pendentes.push("Número inicial do RPS/DPS");
      if (vazio(d.specialTaxRegime)) pendentes.push("Regime de tributação especial");
      const portal = !vazio(d.username) || !vazio(d.password);
      if (portal && vazio(d.username)) pendentes.push("CNPJ do Portal Nacional");
      // Com certificado A1 a série vai de 00001 a 49999; sem certificado, de 80000 a 89999.
      if (!vazio(d.rpsSerie)) {
        const atualCert = await asaasFetch("/fiscalInfo/");
        const comCertificado = !!(atualCert.ok && atualCert.data?.certificateSent);
        if ((portal || comCertificado) && !serieDpsValida(d.rpsSerie, comCertificado)) pendentes.push(avisoSerieDps(comCertificado));
      }
      if (pendentes.length) {
        return json({ error: `Preencha antes de salvar: ${pendentes.join("; ")}.`, pendentes }, 400);
      }
      if (!vazio(d.username)) d.username = String(d.username).replace(/\D/g, "");
      const form = new FormData();
      for (const [k, v] of Object.entries(p.data)) {
        if (k === "action" || v === null || v === undefined || v === "") continue;
        form.append(k, String(v));
      }
      // multipart exige requisição direta (o cliente compartilhado força JSON)
      const key = Deno.env.get("ASAAS_API_KEY");
      if (!key) return json({ error: "Integração Asaas não configurada" }, 500);
      const res = await fetch("https://api.asaas.com/v3/fiscalInfo/", {
        method: "POST", headers: { access_token: key, "User-Agent": "IntranetSCD/1.0", Accept: "application/json" }, body: form,
      });
      const data = await res.json().catch(() => ({}));
      await sb.from("fin_notas_fiscais_eventos").insert({
        tipo: res.ok ? "FISCAL_INFO_ATUALIZADA" : "FISCAL_INFO_RECUSADA", user_id: ctx.userId,
        mensagem: res.ok ? null : JSON.stringify(data?.errors ?? data),
        detalhes: { campos: Object.entries(p.data).filter(([k, v]) => !["action", "password", "accessToken"].includes(k) && v !== null && v !== undefined && v !== "").map(([k]) => k), portal_nacional_usuario_enviado: !!p.data.username, portal_nacional_senha_enviada: !!p.data.password },
      });
      if (!res.ok) return json({ error: (data?.errors ?? []).map((e: any) => e.description).join("; ") || `Asaas ${res.status}` }, res.status);
      return json({ ok: true });
    }
    return json({ error: "Ação inválida" }, 400);
  } catch (e) {
    console.error("[asaas-fiscal-info]", e);
    return json({ error: (e as Error).message }, 500);
  }
});
