import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";

export interface Rpv {
  id: string;
  numero_processo: string;
  nome_cliente: string;
  tipo_acao: string;
  situacao: string;
  fase: string;
  data_expedicao: string | null;
  data_prevista_pagamento: string | null;
  valor: number;
  responsavel_interno: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface RpvObservacao {
  id: string;
  rpv_id: string;
  texto: string;
  created_by: string;
  created_at: string;
}

export type RpvInsert = Omit<Rpv, "id" | "created_at" | "updated_at">;

export function useRpvs() {
  const { user } = useAuth();
  const qc = useQueryClient();

  const rpvsQuery = useQuery({
    queryKey: ["rpvs"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("rpvs")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as Rpv[];
    },
    enabled: !!user,
  });

  const createRpv = useMutation({
    mutationFn: async (rpv: Omit<RpvInsert, "created_by">) => {
      const { error } = await supabase.from("rpvs").insert({ ...rpv, created_by: user!.id });
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["rpvs"] }); toast.success("RPV cadastrada"); },
    onError: () => toast.error("Erro ao cadastrar RPV"),
  });

  const updateRpv = useMutation({
    mutationFn: async ({ id, ...data }: Partial<Rpv> & { id: string }) => {
      const { error } = await supabase.from("rpvs").update(data).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["rpvs"] }); toast.success("RPV atualizada"); },
    onError: () => toast.error("Erro ao atualizar RPV"),
  });

  const deleteRpv = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("rpvs").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["rpvs"] }); toast.success("RPV excluída"); },
    onError: () => toast.error("Erro ao excluir RPV"),
  });

  // Observações
  const useObservacoes = (rpvId: string | null) =>
    useQuery({
      queryKey: ["rpv_observacoes", rpvId],
      queryFn: async () => {
        const { data, error } = await supabase
          .from("rpv_observacoes")
          .select("*")
          .eq("rpv_id", rpvId!)
          .order("created_at", { ascending: false });
        if (error) throw error;
        return data as RpvObservacao[];
      },
      enabled: !!rpvId && !!user,
    });

  const addObservacao = useMutation({
    mutationFn: async ({ rpv_id, texto }: { rpv_id: string; texto: string }) => {
      const { error } = await supabase.from("rpv_observacoes").insert({ rpv_id, texto, created_by: user!.id });
      if (error) throw error;
    },
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ["rpv_observacoes", vars.rpv_id] });
      toast.success("Observação adicionada");
    },
    onError: () => toast.error("Erro ao adicionar observação"),
  });

  return { rpvs: rpvsQuery.data || [], isLoading: rpvsQuery.isLoading, createRpv, updateRpv, deleteRpv, useObservacoes, addObservacao };
}
