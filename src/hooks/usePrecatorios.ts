import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";

export interface Precatorio {
  id: string;
  numero_processo: string;
  nome_cliente: string;
  tipo_acao: string;
  situacao: string;
  fase: string;
  ano_inscricao: number | null;
  previsao_pagamento: string | null;
  valor: number;
  numero_precatorio: string | null;
  ente_devedor: string | null;
  responsavel_interno: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface PrecatorioObservacao {
  id: string;
  precatorio_id: string;
  texto: string;
  created_by: string;
  created_at: string;
}

export type PrecatorioInsert = Omit<Precatorio, "id" | "created_at" | "updated_at">;

export function usePrecatorios() {
  const { user } = useAuth();
  const qc = useQueryClient();

  const precatoriosQuery = useQuery({
    queryKey: ["precatorios"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("precatorios")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as Precatorio[];
    },
    enabled: !!user,
  });

  const createPrecatorio = useMutation({
    mutationFn: async (p: Omit<PrecatorioInsert, "created_by">) => {
      const { error } = await supabase.from("precatorios").insert({ ...p, created_by: user!.id });
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["precatorios"] }); toast.success("Precatório cadastrado"); },
    onError: () => toast.error("Erro ao cadastrar precatório"),
  });

  const updatePrecatorio = useMutation({
    mutationFn: async ({ id, ...data }: Partial<Precatorio> & { id: string }) => {
      const { error } = await supabase.from("precatorios").update(data).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["precatorios"] }); toast.success("Precatório atualizado"); },
    onError: () => toast.error("Erro ao atualizar precatório"),
  });

  const deletePrecatorio = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("precatorios").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["precatorios"] }); toast.success("Precatório excluído"); },
    onError: () => toast.error("Erro ao excluir precatório"),
  });

  const useObservacoes = (precatorioId: string | null) =>
    useQuery({
      queryKey: ["precatorio_observacoes", precatorioId],
      queryFn: async () => {
        const { data, error } = await supabase
          .from("precatorio_observacoes")
          .select("*")
          .eq("precatorio_id", precatorioId!)
          .order("created_at", { ascending: false });
        if (error) throw error;
        return data as PrecatorioObservacao[];
      },
      enabled: !!precatorioId && !!user,
    });

  const addObservacao = useMutation({
    mutationFn: async ({ precatorio_id, texto }: { precatorio_id: string; texto: string }) => {
      const { error } = await supabase.from("precatorio_observacoes").insert({ precatorio_id, texto, created_by: user!.id });
      if (error) throw error;
    },
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ["precatorio_observacoes", vars.precatorio_id] });
      toast.success("Observação adicionada");
    },
    onError: () => toast.error("Erro ao adicionar observação"),
  });

  return { precatorios: precatoriosQuery.data || [], isLoading: precatoriosQuery.isLoading, createPrecatorio, updatePrecatorio, deletePrecatorio, useObservacoes, addObservacao };
}
