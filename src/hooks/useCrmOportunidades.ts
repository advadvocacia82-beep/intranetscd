import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";

export interface CrmOportunidade {
  id: string;
  cliente_id: string;
  nome: string;
  descricao: string | null;
  valor_estimado: number;
  status: string;
  data_fechamento_esperada: string | null;
  responsavel_id: string;
  created_at: string;
  updated_at: string;
}

export interface CrmOportunidadeInsert {
  cliente_id: string;
  nome: string;
  descricao?: string;
  valor_estimado?: number;
  status?: string;
  data_fechamento_esperada?: string;
}

export function useCrmOportunidades(clienteId?: string) {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const queryKey = clienteId ? ["crm-oportunidades", clienteId] : ["crm-oportunidades"];

  const { data: oportunidades = [], isLoading } = useQuery({
    queryKey,
    queryFn: async () => {
      let query = supabase.from("crm_oportunidades").select("*").order("created_at", { ascending: false });
      if (clienteId) query = query.eq("cliente_id", clienteId);
      const { data, error } = await query;
      if (error) throw error;
      return data as CrmOportunidade[];
    },
    enabled: !!user,
  });

  const createOportunidade = useMutation({
    mutationFn: async (input: CrmOportunidadeInsert) => {
      const { error } = await supabase.from("crm_oportunidades").insert({
        ...input,
        responsavel_id: user!.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["crm-oportunidades"] });
      toast.success("Oportunidade criada");
    },
    onError: () => toast.error("Erro ao criar oportunidade"),
  });

  const updateOportunidade = useMutation({
    mutationFn: async ({ id, ...input }: Partial<CrmOportunidadeInsert> & { id: string }) => {
      const { error } = await supabase.from("crm_oportunidades").update(input).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["crm-oportunidades"] });
      toast.success("Oportunidade atualizada");
    },
    onError: () => toast.error("Erro ao atualizar oportunidade"),
  });

  return { oportunidades, isLoading, createOportunidade, updateOportunidade };
}
