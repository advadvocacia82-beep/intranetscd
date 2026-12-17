// NFS-e: emitir, consultar, cancelar, salvar configuração e varredura agendada.
import { createClient } from "npm:@supabase/supabase-js@2";
import { z } from "npm:zod@3";
import { requireApprovedUser } from "../_shared/auth.ts";
import { variaveisDesconhecidas } from "../_shared/nfse-regras.ts";
import { asaasFetch } from "../_shared/asaas-client.ts";
import { authenticateCronRequest } from "../_shared/cron-auth.ts";
import { aplicarInvoice, emitirNota, registrarEvento } from "../_shared/asaas-nfse.ts";
import { baixasManuaisLigadas, NF_STATUS_INATIVOS, PAGAMENTO_PAGO, podeDarBaixaComNota, podeTentarDeNovo, traduzirErroNota, avisoSerieDps, notaComErroDaCobranca, podeConfigurarAgente, podeEmitirSubstituta, podeEnviarAoCliente, podeLiberarEnvio, serieDpsValida } from "../_shared/nfse-regras.ts";
import { cancelarEnviosAutomaticos, enviarAoCliente, liberarEnvios } from "../_shared/nfse-envio.ts";
import { processarFila, processarNota, type Deps, type NotaNaFila } from "../_shared/nfse-baixa-manual.ts";
import { buscarSugestao, completarAutomatico, previaLote, salvarEndereco } from "../_shared/nfse-endereco.ts";
import { depsEndereco, vincularEnderecoANota } from "../_shared/nfse-endereco-deps.ts";
import { enderecoDoAsaas, faltando } from "../_shared/nfse-endereco-regras.ts";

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
  substitui_nota_id: z.string().uuid().optional().nullable(),
  confirmacao_producao: z.literal(true, { errorMap: () => ({ message: "Confirme a emissão em produção." }) }),
}).refine((v) => !!v.payment || !!v.customer, "Informe a cobrança ou o cliente")
  .refine((v) => !!v.municipal_service_code || !!v.municipal_service_id, "Informe o código do serviço");
