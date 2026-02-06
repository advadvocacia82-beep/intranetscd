import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import type { PrazoProcessual } from "@/types/juridico";

export function usePrazos(processoId?: string) {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ["prazos", processoId],
    queryFn: async () => {
      let q = supabase
        .from("prazos_processuais" as any)
        .select("*, processo:processos(titulo, numero_processo)")
        .order("data_prazo", { ascending: true });
      if (processoId) q = q.eq("processo_id", processoId);
      const { data, error } = await q;
      if (error) throw error;
      return (data || []) as unknown as PrazoProcessual[];
    },
    enabled: !!user,
  });

  const createPrazo = useMutation({
    mutationFn: async (values: Partial<PrazoProcessual>) => {
      const { error } = await supabase
        .from("prazos_processuais" as any)
        .insert(values as any);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["prazos"] });
      toast.success("Prazo criado com sucesso!");
    },
    onError: (err: any) => toast.error(err.message || "Erro ao criar prazo"),
  });

  const updatePrazo = useMutation({
    mutationFn: async ({ id, ...values }: Partial<PrazoProcessual> & { id: string }) => {
      const { error } = await supabase
        .from("prazos_processuais" as any)
        .update(values as any)
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["prazos"] });
      toast.success("Prazo atualizado!");
    },
    onError: (err: any) => toast.error(err.message || "Erro ao atualizar prazo"),
  });

  const deletePrazo = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("prazos_processuais" as any)
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["prazos"] });
      toast.success("Prazo excluído!");
    },
    onError: (err: any) => toast.error(err.message || "Erro ao excluir prazo"),
  });

  return { ...query, createPrazo, updatePrazo, deletePrazo };
}
