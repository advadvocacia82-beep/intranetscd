import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

export function useDjenNovasCount() {
  const { user } = useAuth();
  const query = useQuery({
    queryKey: ["djen-novas-count"],
    enabled: !!user,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const { count, error } = await supabase
        .from("djen_publicacoes" as any)
        .select("id", { count: "exact", head: true })
        .eq("status", "nova");
      if (error) return 0;
      return count || 0;
    },
  });
  return query.data || 0;
}
