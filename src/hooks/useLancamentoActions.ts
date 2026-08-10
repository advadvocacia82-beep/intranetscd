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
        const dataRef = row.data_pagamento || row.data_vencimento || null;

        // 1) Registra supressões (idempotente por source+external_id)
        const exclusions: any[] = [];
        if (row.asaas_charge_id) {
          exclusions.push({
            source: "asaas",
            external_id: String(row.asaas_charge_id),
            reason: row.motivo ?? "excluido_na_intranet",
            cliente_nome: row.cliente_nome ?? null,
            valor: row.valor ?? null,
            data_referencia: dataRef,
            lancamento_id: row.asaas_only ? null : row.id,
            deleted_by: userId,
            deleted_at: now,
          });
        }
        if (row.advbox_transaction_id) {
          exclusions.push({
            source: "advbox",
            external_id: String(row.advbox_transaction_id),
            reason: row.motivo ?? "excluido_na_intranet",
            cliente_nome: row.cliente_nome ?? null,
            valor: row.valor ?? null,
            data_referencia: dataRef,
            lancamento_id: row.asaas_only ? null : row.id,
            deleted_by: userId,
            deleted_at: now,
          });
        }
        if (exclusions.length > 0) {
          const { error: exErr } = await supabase
            .from("fin_sync_exclusions" as any)
            .upsert(exclusions, { onConflict: "source,external_id" });
          if (exErr) throw exErr;
        }

        // 2) Soft delete do lançamento local (se existir)
        if (!row.asaas_only) {
          const { error } = await supabase
            .from("fin_lancamentos")
            .update({
              deleted_at: now,
              deleted_by: userId,
              deleted_reason: row.motivo ?? "excluido_na_intranet",
            } as any)
            .eq("id", row.id);
          if (error) throw error;
        } else if (row.asaas_charge_id) {
          // espelho local eventualmente criado depois
          await supabase
            .from("fin_lancamentos")
            .update({
              deleted_at: now,
              deleted_by: userId,
              deleted_reason: row.motivo ?? "excluido_na_intranet",
            } as any)
            .eq("asaas_charge_id", row.asaas_charge_id);
        }

        // 3) Linha vinda só do Asaas: remove o cache local da cobrança.
        //    A cobrança no Asaas continua existindo; o trigger de supressão
        //    impede que a próxima sincronização traga a linha de volta.
        if (row.asaas_charge_id) {
          await supabase.from("asaas_charges").delete().eq("asaas_id", row.asaas_charge_id);
        }

        toast.success("Transação excluída da Intranet. Ela não voltará nas próximas sincronizações.");

        await Promise.all([
          qc.setQueryData<any[]>(["transacoes_v_unif"], (old) =>
            Array.isArray(old)
              ? old.filter((item: any) =>
                  item.id !== row.id && (!row.asaas_charge_id || item.asaas_charge_id !== row.asaas_charge_id),
                )
              : old,
          ),
          qc.setQueryData<any[]>(["transacoes_v_asaas"], (old) =>
            Array.isArray(old)
              ? old.filter((item: any) =>
                  item.id !== row.id && (!row.asaas_charge_id || item.asaas_id !== row.asaas_charge_id),
                )
              : old,
          ),
          qc.invalidateQueries({ queryKey: ["fin_lancamentos"] }),
          qc.invalidateQueries({ queryKey: ["visao_cliente_movs"] }),
          qc.invalidateQueries({ queryKey: ["transacoes_internal"] }),
          qc.invalidateQueries({ queryKey: ["transacoes_asaas"] }),
          qc.invalidateQueries({ queryKey: ["transacoes_v_unif"], refetchType: "none" }),
          qc.invalidateQueries({ queryKey: ["transacoes_v_asaas"], refetchType: "none" }),
          qc.invalidateQueries({ queryKey: ["painel_advbox_data"] }),
        ]);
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
