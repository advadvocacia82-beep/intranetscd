import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

export function useUserRole() {
  const { user } = useAuth();

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["user_role_approval", user?.id],
    queryFn: async () => {
      const [rolesResult, profileResult] = await Promise.all([
        supabase.from("user_roles").select("role").eq("user_id", user!.id),
        supabase
          .from("profiles")
          .select("approved")
          .eq("user_id", user!.id)
          .maybeSingle(),
      ]);

      // Se qualquer consulta falhar (rede/RLS transitório), NÃO travamos o
      // usuário como "não aprovado". Lançamos o erro para o React Query tentar
      // de novo — evita o falso "Cadastro Pendente" após login.
      if (rolesResult.error) throw rolesResult.error;
      if (profileResult.error) throw profileResult.error;

      const isAdmin =
        rolesResult.data?.some((r: any) => r.role === "admin") ?? false;
      const approved = profileResult.data?.approved ?? false;
      return { isAdmin, approved };
    },
    enabled: !!user,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
    // Enquanto estiver "pendente", reconfere sozinho a cada 15s: assim que o
    // admin aprovar, a pessoa entra sem precisar sair e entrar de novo.
    refetchInterval: (query) =>
      query.state.data && !query.state.data.approved && !query.state.data.isAdmin ? 15000 : false,
    retry: 3,
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 4000),
  });

  return {
    isAdmin: data?.isAdmin ?? false,
    approved: data?.approved ?? false,
    loading: isLoading,
    // Falha de rede/backend: a tela deve avisar em vez de ficar carregando eterno.
    error: (error as Error | null) ?? null,
    refetch,
  };
}
