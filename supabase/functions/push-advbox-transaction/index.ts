import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders, requireApprovedUser } from "../_shared/auth.ts";

const ADVBOX_URL = "https://app.advbox.com.br/api/v1/transactions";

function norm(value: string | null | undefined): string {
  return (value ?? "")
    .toString()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

interface PushBody {
  lancamento_ids: string[];
}

async function lookupId(
  supabase: any,
  table: string,
  nome: string | null | undefined,
): Promise<{ id: number | null; missing: string | null; row?: any }> {
  const trimmed = (nome ?? "").trim();
  if (!trimmed) {
    return {
      id: null,
      missing: `${table}: nome vazio (preencha categoria/centro/conta/responsável no lançamento)`,
    };
  }
  const { data: rows } = await supabase
    .from(table)
    .select("*");
  const data = (rows ?? []).find((row: any) => norm(row.nome) === norm(trimmed));
  if (!data) {
    await supabase.from(table).insert({ nome: trimmed }).select().maybeSingle();
    return { id: null, missing: `${table}:${trimmed} (rode "Atualizar IDs do ADVBox" em Sync ADVBox › Mapeamento)` };
  }
  if (!data.advbox_id) {
    return { id: null, missing: `${table}:${trimmed} (sem ID — rode "Atualizar IDs do ADVBox")`, row: data };
  }
  return { id: Number(data.advbox_id), missing: null, row: data };
}

async function resolveMappedId(
  supabase: any,
  table: string,
  explicitId: number | string | null | undefined,
  nome: string | null | undefined,
): Promise<{ id: number | null; missing: string | null; row?: any }> {
  const parsed = Number(explicitId);
  if (Number.isFinite(parsed) && parsed > 0) {
    const { data } = await supabase
      .from(table)
      .select("*")
      .eq("advbox_id", parsed)
      .maybeSingle();
    return { id: parsed, missing: null, row: data ?? undefined };
  }
  return lookupId(supabase, table, nome);
}

/**
 * Resolve a conta bancária do lançamento:
 * 1) Se conta_origem_id existir, busca a conta local.
 *    a) Se a conta tem advbox_account_id, usa direto.
 *    b) Senão, usa o nome da conta para lookup no advbox_bank_accounts_map.
 * 2) Se não houver conta no lançamento, usa a conta padrão (is_default=true).
 * 3) Se nada disso, retorna missing claro.
 */
async function resolveBankId(
  supabase: any,
  contaOrigemId: string | null,
): Promise<{ id: number | null; missing: string | null; usedDefault: boolean; contaId: string | null }> {
  // 1) conta direta no lançamento
  if (contaOrigemId) {
    const { data: conta } = await supabase
      .from("fin_contas")
      .select("id, nome, advbox_account_id")
      .eq("id", contaOrigemId)
      .maybeSingle();
    if (conta) {
      if (conta.advbox_account_id) {
        return { id: Number(conta.advbox_account_id), missing: null, usedDefault: false, contaId: conta.id };
      }
      const map = await lookupId(supabase, "advbox_bank_accounts_map", conta.nome);
      if (map.id) {
        // grava no fin_contas para acelerar próximas chamadas
        await supabase.from("fin_contas").update({ advbox_account_id: map.id }).eq("id", conta.id);
        return { id: map.id, missing: null, usedDefault: false, contaId: conta.id };
      }
      return { id: null, missing: map.missing, usedDefault: false, contaId: conta.id };
    }
  }

  // 2) conta padrão
  const { data: def } = await supabase
    .from("fin_contas")
    .select("id, nome, advbox_account_id")
    .eq("is_default", true)
    .maybeSingle();
  if (def) {
    if (def.advbox_account_id) {
      return { id: Number(def.advbox_account_id), missing: null, usedDefault: true, contaId: def.id };
    }
    const map = await lookupId(supabase, "advbox_bank_accounts_map", def.nome);
    if (map.id) {
      await supabase.from("fin_contas").update({ advbox_account_id: map.id }).eq("id", def.id);
      return { id: map.id, missing: null, usedDefault: true, contaId: def.id };
    }
    return {
      id: null,
      missing: `conta padrão "${def.nome}" sem ADVBox ID — preencha em Sync ADVBox › Mapeamento › Contas Bancárias`,
      usedDefault: true,
      contaId: def.id,
    };
  }

  return {
    id: null,
    missing: "nenhuma conta bancária definida no lançamento e nenhuma conta padrão configurada",
    usedDefault: false,
    contaId: null,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    await requireApprovedUser(req);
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

    const body = (await req.json().catch(() => ({}))) as Partial<PushBody>;
    const ids = Array.isArray(body.lancamento_ids) ? body.lancamento_ids : [];
    console.log("[push-advbox] received ids:", ids);
    if (ids.length === 0) {
      return new Response(
        JSON.stringify({ success: true, processed: 0, pushed: 0, pending: 0, missing_summary: [] }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const { data: lancs, error: lErr } = await supabase
      .from("fin_lancamentos")
      .select("*")
      .in("id", ids);
    if (lErr) throw lErr;

    let pushed = 0;
    let updated = 0;
    let pending = 0;
    const errors: any[] = [];
    const missingAll = new Set<string>();

    for (const l of lancs || []) {
      const isUpdate = !!l.advbox_transaction_id;

      // Centro de custo (prioriza ID técnico já salvo; fallback para nome local)
      let centroNome: string | null = null;
      if (l.centro_custo_id) {
        const { data: cc } = await supabase
          .from("centros_custo").select("nome").eq("id", l.centro_custo_id).maybeSingle();
        centroNome = cc?.nome ?? null;
      }

      // Responsável: profile.full_name pelo created_by, fallback cliente_nome
      let responsavelNome: string | null = null;
      if (l.created_by) {
        const { data: prof } = await supabase
          .from("profiles").select("full_name").eq("user_id", l.created_by).maybeSingle();
        responsavelNome = prof?.full_name ?? null;
      }
      if (!responsavelNome) responsavelNome = l.cliente_nome ?? null;

      // Conta: resolução automática (lançamento -> default)
      const bankRes = await resolveBankId(supabase, l.conta_origem_id);

      // Se usou conta padrão, atualiza o lançamento para refletir
      if (bankRes.usedDefault && bankRes.contaId && !l.conta_origem_id) {
        await supabase.from("fin_lancamentos")
          .update({ conta_origem_id: bankRes.contaId })
          .eq("id", l.id);
      }

      console.log(
        `[push-advbox] lanc=${l.id} cat=${l.categoria} cc=${centroNome} bank.id=${bankRes.id} (default=${bankRes.usedDefault}) resp=${responsavelNome}`,
      );

      const cat = await resolveMappedId(
        supabase,
        "advbox_categories_map",
        l.advbox_category_id,
        l.categoria,
      );
      const user = await lookupId(supabase, "advbox_users_map", responsavelNome);
      const cc: { id: number | null; missing: string | null; row?: any } = await resolveMappedId(
        supabase,
        "advbox_cost_centers_map",
        l.advbox_cost_center_id,
        centroNome,
      );

      // Fallback automático: ADVBox exige cost_centers_id. Se nenhum CC foi mapeado,
      // usa o centro de custo "GERAL" (advbox_id 36161) pra não bloquear o sync.
      const DEFAULT_CC_ID = 36161;
      let usedDefaultCC = false;
      if (!cc.id) {
        cc.id = DEFAULT_CC_ID;
        cc.missing = null;
        usedDefaultCC = true;
        console.log(`[push-advbox] lanc=${l.id} fallback CC=GERAL (${DEFAULT_CC_ID})`);
      }

      // Validação tipo categoria ↔ entry_type (regra do ADVBox que retorna 422)
      const entryType = l.tipo === "receita" ? "income" : "expense";
      const expectedType = entryType === "income" ? "CRÉDITO" : "DÉBITO";
      let categoryTypeMismatch: string | null = null;
      if (cat.id && cat.row?.advbox_type) {
        const got = String(cat.row.advbox_type).toUpperCase();
        const exp = expectedType.toUpperCase();
        if (got !== exp) {
          categoryTypeMismatch = `categoria "${l.categoria}" é ${got} mas o lançamento é ${exp} (${l.tipo}). Escolha categoria compatível.`;
        }
      }

      // TOLERANTE: só bloqueia se faltar a conta bancária OU se o tipo da categoria não bater.
      const warnings = [cat.missing, user.missing, cc.missing].filter(Boolean) as string[];
      const blockers = [bankRes.missing, categoryTypeMismatch].filter(Boolean) as string[];

      warnings.forEach((w) => missingAll.add(w));

      if (blockers.length > 0) {
        blockers.forEach((m) => missingAll.add(m));
        await supabase.from("fin_lancamentos").update({
          pendente_sync_advbox: true,
          sync_error: `Bloqueado: ${blockers.join(" | ")}`,
          sync_attempted_at: new Date().toISOString(),
        }).eq("id", l.id);
        pending++;
        continue;
      }

      // ADVBox rejeita date_payment no futuro — só envia se for hoje ou anterior
      const today = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Fortaleza" }); // dia de Fortaleza (UTC virava "amanhã" após 21h)
      const datePayment = l.data_pagamento && l.data_pagamento <= today ? l.data_pagamento : null;

      const payload: Record<string, any> = {
        name: l.cliente_nome || l.descricao || "Lançamento Intranet",
        amount: Number(l.valor),
        date_due: l.data_vencimento,
        entry_type: entryType,
        description: l.descricao || "",
        debit_account: bankRes.id,
      };
      // só inclui date_payment se houver data válida (não no futuro)
      if (datePayment) payload.date_payment = datePayment;
      if (user.id) payload.users_id = user.id;
      if (cat.id) payload.categories_id = cat.id;
      if (cc.id) payload.cost_centers_id = cc.id;
      // Cliente ADVBox (preferência: ID salvo no lançamento; fallback: lookup pelo nome)
        let customerIdToSend: number | null = l.advbox_customer_id ? Number(l.advbox_customer_id) : null;
      if (!customerIdToSend && l.cliente_nome) {
          // Paginado: advbox_clients pode ter >1000 linhas (cap silencioso PostgREST)
          const PAGE = 1000;
          const clients: any[] = [];
          for (let off = 0; off < 200000; off += PAGE) {
            const { data: batch, error: bErr } = await supabase
              .from("advbox_clients")
              .select("advbox_id, name")
              .range(off, off + PAGE - 1);
            if (bErr) { console.error("[push-advbox] advbox_clients paginate", bErr); break; }
            if (!batch || batch.length === 0) break;
            clients.push(...batch);
            if (batch.length < PAGE) break;
          }
          const cli = clients.find((item: any) => norm(item.name) === norm(l.cliente_nome));
          if (cli?.advbox_id) {
            customerIdToSend = Number(cli.advbox_id);
          // cache no próprio lançamento p/ próximas chamadas
          await supabase.from("fin_lancamentos")
            .update({ advbox_customer_id: customerIdToSend })
            .eq("id", l.id);
        }
      }
      if (customerIdToSend) payload.customers_id = customerIdToSend;
      if (l.processo_id && /^\d+$/.test(String(l.processo_id))) {
        payload.lawsuit_id = Number(l.processo_id);
      }

      // Idempotência anti-duplicação: antes de POST, procura outro lançamento
      // equivalente já vinculado ao ADVBox. Primeiro tenta o fingerprint estrito;
      // se não achar, usa cliente + valor + vencimento para impedir reenvios como Valda.
      let effectiveAdvboxId: string | null = l.advbox_transaction_id ?? null;
      let effectiveIsUpdate = isUpdate;
      if (!effectiveAdvboxId) {
        const fpQuery = supabase
          .from("fin_lancamentos")
          .select("id, advbox_transaction_id")
          .not("advbox_transaction_id", "is", null)
          .eq("valor", Number(l.valor))
          .neq("id", l.id)
          .limit(5);
        if (l.data_vencimento) fpQuery.eq("data_vencimento", l.data_vencimento);
        if (l.cliente_nome) fpQuery.eq("cliente_nome", l.cliente_nome);
        if (l.descricao) fpQuery.eq("descricao", l.descricao);
        let { data: fpMatches } = await fpQuery;
        if ((!fpMatches || fpMatches.length === 0) && l.cliente_nome && l.data_vencimento) {
          const { data: looseMatches } = await supabase
            .from("fin_lancamentos")
            .select("id, advbox_transaction_id")
            .not("advbox_transaction_id", "is", null)
            .eq("valor", Number(l.valor))
            .eq("data_vencimento", l.data_vencimento)
            .eq("cliente_nome", l.cliente_nome)
            .neq("id", l.id)
            .limit(5);
          fpMatches = looseMatches;
        }
        if (fpMatches && fpMatches.length > 0) {
          // NÃO reaproveita o ID de outro lançamento: isso fazia um PUT por cima da transação de OUTRA
          // cobrança (duas cobranças reais do mesmo cliente/valor/vencimento viravam uma no ADVBox).
          // Também não cria uma nova (poderia duplicar). Fica pendente para conferência humana.
          const outro = fpMatches[0];
          const motivo = `Possível duplicado: já existe lançamento igual (cliente, valor e vencimento) enviado ao ADVBox ` +
            `(#${outro.advbox_transaction_id}, lançamento ${outro.id}). Confira antes de reenviar.`;
          console.log(`[push-advbox] possível duplicado: lanc=${l.id} parecido com lanc=${outro.id} (ADVBox ${outro.advbox_transaction_id}) — não enviado`);
          await supabase.from("advbox_push_log").insert({
            lancamento_id: l.id,
            action: "blocked_possible_duplicate",
            advbox_transaction_id: String(outro.advbox_transaction_id),
            message: motivo,
          });
          await supabase.from("fin_lancamentos").update({
            pendente_sync_advbox: true,
            sync_error: motivo,
            sync_attempted_at: new Date().toISOString(),
          }).eq("id", l.id);
          pending++;
          errors.push({ id: l.id, status: 409, body: motivo });
          continue;
        }
      }

      // Trava contra criação dupla (dois cliques, reenvio automático + manual, nova tentativa após
      // tempo esgotado): só uma chamada por vez pode fazer o POST de um lançamento ainda sem ID.
      if (!effectiveIsUpdate) {
        const doisMinAtras = new Date(Date.now() - 2 * 60_000).toISOString();
        const { data: travado } = await supabase.from("fin_lancamentos")
          .update({ sync_attempted_at: new Date().toISOString() })
          .eq("id", l.id)
          .is("advbox_transaction_id", null)
          .or(`sync_attempted_at.is.null,sync_attempted_at.lt.${doisMinAtras}`)
          .select("id");
        if (!travado || travado.length === 0) {
          console.log(`[push-advbox] lanc=${l.id} já está sendo enviado (ou já tem ID) — pulado`);
          continue;
        }
      }

      const url = effectiveIsUpdate ? `${ADVBOX_URL}/${effectiveAdvboxId}` : ADVBOX_URL;
      const method = effectiveIsUpdate ? "PUT" : "POST";

      console.log(`[push-advbox] ${method} ${url} payload=`, JSON.stringify(payload));

      const resp = await fetch(url, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          "User-Agent": "Mozilla/5.0 LovableIntranet",
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });
      const respText = await resp.text();
      let respJson: any = null;
      try { respJson = JSON.parse(respText); } catch {}

      console.log(`[push-advbox] response ${resp.status}:`, respText.substring(0, 500));

      // Log ADVBox push (auditoria RODADA 36)
      await supabase.from("advbox_push_log").insert({
        lancamento_id: l.id,
        action: method,
        http_status: resp.status,
        advbox_transaction_id: effectiveAdvboxId,
        request_payload: payload,
        advbox_response: respJson ?? { raw: respText.substring(0, 800) },
        message: resp.ok ? "ok" : respText.substring(0, 400),
      });

      if (!resp.ok) {
        await supabase.from("fin_lancamentos").update({
          pendente_sync_advbox: true,
          sync_error: `ADVBox ${resp.status}: ${respText.substring(0, 500)}`,
          sync_attempted_at: new Date().toISOString(),
        }).eq("id", l.id);
        pending++;
        errors.push({ id: l.id, status: resp.status, body: respText.substring(0, 300) });
        continue;
      }


      // ADVBox responde {"success":true,"transactions_id":12345} no POST.
      // No PUT pode vir {"id":12345} ou {"data":{"id":12345}} dependendo do recurso.
      const advboxId =
        respJson?.transactions_id ||
        respJson?.transaction_id ||
        respJson?.id ||
        respJson?.data?.id ||
        l.advbox_transaction_id ||
        null;
      // mantém origem dentro do CHECK constraint ('manual','advbox','asaas')
      const newOrigem = l.origem === "asaas" ? "asaas" : "manual";
      const semIdNoPost = !effectiveIsUpdate && !advboxId;
      const { error: errFinal } = await supabase.from("fin_lancamentos").update({
        pendente_sync_advbox: false,
        // POST aceito sem ID devolvido: não reenvia sozinho (criaria outra), mas avisa para conferir.
        sync_error: semIdNoPost ? "ADVBox aceitou o envio mas não devolveu o ID. Confira no ADVBox antes de editar este lançamento." : null,
        sync_attempted_at: new Date().toISOString(),
        advbox_transaction_id: advboxId ? String(advboxId) : l.advbox_transaction_id,
        origem: newOrigem,
        // cache técnico p/ próximas atualizações e p/ desambiguação na importação
        advbox_category_id: cat.id ?? l.advbox_category_id ?? null,
        advbox_cost_center_id: cc.id ?? l.advbox_cost_center_id ?? null,
        advbox_customer_id: customerIdToSend ?? l.advbox_customer_id ?? null,
      }).eq("id", l.id);
      if (errFinal) {
        // Ex.: o ID devolvido já pertence a outro lançamento (índice único) — não esconde o problema.
        console.error(`[push-advbox] não consegui gravar o retorno no lanc=${l.id}:`, errFinal.message);
        await supabase.from("fin_lancamentos").update({
          pendente_sync_advbox: true,
          sync_error: `Enviado ao ADVBox (#${advboxId ?? "?"}), mas não foi possível gravar o vínculo: ${errFinal.message}`,
        }).eq("id", l.id);
        errors.push({ id: l.id, status: 500, body: errFinal.message });
        continue;
      }

      // Vincula no advbox_financial_sync para a importação reconhecer o registro
      // e atualizar o mesmo lançamento em vez de duplicar.
      if (advboxId) {
        await supabase.from("advbox_financial_sync").upsert({
          advbox_transaction_id: String(advboxId),
          advbox_data: { ...payload, _origin: "intranet_push" },
          lancamento_id: l.id,
          last_updated: new Date().toISOString(),
        }, { onConflict: "advbox_transaction_id" });
      }

      if (effectiveIsUpdate) updated++; else pushed++;
    }

    return new Response(
      JSON.stringify({
        success: true,
        pushed,
        updated,
        pending,
        errors,
        missing_summary: Array.from(missingAll),
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (e: any) {
    console.error("push-advbox-transaction error:", e);
    return new Response(JSON.stringify({ success: false, error: e.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
