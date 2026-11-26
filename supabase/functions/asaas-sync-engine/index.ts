// MOTOR DE SINCRONIZAÇÃO ASAAS → INTRANET
//
// O Asaas é a fonte de verdade. Este motor LISTA as cobranças no Asaas
// (paginação completa) e reconcilia o banco local:
//   1. upsert de cobranças por asaas_id (idempotente, sem duplicar);
//   2. status do Asaas prevalece sobre o status local;
//   3. conciliação segura de pagamentos sem parcela vinculada;
//   4. detecção de duplicidades (nunca desativa cobrança paga);
//   5. registro de execução em fin_asaas_sync_runs + fin_asaas_sync_state.
//
// Modos:
//   incremental → só o que mudou desde a última execução bem-sucedida
//   full        → janela ampla por vencimento (reconciliação completa)
//   virada      → sequência obrigatória da virada de mês (clientes →
//                 pagamentos → cobranças → conciliação → duplicidades)
//
// Nunca cria cobrança. Nunca cancela cobrança paga. Nunca loga CPF completo.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { asaasFetch, AsaasRateLimitError } from "../_shared/asaas-client.ts";
import {
  PAID_GATEWAY,
  DEAD_GATEWAY,
  OPEN_LOCAL,
  mask,
  registrarHistorico,
  registrarInconsistencia,
  resolverInconsistencias,
  estadoGeracao,
} from "../_shared/asaas-cobranca.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-service-role-key, x-cron-source",
};

const PAID_LOCAL = ["pago", "recebido"];
const PAGE_LIMIT = 100;
const TIME_BUDGET_MS = 110_000;
const OVERLAP_HOURS = 6;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function isoDate(d: Date) {
  return d.toISOString().slice(0, 10);
}
function addDays(base: Date, days: number) {
  return new Date(base.getTime() + days * 86400000);
}
function isUuid(v: unknown) {
  return typeof v === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
}
function onlyDigits(v: unknown) {
  return String(v ?? "").replace(/\D+/g, "");
}
function nomeValido(name: unknown) {
  const v = String(name ?? "").trim();
  if (!v) return false;
  if (["—", "-", "–", "null", "NULL", "Cliente não identificado"].includes(v)) return false;
  return !/^(cus|customer)_[0-9a-z]+$/i.test(v);
}

