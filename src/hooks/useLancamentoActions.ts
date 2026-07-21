// Ações compartilhadas para Editar/Apagar lançamentos financeiros.
// - Edição abre o EditarLancamentoDialog (controlado pelo caller).
// - Exclusão: se o lançamento veio do Asaas (asaas_charge_id), chama a
//   edge function asaas-delete-charge (DELETE /payments/{id} + remove no DB
//   + desvincula fin_lancamentos). Caso contrário, deleta direto fin_lancamentos.
import { useState, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

export interface LancamentoLike {
  id: string;
  asaas_charge_id?: string | null;
  cliente_nome?: string | null;
  descricao?: string | null;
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
        if (row.asaas_charge_id) {
          // Propaga para Asaas
          const { data, error } = await supabase.functions.invoke("asaas-delete-charge", {
            body: { asaas_id: row.asaas_charge_id },
          });
          if (error) throw new Error(error.message || "Falha ao excluir no Asaas");
          if (data?.error) throw new Error(data.error);
          // a função já remove asaas_charges e desvincula fin_lancamentos.asaas_charge_id.
          // Agora deletamos o lançamento local correspondente também.
          await supabase.from("fin_lancamentos").delete().eq("id", row.id);
          toast.success("Excluído do Asaas e da intranet.");
        } else {
          const { error } = await supabase.from("fin_lancamentos").delete().eq("id", row.id);
          if (error) throw error;
          toast.success("Lançamento excluído.");
        }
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
