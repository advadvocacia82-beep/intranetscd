import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";

export function useDecisoesFavoraveis() {
  const { user } = useAuth();
  const qc = useQueryClient();

  const { data: decisoes = [], isLoading } = useQuery({
    queryKey: ["decisoes-favoraveis"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("decisoes_favoraveis")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });

  const createDecisao = useMutation({
    mutationFn: async (input: any) => {
      const { data, error } = await supabase
        .from("decisoes_favoraveis")
        .insert({ ...input, created_by: user!.id })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["decisoes-favoraveis"] });
      toast.success("Decisão adicionada com sucesso");
    },
    onError: () => toast.error("Erro ao adicionar decisão"),
  });

  const updateDecisao = useMutation({
    mutationFn: async ({ id, ...input }: any) => {
      const { error } = await supabase
        .from("decisoes_favoraveis")
        .update(input)
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["decisoes-favoraveis"] });
      toast.success("Decisão atualizada");
    },
    onError: () => toast.error("Erro ao atualizar decisão"),
  });

  const deleteDecisao = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("decisoes_favoraveis")
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["decisoes-favoraveis"] });
      toast.success("Decisão removida");
    },
    onError: () => toast.error("Erro ao remover decisão"),
  });

  return { decisoes, isLoading, createDecisao, updateDecisao, deleteDecisao };
}

export function useDecisaoById(id: string | undefined) {
  const { user } = useAuth();

  return useQuery({
    queryKey: ["decisao-favoravel", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("decisoes_favoraveis")
        .select("*")
        .eq("id", id!)
        .single();
      if (error) throw error;
      return data;
    },
    enabled: !!user && !!id,
  });
}
