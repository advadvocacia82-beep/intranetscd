import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";

export interface CrmCliente {
  id: string;
  nome: string;
  cpf_cnpj: string | null;
  email: string | null;
  telefone: string | null;
  endereco: string | null;
  contato_principal: string | null;
  cargo_contato: string | null;
  observacoes: string | null;
  status: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface CrmClienteInsert {
  nome: string;
  cpf_cnpj?: string;
  email?: string;
  telefone?: string;
  endereco?: string;
  contato_principal?: string;
  cargo_contato?: string;
  observacoes?: string;
}

export function useCrmClientes() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const { data: clientes = [], isLoading } = useQuery({
    queryKey: ["crm-clientes"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("crm_clientes")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as CrmCliente[];
    },
    enabled: !!user,
  });

  const createCliente = useMutation({
    mutationFn: async (input: CrmClienteInsert) => {
      const { error } = await supabase.from("crm_clientes").insert({
        ...input,
        created_by: user!.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["crm-clientes"] });
      toast.success("Cliente cadastrado com sucesso");
    },
    onError: () => toast.error("Erro ao cadastrar cliente"),
  });

  const updateCliente = useMutation({
    mutationFn: async ({ id, ...input }: CrmClienteInsert & { id: string }) => {
      const { error } = await supabase.from("crm_clientes").update(input).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["crm-clientes"] });
      toast.success("Cliente atualizado");
    },
    onError: () => toast.error("Erro ao atualizar cliente"),
  });

  const deleteCliente = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("crm_clientes").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["crm-clientes"] });
      toast.success("Cliente removido");
    },
    onError: () => toast.error("Erro ao remover cliente"),
  });

  return { clientes, isLoading, createCliente, updateCliente, deleteCliente };
}
