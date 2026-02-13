import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";

export interface ProdutividadeLog {
  id: string;
  user_id: string;
  tipo_atividade: string;
  descricao: string | null;
  horas: number;
  data: string;
  projeto_id: string | null;
  created_at: string;
}

export interface ProdutividadeMeta {
  id: string;
  user_id: string;
  tipo: string;
  meta_valor: number;
  created_at: string;
  updated_at: string;
}

export function useProdutividadeLogs(period?: { start: string; end: string }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const { data: logs = [], isLoading } = useQuery({
    queryKey: ["produtividade-logs", period],
    queryFn: async () => {
      let query = supabase.from("produtividade_logs").select("*").order("data", { ascending: false });
      if (period) {
        query = query.gte("data", period.start).lte("data", period.end);
      }
      const { data, error } = await query;
      if (error) throw error;
      return data as ProdutividadeLog[];
    },
    enabled: !!user,
  });

  const createLog = useMutation({
    mutationFn: async (input: { tipo_atividade: string; descricao?: string; horas: number; data: string; projeto_id?: string }) => {
      const { error } = await supabase.from("produtividade_logs").insert({
        ...input,
        user_id: user!.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["produtividade-logs"] });
      toast.success("Registro adicionado");
    },
    onError: () => toast.error("Erro ao registrar atividade"),
  });

  return { logs, isLoading, createLog };
}

export function useProdutividadeMetas() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const { data: metas = [], isLoading } = useQuery({
    queryKey: ["produtividade-metas"],
    queryFn: async () => {
      const { data, error } = await supabase.from("produtividade_metas").select("*");
      if (error) throw error;
      return data as ProdutividadeMeta[];
    },
    enabled: !!user,
  });

  const upsertMeta = useMutation({
    mutationFn: async (input: { tipo: string; meta_valor: number }) => {
      // Check if exists
      const { data: existing } = await supabase
        .from("produtividade_metas")
        .select("id")
        .eq("user_id", user!.id)
        .eq("tipo", input.tipo)
        .maybeSingle();

      if (existing) {
        const { error } = await supabase
          .from("produtividade_metas")
          .update({ meta_valor: input.meta_valor })
          .eq("id", existing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("produtividade_metas").insert({
          ...input,
          user_id: user!.id,
        });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["produtividade-metas"] });
      toast.success("Meta atualizada");
    },
    onError: () => toast.error("Erro ao salvar meta"),
  });

  return { metas, isLoading, upsertMeta };
}
