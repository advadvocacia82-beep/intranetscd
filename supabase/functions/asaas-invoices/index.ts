// NFS-e: emitir, consultar, cancelar, salvar configuração e varredura agendada.
import { createClient } from "npm:@supabase/supabase-js@2";
import { z } from "npm:zod@3";
import { requireApprovedUser } from "../_shared/auth.ts";
import { asaasFetch } from "../_shared/asaas-client.ts";
import { authenticateCronRequest } from "../_shared/cron-auth.ts";
import { aplicarInvoice, emitirNota, registrarEvento } from "../_shared/asaas-nfse.ts";
import { avisoSerieDps, notaComErroDaCobranca, serieDpsValida } from "../_shared/nfse-regras.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

const Impostos = z.object({
  retainIss: z.boolean(), iss: z.number().min(0).max(100), cofins: z.number().min(0).max(100), csll: z.number().min(0).max(100),
  inss: z.number().min(0).max(100), ir: z.number().min(0).max(100), pis: z.number().min(0).max(100),
  nbsCode: z.string().max(20).optional(),
});
const Emitir = z.object({
  action: z.literal("emitir"),
  payment: z.string().regex(/^pay_\w+$/).optional().nullable(),
  customer: z.string().regex(/^cus_\w+$/).optional().nullable(),
  customer_name: z.string().max(200).optional().nullable(),
  valor: z.number().positive().max(10_000_000),
  data_efetiva: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  descricao: z.string().trim().min(3).max(2000),
  observacoes: z.string().max(2000).optional().nullable(),
  municipal_service_code: z.string().max(30).optional().nullable(),
  municipal_service_id: z.string().max(50).optional().nullable(),
  municipal_service_name: z.string().max(300).optional().nullable(),
  impostos: Impostos,
  confirmacao_producao: z.literal(true, { errorMap: () => ({ message: "Confirme a emissão em produção." }) }),
}).refine((v) => !!v.payment || !!v.customer, "Informe a cobrança ou o cliente")
  .refine((v) => !!v.municipal_service_code || !!v.municipal_service_id, "Informe o código do serviço");
const PorNota = z.object({ action: z.enum(["consultar", "cancelar", "emitir_agora"]), nota_id: z.string().uuid() });
const Config = z.object({
  action: z.literal("salvar_config"),
  emissao_automatica: z.boolean(),
  descricao_padrao: z.string().max(2000).nullable(),
  observacoes_padrao: z.string().max(2000).nullable(),
  municipal_service_code: z.string().max(30).nullable(),
  municipal_service_id: z.string().max(50).nullable(),
  municipal_service_name: z.string().max(300).nullable(),
  impostos: Impostos,
});

const Validar = z.object({
  action: z.literal("validar"),
  payment: z.string().regex(/^pay_\w+$/).optional().nullable(),
  customer: z.string().regex(/^cus_\w+$/).optional().nullable(),
  valor: z.number().positive().max(10_000_000),
  municipal_service_code: z.string().max(30).optional().nullable(),
});

