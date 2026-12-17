// Baixa manual de cobrança: o cliente pagou por FORA do boleto (ex.: Pix direto
// para outra conta do escritório). Marca a cobrança como recebida no Asaas
// (receiveInCash — o boleto deixa de poder ser pago) e dá baixa na parcela da
// Intranet, registrando data, forma, conta onde o dinheiro entrou e observação.
//
// Segurança:
// - exige usuário aprovado COM acesso ao financeiro (ou admin);
// - exige `confirmar: true` (ação não pode ser desfeita pelo sistema);
// - idempotente: cobrança já paga NÃO chama o Asaas de novo;
// - nunca baixa cobrança excluída/estornada/cancelada;
// - valor baixado = valor da cobrança (sem baixa parcial);
// - se informado, o lançamento precisa estar ligado a ESTA cobrança.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireApprovedUser } from "../_shared/auth.ts";
import { asaasFetch, AsaasRateLimitError } from "../_shared/asaas-client.ts";
import { PAID_GATEWAY, DEAD_GATEWAY, registrarHistorico, mask } from "../_shared/asaas-cobranca.ts";
import { emitirNotaDaBaixaAgora } from "../_shared/nfse-baixa-manual-deps.ts";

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

const FORMAS: Record<string, string | null> = {
  pix: "pix",
  transferencia: "transferencia",
  dinheiro: "dinheiro",
  outro: null,
};
const FORMA_ROTULO: Record<string, string> = {
  pix: "Pix",
  transferencia: "Transferência",
  dinheiro: "Dinheiro",
  outro: "Outro meio",
};

const isUuid = (v: unknown) =>
  typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

