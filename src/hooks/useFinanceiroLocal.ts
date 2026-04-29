import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export interface FinLancamento {
  id: string;
  tipo: "receita" | "despesa";
  valor: number;
  data_vencimento: string | null;
  data_pagamento: string | null;
  status: "pago" | "pendente" | "atrasado" | "cancelado";
  categoria: string | null;
  cliente_nome: string | null;
  processo_id: string | null;
  conta_origem_id: string | null;
  advbox_transaction_id: string | null;
  descricao: string | null;
  origem: "manual" | "advbox" | "asaas";
  created_at: string;
  updated_at: string;
}

export interface FinFilters {
  start?: string;
  end?: string;
  tipo?: "receita" | "despesa";
  status?: FinLancamento["status"];
  cliente?: string;
  origem?: FinLancamento["origem"];
}

export function useFinLancamentos(filters?: FinFilters) {
  return useQuery({
    queryKey: ["fin_lancamentos", filters],
    queryFn: async () => {
      let q = supabase
        .from("fin_lancamentos")
        .select("*")
        .order("data_vencimento", { ascending: false, nullsFirst: false })
        .limit(5000);
      if (filters?.start) q = q.gte("data_vencimento", filters.start);
      if (filters?.end) q = q.lte("data_vencimento", filters.end);
      if (filters?.tipo) q = q.eq("tipo", filters.tipo);
      if (filters?.status) q = q.eq("status", filters.status);
      if (filters?.cliente) q = q.ilike("cliente_nome", `%${filters.cliente}%`);
      if (filters?.origem) q = q.eq("origem", filters.origem);
      const { data, error } = await q;
      if (error) throw error;
      return (data || []) as FinLancamento[];
    },
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
}

export function useAdvboxSyncStatus() {
  return useQuery({
    queryKey: ["advbox_sync_status"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("advbox_sync_status")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    refetchInterval: (q) => {
      const status = (q.state.data as any)?.status;
      return status === "running" ? 3000 : false;
    },
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });
}

export function useTriggerAdvboxSync() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (params: { months?: number; force_restart?: boolean }) => {
      const { data, error } = await supabase.functions.invoke("sync-advbox-financial", {
        body: params,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: (data: any) => {
      qc.invalidateQueries({ queryKey: ["advbox_sync_status"] });
      qc.invalidateQueries({ queryKey: ["fin_lancamentos"] });
      const t = data?.totals;
      if (t) {
        toast.success(
          `Sincronização: ${t.created} novos · ${t.updated} atualizados · ${t.skipped} ignorados`,
        );
      } else {
        toast.success("Sincronização iniciada");
      }
    },
    onError: (e: Error) => toast.error(`Erro: ${e.message}`),
  });
}

export function useResetAdvboxSync() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("advbox_financial_sync").delete().neq("id", "00000000-0000-0000-0000-000000000000");
      if (error) throw error;
      const { error: e2 } = await supabase
        .from("advbox_sync_status")
        .delete()
        .neq("id", "00000000-0000-0000-0000-000000000000");
      if (e2) throw e2;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["advbox_sync_status"] });
      qc.invalidateQueries({ queryKey: ["fin_lancamentos"] });
      toast.success("Cache de sincronização limpo");
    },
    onError: (e: Error) => toast.error(`Erro: ${e.message}`),
  });
}
