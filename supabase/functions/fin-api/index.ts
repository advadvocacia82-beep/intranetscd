// API do Financeiro para o Claude e a CLI `scd-fin`.
//
// Autenticação (header Authorization: Bearer ...):
//   - API key `scdfin_...` criada na tela Financeiro → Integração com Claude (hash SHA-256 no banco), ou
//   - login da intranet (JWT) — usado pela própria tela para criar chaves.
// Permissão: papel financeiro (viewer = só leitura; operator/manager = também lançar e pedir operações).
// Operações no Asaas (gerar/alterar/cancelar cobrança) NUNCA executam aqui: viram pedido que só o
// administrador mestre aprova na intranet (mesma regra do MCP). NFS-e não é tocada. Tudo fica em mcp_audit_logs.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireApprovedUser } from "../_shared/auth.ts";
import {
  ACOES, buscaSegura, deslocamento, ehData, ehFormatoChave, gerarChave, hashChave, lerValor, limite, podeExecutar,
  resumir, textoCurto, validarNovoLancamento, type PapelFinanceiro,
} from "../_shared/fin-api-core.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const hojeFortaleza = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Fortaleza" });
const PAGOS_ASAAS = ["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH", "DUNNING_RECEIVED"];
const MORTOS_ASAAS = ["DELETED", "REFUNDED", "REFUND_REQUESTED", "REFUND_IN_PROGRESS", "CANCELED", "CANCELLED", "REPROVED", "CHARGEBACK", "CHARGEBACK_REQUESTED", "CHARGEBACK_DISPUTE", "AWAITING_CHARGEBACK_REVERSAL"];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ erro: "Use POST com JSON: {\"acao\": \"...\"}" }, 405);

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const body = await req.json().catch(() => ({})) as Record<string, unknown>;
  const acao = String(body.acao ?? "");
  const def = ACOES[acao];
  if (!def) return json({ erro: `Ação desconhecida: '${acao}'.`, acoes: Object.fromEntries(Object.entries(ACOES).map(([k, v]) => [k, v.descricao])) }, 400);

  // ── Quem está chamando ──
  const bearer = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  let userId: string;
  let cliente: string;
  let viaChave = false;
  if (ehFormatoChave(bearer)) {
    const hash = await hashChave(bearer);
    const { data: k } = await db.from("fin_api_keys").select("id, user_id, prefixo, expira_em, revogado_em").eq("hash", hash).maybeSingle();
    if (!k || k.revogado_em || (k.expira_em && new Date(k.expira_em) <= new Date())) {
      return json({ erro: "API key inválida, revogada ou expirada. Crie outra em Financeiro → Integração com Claude." }, 401);
    }
    userId = k.user_id;
    cliente = `api-key:${k.prefixo}`;
    viaChave = true;
    await db.from("fin_api_keys").update({ ultimo_uso_em: new Date().toISOString() }).eq("id", k.id);
  } else {
    try {
      const ctx = await requireApprovedUser(req);
      if (ctx.isServiceRole) return json({ erro: "Chamada interna não permitida nesta API." }, 403);
      userId = ctx.userId;
      cliente = "intranet";
    } catch (resp) {
      if (resp instanceof Response) return resp;
      return json({ erro: "Não autenticado" }, 401);
    }
  }

  // Conta aprovada e papel financeiro atuais (revogar o acesso ao Financeiro desliga a chave na hora).
  const [{ data: aprovado }, { data: papelRaw }] = await Promise.all([
    db.rpc("is_approved", { _user_id: userId }),
    db.rpc("get_financial_role", { _user_id: userId }),
  ]);
  const papel = (String(papelRaw ?? "none") as PapelFinanceiro);
  if (aprovado !== true) return json({ erro: "Conta não aprovada na intranet." }, 403);
  if (!podeExecutar(papel, def.nivel)) {
    return json({ erro: def.nivel === "escrita" ? "Seu papel no Financeiro é só de consulta (viewer)." : "Sem acesso ao Financeiro." }, 403);
  }
  if (def.nivel === "sessao" && viaChave) return json({ erro: "Esta ação só pode ser feita pela tela da intranet." }, 403);

  const auditar = (outcome: string) =>
    db.from("mcp_audit_logs").insert({ user_id: userId, client_id: cliente, tool: `fin-api:${acao}`, outcome }).then(() => null, () => null);
  await auditar("started");

  try {
    const r = await executar(acao, body, { db, userId, papel, cliente });
    await auditar("success");
    return json(r);
  } catch (e) {
    await auditar("error");
    const msg = e instanceof Error ? e.message : String(e);
    return json({ erro: msg }, e instanceof ErroUsuario ? 400 : 500);
  }
});

