import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";

export interface OKR {
  id: string;
  objetivo: string;
  periodo: string;
  data_inicio: string | null;
  data_fim: string | null;
  responsavel_id: string;
  status: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface KeyResult {
  id: string;
  okr_id: string;
  descricao: string;
  meta: number;
  progresso_atual: number;
  created_at: string;
  updated_at: string;
}

export function useOKRs() {
  const { user } = useAuth();
  const qc = useQueryClient();

  const { data: okrs = [], isLoading } = useQuery({
    queryKey: ["okrs"],
    queryFn: async () => {
      const { data, error } = await supabase.from("okrs").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return data as OKR[];
    },
    enabled: !!user,
  });

  const createOKR = useMutation({
    mutationFn: async (input: Partial<OKR>) => {
      const { error } = await supabase.from("okrs").insert({ ...input, created_by: user!.id, responsavel_id: input.responsavel_id || user!.id } as any);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["okrs"] }); toast.success("OKR criado"); },
    onError: () => toast.error("Erro ao criar OKR"),
  });

  const updateOKR = useMutation({
    mutationFn: async ({ id, ...input }: Partial<OKR> & { id: string }) => {
      const { error } = await supabase.from("okrs").update(input as any).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["okrs"] }); toast.success("OKR atualizado"); },
    onError: () => toast.error("Erro ao atualizar OKR"),
  });

  const deleteOKR = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("okrs").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["okrs"] }); toast.success("OKR removido"); },
    onError: () => toast.error("Erro ao remover OKR"),
  });

  return { okrs, isLoading, createOKR, updateOKR, deleteOKR };
}

export function useKeyResults(okrId?: string) {
  const { user } = useAuth();
  const qc = useQueryClient();

  const { data: keyResults = [], isLoading } = useQuery({
    queryKey: ["key-results", okrId],
    queryFn: async () => {
      const { data, error } = await supabase.from("okr_key_results").select("*").eq("okr_id", okrId!).order("created_at", { ascending: true });
      if (error) throw error;
      return data as KeyResult[];
    },
    enabled: !!user && !!okrId,
  });

  const createKR = useMutation({
    mutationFn: async (input: Partial<KeyResult>) => {
      const { error } = await supabase.from("okr_key_results").insert({ ...input, okr_id: okrId } as any);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["key-results", okrId] }); toast.success("KR adicionado"); },
    onError: () => toast.error("Erro ao adicionar KR"),
  });

  const updateKR = useMutation({
    mutationFn: async ({ id, ...input }: Partial<KeyResult> & { id: string }) => {
      const { error } = await supabase.from("okr_key_results").update(input as any).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["key-results", okrId] }); },
    onError: () => toast.error("Erro ao atualizar KR"),
  });

  const deleteKR = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("okr_key_results").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["key-results", okrId] }); toast.success("KR removido"); },
    onError: () => toast.error("Erro ao remover KR"),
  });

  return { keyResults, isLoading, createKR, updateKR, deleteKR };
}
