import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

export function usePortalCliente() {
  const { user } = useAuth();
  const q = useQuery({
    queryKey: ["portal-cliente", user?.id],
    enabled: !!user,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("portal_clientes" as any)
        .select("*")
        .eq("user_id", user!.id)
        .maybeSingle();
      if (error) throw error;
      return data as any;
    },
  });
  return { cliente: q.data, loading: q.isLoading, refetch: q.refetch };
}