class ErroUsuario extends Error {}
const falha = (m: string): never => { throw new ErroUsuario(m); };

async function executar(
  acao: string,
  b: Record<string, unknown>,
  { db, userId, papel, cliente }: { db: ReturnType<typeof createClient>; userId: string; papel: PapelFinanceiro; cliente: string },
): Promise<unknown> {
  const hoje = hojeFortaleza();
  switch (acao) {
    case "eu": {
      const { data: p } = await db.from("profiles").select("full_name").eq("user_id", userId).maybeSingle();
      return { usuario: p?.full_name ?? null, papel_financeiro: papel, pode_lancar: papel === "operator" || papel === "manager", hoje };
    }

    case "resumo": {
      const inicio = (b.inicio as string) ?? `${hoje.slice(0, 7)}-01`;
      const fim = (b.fim as string) ?? hoje;
      if (!ehData(inicio) || !ehData(fim) || inicio > fim) falha("Período inválido (inicio/fim em AAAA-MM-DD).");
      const linhas: any[] = [];
      for (let from = 0; ; from += 1000) {
        // Pagos no período OU com vencimento no período (recebido conta pela data de pagamento).
        const { data, error } = await db.from("fin_lancamentos")
          .select("tipo, valor, status, data_vencimento, data_pagamento, reembolsavel, subtipo_despesa, categoria")
          .is("deleted_at", null)
          .or(`and(data_pagamento.gte.${inicio},data_pagamento.lte.${fim}),and(data_vencimento.gte.${inicio},data_vencimento.lte.${fim})`)
          .order("id").range(from, from + 999);
        if (error) throw error;
        linhas.push(...(data ?? []));
        if (!data || data.length < 1000) break;
      }
      return resumir(linhas, inicio, fim, hoje);
    }

    case "transacoes": {
      let q = db.from("fin_lancamentos")
        .select("id, tipo, descricao, valor, status, data_vencimento, data_pagamento, categoria, cliente_nome, asaas_charge_id", { count: "exact" })
        .is("deleted_at", null)
        .order("data_vencimento", { ascending: false }).order("id")
        .range(deslocamento(b.offset), deslocamento(b.offset) + limite(b.limite) - 1);
      if (b.tipo === "receita" || b.tipo === "despesa") q = q.eq("tipo", b.tipo);
      if (typeof b.status === "string") q = q.eq("status", b.status);
      if (ehData(b.inicio)) q = q.gte("data_vencimento", b.inicio);
      if (ehData(b.fim)) q = q.lte("data_vencimento", b.fim);
      const busca = buscaSegura(b.busca);
      if (busca) q = q.or(`cliente_nome.ilike.%${busca}%,descricao.ilike.%${busca}%`);
      const { data, error, count } = await q;
      if (error) throw error;
      return { total: count, linhas: data ?? [] };
    }

    case "cobrancas": {
      let q = db.from("asaas_charges")
        .select("asaas_id, customer_name, value, due_date, payment_date, status, billing_type, invoice_url", { count: "exact" })
        .is("replaced_by_charge_id", null)
        .order("due_date", { ascending: false }).order("asaas_id")
        .range(deslocamento(b.offset), deslocamento(b.offset) + limite(b.limite) - 1);
      const sit = String(b.situacao ?? "abertas");
      if (sit === "pagas") q = q.in("status", PAGOS_ASAAS);
      else if (sit === "vencidas") q = q.not("status", "in", `(${[...PAGOS_ASAAS, ...MORTOS_ASAAS].join(",")})`).lt("due_date", hoje);
      else if (sit === "abertas") q = q.not("status", "in", `(${[...PAGOS_ASAAS, ...MORTOS_ASAAS].join(",")})`);
      const busca = buscaSegura(b.busca);
      if (busca) q = q.ilike("customer_name", `%${busca}%`);
      const { data, error, count } = await q;
      if (error) throw error;
      return { situacao: sit, total: count, cobrancas: data ?? [] };
    }

    case "inadimplencia": {
      const { data, error } = await db.from("fin_lancamentos")
        .select("id, cliente_nome, descricao, valor, data_vencimento, asaas_charge_id")
        .is("deleted_at", null).eq("tipo", "receita").in("status", ["pendente", "atrasado"]).lt("data_vencimento", hoje)
        .order("data_vencimento").limit(1000);
      if (error) throw error;
      const porCliente = new Map<string, { cliente: string; total: number; titulos: number; mais_antigo: string }>();
      for (const l of data ?? []) {
        const k = (l.cliente_nome || "Sem cliente").trim();
        const g = porCliente.get(k) ?? { cliente: k, total: 0, titulos: 0, mais_antigo: l.data_vencimento };
        g.total = Math.round((g.total + Number(l.valor || 0)) * 100) / 100; g.titulos += 1;
        if (l.data_vencimento < g.mais_antigo) g.mais_antigo = l.data_vencimento;
        porCliente.set(k, g);
      }
      const lista = [...porCliente.values()].sort((a, c) => c.total - a.total);
      return { hoje, total: Math.round(lista.reduce((s, g) => s + g.total * 100, 0)) / 100, clientes: lista.slice(0, limite(b.limite, 50)) };
    }

    case "clientes": {
      const busca = buscaSegura(b.busca) ?? falha("Informe 'busca' (nome ou CPF/CNPJ).");
      const dig = busca.replace(/\D/g, "");
      let q = db.from("advbox_clients").select("advbox_id, name, cpf, cnpj, email, phone").order("name").limit(limite(b.limite, 20));
      q = dig.length >= 3 ? q.or(`name.ilike.%${busca}%,cpf_digits.ilike.%${dig}%,document.ilike.%${dig}%`) : q.ilike("name", `%${busca}%`);
      const { data, error } = await q;
      if (error) throw error;
      return { clientes: data ?? [] };
    }

    case "lancamento.criar": {
      const v = validarNovoLancamento(b, hoje);
      if (!v.ok) falha(v.erro);
      const dados = (v as { dados: Record<string, unknown> }).dados;
      const { data, error } = await db.from("fin_lancamentos")
        .insert({ ...dados, created_by: userId, observacoes: [dados.observacoes, `Lançado via ${cliente}`].filter(Boolean).join(" · ") })
        .select("id, tipo, descricao, valor, status, data_vencimento, data_pagamento").single();
      if (error) throw error;
      return { criado: data, aviso: "Lançamento interno criado. Para gerar boleto/PIX use 'operacao.solicitar' (precisa de aprovação na intranet)." };
    }

    case "lancamento.baixar": {
      const id = textoCurto(b.id, 60) ?? falha("Informe 'id' do lançamento.");
      const dataPg = (b.data_pagamento as string) ?? hoje;
      if (!ehData(dataPg) || dataPg > hoje) falha("data_pagamento inválida ou futura.");
      const { data: l, error } = await db.from("fin_lancamentos").select("id, tipo, status, asaas_charge_id, deleted_at").eq("id", id).maybeSingle();
      if (error) throw error;
      if (!l || l.deleted_at) falha("Lançamento não encontrado.");
      if (l!.asaas_charge_id) falha("Este lançamento tem cobrança no Asaas: dê baixa pela intranet (Transações → Dar baixa).");
      if (l!.status === "recebido" || l!.status === "pago") falha("Este lançamento já está pago.");
      if (l!.status === "cancelado") falha("Lançamento cancelado não pode ser baixado.");
      const status = l!.tipo === "receita" ? "recebido" : "pago";
      const { error: e2 } = await db.from("fin_lancamentos").update({ status, data_pagamento: dataPg }).eq("id", id).eq("status", l!.status);
      if (e2) throw e2;
      return { id, status, data_pagamento: dataPg };
    }

    case "operacao.solicitar": {
      const op = String(b.operacao ?? "");
      if (!["create_charge", "update_charge", "cancel_charge", "delete_charge"].includes(op)) falha("operacao: create_charge | update_charge | cancel_charge | delete_charge");
      if ((op === "cancel_charge" || op === "delete_charge") && papel !== "manager") falha("Cancelar/excluir cobrança exige papel 'manager' no Financeiro.");
      const chave = textoCurto(b.chave_pedido, 60) ?? falha("Informe 'chave_pedido' (UUID) — use a mesma ao repetir, para não duplicar.");
      if (!/^[0-9a-f-]{36}$/i.test(chave!)) falha("chave_pedido deve ser um UUID.");
      let payload: Record<string, unknown>;
      if (op === "create_charge") {
        const lid = textoCurto(b.lancamento_id, 60) ?? falha("Informe 'lancamento_id'.");
        const forma = b.forma === "PIX" ? "PIX" : "BOLETO";
        const { data: l } = await db.from("fin_lancamentos").select("id, tipo, status, valor, data_vencimento, descricao, cliente_advbox_id, asaas_charge_id, deleted_at").eq("id", lid).maybeSingle();
        if (!l || l.deleted_at || l.tipo !== "receita" || ["recebido", "pago", "cancelado"].includes(l.status) || !l.cliente_advbox_id) falha("Precisa ser uma receita em aberto, ligada a cliente do ADVBox.");
        if (l!.asaas_charge_id) falha("Este lançamento já tem cobrança no Asaas.");
        const { data: c } = await db.from("advbox_clients").select("name, cpf, cnpj, document, email, phone").eq("advbox_id", l!.cliente_advbox_id).maybeSingle();
        const doc = String(c?.cpf || c?.cnpj || c?.document || "").replace(/\D/g, "");
        if (!c?.name || ![11, 14].includes(doc.length)) falha("Cliente sem nome ou CPF/CNPJ válido no ADVBox.");
        payload = { lancamento_id: lid, billing_type: forma, customer_name: c!.name, customer_cpf_cnpj: doc, customer_email: c!.email, customer_phone: c!.phone, value: Number(l!.valor), due_date: l!.data_vencimento, description: l!.descricao };
      } else {
        const aid = textoCurto(b.asaas_id, 60) ?? falha("Informe 'asaas_id' (pay_...).");
        if (!/^pay_[A-Za-z0-9]+$/.test(aid!)) falha("asaas_id inválido.");
        const { data: ch } = await db.from("asaas_charges").select("asaas_id, status, customer_name, value, due_date").eq("asaas_id", aid).maybeSingle();
        if (!ch || [...PAGOS_ASAAS, ...MORTOS_ASAAS].includes(String(ch.status))) falha("Precisa ser uma cobrança ativa e não paga.");
        payload = { asaas_id: aid, review_snapshot: { customer_name: ch!.customer_name, value: Number(ch!.value), due_date: ch!.due_date } };
        if (op === "update_charge") {
          const valor = b.valor !== undefined ? lerValor(b.valor) : undefined;
          if (valor === null) falha("valor inválido.");
          if (b.vencimento !== undefined && !ehData(b.vencimento)) falha("vencimento inválido.");
          if (valor === undefined && b.vencimento === undefined && b.descricao === undefined) falha("Informe o que mudar: valor, vencimento ou descricao.");
          Object.assign(payload, { value: valor, due_date: b.vencimento, description: textoCurto(b.descricao, 500) ?? undefined });
        } else {
          const motivo = textoCurto(b.motivo, 300);
          if (!motivo || motivo.length < 5) falha("Informe 'motivo' (mínimo 5 caracteres).");
          payload.motivo = motivo;
        }
      }
      const { error } = await db.from("mcp_operation_requests")
        .insert({ requested_by: userId, oauth_client_id: cliente, operation: op, payload, request_key: chave })
        .select("id").maybeSingle();
      if (error && error.code !== "23505") throw error;
      const { data: req } = await db.from("mcp_operation_requests").select("id, status, expires_at")
        .eq("requested_by", userId).eq("oauth_client_id", cliente).eq("request_key", chave).maybeSingle();
      return { pedido: req, mensagem: "Nada foi executado no Asaas. O pedido aguarda aprovação do administrador em Integrações → MCP (vale 30 minutos)." };
    }

    case "operacao.status": {
      const id = textoCurto(b.id, 60) ?? falha("Informe 'id' do pedido.");
      const { data } = await db.from("mcp_operation_requests").select("id, operation, status, created_at, expires_at, decided_at, result")
        .eq("id", id).eq("requested_by", userId).maybeSingle();
      return data ?? falha("Pedido não encontrado.");
    }

    case "despesa_pessoal.listar": {
      const mes = typeof b.mes === "string" && /^\d{4}-\d{2}$/.test(b.mes) ? b.mes : hoje.slice(0, 7);
      const [y, m] = mes.split("-").map(Number);
      const fim = `${mes}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`;
      const { data, error } = await db.from("fin_despesas_pessoais").select("id, descricao, valor, data, categoria, forma_pagamento, pago")
        .eq("user_id", userId).gte("data", `${mes}-01`).lte("data", fim).order("data", { ascending: false });
      if (error) throw error;
      const total = Math.round((data ?? []).reduce((s: number, d: any) => s + Number(d.valor) * 100, 0)) / 100;
      return { mes, total, despesas: data ?? [] };
    }

    case "despesa_pessoal.criar": {
      const descricao = textoCurto(b.descricao, 200) ?? falha("Informe 'descricao'.");
      const valor = lerValor(b.valor) ?? falha("valor deve ser maior que zero.");
      const data = (b.data as string) ?? hoje;
      if (!ehData(data)) falha("data deve ser AAAA-MM-DD.");
      const { data: d, error } = await db.from("fin_despesas_pessoais").insert({
        user_id: userId, descricao, valor, data, categoria: textoCurto(b.categoria, 60) ?? "Outros",
        forma_pagamento: textoCurto(b.forma_pagamento, 40), pago: b.pago !== false, observacao: textoCurto(b.observacao, 500),
      }).select("id, descricao, valor, data, categoria, pago").single();
      if (error) throw error;
      return { criada: d };
    }

    case "despesa_pessoal.excluir": {
      const id = textoCurto(b.id, 60) ?? falha("Informe 'id'.");
      const { data, error } = await db.from("fin_despesas_pessoais").delete().eq("id", id).eq("user_id", userId).select("id");
      if (error) throw error;
      if (!data?.length) falha("Despesa não encontrada (ou não é sua).");
      return { excluida: id };
    }

    case "chave.criar": {
      const nome = textoCurto(b.nome, 80) ?? falha("Informe um nome para a chave (ex.: 'Notebook da Sueli').");
      const dias = Math.min(365, Math.max(1, Math.floor(Number(b.dias) || 90)));
      const { count } = await db.from("fin_api_keys").select("id", { count: "exact", head: true }).eq("user_id", userId).is("revogado_em", null);
      if ((count ?? 0) >= 10) falha("Limite de 10 chaves ativas. Revogue uma antes de criar outra.");
      const { chave, prefixo } = gerarChave();
      const expira_em = new Date(Date.now() + dias * 864e5).toISOString();
      const { error } = await db.from("fin_api_keys").insert({ user_id: userId, nome, prefixo, hash: await hashChave(chave), expira_em });
      if (error) throw error;
      return { chave, prefixo, expira_em, aviso: "Copie agora: a chave não será mostrada de novo." };
    }
  }
  return falha("Ação não implementada.");
}
