import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";

export interface FeriaAusencia {
  id: string;
  user_id: string;
  tipo: string;
  data_inicio: string;
  data_fim: string;
  motivo: string | null;
  status: string;
  aprovado_por: string | null;
  justificativa_rejeicao: string | null;
  created_at: string;
  updated_at: string;
}

export function useFeriasAusencias() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["rh_ferias_ausencias", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("rh_ferias_ausencias")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as FeriaAusencia[];
    },
    enabled: !!user,
  });
}

export function useMinhasFeriasAusencias() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["rh_ferias_ausencias_minhas", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("rh_ferias_ausencias")
        .select("*")
        .eq("user_id", user!.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as FeriaAusencia[];
    },
    enabled: !!user,
  });
}

export function useCreateFeriaAusencia() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (v: Partial<FeriaAusencia>) => {
      const { error } = await supabase.from("rh_ferias_ausencias").insert({
        ...v,
        user_id: user!.id,
      } as any);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["rh_ferias_ausencias"] });
      toast.success("Solicitação enviada com sucesso!");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useUpdateFeriaAusencia() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...v }: Partial<FeriaAusencia> & { id: string }) => {
      const { error } = await supabase.from("rh_ferias_ausencias").update(v as any).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["rh_ferias_ausencias"] });
      toast.success("Solicitação atualizada!");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useDeleteFeriaAusencia() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("rh_ferias_ausencias").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["rh_ferias_ausencias"] });
      toast.success("Solicitação cancelada!");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}
