import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";

export interface InssRecord {
  id: string;
  user_id: string;
  cliente: string;
  cpf: string;
  numero_protocolo: string;
  pedido: string;
  status: string;
  observacoes: string | null;
  created_at: string;
  updated_at: string;
}

export function useInssAdministrativo() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ["inss-administrativo"],
    refetchOnMount: "always", // o padrão global (false) deixava a lista sem as alterações recém-salvas
    queryFn: async () => {
      const { data, error } = await supabase
        .from("inss_administrativo" as any)
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []) as unknown as InssRecord[];
    },
    enabled: !!user,
  });

  const createRecord = useMutation({
    mutationFn: async (values: Omit<InssRecord, "id" | "created_at" | "updated_at">) => {
      const { error } = await supabase
        .from("inss_administrativo" as any)
        .insert(values as any);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["inss-administrativo"] });
      toast.success("Registro INSS criado com sucesso!");
    },
    onError: (err: any) => toast.error(err.message || "Erro ao criar registro"),
  });

  const updateRecord = useMutation({
    mutationFn: async ({ id, ...values }: Partial<InssRecord> & { id: string }) => {
      const { error } = await supabase
        .from("inss_administrativo" as any)
        .update(values as any)
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["inss-administrativo"] });
      toast.success("Registro atualizado!");
    },
    onError: (err: any) => toast.error(err.message || "Erro ao atualizar registro"),
  });

  const deleteRecord = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("inss_administrativo" as any)
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["inss-administrativo"] });
      toast.success("Registro excluído!");
    },
    onError: (err: any) => toast.error(err.message || "Erro ao excluir registro"),
  });

  return { ...query, createRecord, updateRecord, deleteRecord };
}
