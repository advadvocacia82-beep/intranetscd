import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useUserRole } from "@/hooks/useUserRole";

export type FinancialRole = "none" | "viewer" | "operator" | "manager";

export function useFinancialAccess() {
  const { user } = useAuth();
  const { isAdmin } = useUserRole();

  const { data, isLoading } = useQuery({
    queryKey: ["financial_access", user?.id],
    queryFn: async () => {
      if (!user) return { hasAccess: false, role: "none" as FinancialRole };

      // Admin always has full access
      if (isAdmin) return { hasAccess: true, role: "manager" as FinancialRole };

      const { data: perm } = await supabase
        .from("financial_permissions")
        .select("financial_access, financial_role")
        .eq("user_id", user.id)
        .maybeSingle();

      if (perm?.financial_access && perm.financial_role !== "none") {
        return { hasAccess: true, role: perm.financial_role as FinancialRole };
      }

      return { hasAccess: false, role: "none" as FinancialRole };
    },
    enabled: !!user,
    staleTime: 30_000,
  });

  return {
    hasFinancialAccess: isAdmin || (data?.hasAccess ?? false),
    financialRole: isAdmin ? "manager" as FinancialRole : (data?.role ?? "none" as FinancialRole),
    loading: isLoading,
    // Permission helpers
    canView: isAdmin || (data?.hasAccess && data.role !== "none"),
    canEdit: isAdmin || (data?.hasAccess && ["operator", "manager"].includes(data?.role ?? "")),
    canDelete: isAdmin || (data?.hasAccess && data?.role === "manager"),
    canExport: isAdmin || (data?.hasAccess && ["operator", "manager"].includes(data?.role ?? "")),
  };
}
