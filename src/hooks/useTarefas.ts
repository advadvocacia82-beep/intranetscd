import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import type { TarefaProcessual } from "@/types/juridico";

export function useTarefas(processoId?: string) {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ["tarefas", processoId],
    queryFn: async () => {
      let q = supabase
        .from("tarefas_processuais" as any)
        .select("*, processo:processos(titulo, numero_processo)")
        .order("prazo", { ascending: true, nullsFirst: false });
      if (processoId) q = q.eq("processo_id", processoId);
      const { data, error } = await q;
      if (error) throw error;
      return (data || []) as unknown as TarefaProcessual[];
    },
    enabled: !!user,
  });

  const createTarefa = useMutation({
    mutationFn: async (values: Partial<TarefaProcessual>) => {
      const { error } = await supabase
        .from("tarefas_processuais" as any)
        .insert(values as any);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tarefas"] });
      toast.success("Tarefa criada com sucesso!");
    },
    onError: (err: any) => toast.error(err.message || "Erro ao criar tarefa"),
  });

  const updateTarefa = useMutation({
    mutationFn: async ({ id, ...values }: Partial<TarefaProcessual> & { id: string }) => {
      const { error } = await supabase
        .from("tarefas_processuais" as any)
        .update(values as any)
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tarefas"] });
      toast.success("Tarefa atualizada!");
    },
    onError: (err: any) => toast.error(err.message || "Erro ao atualizar tarefa"),
  });

  const deleteTarefa = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("tarefas_processuais" as any)
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tarefas"] });
      toast.success("Tarefa excluída!");
    },
    onError: (err: any) => toast.error(err.message || "Erro ao excluir tarefa"),
  });

  return { ...query, createTarefa, updateTarefa, deleteTarefa };
}
