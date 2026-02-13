import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";

export interface CrmInteracao {
  id: string;
  cliente_id: string;
  data: string;
  tipo: string;
  assunto: string;
  observacoes: string | null;
  responsavel_id: string;
  created_at: string;
}

export interface CrmInteracaoInsert {
  cliente_id: string;
  data?: string;
  tipo: string;
  assunto: string;
  observacoes?: string;
}

export function useCrmInteracoes(clienteId?: string) {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const { data: interacoes = [], isLoading } = useQuery({
    queryKey: ["crm-interacoes", clienteId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("crm_interacoes")
        .select("*")
        .eq("cliente_id", clienteId!)
        .order("data", { ascending: false });
      if (error) throw error;
      return data as CrmInteracao[];
    },
    enabled: !!user && !!clienteId,
  });

  const createInteracao = useMutation({
    mutationFn: async (input: CrmInteracaoInsert) => {
      const { error } = await supabase.from("crm_interacoes").insert({
        ...input,
        responsavel_id: user!.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["crm-interacoes", clienteId] });
      toast.success("Interação registrada");
    },
    onError: () => toast.error("Erro ao registrar interação"),
  });

  return { interacoes, isLoading, createInteracao };
}