/** Lista TODAS as páginas de /payments para um conjunto de filtros. */
async function listarPagamentos(
  filtros: Record<string, string>,
  aborta: () => boolean,
): Promise<{ payments: any[]; completo: boolean }> {
  const payments: any[] = [];
  let offset = 0;
  while (true) {
    if (aborta()) return { payments, completo: false };
    const qs = new URLSearchParams({
      ...filtros,
      limit: String(PAGE_LIMIT),
      offset: String(offset),
    });
    const res = await asaasFetch(`/payments?${qs.toString()}`);
    if (!res.ok) {
      throw new Error(`asaas_list_${res.status}`);
    }
    const data: any[] = Array.isArray(res.data?.data) ? res.data.data : [];
    payments.push(...data);
    const hasMore = res.data?.hasMore === true && data.length > 0;
    if (!hasMore) return { payments, completo: true };
    offset += PAGE_LIMIT;
    if (offset > 20_000) return { payments, completo: false };
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const service = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } },
  );

  let body: any = {};
  try {
    if (req.method === "POST") body = (await req.json().catch(() => ({}))) ?? {};
  } catch { /* ignore */ }

  // ── Autenticação ─────────────────────────────────────────────────────────
  const serviceKey = req.headers.get("x-service-role-key");
  const isCron =
    (serviceKey && serviceKey === Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")) ||
    req.headers.get("x-cron-source") === "pg_cron" ||
    body?.cron === true;

  let userId: string | null = null;
  if (!isCron) {
    const authHeader = req.headers.get("Authorization") || "";
    const jwt = authHeader.replace(/^Bearer\s+/i, "");
    if (!jwt) return json({ error: "missing_jwt" }, 401);
    const userClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: `Bearer ${jwt}` } } },
    );
    const { data: u, error: uErr } = await userClient.auth.getUser();
    if (uErr || !u?.user) return json({ error: "invalid_jwt" }, 401);
    const { data: approved } = await service.rpc("is_approved", { _user_id: u.user.id });
    if (!approved) return json({ error: "not_approved" }, 403);
    userId = u.user.id;
  }

  const modo: "incremental" | "full" | "virada" =
    body.modo === "full" || body.modo === "virada" ? body.modo : "incremental";
  const origem = String(body.origem ?? (isCron ? "cron" : "manual")).slice(0, 60);
  const tentativa = Math.max(1, Math.min(Number(body.tentativa ?? 1), 5));
  const iniciadoEm = Date.now();
  const deadline = iniciadoEm + TIME_BUDGET_MS;
  const aborta = () => Date.now() > deadline;

  // ── Estado + trava contra execuções sobrepostas ──────────────────────────
  const { data: state } = await service
    .from("fin_asaas_sync_state")
    .select("*")
    .eq("id", true)
    .maybeSingle();

  if (state?.running_run_id && state?.running_since) {
    const runningMs = Date.now() - new Date(state.running_since).getTime();
    if (runningMs < 10 * 60 * 1000 && body.forcar !== true) {
      return json({ ok: false, skipped: "already_running", running_since: state.running_since }, 200);
    }
  }

  // Janela consultada
  const hoje = new Date();
  let janelaInicio: Date;
  let janelaFim: Date;
  if (modo === "incremental") {
    const base = state?.last_successful_sync_at
      ? new Date(state.last_successful_sync_at)
      : addDays(hoje, -7);
    janelaInicio = new Date(base.getTime() - OVERLAP_HOURS * 3600_000);
    janelaFim = hoje;
  } else if (modo === "virada") {
    janelaInicio = addDays(hoje, -Number(body.dias_atras ?? 75));
    janelaFim = addDays(hoje, Number(body.dias_frente ?? 75));
  } else {
    janelaInicio = addDays(hoje, -Number(body.dias_atras ?? 150));
    janelaFim = addDays(hoje, Number(body.dias_frente ?? 120));
  }

  const { data: run } = await service
    .from("fin_asaas_sync_runs")
    .insert({
      modo,
      origem,
      tentativa,
      situacao: "executando",
      janela_inicio: janelaInicio.toISOString(),
      janela_fim: janelaFim.toISOString(),
    })
    .select("id")
    .single();
  const runId = run?.id as string | undefined;

  await service.from("fin_asaas_sync_state").upsert({
    id: true,
    running_run_id: runId ?? null,
    running_since: new Date().toISOString(),
    last_status: "sincronizando",
  });

  const contadores = {
    cobrancas_consultadas: 0,
    cobrancas_novas: 0,
    cobrancas_atualizadas: 0,
    pagamentos_conciliados: 0,
    clientes_sincronizados: 0,
    duplicidades: 0,
    inconsistencias_resolvidas: 0,
    inconsistencias_abertas: 0,
    erros: 0,
  };
  const errosDetalhe: string[] = [];
  let completo = true;

  async function finalizar(situacao: "sucesso" | "parcial" | "falha", erroDetalhe?: string) {
    const duracao = Date.now() - iniciadoEm;
    const { count: abertas } = await service
      .from("fin_inconsistencias")
      .select("id", { count: "exact", head: true })
      .eq("situacao", "aberta");
    contadores.inconsistencias_abertas = abertas ?? 0;

    if (runId) {
      await service
        .from("fin_asaas_sync_runs")
        .update({
          situacao,
          finalizado_em: new Date().toISOString(),
          duracao_ms: duracao,
          ...contadores,
          erro_detalhe: erroDetalhe ?? (errosDetalhe.length ? errosDetalhe.slice(0, 10).join(" | ") : null),
          detalhes: { origem, modo, completo, user_id: userId },
        })
        .eq("id", runId);
    }

    const sucesso = situacao !== "falha" && completo;
    await service.from("fin_asaas_sync_state").upsert({
      id: true,
      last_sync_at: new Date().toISOString(),
      ...(sucesso ? { last_successful_sync_at: new Date().toISOString() } : {}),
      last_status: situacao,
      last_run_id: runId ?? null,
      running_run_id: null,
      running_since: null,
      consecutive_failures: sucesso ? 0 : Number(state?.consecutive_failures ?? 0) + 1,
      last_error: sucesso ? null : (erroDetalhe ?? errosDetalhe[0] ?? null),
    });

    return json({
      ok: situacao !== "falha",
      run_id: runId,
      modo,
      situacao,
      duracao_ms: duracao,
      janela: { inicio: janelaInicio.toISOString(), fim: janelaFim.toISOString() },
      ...contadores,
      erros_detalhe: errosDetalhe.slice(0, 10),
    }, situacao === "falha" ? 500 : 200);
  }

  try {
    // ── 1. CLIENTES (virada / full): garante nomes e CPF reais ─────────────
    const clienteCache = new Map<string, { name: string | null; cpf: string | null }>();
    async function sincronizarCliente(customerId: string | null | undefined) {
      if (!customerId) return null;
      if (clienteCache.has(customerId)) return clienteCache.get(customerId)!;
      const { data: local } = await service
        .from("asaas_customers")
        .select("name, cpf_cnpj")
        .eq("asaas_id", customerId)
        .maybeSingle();
      if (local && nomeValido(local.name) && local.cpf_cnpj) {
        const v = { name: local.name as string, cpf: onlyDigits(local.cpf_cnpj) || null };
        clienteCache.set(customerId, v);
        return v;
      }
      const res = await asaasFetch(`/customers/${encodeURIComponent(customerId)}`);
      if (res.ok && res.data?.id) {
        const name = nomeValido(res.data.name) ? String(res.data.name).trim() : null;
        const cpf = onlyDigits(res.data.cpfCnpj) || null;
        await service.from("asaas_customers").upsert({
          asaas_id: customerId,
          name,
          cpf_cnpj: cpf,
          email: res.data.email ?? null,
          phone: res.data.phone ?? null,
          mobile_phone: res.data.mobilePhone ?? null,
          raw_payload: res.data,
          last_synced_at: new Date().toISOString(),
          last_resolution_error: name ? null : "asaas_returned_placeholder",
        }, { onConflict: "asaas_id" });
        contadores.clientes_sincronizados += 1;
        const v = { name, cpf };
        clienteCache.set(customerId, v);
        return v;
      }
      clienteCache.set(customerId, { name: local?.name ?? null, cpf: onlyDigits(local?.cpf_cnpj) || null });
      return clienteCache.get(customerId)!;
    }

    // ── 2. LISTAGEM NO ASAAS (fonte de verdade, paginação completa) ────────
    const passes: Record<string, string>[] = [];
    if (modo === "incremental") {
      const desde = isoDate(janelaInicio);
      passes.push({ "dateCreated[ge]": desde });
      passes.push({ "paymentDate[ge]": desde });
      passes.push({ status: "OVERDUE", "dueDate[ge]": isoDate(addDays(hoje, -400)) });
    } else {
      passes.push({ "dueDate[ge]": isoDate(janelaInicio), "dueDate[le]": isoDate(janelaFim) });
      passes.push({ "paymentDate[ge]": isoDate(janelaInicio) });
    }

    const porId = new Map<string, any>();
    for (const filtros of passes) {
      if (aborta()) { completo = false; break; }
      try {
        const { payments, completo: pageOk } = await listarPagamentos(filtros, aborta);
        if (!pageOk) completo = false;
        for (const p of payments) if (p?.id) porId.set(p.id, p);
      } catch (e) {
        if (e instanceof AsaasRateLimitError) {
          completo = false;
          errosDetalhe.push("rate-limit na listagem");
          contadores.erros += 1;
          break;
        }
        contadores.erros += 1;
        errosDetalhe.push(`listagem: ${String((e as Error).message ?? e)}`);
      }
    }

    const pagamentos = [...porId.values()];
    contadores.cobrancas_consultadas = pagamentos.length;
    console.log("[sync-engine] listados", { modo, total: pagamentos.length, completo });

    // Estado local atual das cobranças listadas
    const ids = pagamentos.map((p) => p.id);
    const locais = new Map<string, any>();
    const lancPorCobranca = new Map<string, any>();
    for (let i = 0; i < ids.length; i += 300) {
      const fatia = ids.slice(i, i + 300);
      const { data } = await service
        .from("asaas_charges")
        .select("asaas_id, status, customer_name, customer_cpf_cnpj, value, due_date, last_sync_at, pix_qr_code, pix_qr_image, digitable_line")
        .in("asaas_id", fatia);
      for (const r of data ?? []) locais.set(r.asaas_id, r);
      const { data: lancs } = await service
        .from("fin_lancamentos")
        .select("id, status, valor, asaas_charge_id")
        .in("asaas_charge_id", fatia)
        .is("deleted_at", null);
      for (const l of lancs ?? []) lancPorCobranca.set(l.asaas_charge_id, l);
    }

    // Registro já conferido e coerente → não gasta tempo de execução com ele.
    // (o Asaas continua sendo a fonte de verdade: qualquer divergência cai fora
    //  deste atalho e é reprocessada normalmente)
    function jaConferida(p: any, statusGateway: string) {
      const local = locais.get(p.id);
      if (!local) return false;
      if (local.status !== statusGateway) return false;
      if (Math.abs(Number(local.value ?? 0) - Number(p.value ?? 0)) > 0.01) return false;
      if (String(local.due_date ?? "") !== String(p.dueDate ?? "")) return false;
      if (!local.last_sync_at) return false;
      if (Date.now() - new Date(local.last_sync_at).getTime() > 12 * 3600_000) return false;
      const lanc = lancPorCobranca.get(p.id);
      const paga = PAID_GATEWAY.includes(statusGateway);
      const morta = DEAD_GATEWAY.includes(statusGateway);
      if (paga) {
        if (!lanc) return false;
        if (!PAID_LOCAL.includes(String(lanc.status))) return false;
      } else if (morta) {
        if (lanc && OPEN_LOCAL.includes(String(lanc.status))) return false;
      } else if (lanc) {
        if (PAID_LOCAL.includes(String(lanc.status))) return false;
        if (Math.abs(Number(lanc.valor ?? 0) - Number(p.value ?? 0)) > 0.01) return false;
      }
      return true;
    }

    // ── 3. UPSERT IDEMPOTENTE + STATUS DO ASAAS PREVALECE ─────────────────
    let ignoradas = 0;
    for (const p of pagamentos) {
      if (aborta()) { completo = false; break; }
      const statusGateway = p.deleted === true ? "DELETED" : String(p.status ?? "PENDING").toUpperCase();
      if (jaConferida(p, statusGateway)) { ignoradas += 1; continue; }
      const local = locais.get(p.id);
      const novo = !local;
      const mudou = !local || local.status !== statusGateway;

      let cliente: { name: string | null; cpf: string | null } | null = null;
      const precisaCliente =
        !local?.customer_cpf_cnpj || !nomeValido(local?.customer_name);
      if (precisaCliente && (modo !== "incremental" || novo || mudou)) {
        try {
          cliente = await sincronizarCliente(p.customer);
        } catch (e) {
          if (e instanceof AsaasRateLimitError) { completo = false; break; }
        }
      }

      const row: Record<string, unknown> = {
        asaas_id: p.id,
        asaas_customer_id: p.customer ?? null,
        billing_type: p.billingType ?? "UNDEFINED",
        value: p.value ?? 0,
        net_value: p.netValue ?? null,
        due_date: p.dueDate ?? isoDate(hoje),
        description: p.description ?? null,
        external_reference: p.externalReference ?? null,
        status: statusGateway,
        last_synced_status: statusGateway,
        last_sync_at: new Date().toISOString(),
        payment_date: p.paymentDate ?? p.confirmedDate ?? p.clientPaymentDate ?? null,
        client_payment_date: p.clientPaymentDate ?? p.paymentDate ?? null,
        paid_value: PAID_GATEWAY.includes(statusGateway) ? (p.netValue ?? p.value ?? null) : null,
        invoice_url: p.invoiceUrl ?? null,
        bank_slip_url: p.bankSlipUrl ?? null,
        transaction_receipt_url: p.transactionReceiptUrl ?? null,
        bank_slip_barcode: p.identificationField ?? p.nossoNumero ?? local?.digitable_line ?? null,
        gateway_missing: false,
        generation_state: estadoGeracao(statusGateway),
        raw_payload: p,
      };
      if (cliente?.name) row.customer_name = cliente.name;
      if (cliente?.cpf) row.customer_cpf_cnpj = cliente.cpf;

      const { error: upErr } = await service
        .from("asaas_charges")
        .upsert(row, { onConflict: "asaas_id" });
      if (upErr) {
        contadores.erros += 1;
        errosDetalhe.push(`upsert ${mask(p.id)}: ${upErr.message}`);
        continue;
      }
      if (novo) contadores.cobrancas_novas += 1;
      else if (mudou) contadores.cobrancas_atualizadas += 1;

      if (local && mudou) {
        await registrarHistorico(service, {
          asaas_id: p.id,
          status_anterior: local.status,
          status_novo: statusGateway,
          origem: `sync-engine:${modo}`,
          payment_date: p.paymentDate ?? p.confirmedDate ?? null,
          paid_value: p.netValue ?? p.value ?? null,
          payment_method: p.billingType ?? null,
          transaction_id: p.id ?? null,
          created_by: userId,
        });
      }

      // ── 4. CONCILIAÇÃO DA PARCELA (nunca só por nome) ────────────────────
      const paga = PAID_GATEWAY.includes(statusGateway);
      const morta = DEAD_GATEWAY.includes(statusGateway);

      let { data: lanc } = await service
        .from("fin_lancamentos")
        .select("id, status, valor, data_vencimento, cliente_nome, data_pagamento")
        .eq("asaas_charge_id", p.id)
        .is("deleted_at", null)
        .maybeSingle();

      // 4a. externalReference guardando o id do lançamento
      if (!lanc && isUuid(p.externalReference)) {
        const { data: porRef } = await service
          .from("fin_lancamentos")
          .select("id, status, valor, data_vencimento, cliente_nome, data_pagamento, asaas_charge_id")
          .eq("id", p.externalReference)
          .is("deleted_at", null)
          .maybeSingle();
        if (porRef && !porRef.asaas_charge_id) {
          const { error } = await service
            .from("fin_lancamentos")
            .update({ asaas_charge_id: p.id, updated_at: new Date().toISOString() })
            .eq("id", porRef.id);
          if (!error) {
            lanc = porRef;
            contadores.pagamentos_conciliados += 1;
          }
        }
      }

      // 4b. correspondência segura por CPF + valor + vencimento (único)
      if (!lanc && paga) {
        const cpf = (cliente?.cpf ?? local?.customer_cpf_cnpj ?? "") as string;
        if (cpf && p.dueDate) {
          const { data: candidatos } = await service
            .from("fin_lancamentos")
            .select("id, status, valor, data_vencimento, cliente_nome, cliente_cpf_cnpj")
            .is("asaas_charge_id", null)
            .is("deleted_at", null)
            .eq("data_vencimento", p.dueDate)
            .gte("valor", Number(p.value) - 0.01)
            .lte("valor", Number(p.value) + 0.01)
            .limit(5);
          const iguais = (candidatos ?? []).filter(
            (c: any) => onlyDigits(c.cliente_cpf_cnpj) === onlyDigits(cpf),
          );
          if (iguais.length === 1) {
            const { error } = await service
              .from("fin_lancamentos")
              .update({ asaas_charge_id: p.id, updated_at: new Date().toISOString() })
              .eq("id", iguais[0].id)
              .is("asaas_charge_id", null);
            if (!error) {
              lanc = iguais[0];
              contadores.pagamentos_conciliados += 1;
            }
          } else if (iguais.length > 1) {
            await registrarInconsistencia(service, {
              tipo: "pagamento_ambiguo",
              asaas_id: p.id,
              cliente_nome: cliente?.name ?? local?.customer_name ?? null,
              cliente_cpf_cnpj: cpf,
              descricao: p.description ?? null,
              vencimento: p.dueDate ?? null,
              valor_gateway: p.value ?? null,
              status_gateway: statusGateway,
              divergencia: `Pagamento confirmado com ${iguais.length} parcelas possíveis — vínculo manual necessário`,
            });
          }
        }
      }

      if (paga) {
        if (lanc && OPEN_LOCAL.includes(String(lanc.status))) {
          const dataPagamento =
            p.paymentDate ?? p.confirmedDate ?? p.clientPaymentDate ?? isoDate(hoje);
          const { error } = await service
            .from("fin_lancamentos")
            .update({
              status: "recebido",
              data_pagamento: lanc.data_pagamento || dataPagamento,
              updated_at: new Date().toISOString(),
            })
            .eq("id", lanc.id);
          if (!error) {
            await registrarHistorico(service, {
              asaas_id: p.id,
              lancamento_id: lanc.id,
              status_anterior: String(lanc.status),
              status_novo: "recebido",
              origem: `sync-engine:${modo}:baixa`,
              payment_date: dataPagamento,
              paid_value: p.netValue ?? p.value ?? null,
              payment_method: p.billingType ?? null,
              transaction_id: p.id,
              created_by: userId,
            });
            contadores.pagamentos_conciliados += 1;
          }
        }
        if (lanc) {
          await resolverInconsistencias(service, p.id, [
            "parcela_paga_pendente",
            "pagamento_sem_baixa",
            "pagamento_ambiguo",
            "boleto_invalido",
            "pix_invalido",
            "cobranca_inexistente",
          ]);
          contadores.inconsistencias_resolvidas += 1;
        } else {
          await registrarInconsistencia(service, {
            tipo: "pagamento_sem_baixa",
            asaas_id: p.id,
            cliente_nome: cliente?.name ?? local?.customer_name ?? null,
            cliente_cpf_cnpj: cliente?.cpf ?? local?.customer_cpf_cnpj ?? null,
            descricao: p.description ?? null,
            vencimento: p.dueDate ?? null,
            valor_gateway: p.value ?? null,
            status_gateway: statusGateway,
            data_pagamento: p.paymentDate ?? p.confirmedDate ?? null,
            divergencia: "Pagamento confirmado no Asaas sem parcela vinculada",
          });
        }
      } else if (morta && lanc && OPEN_LOCAL.includes(String(lanc.status))) {
        const { error } = await service
          .from("fin_lancamentos")
          .update({ status: "cancelado", updated_at: new Date().toISOString() })
          .eq("id", lanc.id);
        if (!error) {
          await registrarHistorico(service, {
            asaas_id: p.id,
            lancamento_id: lanc.id,
            status_anterior: String(lanc.status),
            status_novo: "cancelado",
            origem: `sync-engine:${modo}:cancelamento`,
            transaction_id: p.id,
            created_by: userId,
          });
        }
      } else if (!paga && !morta && lanc && PAID_LOCAL.includes(String(lanc.status))) {
        // Parcela paga localmente mas ainda aberta no Asaas → intervenção humana.
        await registrarInconsistencia(service, {
          tipo: "paga_local_pendente_gateway",
          asaas_id: p.id,
          lancamento_id: lanc.id,
          cliente_nome: lanc.cliente_nome ?? local?.customer_name ?? null,
          descricao: p.description ?? null,
          vencimento: p.dueDate ?? null,
          valor_sistema: lanc.valor ?? null,
          valor_gateway: p.value ?? null,
          status_sistema: String(lanc.status),
          status_gateway: statusGateway,
          divergencia: "Parcela paga no sistema, mas em aberto no Asaas",
        });
      }

      if (!paga && !morta && lanc && Math.abs(Number(lanc.valor ?? 0) - Number(p.value ?? 0)) > 0.01) {
        await registrarInconsistencia(service, {
          tipo: "valor_divergente",
          asaas_id: p.id,
          lancamento_id: lanc.id,
          cliente_nome: lanc.cliente_nome ?? null,
          vencimento: p.dueDate ?? null,
          valor_sistema: lanc.valor ?? null,
          valor_gateway: p.value ?? null,
          status_sistema: String(lanc.status),
          status_gateway: statusGateway,
          divergencia: "Valor da parcela diferente do valor da cobrança",
        });
      }
    }

    console.log("[sync-engine] processadas", {
      total: pagamentos.length,
      ignoradas,
      novas: contadores.cobrancas_novas,
      atualizadas: contadores.cobrancas_atualizadas,
    });

    // ── 5. DUPLICIDADES (mesma parcela com duas cobranças ativas) ──────────
    if (modo !== "incremental" || body.checar_duplicidades === true) {
      const { data: dups } = await service
        .from("v_fin_cobrancas_problematicas")
        .select("asaas_id, customer_cpf_cnpj, value, due_date, status_gateway, tipo, customer_name, description")
        .eq("tipo", "cobranca_duplicada")
        .limit(200);
      // A visão agrupa só por CPF + valor + vencimento. Duas cobranças legítimas
      // (ex.: processos/honorários diferentes, mesmo valor e mesmo dia) NÃO são
      // duplicadas: só tratamos como duplicata quando a descrição também for a
      // mesma, senão uma cobrança válida seria marcada como "substituída" e
      // sumiria da lista e da cobrança.
      const normDesc = (v: unknown) =>
        String(v ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
          .replace(/\s+/g, " ").trim().toUpperCase();
      const grupos = new Map<string, any[]>();
      for (const d of dups ?? []) {
        // Sem descrição não dá para afirmar que são a mesma cobrança: cada uma fica no seu grupo.
        const desc = normDesc(d.description);
        const k = `${d.customer_cpf_cnpj}|${d.value}|${d.due_date}|${desc || `sem-desc:${d.asaas_id}`}`;
        grupos.set(k, [...(grupos.get(k) ?? []), d]);
      }
      for (const [, itens] of grupos) {
        if (itens.length < 2) continue;
        // Cobrança canônica: a paga; senão a MAIS RECENTE em aberto (mesmo
        // critério do guardião de envio, que bloqueia as demais).
        const { data: datas } = await service
          .from("asaas_charges")
          .select("asaas_id, created_at, replaced_by_charge_id")
          .in("asaas_id", itens.map((i) => i.asaas_id));
        const criada = new Map<string, string>((datas ?? []).map((r: any) => [r.asaas_id, String(r.created_at ?? "")]));
        const jaSubstituida = new Set<string>((datas ?? []).filter((r: any) => r.replaced_by_charge_id).map((r: any) => r.asaas_id));
        const ativos = itens.filter((i) => !jaSubstituida.has(i.asaas_id));
        if (ativos.length < 2) continue;
        contadores.duplicidades += 1;
        const paga = ativos.find((i) => PAID_GATEWAY.includes(String(i.status_gateway)));
        const manter = paga ?? ativos.slice().sort((x, y) => (criada.get(y.asaas_id) ?? "").localeCompare(criada.get(x.asaas_id) ?? ""))[0];
        for (const i of ativos) {
          if (i.asaas_id === manter.asaas_id) continue;
          if (PAID_GATEWAY.includes(String(i.status_gateway))) continue; // nunca mexe em cobrança paga
          await service
            .from("asaas_charges")
            .update({ replaced_by_charge_id: manter.asaas_id })
            .eq("asaas_id", i.asaas_id)
            .is("replaced_by_charge_id", null);
          await registrarHistorico(service, {
            asaas_id: i.asaas_id,
            status_novo: String(i.status_gateway ?? "PENDING"),
            origem: `sync-engine:${modo}:duplicidade`,
            detalhes: { duplicada_de: manter.asaas_id },
            created_by: userId,
          });
        }
        await registrarInconsistencia(service, {
          tipo: "cobranca_duplicada",
          asaas_id: manter.asaas_id,
          cliente_nome: manter.customer_name ?? null,
          cliente_cpf_cnpj: manter.customer_cpf_cnpj ?? null,
          vencimento: manter.due_date ?? null,
          valor_gateway: manter.value ?? null,
          status_gateway: String(manter.status_gateway ?? ""),
          divergencia: `${ativos.length} cobranças para a mesma parcela — cobrança válida: ${manter.asaas_id}`,
        });
      }
    }

    // ── 6. Fecha inconsistências que já não existem mais na view ───────────
    try {
      const { data: abertas } = await service
        .from("fin_inconsistencias")
        .select("id, asaas_id, tipo")
        .eq("situacao", "aberta")
        .limit(1000);
      const idsAbertos = [...new Set((abertas ?? []).map((a: any) => a.asaas_id).filter(Boolean))];
      const vivos = new Set<string>();
      for (let i = 0; i < idsAbertos.length; i += 200) {
        const { data } = await service
          .from("v_fin_cobrancas_problematicas")
          .select("asaas_id, tipo")
          .in("asaas_id", idsAbertos.slice(i, i + 200));
        for (const v of data ?? []) if (v.tipo) vivos.add(`${v.asaas_id}|${v.tipo}`);
      }
      const resolver = (abertas ?? [])
        .filter((a: any) => a.asaas_id && !vivos.has(`${a.asaas_id}|${a.tipo}`))
        .map((a: any) => a.id);
      for (let i = 0; i < resolver.length; i += 200) {
        const { error } = await service
          .from("fin_inconsistencias")
          .update({ situacao: "resolvida", resolvido_em: new Date().toISOString() })
          .in("id", resolver.slice(i, i + 200));
        if (!error) contadores.inconsistencias_resolvidas += resolver.slice(i, i + 200).length;
      }
    } catch (e) {
      console.warn("[sync-engine] limpeza de inconsistências falhou", String(e));
    }

    const situacao = !completo || contadores.erros > 0 ? "parcial" : "sucesso";
    return await finalizar(situacao as "sucesso" | "parcial");
  } catch (e: any) {
    console.error("[sync-engine] falha", String(e?.message ?? e));
    contadores.erros += 1;
    return await finalizar("falha", String(e?.message ?? e).slice(0, 500));
  }
});
