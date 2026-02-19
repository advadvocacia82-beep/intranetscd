import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";

export interface HomeOfficeSolicitacao {
  id: string;
  user_id: string;
  data: string;
  motivo: string | null;
  status: string;
  aprovado_por: string | null;
  justificativa_rejeicao: string | null;
  created_at: string;
  updated_at: string;
}

export interface PontoRemoto {
  id: string;
  user_id: string;
  data: string;
  entrada: string | null;
  saida: string | null;
  created_at: string;
}

export interface Produtividade {
  id: string;
  user_id: string;
  data: string;
  atividades: string;
  created_at: string;
  updated_at: string;
}

export function useHomeOfficeSolicitacoes() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["rh_home_office", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("rh_home_office")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as HomeOfficeSolicitacao[];
    },
    enabled: !!user,
  });
}

export function useMinhasHomeOfficeSolicitacoes() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["rh_home_office_minhas", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("rh_home_office")
        .select("*")
        .eq("user_id", user!.id)
        .order("data", { ascending: false });
      if (error) throw error;
      return data as HomeOfficeSolicitacao[];
    },
    enabled: !!user,
  });
}

export function useCreateHomeOffice() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (v: Partial<HomeOfficeSolicitacao>) => {
      const { error } = await supabase.from("rh_home_office").insert({
        ...v,
        user_id: user!.id,
      } as any);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["rh_home_office"] });
      toast.success("Solicitação de HO enviada!");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useUpdateHomeOffice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...v }: Partial<HomeOfficeSolicitacao> & { id: string }) => {
      const { error } = await supabase.from("rh_home_office").update(v as any).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["rh_home_office"] });
      toast.success("Solicitação atualizada!");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useDeleteHomeOffice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("rh_home_office").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["rh_home_office"] });
      toast.success("Solicitação cancelada!");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

// Ponto remoto
export function usePontoRemoto() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["rh_ponto_remoto", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("rh_ponto_remoto")
        .select("*")
        .eq("user_id", user!.id)
        .order("data", { ascending: false });
      if (error) throw error;
      return data as PontoRemoto[];
    },
    enabled: !!user,
  });
}

export function useBaterPonto() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (tipo: "entrada" | "saida") => {
      const today = new Date().toISOString().split("T")[0];
      const now = new Date().toISOString();

      // Check if there's already a record for today
      const { data: existing } = await supabase
        .from("rh_ponto_remoto")
        .select("*")
        .eq("user_id", user!.id)
        .eq("data", today)
        .single();

      if (existing) {
        const { error } = await supabase
          .from("rh_ponto_remoto")
          .update({ [tipo]: now })
          .eq("id", existing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("rh_ponto_remoto").insert({
          user_id: user!.id,
          data: today,
          [tipo]: now,
        } as any);
        if (error) throw error;
      }
    },
    onSuccess: (_, tipo) => {
      qc.invalidateQueries({ queryKey: ["rh_ponto_remoto"] });
      toast.success(tipo === "entrada" ? "Entrada registrada!" : "Saída registrada!");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

// Produtividade
export function useProdutividadeRH() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["rh_produtividade", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("rh_produtividade")
        .select("*")
        .eq("user_id", user!.id)
        .order("data", { ascending: false });
      if (error) throw error;
      return data as Produtividade[];
    },
    enabled: !!user,
  });
}

export function useSaveProdutividade() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async ({ data, atividades }: { data: string; atividades: string }) => {
      const { data: existing } = await supabase
        .from("rh_produtividade")
        .select("id")
        .eq("user_id", user!.id)
        .eq("data", data)
        .single();

      if (existing) {
        const { error } = await supabase
          .from("rh_produtividade")
          .update({ atividades })
          .eq("id", existing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("rh_produtividade").insert({
          user_id: user!.id,
          data,
          atividades,
        } as any);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["rh_produtividade"] });
      toast.success("Registro de produtividade salvo!");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}