function hojeFortaleza(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Fortaleza" }).format(new Date());
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Método não permitido" }, 405);

  let userId: string;
  let isAdmin = false;
  try {
    const ctx = await requireApprovedUser(req);
    userId = ctx.userId;
    isAdmin = ctx.isAdmin;
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  const service = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } },
  );

  // Baixa mexe no caixa: exige acesso ao financeiro (admin sempre tem).
  if (!isAdmin) {
    const { data: temAcesso } = await service.rpc("has_financial_access", { _user_id: userId });
    if (temAcesso !== true) {
      return json({ error: "Sem permissão para dar baixa no financeiro." }, 403);
    }
  }

  if (!Deno.env.get("ASAAS_API_KEY")) return json({ error: "ASAAS_API_KEY não configurada" }, 500);

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Invalid JSON" }, 400); }

  const asaasId = String(body?.asaas_id ?? "").trim();
  const lancamentoId = body?.lancamento_id ? String(body.lancamento_id) : null;
  const dataPagamento = String(body?.data_pagamento ?? "").slice(0, 10);
  const forma = String(body?.forma ?? "").toLowerCase();
  const contaId = body?.conta_id ? String(body.conta_id) : null;
  const observacao = String(body?.observacao ?? "").trim();

  if (body?.confirmar !== true) return json({ error: "Confirmação obrigatória para dar baixa." }, 400);
  if (!/^pay_[0-9a-z]+$/i.test(asaasId)) return json({ error: "Cobrança inválida." }, 400);
  if (lancamentoId && !isUuid(lancamentoId)) return json({ error: "Lançamento inválido." }, 400);
  if (contaId && !isUuid(contaId)) return json({ error: "Conta inválida." }, 400);
  if (!(forma in FORMAS)) return json({ error: "Forma de pagamento inválida." }, 400);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dataPagamento)) return json({ error: "Informe a data do pagamento." }, 400);
  if (dataPagamento > hojeFortaleza()) return json({ error: "A data do pagamento não pode ser futura." }, 400);
  if (observacao.length < 3) return json({ error: "Informe uma observação (ex.: banco/conta que recebeu o Pix)." }, 400);

  try {
    // Conta escolhida precisa existir e estar ativa.
    let contaNome: string | null = null;
    if (contaId) {
      const { data: conta } = await service
        .from("fin_contas").select("id, nome, ativo").eq("id", contaId).maybeSingle();
      if (!conta || conta.ativo === false) return json({ error: "Conta não encontrada ou inativa." }, 400);
      contaNome = conta.nome;
    }

    // Verdade do provedor: consulta ao vivo antes de qualquer baixa.
    const cur = await asaasFetch(`/payments/${encodeURIComponent(asaasId)}`, { method: "GET" });
    if (cur.status === 404) return json({ error: "Cobrança não encontrada no Asaas." }, 404);
    if (!cur.ok || !cur.data?.id) {
      return json({ error: "Não foi possível consultar a cobrança no Asaas.", detail: cur.data }, 502);
    }
    const p = cur.data;
    const statusAntes = p.deleted === true ? "DELETED" : String(p.status ?? "").toUpperCase();
    const valorCobranca = Number(p.value);

    if (DEAD_GATEWAY.includes(statusAntes)) {
      return json({ error: `Cobrança em estado ${statusAntes} — não é possível dar baixa.` }, 409);
    }
    if (!Number.isFinite(valorCobranca) || valorCobranca < 1) {
      return json({ error: "Valor da cobrança inválido para baixa manual (mínimo R$ 1,00)." }, 400);
    }

    // Lançamento ligado a ESTA cobrança (nunca por nome/valor).
    let lancQuery = service
      .from("fin_lancamentos")
      .select("id, status, valor, asaas_charge_id, observacoes, data_pagamento")
      .is("deleted_at", null);
    lancQuery = lancamentoId ? lancQuery.eq("id", lancamentoId) : lancQuery.eq("asaas_charge_id", asaasId);
    const { data: lancs } = await lancQuery;
    const lista: any[] = lancs ?? [];
    if (lancamentoId && lista[0] && lista[0].asaas_charge_id !== asaasId) {
      return json({ error: "Este lançamento não pertence a esta cobrança." }, 409);
    }
    if (lista.length === 0 && lancamentoId) return json({ error: "Lançamento não encontrado." }, 404);

    const jaPagaGateway = PAID_GATEWAY.includes(statusAntes);

    // 1) Asaas — só quando ainda está em aberto (idempotente).
    let statusDepois = statusAntes;
    let respAsaas: any = p;
    let baixouNoAsaas = false;
    // Nota fiscal por baixa manual (se a opção estiver ligada): entra na fila ANTES de avisar o Asaas,
    // para a confirmação dele nunca gerar uma segunda nota. Erro aqui não impede a baixa.
    let notaFiscal: { agendada: boolean; motivo?: string; nota_id?: string; emissao?: string | null; aviso?: string | null } = { agendada: false };
    if (!jaPagaGateway) {
      try {
        const { data: ag, error: agErr } = await service.rpc("nfse_agendar_baixa_manual", {
          p_lancamento_id: lista[0]?.id ?? null, p_payment_id: asaasId, p_user_id: userId, p_valor: valorCobranca, p_previa: true,
        });
        if (agErr) console.error("[asaas-baixa-manual] nota não agendada", agErr.message);
        else if (ag) notaFiscal = ag as typeof notaFiscal;
      } catch (e) {
        console.error("[asaas-baixa-manual] nota não agendada", String(e));
      }
    }
    if (!jaPagaGateway) {
      let rec;
      try {
        rec = await asaasFetch(`/payments/${encodeURIComponent(asaasId)}/receiveInCash`, {
          method: "POST",
          body: JSON.stringify({ paymentDate: dataPagamento, value: valorCobranca, notifyCustomer: false }),
        });
      } catch (e) {
        // Sem resposta do Asaas: a baixa não aconteceu, então a nota que ESTA chamada agendou sai da fila.
        if (notaFiscal.agendada) {
          await service.rpc("nfse_remover_da_fila", {
            p_lancamento_id: null, p_payment_id: asaasId, p_user_id: userId, p_motivo: "A baixa não foi concluída no Asaas.",
          });
        }
        throw e;
      }
      if (!rec.ok) {
        if (notaFiscal.agendada) {
          await service.rpc("nfse_remover_da_fila", {
            p_lancamento_id: null, p_payment_id: asaasId, p_user_id: userId, p_motivo: "A baixa não foi aceita pelo Asaas.",
          });
        }
        const msg = rec.data?.errors?.[0]?.description || "Falha ao marcar como recebida no Asaas";
        console.error("[asaas-baixa-manual] receiveInCash falhou", mask(asaasId), rec.status);
        return json({ error: msg, detail: rec.data }, 400);
      }
      respAsaas = rec.data;
      statusDepois = String(rec.data?.status ?? "RECEIVED_IN_CASH").toUpperCase();
      baixouNoAsaas = true;
    }

    // 2) Cobrança local.
    const agora = new Date().toISOString();
    const { error: chargeErr } = await service.from("asaas_charges").update({
      status: statusDepois,
      last_synced_status: statusDepois,
      last_sync_at: agora,
      payment_date: respAsaas?.paymentDate ?? respAsaas?.confirmedDate ?? dataPagamento,
      client_payment_date: respAsaas?.clientPaymentDate ?? dataPagamento,
      paid_value: valorCobranca,
      raw_payload: respAsaas,
      updated_at: agora,
    }).eq("asaas_id", asaasId);
    if (chargeErr) {
      console.error("[asaas-baixa-manual] cobrança local não atualizada", mask(asaasId), chargeErr.message);
      return json({
        error: "A baixa foi feita no Asaas, mas a cobrança local não pôde ser atualizada. Repita a operação (é seguro: não baixa duas vezes).",
        asaas_baixado: baixouNoAsaas,
      }, 500);
    }

    // Data que vale para a parcela: se o Asaas JÁ estava pago, vale a data real do pagamento
    // dele (senão o faturamento mudaria de mês e a data divergiria entre as duas tabelas).
    const dataEfetiva = jaPagaGateway
      ? String(p.paymentDate ?? p.confirmedDate ?? p.clientPaymentDate ?? dataPagamento).slice(0, 10)
      : dataPagamento;

    // 3) Parcela(s) da Intranet.
    const nota = `Baixa manual em ${dataEfetiva} (${FORMA_ROTULO[forma]}${contaNome ? ` — conta ${contaNome}` : ""}): ${observacao}`;
    let lancAtualizados = 0;
    for (const l of lista) {
      // Parcela já baixada com data: não sobrescreve data/forma/conta existentes.
      if (["pago", "recebido"].includes(String(l.status)) && l.data_pagamento) continue;
      const upd: Record<string, unknown> = {
        status: "recebido",
        data_pagamento: l.data_pagamento ?? dataEfetiva,
        observacoes: [l.observacoes, nota].filter(Boolean).join("\n"),
        updated_at: agora,
      };
      if (FORMAS[forma]) upd.forma_pagamento = FORMAS[forma];
      if (contaId) upd.conta_origem_id = contaId;
      const { error } = await service.from("fin_lancamentos").update(upd).eq("id", l.id);
      if (error) {
        console.error("[asaas-baixa-manual] lancamento não atualizado", mask(l.id), error.message);
        return json({
          error: "A cobrança foi baixada no Asaas, mas a parcela não pôde ser atualizada. Use 'Atualizar no Asaas' na linha.",
          asaas_baixado: baixouNoAsaas,
        }, 500);
      }
      lancAtualizados += 1;
    }

    // 3b) Nota fiscal da baixa: emitida na hora (sem espera). Falha aqui nunca desfaz a baixa; a nota fica em "Precisam de atenção".
    if (notaFiscal.agendada && notaFiscal.nota_id) {
      const d = await emitirNotaDaBaixaAgora(service, notaFiscal.nota_id, { confiarNoAsaas: true });
      notaFiscal = { ...notaFiscal, emissao: d?.acao ?? null, aviso: d && d.acao !== "emitida" ? d.motivo : null };
    }

    // 4) Trilha de auditoria.
    await registrarHistorico(service, {
      asaas_id: asaasId,
      lancamento_id: lista[0]?.id ?? null,
      status_anterior: statusAntes,
      status_novo: statusDepois,
      origem: "baixa-manual",
      payment_date: dataEfetiva,
      paid_value: valorCobranca,
      payment_method: FORMAS[forma] ?? "outro",
      transaction_id: asaasId,
      detalhes: {
        forma,
        conta_id: contaId,
        conta_nome: contaNome,
        observacao,
        ja_paga_no_asaas: jaPagaGateway,
      },
      created_by: userId,
    });

    return json({
      ok: true,
      baixou_no_asaas: baixouNoAsaas,
      ja_estava_paga_no_asaas: jaPagaGateway,
      lancamentos_atualizados: lancAtualizados,
      status: statusDepois,
      nota_fiscal: notaFiscal,
    });
  } catch (e) {
    if (e instanceof AsaasRateLimitError) return json({ error: e.message }, 429);
    console.error("[asaas-baixa-manual] fatal", String(e));
    return json({ error: "Erro inesperado ao dar baixa.", detail: String(e) }, 500);
  }
});
