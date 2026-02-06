import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import type { Processo } from "@/types/juridico";

export function useProcessos() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ["processos"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("processos" as any)
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []) as unknown as Processo[];
    },
    enabled: !!user,
  });

  const createProcesso = useMutation({
    mutationFn: async (values: Partial<Processo>) => {
      const { error } = await supabase
        .from("processos" as any)
        .insert(values as any);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["processos"] });
      toast.success("Processo criado com sucesso!");
    },
    onError: (err: any) => toast.error(err.message || "Erro ao criar processo"),
  });

  const updateProcesso = useMutation({
    mutationFn: async ({ id, ...values }: Partial<Processo> & { id: string }) => {
      const { error } = await supabase
        .from("processos" as any)
        .update(values as any)
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["processos"] });
      toast.success("Processo atualizado!");
    },
    onError: (err: any) => toast.error(err.message || "Erro ao atualizar"),
  });

  const deleteProcesso = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("processos" as any)
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["processos"] });
      toast.success("Processo excluído!");
    },
    onError: (err: any) => toast.error(err.message || "Erro ao excluir"),
  });

  return { ...query, createProcesso, updateProcesso, deleteProcesso };
}
