import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export interface TarefaObservacao {
  id: string;
  advbox_post_id: number;
  texto: string;
  usuario_id: string | null;
  created_at: string;
}

export function useTarefaObservacoes(advboxPostId?: number) {
  return useQuery({
    queryKey: ["tarefa-observacoes", advboxPostId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tarefas_observacoes")
        .select("*")
        .eq("advbox_post_id", advboxPostId!)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as TarefaObservacao[];
    },
    enabled: !!advboxPostId,
  });
}

export function useAddObservacao() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ advbox_post_id, texto }: { advbox_post_id: number; texto: string }) => {
      const { data: { session } } = await supabase.auth.getSession();
      const { error } = await supabase.from("tarefas_observacoes").insert({
        advbox_post_id,
        texto,
        usuario_id: session?.user?.id || null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["tarefa-observacoes"] });
      toast.success("Observação adicionada");
    },
    onError: (e) => toast.error(e.message),
  });
}

export function useDeleteObservacao() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("tarefas_observacoes").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["tarefa-observacoes"] });
      toast.success("Observação removida");
    },
  });
}