const PorNota = z.object({ action: z.enum(["consultar", "cancelar", "emitir_agora"]), nota_id: z.string().uuid() });
const Motivo = z.string().trim().min(15, "Informe o motivo do cancelamento (mínimo de 15 caracteres).").max(500);
const Ids = z.array(z.string().uuid()).min(1).max(200);
const Hora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, "Horário inválido");
const Agente = z.object({
  action: z.literal("salvar_agente"),
  envio_whatsapp_automatico: z.boolean(),
  envio_modo: z.enum(["aprovacao", "automatico"]),
  envio_mensagem_modelo: z.string().trim().min(10, "A mensagem está muito curta.").max(1500),
  envio_horario_inicio: Hora, envio_horario_fim: Hora,
  envio_dias_uteis: z.boolean(), impressao_automatica: z.boolean(), envio_ia_personalizar: z.boolean(),
}).refine((v) => v.envio_horario_inicio.slice(0, 5) < v.envio_horario_fim.slice(0, 5), "O horário final precisa ser depois do inicial.");
const EnviarCliente = z.object({ action: z.literal("enviar_cliente"), nota_id: z.string().uuid(), telefone: z.string().trim().max(30).optional().nullable() });
const BloquearCliente = z.object({ action: z.literal("bloquear_cliente"), customer: z.string().regex(/^cus_\w+$/), bloqueado: z.boolean(), nota_id: z.string().uuid().optional().nullable() });
const Config = z.object({
  action: z.literal("salvar_config"),
  emissao_automatica: z.boolean(),
  incluir_baixas_manuais: z.boolean().optional(),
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
  const pend: string[] = []; const avisos: string[] = []; const pendEndereco: string[] = [];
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
      if (!tomador[k]) pendEndereco.push(`Endereço da cliente sem ${rot} no cadastro do Asaas.`);
    pend.push(...pendEndereco);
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
    .eq("asaas_customer_id", customerId).not("status", "in", `(${NF_STATUS_INATIVOS.join(",")})`) : { data: [] as any[] };
  const dupPagamento = v.payment ? [...ativasAsaas.filter((i: any) => i.payment === v.payment), ...(locais ?? []).filter((n: any) => n.asaas_payment_id === v.payment)] : [];
  if (dupPagamento.length) pend.push("Já existe NFS-e ativa para esta cobrança.");
  const presa = v.payment ? notaComErroDaCobranca((notasAsaas.data?.data ?? []).filter((i: any) => i.payment === v.payment)) : null;
  if (presa && !dupPagamento.length)
    avisos.push("Esta cobrança tem uma nota com erro no Asaas. Ao emitir, a intranet reenvia essa mesma nota em vez de criar outra.");
  const mesmoValor = ativasAsaas.filter((i: any) => Math.round(i.value * 100) === Math.round(v.valor * 100));
  if (!v.payment && mesmoValor.length) avisos.push(`A cliente já tem ${mesmoValor.length} nota(s) ativa(s) com o mesmo valor. Confira antes de emitir.`);
  return {
    ok: pend.length === 0, pendencias: pend, pendencias_endereco: pendEndereco, customer: customerId, avisos, tomador, pagamento: pagamento ? { id: pagamento.id, valor: pagamento.value, status: pagamento.status, descricao: pagamento.description, vencimento: pagamento.dueDate } : null,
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

/* ───────────── Notas por baixa manual da intranet (fila de 30 minutos) ───────────── */
const EnderecoZ = z.object({
  logradouro: z.string().trim().max(200), numero: z.string().trim().max(20), complemento: z.string().trim().max(120).optional().default(""),
  bairro: z.string().trim().max(120), cep: z.string().trim().max(12), cidade: z.string().trim().max(120).optional().default(""), uf: z.string().trim().max(2).optional().default(""),
});
const Cus = z.string().regex(/^cus_\w+$/);
const EnderecoSalvar = z.object({
  action: z.literal("endereco_salvar"), customer: Cus, endereco: EnderecoZ, origem: z.enum(["advbox", "digitado"]),
  advbox_id: z.number().int().positive().optional().nullable(), ajustado: z.boolean().optional(), nota_id: z.string().uuid().optional().nullable(),
});
async function nomeDoUsuario(userId: string, email?: string | null) {
  const { data } = await sb.from("profiles").select("full_name").or(`id.eq.${userId},user_id.eq.${userId}`).limit(1);
  return String(data?.[0]?.full_name ?? "").trim() || email || null;
}

const CAMPOS_FILA = "id, status, lancamento_id, asaas_payment_id, asaas_customer_id, customer_name, valor, descricao_servico, observacoes, municipal_service_code, municipal_service_id, municipal_service_name, impostos, baixa_por, tentativas";
const hojeFortaleza = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Fortaleza" }).format(new Date());
const depsBaixa: Deps = {
  asaas: (path, init) => asaasFetch(path, init),
  emitir: (input, notaId, userId) => emitirNota(sb, input, "baixa_manual", userId, { notaId }) as any,
  hoje: hojeFortaleza,
  endereco: async (customer, nota) => {
    const r = await completarAutomatico(customer, { notaId: nota.id, userId: null }, depsEndereco(sb, { aoVivo: true }));
    return r.ok === false ? { ok: false, motivo: r.motivo } : { ok: true };
  },
  repo: {
    config: async () => (await sb.from("fin_notas_config").select("emissao_automatica, incluir_baixas_manuais").eq("id", 1).maybeSingle()).data,
    lancamento: async (id) => (await sb.from("fin_lancamentos")
      .select("id, tipo, status, deleted_at, valor, data_pagamento, cliente_nome, cliente_advbox_id, advbox_customer_id").eq("id", id).maybeSingle()).data,
    clienteDoLancamento: async (advboxId) => {
      const { data: c } = await sb.from("advbox_clients").select("name, cpf, cnpj, cpf_digits, document, email, phone").eq("advbox_id", advboxId).maybeSingle();
      return c ? { nome: c.name, documento: c.cpf_digits || c.cpf || c.cnpj || c.document, email: c.email, telefone: c.phone } : null;
    },
    clienteAsaasPorDocumento: async (doc) => {
      const formatado = doc.length === 11 ? doc.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4") : doc.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5");
      const { data } = await sb.from("asaas_customers").select("asaas_id").in("cpf_cnpj", [doc, formatado]).order("updated_at", { ascending: false }).limit(1);
      return data?.[0]?.asaas_id ?? null;
    },
    mudarSeNaFila: async (id, campos) => {
      const { data } = await sb.from("fin_notas_fiscais").update({ ...campos, updated_at: new Date().toISOString() }).eq("id", id).eq("status", "AGENDADA_BAIXA").select("id");
      return (data ?? []).length > 0;
    },
    evento: async (e) => { await registrarEvento(sb, e); },
  },
};

/** Reserva (uma de cada vez, sem repetir) as notas cujo prazo de 30 minutos já passou e processa. */
async function processarBaixasManuais(limite = 5) {
  const agora = new Date();
  const travaVelha = new Date(agora.getTime() - 10 * 60_000).toISOString();
  const { data: cand } = await sb.from("fin_notas_fiscais").select("id").eq("status", "AGENDADA_BAIXA")
    .lte("enviar_apos", agora.toISOString()).or(`processando_em.is.null,processando_em.lt.${travaVelha}`).order("enviar_apos").limit(limite);
  const reservadas: NotaNaFila[] = [];
  for (const c of cand ?? []) {
    const { data: r } = await sb.from("fin_notas_fiscais").update({ processando_em: agora.toISOString() }).eq("id", c.id).eq("status", "AGENDADA_BAIXA")
      .or(`processando_em.is.null,processando_em.lt.${travaVelha}`).select(CAMPOS_FILA).maybeSingle();
    if (r) reservadas.push(r as NotaNaFila);
  }
  return { na_fila: reservadas.length, ...(await processarFila(reservadas, depsBaixa)) };
}

/** Chave desligada: o que estava agendado e ainda não saiu deixa a fila. */
async function esvaziarFilaDeBaixas(userId: string) {
  const motivo = "A emissão de nota por baixa manual foi desligada antes do envio.";
  const { data } = await sb.from("fin_notas_fiscais").update({ status: "REMOVIDA_DA_FILA", erro: motivo, processando_em: null, updated_at: new Date().toISOString() })
    .eq("status", "AGENDADA_BAIXA").select("id");
  for (const n of data ?? [])
    await registrarEvento(sb, { nota_id: n.id, tipo: "BAIXA_DESFEITA", status_anterior: "AGENDADA_BAIXA", status_novo: "REMOVIDA_DA_FILA", mensagem: motivo, user_id: userId });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    // Chamada agendada (varredura diária)
    if (req.headers.get("authorization") && authenticateCronRequest(req) === null) {
      const corpo = await req.json().catch(() => null);
      if (corpo?.action === "processar_baixas") return json({ ok: true, ...(await processarBaixasManuais()) });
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
      const { action: _a, confirmacao_producao: _c, substitui_nota_id, ...input } = p.data;
      // Nota substituta: só depois que a prefeitura confirmar o cancelamento da antiga.
      if (substitui_nota_id) {
        const { data: antiga } = await sb.from("fin_notas_fiscais").select("id, status").eq("id", substitui_nota_id).maybeSingle();
        if (!antiga) return json({ ok: false, erro: "A nota a ser substituída não foi encontrada." }, 422);
        const sub = podeEmitirSubstituta(antiga.status);
        if (!sub.pode) return json({ ok: false, erro: sub.motivo }, 422);
        const { data: jaSubstituida } = await sb.from("fin_notas_fiscais").select("id, status").eq("substitui_nota_id", substitui_nota_id);
        if ((jaSubstituida ?? []).some((x: any) => !NF_STATUS_INATIVOS.includes(x.status)))
          return json({ ok: false, erro: "Esta nota já tem uma nota substituta." }, 422);
      }
      const r = await emitirNota(sb, input, "manual", ctx.userId);
      // Endereço confirmado na tela "Conferir": entra no histórico desta nota.
      if ((r as any).nota_id) await vincularEnderecoANota(sb, input.customer, (r as any).nota_id);
      if (substitui_nota_id && r.ok && (r as any).nota_id && (r as any).nota_id !== substitui_nota_id) {
        await sb.from("fin_notas_fiscais").update({ substitui_nota_id }).eq("id", (r as any).nota_id);
        await registrarEvento(sb, { nota_id: (r as any).nota_id, tipo: "NOTA_SUBSTITUTA", user_id: ctx.userId, detalhes: { substitui_nota_id } });
      }
      return json(r, r.ok ? 200 : (r as any).duplicada ? 409 : 422);
    }
    if (action === "consultar" || action === "cancelar" || action === "emitir_agora") {
      const p = PorNota.safeParse(raw);
      if (!p.success) return json({ error: "Nota inválida" }, 400);
      const { data: n } = await sb.from("fin_notas_fiscais").select("id, asaas_invoice_id, status").eq("id", p.data.nota_id).maybeSingle();
      if (!n?.asaas_invoice_id) return json({ error: "Nota ainda não registrada no Asaas." }, 404);
      if (action === "cancelar" && role !== "manager") return json({ error: "Só o gestor financeiro pode cancelar notas." }, 403);
      let motivo: string | null = null;
      if (action === "cancelar") {
        const m = Motivo.safeParse(raw?.motivo);
        if (!m.success) return json({ error: m.error.issues[0].message }, 400);
        motivo = m.data;
      }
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
      if (motivo) {
        // O Asaas não recebe o motivo no cancelamento: ele fica guardado na nota e no histórico da intranet.
        await sb.from("fin_notas_fiscais").update({ motivo_cancelamento: motivo }).eq("id", n.id);
        await registrarEvento(sb, { nota_id: n.id, asaas_invoice_id: n.asaas_invoice_id, tipo: "MOTIVO_CANCELAMENTO", mensagem: motivo, user_id: ctx.userId });
      }
      const ap = await aplicarInvoice(sb, r.data, action === "cancelar" ? "CANCELAMENTO_SOLICITADO" : action === "emitir_agora" ? "EMISSAO_IMEDIATA_SOLICITADA" : "CONSULTA", null, ctx.userId);
      return json({ ok: true, status: ap.status });
    }
    if (action === "salvar_config") {
      if (role !== "manager") return json({ error: "Só o gestor financeiro altera a configuração." }, 403);
      const p = Config.safeParse(raw);
      if (!p.success) return json({ error: p.error.issues.map((i) => i.message).join("; ") }, 400);
      const { action: _a, ...cfg } = p.data;
      const { data: antes } = await sb.from("fin_notas_config").select("emissao_automatica, incluir_baixas_manuais").eq("id", 1).maybeSingle();
      // A segunda chave só vale com a principal ligada; tela antiga (sem o campo) não muda o que está gravado.
      cfg.incluir_baixas_manuais = cfg.emissao_automatica && (cfg.incluir_baixas_manuais ?? !!antes?.incluir_baixas_manuais);
      if (cfg.emissao_automatica && (!cfg.descricao_padrao?.trim() || (!cfg.municipal_service_code && !cfg.municipal_service_id)))
        return json({ error: "Para ligar a emissão automática informe a descrição e o código do serviço." }, 400);
      const { error } = await sb.from("fin_notas_config").update({ ...cfg, updated_by: ctx.userId, updated_at: new Date().toISOString() }).eq("id", 1);
      if (error) return json({ error: error.message }, 500);
      if (baixasManuaisLigadas(antes) && !baixasManuaisLigadas(cfg)) await esvaziarFilaDeBaixas(ctx.userId);
      await registrarEvento(sb, { tipo: "CONFIG_ALTERADA", detalhes: { emissao_automatica: cfg.emissao_automatica, incluir_baixas_manuais: cfg.incluir_baixas_manuais }, user_id: ctx.userId });
      return json({ ok: true });
    }
    if (action === "tentar_novamente") {
      // Nota de baixa manual que falhou: operador ou gestor financeiro tenta de novo (o prazo de 30 min já passou).
      if (!podeDarBaixaComNota(role)) return json({ error: "Só operador ou gestor financeiro pode tentar de novo." }, 403);
      const p = z.object({ nota_id: z.string().uuid() }).safeParse(raw);
      if (!p.success) return json({ error: "Nota inválida" }, 400);
      const { data: n } = await sb.from("fin_notas_fiscais").select(`${CAMPOS_FILA}, origem, asaas_invoice_id, erro`).eq("id", p.data.nota_id).maybeSingle();
      if (!n || !podeTentarDeNovo(n)) return json({ ok: false, error: "Só notas de baixa manual com falha, ou notas automáticas paradas por falta de endereço, podem ser tentadas de novo." }, 422);
      if (n.origem === "automatica") {
        // Nota automática parada por falta de endereço: refaz a emissão automática (mesmas regras), nunca uma segunda nota.
        const { data: cfg } = await sb.from("fin_notas_config").select("emissao_automatica").eq("id", 1).maybeSingle();
        if (!cfg?.emissao_automatica) return json({ ok: false, error: "A emissão automática está desligada. Use \"Emitir nota\" para esta cobrança." }, 422);
        const pg = await asaasFetch(`/payments/${n.asaas_payment_id}`);
        if (!pg.ok) return json({ ok: false, error: traduzirErroNota(JSON.stringify(pg.data?.errors ?? pg.data)) }, 422);
        if (pg.data?.deleted || !PAGAMENTO_PAGO.includes(String(pg.data?.status)))
          return json({ ok: false, error: "A cobrança não está mais paga no Asaas; a nota não foi emitida." }, 422);
        const customer = pg.data.customer ?? n.asaas_customer_id;
        const cli = await asaasFetch(`/customers/${customer}`);
        const falta = cli.ok ? faltando(enderecoDoAsaas(cli.data)) : ["endereço"];
        if (falta.length) return json({ ok: false, error: `O endereço do cliente no Asaas ainda está sem ${falta.join(", ")}. Use "Completar endereço".` }, 422);
        const r = await emitirNota(sb, {
          payment: n.asaas_payment_id, customer, customer_name: n.customer_name, valor: Number(n.valor), data_efetiva: hojeFortaleza(),
          descricao: String(n.descricao_servico ?? ""), observacoes: n.observacoes, municipal_service_code: n.municipal_service_code,
          municipal_service_id: n.municipal_service_id, municipal_service_name: n.municipal_service_name, impostos: n.impostos ?? {},
        }, "automatica", ctx.userId);
        const novaId = (r as any).nota_id as string | undefined;
        if (novaId) {
          await vincularEnderecoANota(sb, customer, novaId);
          // O endereço foi confirmado na tentativa parada: o registro passa para o histórico da nota emitida.
          if (novaId !== n.id) await sb.from("fin_notas_fiscais_eventos").update({ nota_id: novaId }).eq("nota_id", n.id).in("tipo", ["ENDERECO_DO_ADVBOX", "ENDERECO_DIGITADO"]);
        }
        if (r.ok || (r as any).duplicada) {
          // A tentativa parada deixa de pedir atenção: a nota nova (ou a que já existia) responde pela cobrança.
          await sb.from("fin_notas_fiscais").update({ erro: "Cadastro do cliente completado; a nota foi emitida em uma nova tentativa.", updated_at: new Date().toISOString() }).eq("id", n.id).eq("status", "FALHA_ENVIO");
          await registrarEvento(sb, { nota_id: n.id, tipo: "NOVA_TENTATIVA", user_id: ctx.userId, detalhes: { nova_nota: (r as any).nota_id ?? null } });
        }
        return json(r.ok ? { ok: true, status: (r as any).status } : { ok: false, error: traduzirErroNota((r as any).erro) }, r.ok ? 200 : (r as any).duplicada ? 409 : 422);
      }
      if (n.status === "ERROR") {
        // A prefeitura recusou: reenvia a MESMA nota (nunca cria outra).
        if (!n.asaas_invoice_id) return json({ ok: false, error: "Nota ainda não registrada no Asaas." }, 422);
        const r = await asaasFetch(`/invoices/${n.asaas_invoice_id}/authorize`, { method: "POST", body: "{}" });
        if (!r.ok) {
          const msg = traduzirErroNota(JSON.stringify(r.data?.errors ?? r.data));
          await registrarEvento(sb, { nota_id: n.id, asaas_invoice_id: n.asaas_invoice_id, tipo: "REENVIO_RECUSADO", mensagem: msg, user_id: ctx.userId });
          return json({ ok: false, error: msg }, 422);
        }
        const ap = await aplicarInvoice(sb, r.data, "REENVIO_SOLICITADO", null, ctx.userId);
        return json({ ok: true, status: ap.status });
      }
      // Falha antes de chegar à prefeitura: volta para a fila (o índice único impede segunda nota) e processa na hora.
      const agora = new Date().toISOString();
      const { data: volta, error } = await sb.from("fin_notas_fiscais")
        .update({ status: "AGENDADA_BAIXA", erro: null, tentativas: 0, enviar_apos: agora, processando_em: agora, updated_at: agora })
        .eq("id", n.id).eq("status", "FALHA_ENVIO").select(CAMPOS_FILA).maybeSingle();
      if (error?.code === "23505") return json({ ok: false, error: "Já existe outra nota fiscal para este recebimento." }, 409);
      if (error) return json({ error: error.message }, 500);
      if (!volta) return json({ ok: false, error: "Esta nota já está sendo processada." }, 409);
      await registrarEvento(sb, { nota_id: n.id, tipo: "NOVA_TENTATIVA", status_anterior: "FALHA_ENVIO", status_novo: "AGENDADA_BAIXA", user_id: ctx.userId });
      const d = await processarNota(volta as NotaNaFila, depsBaixa);
      const ok = d.acao === "emitida";
      return json(ok ? { ok: true, resultado: d.acao } : { ok: false, resultado: d.acao, error: d.motivo }, ok ? 200 : 422);
    }
    if (action === "endereco_buscar") {
      // Só leitura: o que falta no Asaas e o que o ADVBox tem para este cliente.
      const p = z.object({ customer: Cus }).safeParse(raw);
      if (!p.success) return json({ error: "Cliente inválido" }, 400);
      return json(await buscarSugestao(p.data.customer, depsEndereco(sb, { aoVivo: true })));
    }
    if (action === "endereco_salvar") {
      const p = EnderecoSalvar.safeParse(raw);
      if (!p.success) return json({ error: "Confira os campos do endereço." }, 400);
      const r = await salvarEndereco(p.data.customer, p.data.endereco, {
        origem: p.data.origem, advboxId: p.data.advbox_id ?? null, ajustado: !!p.data.ajustado, notaId: p.data.nota_id ?? null,
        userId: ctx.userId, quem: await nomeDoUsuario(ctx.userId, (ctx as any).email),
      }, depsEndereco(sb));
      return json(r.ok ? r : { ok: false, error: (r as any).erro }, r.ok ? 200 : 422);
    }
    if (action === "enderecos_previa" || action === "enderecos_aplicar") {
      if (role !== "manager") return json({ error: "Só o gestor financeiro atualiza endereços em lote." }, 403);
      if (action === "enderecos_previa") {
        const { data: clientes, error } = await sb.from("asaas_customers").select("asaas_id, name, cpf_cnpj, raw_payload").order("name").limit(2000);
        if (error) return json({ error: error.message }, 500);
        return json({ ok: true, itens: await previaLote(clientes ?? [], depsEndereco(sb)) });
      }
      const p = z.object({ customers: z.array(Cus).min(1).max(10) }).safeParse(raw);
      if (!p.success) return json({ error: "Informe até 10 clientes por vez." }, 400);
      const quem = await nomeDoUsuario(ctx.userId, (ctx as any).email);
      const resultados: { customer: string; ok: boolean; motivo?: string; mudancas?: unknown }[] = [];
      for (const customer of p.data.customers) {
        try {
          const r = await completarAutomatico(customer, { userId: ctx.userId, quem, emLote: true, automatico: false }, depsEndereco(sb));
          resultados.push(r.ok === false ? { customer, ok: false, motivo: r.motivo } : { customer, ok: true, mudancas: r.mudancas });
        } catch (e) { resultados.push({ customer, ok: false, motivo: (e as Error).message }); }
      }
      return json({ ok: true, resultados });
    }
    if (action === "salvar_agente") {
      if (!podeConfigurarAgente(role)) return json({ error: "Só o gestor financeiro liga, desliga ou altera o agente de envio." }, 403);
      const p = Agente.safeParse(raw);
      if (!p.success) return json({ error: p.error.issues.map((i) => i.message).join("; ") }, 400);
      const { action: _a, ...ag } = p.data;
      const desconhecidas = variaveisDesconhecidas(ag.envio_mensagem_modelo);
      if (desconhecidas.length) return json({ error: `Variável desconhecida na mensagem: ${desconhecidas.join(", ")}. Use só as variáveis da lista.` }, 400);
      const { data: antes } = await sb.from("fin_notas_config").select("envio_whatsapp_automatico, envio_modo, impressao_automatica, envio_ia_personalizar").eq("id", 1).maybeSingle();
      const ligou = ag.envio_whatsapp_automatico && !antes?.envio_whatsapp_automatico;
      const desligou = !ag.envio_whatsapp_automatico && !!antes?.envio_whatsapp_automatico;
      const { error } = await sb.from("fin_notas_config").update({
        ...ag, updated_by: ctx.userId, updated_at: new Date().toISOString(),
        ...(ligou ? { ativado_por: ctx.userId, ativado_em: new Date().toISOString() } : {}),
      }).eq("id", 1);
      if (error) return json({ error: error.message }, 500);
      // Agente desligado: o que ele tinha agendado e ainda não saiu deixa a fila.
      if (desligou) await cancelarEnviosAutomaticos(sb, { motivo: "Agente de envio desligado antes do envio." });
      await registrarEvento(sb, {
        tipo: "CONFIG_ALTERADA", user_id: ctx.userId,
        mensagem: `Agente de envio ${ag.envio_whatsapp_automatico ? "ligado" : "desligado"} (${ag.envio_modo === "automatico" ? "automático" : "com aprovação"})`,
        detalhes: { antes, depois: { envio_whatsapp_automatico: ag.envio_whatsapp_automatico, envio_modo: ag.envio_modo, impressao_automatica: ag.impressao_automatica, envio_ia_personalizar: ag.envio_ia_personalizar, envio_horario_inicio: ag.envio_horario_inicio, envio_horario_fim: ag.envio_horario_fim, envio_dias_uteis: ag.envio_dias_uteis } },
      });
      return json({ ok: true });
    }
    if (action === "enviar_cliente") {
      if (!podeEnviarAoCliente(role)) return json({ error: "Sem permissão para enviar notas ao cliente." }, 403);
      const p = EnviarCliente.safeParse(raw);
      if (!p.success) return json({ error: "Dados inválidos" }, 400);
      const r = await enviarAoCliente(sb, p.data.nota_id, { telefone: p.data.telefone || null, userId: ctx.userId });
      return json(r.ok ? { ok: true } : { ok: false, error: (r as any).erro }, r.ok ? 200 : 422);
    }
    if (action === "liberar_envio") {
      if (!podeLiberarEnvio(role)) return json({ error: "Só o gestor financeiro libera o envio das notas." }, 403);
      const p = Ids.safeParse(raw?.nota_ids);
      if (!p.success) return json({ error: "Informe as notas a liberar." }, 400);
      return json({ ok: true, ...(await liberarEnvios(sb, p.data, ctx.userId)) });
    }
    if (action === "marcar_impressa") {
      const p = Ids.safeParse(raw?.nota_ids);
      if (!p.success) return json({ error: "Informe as notas impressas." }, 400);
      const agora = new Date().toISOString();
      const { data: marcadas } = await sb.from("fin_notas_fiscais").update({ impressa_em: agora }).in("id", p.data).eq("status", "AUTHORIZED").select("id");
      for (const m of marcadas ?? []) await registrarEvento(sb, { nota_id: m.id, tipo: "IMPRESSA", user_id: ctx.userId });
      return json({ ok: true, marcadas: (marcadas ?? []).length });
    }
    if (action === "bloquear_cliente") {
      if (!podeConfigurarAgente(role)) return json({ error: "Só o gestor financeiro altera o envio automático por cliente." }, 403);
      const p = BloquearCliente.safeParse(raw);
      if (!p.success) return json({ error: "Dados inválidos" }, 400);
      const { data: cli, error } = await sb.from("asaas_customers").update({ nf_envio_bloqueado: p.data.bloqueado }).eq("asaas_id", p.data.customer).select("asaas_id").maybeSingle();
      if (error) return json({ error: error.message }, 500);
      if (!cli) return json({ error: "Cliente não encontrado no cadastro do Asaas." }, 404);
      if (p.data.bloqueado) await cancelarEnviosAutomaticos(sb, { customer: p.data.customer, motivo: "Cliente marcado para não receber notas automaticamente." });
      await registrarEvento(sb, { nota_id: p.data.nota_id ?? null, tipo: p.data.bloqueado ? "CLIENTE_ENVIO_BLOQUEADO" : "CLIENTE_ENVIO_LIBERADO", user_id: ctx.userId, detalhes: { customer: p.data.customer } });
      return json({ ok: true });
    }
    return json({ error: "Ação inválida" }, 400);
  } catch (e) {
    console.error("[asaas-invoices]", e);
    return json({ error: (e as Error).message }, 500);
  }
});
