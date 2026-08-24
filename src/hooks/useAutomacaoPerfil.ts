/**
 * Perfil da pessoa dentro do módulo de Automação.
 *
 * - Administração e sócios (`admin`): configuram fluxos, ligam o motor, pausam execuções.
 * - Coordenação (`advogado`): acompanha tudo e resolve pendências, sem mexer na configuração.
 * - Demais perfis: veem apenas as execuções em que são responsáveis por alguma tarefa.
 *
 * A tela usa isto só para esconder botões. Quem realmente decide é o banco (RLS + RPCs).
 */

import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

export interface AutomacaoPerfil {
  /** Configura o módulo: fluxos, motor, limites. */
  podeConfigurar: boolean;
  /** Acompanha tudo e opera execuções e pendências. */
  podeOperar: boolean;
}

export function useAutomacaoPerfil(): AutomacaoPerfil & { loading: boolean } {
  const { user } = useAuth();

  const { data, isLoading } = useQuery({
    queryKey: ["automacao", "perfil", user?.id],
    enabled: !!user,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    queryFn: async (): Promise<AutomacaoPerfil> => {
      const { data: roles, error } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", user!.id);
      if (error) throw error;
      const lista = (roles ?? []).map((r: any) => r.role as string);
      const admin = lista.includes("admin");
      return { podeConfigurar: admin, podeOperar: admin || lista.includes("advogado") };
    },
  });

  return {
    podeConfigurar: data?.podeConfigurar ?? false,
    podeOperar: data?.podeOperar ?? false,
    loading: isLoading,
  };
}
