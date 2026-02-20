import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

export function useUserRole() {
  const { user } = useAuth();

  const { data, isLoading } = useQuery({
    queryKey: ["user_role_approval", user?.id],
    queryFn: async () => {
      const [rolesResult, profileResult] = await Promise.all([
        supabase.from("user_roles").select("role").eq("user_id", user!.id),
        supabase.from("profiles").select("approved").eq("user_id", user!.id).single(),
      ]);
      const isAdmin = rolesResult.data?.some((r: any) => r.role === "admin") ?? false;
      const approved = profileResult.data?.approved ?? false;
      return { isAdmin, approved };
    },
    enabled: !!user,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
  });

  return {
    isAdmin: data?.isAdmin ?? false,
    approved: data?.approved ?? false,
    loading: isLoading,
  };
}