/** Validação prévia somente leitura: nada é enviado à prefeitura. */
async function validar(v: z.infer<typeof Validar>) {
  const pend: string[] = []; const avisos: string[] = [];
  let pagamento: any = null;
  if (v.payment) {
    const r = await asaasFetch(`/payments/${v.payment}`);
    if (r.ok) pagamento = r.data; else pend.push("Cobrança não encontrada no Asaas.");
  }
  const customerId = v.customer ?? pagamento?.customer ?? null;
  const [cli, conta, fiscal, opcoes, notasAsaas] = await Promise.all([
    customerId ? asaasFetch(`/customers/${customerId}`) : Promise.resolve({ ok: false, data: null } as any),
    asaasFetch("/myAccount/commercialInfo/"),
    asaasFetch("/fiscalInfo/"),
    asaasFetch("/fiscalInfo/municipalOptions"),
    customerId ? asaasFetch(`/invoices?customer=${customerId}&limit=100`) : Promise.resolve({ ok: true, data: { data: [] } } as any),
  ]);
  const c = cli.ok ? cli.data : null;
  const tomador = c ? {
    nome: c.name ?? null, cpf_cnpj: c.cpfCnpj ?? null, email: c.email ?? null,
    endereco: c.address ?? null, numero: c.addressNumber ?? null, complemento: c.complement ?? null,
    bairro: c.province ?? null, cep: c.postalCode ?? null, cidade: c.cityName ?? null, uf: c.state ?? null,
  } : null;
  if (!tomador) pend.push("Cliente não encontrado no Asaas.");
  else {
    if (!tomador.cpf_cnpj) pend.push("CPF/CNPJ da cliente ausente no cadastro.");
    for (const [k, rot] of [["endereco", "logradouro"], ["numero", "número"], ["bairro", "bairro"], ["cep", "CEP"], ["cidade", "cidade"]] as const)
      if (!tomador[k]) pend.push(`Endereço da cliente sem ${rot} no cadastro do Asaas.`);
  }
  const f = fiscal.ok ? fiscal.data : null;
  if (!f) pend.push("Configuração fiscal da empresa não cadastrada no Asaas (GET /fiscalInfo retornou vazio).");
  else {
    if (!f.municipalInscription) pend.push("Inscrição municipal não informada.");
    if (f.simplesNacional === undefined || f.simplesNacional === null) pend.push("Regime tributário (Simples Nacional sim/não) não informado.");
    if (!f.specialTaxRegime) pend.push("Regime especial de tributação (enquadramento ISS) não informado.");
    if (!f.rpsSerie) pend.push("Série da DPS/RPS não informada.");
    if (f.rpsNumber == null) pend.push("Número inicial da DPS/RPS não informado.");
    if (opcoes.data?.usesNbs && !f.nbsCode) avisos.push("Código NBS não informado (exigido no Portal Nacional).");
  }
  const auth = opcoes.data?.authenticationType ?? null;
  const comCertificado = !!f?.certificateSent;
  if (auth === "CERTIFICATE" && !comCertificado && !f?.username)
    pend.push("A prefeitura exige certificado digital A1 ou o CNPJ e a senha do Portal Nacional.");
  if (f?.rpsSerie && !serieDpsValida(f.rpsSerie, comCertificado)) pend.push(avisoSerieDps(comCertificado) + `; hoje está "${f.rpsSerie}".`);
  const cod = (v.municipal_service_code ?? "").replace(/\D/g, "");
  if (!cod) pend.push("Código do serviço não informado.");
  else if (cod !== "171401") avisos.push(`Código informado (${v.municipal_service_code}) difere do código nacional 171401 (item 17.14 – advocacia).`);
  if (pagamento && Math.round(Number(pagamento.value) * 100) !== Math.round(v.valor * 100))
    avisos.push(`Valor da nota (R$ ${v.valor.toFixed(2)}) difere do valor da cobrança (R$ ${Number(pagamento.value).toFixed(2)}).`);
  const conta_cidade = conta.ok ? { cidade: conta.data?.city?.name ?? conta.data?.cityName ?? null, uf: conta.data?.city?.state ?? conta.data?.state ?? null, cnpj: conta.data?.cpfCnpj ?? null, razao: conta.data?.companyName ?? conta.data?.name ?? null } : null;
  // Duplicidade: Asaas + registros locais
  const ativasAsaas = (notasAsaas.data?.data ?? []).filter((i: any) => !["CANCELED", "ERROR"].includes(i.status));
  const { data: locais } = customerId ? await sb.from("fin_notas_fiscais").select("id, status, valor, asaas_payment_id, numero")
    .eq("asaas_customer_id", customerId).not("status", "in", "(CANCELED,ERROR,FALHA_ENVIO)") : { data: [] as any[] };
  const dupPagamento = v.payment ? [...ativasAsaas.filter((i: any) => i.payment === v.payment), ...(locais ?? []).filter((n: any) => n.asaas_payment_id === v.payment)] : [];
  if (dupPagamento.length) pend.push("Já existe NFS-e ativa para esta cobrança.");
  const presa = v.payment ? notaComErroDaCobranca((notasAsaas.data?.data ?? []).filter((i: any) => i.payment === v.payment)) : null;
  if (presa && !dupPagamento.length)
    avisos.push("Esta cobrança tem uma nota com erro no Asaas. Ao emitir, a intranet reenvia essa mesma nota em vez de criar outra.");
  const mesmoValor = ativasAsaas.filter((i: any) => Math.round(i.value * 100) === Math.round(v.valor * 100));
  if (!v.payment && mesmoValor.length) avisos.push(`A cliente já tem ${mesmoValor.length} nota(s) ativa(s) com o mesmo valor. Confira antes de emitir.`);
  return {
    ok: pend.length === 0, pendencias: pend, avisos, tomador, pagamento: pagamento ? { id: pagamento.id, valor: pagamento.value, status: pagamento.status, descricao: pagamento.description, vencimento: pagamento.dueDate } : null,
    conta: conta_cidade, fiscal_configurado: !!f, autenticacao_prefeitura: auth,
    notas_existentes: { asaas: ativasAsaas.map((i: any) => ({ id: i.id, status: i.status, valor: i.value, numero: i.number, payment: i.payment })), locais: locais ?? [] },
  };
}

