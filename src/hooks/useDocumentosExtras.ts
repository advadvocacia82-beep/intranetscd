import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";

// Cartas e Notificações Extrajudiciais
export function useCartasNotificacoes() {
  const { user } = useAuth();
  const qc = useQueryClient();

  const { data: cartas = [], isLoading } = useQuery({
    queryKey: ["cartas-notificacoes"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cartas_notificacoes" as any)
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as any[];
    },
    enabled: !!user,
  });

  const createCarta = useMutation({
    mutationFn: async (input: any) => {
      const { error } = await supabase.from("cartas_notificacoes" as any).insert({
        ...input,
        created_by: user!.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["cartas-notificacoes"] });
      toast.success("Carta salva com sucesso");
    },
    onError: () => toast.error("Erro ao salvar carta"),
  });

  const updateCarta = useMutation({
    mutationFn: async ({ id, ...input }: any) => {
      const { error } = await supabase.from("cartas_notificacoes" as any).update(input).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["cartas-notificacoes"] });
      toast.success("Carta atualizada");
    },
    onError: () => toast.error("Erro ao atualizar carta"),
  });

  const deleteCarta = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("cartas_notificacoes" as any).delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["cartas-notificacoes"] });
      toast.success("Carta removida");
    },
    onError: () => toast.error("Erro ao remover carta"),
  });

  return { cartas, isLoading, createCarta, updateCarta, deleteCarta };
}

// Termos de Acordo e Transação
export function useTermosAcordo() {
  const { user } = useAuth();
  const qc = useQueryClient();

  const { data: termos = [], isLoading } = useQuery({
    queryKey: ["termos-acordo"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("termos_acordo" as any)
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as any[];
    },
    enabled: !!user,
  });

  const createTermo = useMutation({
    mutationFn: async (input: any) => {
      const { error } = await supabase.from("termos_acordo" as any).insert({
        ...input,
        created_by: user!.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["termos-acordo"] });
      toast.success("Termo salvo com sucesso");
    },
    onError: () => toast.error("Erro ao salvar termo"),
  });

  const updateTermo = useMutation({
    mutationFn: async ({ id, ...input }: any) => {
      const { error } = await supabase.from("termos_acordo" as any).update(input).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["termos-acordo"] });
      toast.success("Termo atualizado");
    },
    onError: () => toast.error("Erro ao atualizar termo"),
  });

  const deleteTermo = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("termos_acordo" as any).delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["termos-acordo"] });
      toast.success("Termo removido");
    },
    onError: () => toast.error("Erro ao remover termo"),
  });

  return { termos, isLoading, createTermo, updateTermo, deleteTermo };
}
