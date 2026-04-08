import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface TarefaHistorico {
  id: string;
  advbox_post_id: number;
  tipo_evento: string;
  descricao: string | null;
  usuario_id: string | null;
  created_at: string;
}

export function useTarefaHistorico(advboxPostId?: number) {
  return useQuery({
    queryKey: ["tarefa-historico", advboxPostId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tarefas_historico")
        .select("*")
        .eq("advbox_post_id", advboxPostId!)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as TarefaHistorico[];
    },
    enabled: !!advboxPostId,
  });
}

export function useAddTarefaHistorico() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (record: { advbox_post_id: number; tipo_evento: string; descricao?: string }) => {
      const { data: { session } } = await supabase.auth.getSession();
      const { error } = await supabase.from("tarefas_historico").insert({
        ...record,
        usuario_id: session?.user?.id || null,
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tarefa-historico"] }),
  });
}
