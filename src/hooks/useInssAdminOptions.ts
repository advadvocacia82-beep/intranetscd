import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";

export interface InssAdminOption {
  id: string;
  nome: string;
  ativo: boolean;
  created_at: string;
}

function useOptionsCrud(table: "inss_admin_status" | "inss_admin_pedidos", label: string) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const key = [table];

  const query = useQuery({
    queryKey: key,
    queryFn: async () => {
      const { data, error } = await supabase
        .from(table as any)
        .select("*")
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data || []) as unknown as InssAdminOption[];
    },
    enabled: !!user,
  });

  const create = useMutation({
    mutationFn: async (nome: string) => {
      const { error } = await supabase
        .from(table as any)
        .insert({ nome } as any);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: key });
      toast.success(`${label} criado com sucesso!`);
    },
    onError: (err: any) => {
      if (err.message?.includes("duplicate") || err.code === "23505") {
        toast.error(`Já existe um ${label.toLowerCase()} com esse nome`);
      } else {
        toast.error(err.message || `Erro ao criar ${label.toLowerCase()}`);
      }
    },
  });

  const update = useMutation({
    mutationFn: async ({ id, ...values }: Partial<InssAdminOption> & { id: string }) => {
      const { error } = await supabase
        .from(table as any)
        .update(values as any)
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: key });
      toast.success(`${label} atualizado!`);
    },
    onError: (err: any) => {
      if (err.message?.includes("duplicate") || err.code === "23505") {
        toast.error(`Já existe um ${label.toLowerCase()} com esse nome`);
      } else {
        toast.error(err.message || `Erro ao atualizar ${label.toLowerCase()}`);
      }
    },
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from(table as any)
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: key });
      toast.success(`${label} excluído!`);
    },
    onError: (err: any) => toast.error(err.message || `Erro ao excluir ${label.toLowerCase()}`),
  });

  return { ...query, create, update, remove };
}

export function useInssAdminStatus() {
  return useOptionsCrud("inss_admin_status", "Status");
}

export function useInssAdminPedidos() {
  return useOptionsCrud("inss_admin_pedidos", "Tipo de Pedido");
}
