import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";

export interface PatrimonioItem {
  id: string;
  nome: string;
  tipo: string;
  numero_serie: string | null;
  localizacao: string | null;
  responsavel_id: string | null;
  status: string;
  data_aquisicao: string | null;
  valor: number | null;
  observacoes: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface Manutencao {
  id: string;
  item_id: string;
  data_manutencao: string;
  tipo: string;
  descricao: string | null;
  custo: number | null;
  created_by: string;
  created_at: string;
}

export function usePatrimonioItens() {
  return useQuery({
    queryKey: ["patrimonio_itens"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("patrimonio_itens")
        .select("*")
        .order("nome");
      if (error) throw error;
      return data as PatrimonioItem[];
    },
  });
}

export function useCreatePatrimonioItem() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (v: Partial<PatrimonioItem>) => {
      const { error } = await supabase.from("patrimonio_itens").insert({ ...v, created_by: user!.id } as any);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["patrimonio_itens"] });
      toast.success("Item cadastrado!");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useUpdatePatrimonioItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...v }: Partial<PatrimonioItem> & { id: string }) => {
      const { error } = await supabase.from("patrimonio_itens").update(v as any).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["patrimonio_itens"] });
      toast.success("Item atualizado!");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useDeletePatrimonioItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("patrimonio_itens").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["patrimonio_itens"] });
      toast.success("Item removido!");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useManutencoes(itemId?: string) {
  return useQuery({
    queryKey: ["patrimonio_manutencoes", itemId],
    queryFn: async () => {
      let q = supabase.from("patrimonio_manutencoes").select("*").order("data_manutencao", { ascending: false });
      if (itemId) q = q.eq("item_id", itemId);
      const { data, error } = await q;
      if (error) throw error;
      return data as Manutencao[];
    },
  });
}

export function useCreateManutencao() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (v: Partial<Manutencao>) => {
      const { error } = await supabase.from("patrimonio_manutencoes").insert({ ...v, created_by: user!.id } as any);
      if (error) throw error;
      // Update last maintenance date on item
      if (v.item_id) {
        await supabase.from("patrimonio_itens").update({ updated_at: new Date().toISOString() } as any).eq("id", v.item_id);
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["patrimonio_manutencoes"] });
      qc.invalidateQueries({ queryKey: ["patrimonio_itens"] });
      toast.success("Manutenção registrada!");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}
