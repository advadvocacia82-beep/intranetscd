import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";

export interface Fatura {
  id: string;
  numero: string;
  cliente_id: string | null;
  cliente_nome: string;
  tipo_faturamento: string;
  valor_total: number;
  data_emissao: string;
  data_vencimento: string;
  status: string;
  observacoes: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface FaturaItem {
  id: string;
  fatura_id: string;
  descricao: string;
  quantidade: number;
  valor_unitario: number;
  valor_total: number;
  created_at: string;
}

export function useFaturas(filters?: { status?: string; clienteId?: string }) {
  return useQuery({
    queryKey: ["faturas", filters],
    queryFn: async () => {
      let q = supabase.from("faturas").select("*").order("data_emissao", { ascending: false });
      if (filters?.status) q = q.eq("status", filters.status);
      if (filters?.clienteId) q = q.eq("cliente_id", filters.clienteId);
      const { data, error } = await q;
      if (error) throw error;
      return data as Fatura[];
    },
  });
}

export function useFaturaById(id: string) {
  return useQuery({
    queryKey: ["faturas", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("faturas").select("*").eq("id", id).single();
      if (error) throw error;
      return data as Fatura;
    },
    enabled: !!id,
  });
}

export function useFaturaItens(faturaId: string) {
  return useQuery({
    queryKey: ["fatura_itens", faturaId],
    queryFn: async () => {
      const { data, error } = await supabase.from("fatura_itens").select("*").eq("fatura_id", faturaId).order("created_at");
      if (error) throw error;
      return data as FaturaItem[];
    },
    enabled: !!faturaId,
  });
}

export function useCreateFatura() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async ({ itens, ...values }: Partial<Fatura> & { itens?: Partial<FaturaItem>[] }) => {
      const { data, error } = await supabase.from("faturas").insert({ ...values, created_by: user!.id } as any).select().single();
      if (error) throw error;
      if (itens && itens.length > 0) {
        const { error: itemsError } = await supabase.from("fatura_itens").insert(
          itens.map((item) => ({ ...item, fatura_id: data.id })) as any
        );
        if (itemsError) throw itemsError;
      }
      return data;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["faturas"] }); toast.success("Fatura gerada!"); },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useUpdateFatura() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...values }: Partial<Fatura> & { id: string }) => {
      const { error } = await supabase.from("faturas").update(values as any).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["faturas"] }); toast.success("Fatura atualizada!"); },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useDeleteFatura() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("faturas").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["faturas"] }); toast.success("Fatura excluída!"); },
    onError: (e: Error) => toast.error(e.message),
  });
}