async function varrer() {
  const limite = new Date(Date.now() - 10 * 60_000).toISOString();
  const { data: pend } = await sb.from("fin_notas_fiscais").select("id, asaas_invoice_id, status")
    .in("status", ["PENDENTE_ENVIO", "SCHEDULED", "SYNCHRONIZED", "PROCESSING_CANCELLATION"]).lt("updated_at", limite).limit(100);
  let atualizadas = 0;
  for (const n of pend ?? []) {
    if (n.asaas_invoice_id) {
      const r = await asaasFetch(`/invoices/${n.asaas_invoice_id}`);
      if (r.ok && r.data?.status !== n.status) { await aplicarInvoice(sb, r.data, "VARREDURA"); atualizadas++; }
      continue;
    }
    // Envio sem resposta: procura pela referência antes de qualquer nova tentativa.
    const r = await asaasFetch(`/invoices?externalReference=${n.id}&limit=5`);
    const inv = r.ok ? (r.data?.data ?? [])[0] : null;
    if (inv) {
      await sb.from("fin_notas_fiscais").update({ asaas_invoice_id: inv.id }).eq("id", n.id);
      await aplicarInvoice(sb, inv, "VARREDURA"); atualizadas++;
    } else if (r.ok) {
      await sb.from("fin_notas_fiscais").update({ status: "FALHA_ENVIO", erro: "A nota não chegou ao Asaas. Pode emitir novamente.", updated_at: new Date().toISOString() }).eq("id", n.id);
      await registrarEvento(sb, { nota_id: n.id, tipo: "VARREDURA", status_anterior: n.status, status_novo: "FALHA_ENVIO", mensagem: "Não encontrada no Asaas" });
      atualizadas++;
    }
  }
  return { verificadas: pend?.length ?? 0, atualizadas };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    // Chamada agendada (varredura diária)
    if (req.headers.get("authorization") && authenticateCronRequest(req) === null) {
      return json({ ok: true, ...(await varrer()) });
    }
    let ctx;
    try { ctx = await requireApprovedUser(req); } catch (r) { if (r instanceof Response) return r; throw r; }
    const { data: papel } = await sb.rpc("get_financial_role", { _user_id: ctx.userId });
    const role = ctx.isAdmin ? "manager" : String(papel ?? "none");
    if (!["operator", "manager"].includes(role)) return json({ error: "Sem permissão financeira para notas fiscais." }, 403);

    const raw = await req.json().catch(() => null);
    const action = raw?.action;

    if (action === "validar") {
      const p = Validar.safeParse(raw);
      if (!p.success) return json({ error: p.error.issues.map((i) => i.message).join("; ") }, 400);
      if (!p.data.payment && !p.data.customer) return json({ error: "Informe a cobrança ou o cliente" }, 400);
      return json(await validar(p.data));
    }

    if (action === "emitir") {
      if (!ctx.isAdmin) return json({ error: "Emissão em produção exige confirmação de um administrador." }, 403);
      const p = Emitir.safeParse(raw);
      if (!p.success) return json({ error: p.error.issues.map((i) => i.message).join("; ") }, 400);
      const { action: _a, confirmacao_producao: _c, ...input } = p.data;
      const r = await emitirNota(sb, input, "manual", ctx.userId);
      return json(r, r.ok ? 200 : (r as any).duplicada ? 409 : 422);
    }
    if (action === "consultar" || action === "cancelar" || action === "emitir_agora") {
      const p = PorNota.safeParse(raw);
      if (!p.success) return json({ error: "Nota inválida" }, 400);
      const { data: n } = await sb.from("fin_notas_fiscais").select("id, asaas_invoice_id, status").eq("id", p.data.nota_id).maybeSingle();
      if (!n?.asaas_invoice_id) return json({ error: "Nota ainda não registrada no Asaas." }, 404);
      if (action === "cancelar" && role !== "manager") return json({ error: "Só o gestor financeiro pode cancelar notas." }, 403);
      if (action === "emitir_agora" && !ctx.isAdmin) return json({ error: "Só administradores podem antecipar a emissão." }, 403);
      const r = action === "consultar"
        ? await asaasFetch(`/invoices/${n.asaas_invoice_id}`)
        : action === "emitir_agora"
          ? await asaasFetch(`/invoices/${n.asaas_invoice_id}/authorize`, { method: "POST", body: "{}" })
          : await asaasFetch(`/invoices/${n.asaas_invoice_id}/cancel`, { method: "POST", body: "{}" });
      if (!r.ok) {
        const msg = JSON.stringify(r.data?.errors ?? r.data);
        await registrarEvento(sb, { nota_id: n.id, asaas_invoice_id: n.asaas_invoice_id, tipo: action === "cancelar" ? "CANCELAMENTO_RECUSADO" : action === "emitir_agora" ? "EMISSAO_IMEDIATA_RECUSADA" : "CONSULTA_FALHOU", mensagem: msg, user_id: ctx.userId });
        return json({ error: msg }, r.status);
      }
      const ap = await aplicarInvoice(sb, r.data, action === "cancelar" ? "CANCELAMENTO_SOLICITADO" : action === "emitir_agora" ? "EMISSAO_IMEDIATA_SOLICITADA" : "CONSULTA", null, ctx.userId);
      return json({ ok: true, status: ap.status });
    }
    if (action === "salvar_config") {
      if (role !== "manager") return json({ error: "Só o gestor financeiro altera a configuração." }, 403);
      const p = Config.safeParse(raw);
      if (!p.success) return json({ error: p.error.issues.map((i) => i.message).join("; ") }, 400);
      const { action: _a, ...cfg } = p.data;
      if (cfg.emissao_automatica && (!cfg.descricao_padrao?.trim() || (!cfg.municipal_service_code && !cfg.municipal_service_id)))
        return json({ error: "Para ligar a emissão automática informe a descrição e o código do serviço." }, 400);
      const { error } = await sb.from("fin_notas_config").update({ ...cfg, updated_by: ctx.userId, updated_at: new Date().toISOString() }).eq("id", 1);
      if (error) return json({ error: error.message }, 500);
      await registrarEvento(sb, { tipo: "CONFIG_ALTERADA", detalhes: { emissao_automatica: cfg.emissao_automatica }, user_id: ctx.userId });
      return json({ ok: true });
    }
    return json({ error: "Ação inválida" }, 400);
  } catch (e) {
    console.error("[asaas-invoices]", e);
    return json({ error: (e as Error).message }, 500);
  }
});
