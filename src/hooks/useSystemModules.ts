import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export interface SystemModule {
  id: string;
  module_key: string;
  label: string;
  enabled: boolean;
  updated_at: string;
}

export function useSystemModules() {
  const queryClient = useQueryClient();

  const { data: modules = [], isLoading } = useQuery({
    queryKey: ["system_modules"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("system_modules")
        .select("*")
        .order("label");
      if (error) throw error;
      return data as SystemModule[];
    },
    staleTime: 1000 * 60 * 10,
  });

  const enabledModules = new Set(
    modules.filter((m) => m.enabled).map((m) => m.module_key)
  );

  const toggleModule = useMutation({
    mutationFn: async ({ id, enabled }: { id: string; enabled: boolean }) => {
      const { error } = await supabase
        .from("system_modules")
        .update({ enabled, updated_at: new Date().toISOString() })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["system_modules"] });
      toast.success("Módulo atualizado com sucesso");
    },
    onError: () => {
      toast.error("Erro ao atualizar módulo");
    },
  });

  return { modules, enabledModules, isLoading, toggleModule };
}
