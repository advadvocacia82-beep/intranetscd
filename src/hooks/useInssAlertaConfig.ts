import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";

export interface InssAlertaConfig {
  id: string;
  mensagem_automatica: string;
  envio_ativo: boolean;
  dia_envio: string;
  updated_at: string;
}

export interface InssDestinatario {
  id: string;
  nome: string;
  telefone: string;
  ativo: boolean;
  created_at: string;
}

export function useInssAlertaConfig() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const configQuery = useQuery({
    queryKey: ["inss-alerta-config"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("inss_alerta_config" as any)
        .select("*")
        .limit(1)
        .single();
      if (error) throw error;
      return data as unknown as InssAlertaConfig;
    },
    enabled: !!user,
  });

  const updateConfig = useMutation({
    mutationFn: async (values: Partial<InssAlertaConfig> & { id: string }) => {
      const { id, ...rest } = values;
      const { error } = await supabase
        .from("inss_alerta_config" as any)
        .update(rest as any)
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["inss-alerta-config"] });
      toast.success("Configuração salva!");
    },
    onError: (err: any) => toast.error(err.message || "Erro ao salvar configuração"),
  });

  const destinatariosQuery = useQuery({
    queryKey: ["inss-alerta-destinatarios"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("inss_alerta_destinatarios" as any)
        .select("*")
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data || []) as unknown as InssDestinatario[];
    },
    enabled: !!user,
  });

  const addDestinatario = useMutation({
    mutationFn: async (values: { nome: string; telefone: string }) => {
      const { error } = await supabase
        .from("inss_alerta_destinatarios" as any)
        .insert(values as any);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["inss-alerta-destinatarios"] });
      toast.success("Destinatário adicionado!");
    },
    onError: (err: any) => toast.error(err.message || "Erro ao adicionar destinatário"),
  });

  const updateDestinatario = useMutation({
    mutationFn: async ({ id, ...values }: Partial<InssDestinatario> & { id: string }) => {
      const { error } = await supabase
        .from("inss_alerta_destinatarios" as any)
        .update(values as any)
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["inss-alerta-destinatarios"] });
      toast.success("Destinatário atualizado!");
    },
    onError: (err: any) => toast.error(err.message || "Erro ao atualizar destinatário"),
  });

  const deleteDestinatario = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("inss_alerta_destinatarios" as any)
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["inss-alerta-destinatarios"] });
      toast.success("Destinatário removido!");
    },
    onError: (err: any) => toast.error(err.message || "Erro ao remover destinatário"),
  });

  return {
    config: configQuery.data,
    configLoading: configQuery.isLoading,
    updateConfig,
    destinatarios: destinatariosQuery.data || [],
    destinatariosLoading: destinatariosQuery.isLoading,
    addDestinatario,
    updateDestinatario,
    deleteDestinatario,
  };
}
