// Ações compartilhadas para Editar/Excluir transações financeiras.
//
// EXCLUSÃO PERSISTENTE (RODADA 38)
// --------------------------------
// Antes: DELETE físico em fin_lancamentos (e DELETE da cobrança no Asaas).
// Problema: a sincronização reencontrava o pagamento/transação no ASAAS/ADVBOX
// e recriava o registro — a transação "voltava" ao trocar de mês ou sincronizar.
//
// Agora:
//  1) registra a exclusão em `fin_sync_exclusions` (source + external_id);
//  2) faz SOFT DELETE em fin_lancamentos (deleted_at/deleted_by/deleted_reason);
//  3) para linhas que só existem em asaas_charges, remove a linha local — os
//     triggers do banco impedem que a sincronização recrie qualquer um dos dois.
//
// A cobrança REAL no Asaas nunca é excluída aqui (operações distintas).
//
// REGRA ÚNICA: toda tela do financeiro exclui por aqui. O hook confere no banco os números
// externos do lançamento (a tela não precisa informá-los), bloqueia também as transações ADVBox
// que estavam escondidas atrás dele e leva junto as cópias que a deduplicação ocultava.
import { useState, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

export interface LancamentoLike {
  id: string;
  asaas_charge_id?: string | null;
  advbox_transaction_id?: string | number | null;
  cliente_nome?: string | null;
  descricao?: string | null;
  valor?: number | null;
  data_vencimento?: string | null;
  data_pagamento?: string | null;
  /** true quando a linha só existe em asaas_charges (sem espelho em fin_lancamentos) */
  asaas_only?: boolean;
  motivo?: string | null;
  /** Cópias do mesmo lançamento que a tela escondia (deduplicação): são excluídas junto. */
  copias?: LancamentoLike[];
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Exclui UM lançamento (sem cópias). Devolve quantas linhas saíram de fato. */
async function excluirUm(row: LancamentoLike, userId: string | null, now: string): Promise<number> {
  const motivo = row.motivo ?? "excluido_na_intranet";
  let asaasChargeId = row.asaas_charge_id ? String(row.asaas_charge_id) : null;
  let cliente = row.cliente_nome ?? null;
  let valor = row.valor ?? null;
  let dataRef = row.data_pagamento || row.data_vencimento || null;
  const advboxIds = new Set<string>();
  if (row.advbox_transaction_id) advboxIds.add(String(row.advbox_transaction_id));

  // Confere no banco os números externos: nem toda tela carrega advbox_transaction_id.
  const temLinhaLocal = !row.asaas_only && UUID_RE.test(String(row.id));
  if (temLinhaLocal) {
    const { data: atual } = await supabase
      .from("fin_lancamentos")
      .select("advbox_transaction_id, asaas_charge_id, cliente_nome, valor, data_vencimento, data_pagamento")
      .eq("id", row.id)
      .maybeSingle();
    const a: any = atual;
    if (a) {
      if (a.advbox_transaction_id) advboxIds.add(String(a.advbox_transaction_id));
      asaasChargeId = asaasChargeId ?? (a.asaas_charge_id ? String(a.asaas_charge_id) : null);
      cliente = cliente ?? a.cliente_nome ?? null;
      valor = valor ?? a.valor ?? null;
      dataRef = dataRef ?? a.data_pagamento ?? a.data_vencimento ?? null;
    }
    // Transações do ADVBox que a sincronização escondia atrás deste lançamento (mesmo recebível):
    // sem bloqueá-las, elas entrariam como lançamento novo assim que este saísse.
    const { data: vinculos } = await supabase
      .from("advbox_financial_sync" as any)
      .select("advbox_transaction_id")
      .eq("lancamento_id", row.id);
    for (const v of (vinculos ?? []) as any[]) {
      if (v?.advbox_transaction_id) advboxIds.add(String(v.advbox_transaction_id));
    }
  }

  // 1) Registra supressões (idempotente por source+external_id)
  const base = {
    reason: motivo,
    cliente_nome: cliente,
    valor,
    data_referencia: dataRef,
    lancamento_id: temLinhaLocal ? row.id : null,
    deleted_by: userId,
    deleted_at: now,
  };
  const exclusions: any[] = [];
  if (asaasChargeId) exclusions.push({ source: "asaas", external_id: asaasChargeId, ...base });
  for (const id of advboxIds) exclusions.push({ source: "advbox", external_id: id, ...base });
  if (exclusions.length > 0) {
    const { error: exErr } = await supabase
      .from("fin_sync_exclusions" as any)
      .upsert(exclusions, { onConflict: "source,external_id" });
    // A supressão é uma trava anti-ressurreição: se falhar não abortamos a
    // exclusão (o registro precisa sair da lista), apenas avisamos.
    if (exErr) console.warn("[excluir] falha ao registrar supressão", exErr);
  }

  // 2) Soft delete do lançamento local (se existir).
  //    Confirmamos por `.select()` — sem isso, um bloqueio de permissão
  //    (0 linhas afetadas) passava como sucesso e a transação "voltava".
  const marca = { deleted_at: now, deleted_by: userId, deleted_reason: motivo } as any;
  let afetados = 0;
  if (temLinhaLocal) {
    const { data: upd, error } = await supabase
      .from("fin_lancamentos")
      .update(marca)
      .eq("id", row.id)
      .is("deleted_at", null)
      .select("id");
    if (error) throw error;
    afetados += upd?.length ?? 0;
  }
  if (asaasChargeId) {
    // espelho(s) local(is) do boleto — inclusive criados depois pelo trigger
    const { data: updM, error: errM } = await supabase
      .from("fin_lancamentos")
      .update(marca)
      .eq("asaas_charge_id", asaasChargeId)
      .is("deleted_at", null)
      .select("id");
    if (errM) throw errM;
    afetados += updM?.length ?? 0;

    // 3) Linha vinda do Asaas: remove o cache local da cobrança.
    //    A cobrança no Asaas continua existindo; a supressão impede que a
    //    próxima sincronização traga a linha de volta.
    const { data: delC, error: errC } = await supabase
      .from("asaas_charges")
      .delete()
      .eq("asaas_id", asaasChargeId)
      .select("id");
    if (errC) throw errC;
    afetados += delC?.length ?? 0;
  }
  return afetados;
}

export function useLancamentoActions() {
  const qc = useQueryClient();
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [editingRow, setEditingRow] = useState<any | null>(null);

  const remove = useCallback(
    async (row: LancamentoLike) => {
      if (!row?.id) return false;
      setDeletingId(row.id);
      try {
        const { data: auth } = await supabase.auth.getUser();
        const userId = auth?.user?.id ?? null;
        const now = new Date().toISOString();

        const afetados = await excluirUm(row, userId, now);
        if (afetados === 0) {
          throw new Error(
            "Não foi possível excluir: você não tem permissão para excluir esta transação (ou ela já foi excluída). Fale com um administrador.",
          );
        }

        // Cópias escondidas do mesmo lançamento saem junto (senão apareceriam no lugar dele).
        const copias = (row.copias ?? []).filter((c) => c?.id && c.id !== row.id);
        let copiasExcluidas = 0;
        for (const c of copias) {
          try {
            if ((await excluirUm({ ...c, motivo: c.motivo ?? row.motivo ?? "copia_duplicada_excluida_junto" }, userId, now)) > 0) {
              copiasExcluidas++;
            }
          } catch (e) {
            console.warn("[excluir] falha ao excluir cópia duplicada", c.id, e);
          }
        }

        toast.success(
          copiasExcluidas > 0
            ? `Transação excluída da Intranet, junto com ${copiasExcluidas} cópia(s) duplicada(s). Ela não voltará nas próximas sincronizações.`
            : "Transação excluída da Intranet. Ela não voltará nas próximas sincronizações.",
        );
        if (copiasExcluidas < copias.length) {
          toast.warning("Uma cópia duplicada deste lançamento não pôde ser excluída e pode aparecer na lista. Exclua-a também.");
        }

        // Atualização otimista + refetch real (os totais/KPIs vêm das mesmas queries).
        const idsFora = new Set<string>([row.id, ...copias.map((c) => c.id)]);
        const cobrancasFora = new Set<string>(
          [row, ...copias].map((r) => r.asaas_charge_id).filter(Boolean).map(String),
        );
        qc.setQueryData<any[]>(["transacoes_v_unif"], (old) =>
          Array.isArray(old)
            ? old.filter((item: any) => !idsFora.has(item.id) && !cobrancasFora.has(String(item.asaas_charge_id ?? "")))
            : old,
        );
        qc.setQueryData<any[]>(["transacoes_v_asaas"], (old) =>
          Array.isArray(old)
            ? old.filter((item: any) => !idsFora.has(item.id) && !cobrancasFora.has(String(item.asaas_id ?? "")))
            : old,
        );
        await Promise.all(
          [
            "fin_lancamentos", "visao_cliente_movs", "transacoes_internal", "transacoes_internas", "transacoes_asaas",
            "fin_exclusoes_ativas", "transacoes_v_unif", "transacoes_v_asaas", "painel_advbox_data",
            "painel-advbox-unificado",
          ].map((k) => qc.invalidateQueries({ queryKey: [k] })),
        );

        return true;
      } catch (e: any) {
        toast.error(e?.message || "Erro ao excluir");
        return false;
      } finally {
        setDeletingId(null);
      }
    },
    [qc],
  );

  return { remove, deletingId, editingRow, setEditingRow };
}

/** Converte as cópias escondidas de uma linha unificada no formato aceito por `remove`. */
export function copiasParaExcluir(ocultas: any[]): LancamentoLike[] {
  return (ocultas ?? []).map((t: any) => {
    const raw = t?.raw ?? {};
    const soAsaas = String(t?.id ?? "").startsWith("a_") || t?.source === "asaas";
    return {
      id: String(raw.id ?? String(t?.id ?? "").replace(/^[ia]_/, "")),
      asaas_charge_id: t?.asaas_charge_id ?? raw.asaas_charge_id ?? (soAsaas ? raw.asaas_id ?? null : null),
      advbox_transaction_id: raw.advbox_transaction_id ?? null,
      cliente_nome: t?.cliente_nome ?? raw.cliente_nome ?? null,
      valor: t?.valor ?? raw.valor ?? null,
      data_vencimento: t?.data_vencimento ?? raw.data_vencimento ?? null,
      data_pagamento: t?.data_pagamento ?? raw.data_pagamento ?? null,
      asaas_only: soAsaas,
    };
  });
}
