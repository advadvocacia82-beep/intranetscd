import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";

export interface CustaDespesa {
  id: string;
  tipo: string;
  processo_id: string | null;
  cliente_id: string | null;
  descricao: string;
  valor: number;
  data: string;
  comprovante_url: string | null;
  comprovante_nome: string | null;
  status: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export function useCustasDespesas(filters?: { tipo?: string; clienteId?: string; dataInicio?: string; dataFim?: string }) {
  return useQuery({
    queryKey: ["custas_despesas", filters],
    queryFn: async () => {
      let q = supabase.from("custas_despesas").select("*").order("data", { ascending: false });
      if (filters?.tipo) q = q.eq("tipo", filters.tipo);
      if (filters?.clienteId) q = q.eq("cliente_id", filters.clienteId);
      if (filters?.dataInicio) q = q.gte("data", filters.dataInicio);
      if (filters?.dataFim) q = q.lte("data", filters.dataFim);
      const { data, error } = await q;
      if (error) throw error;
      return data as CustaDespesa[];
    },
  });
}

export function useCreateCustaDespesa() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (values: Partial<CustaDespesa>) => {
      const { error } = await supabase.from("custas_despesas").insert({ ...values, created_by: user!.id } as any);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["custas_despesas"] }); toast.success("Lançamento criado!"); },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useUpdateCustaDespesa() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...values }: Partial<CustaDespesa> & { id: string }) => {
      const { error } = await supabase.from("custas_despesas").update(values as any).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["custas_despesas"] }); toast.success("Lançamento atualizado!"); },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useDeleteCustaDespesa() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("custas_despesas").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["custas_despesas"] }); toast.success("Lançamento excluído!"); },
    onError: (e: Error) => toast.error(e.message),
  });
}
