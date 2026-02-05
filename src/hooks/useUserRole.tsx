import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

export function useUserRole() {
  const { user } = useAuth();
  const [isAdmin, setIsAdmin] = useState(false);
  const [approved, setApproved] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setIsAdmin(false);
      setApproved(false);
      setLoading(false);
      return;
    }

    const fetchRoleAndApproval = async () => {
      setLoading(true);
      try {
        // Check roles
        const { data: roles } = await supabase
          .from("user_roles")
          .select("role")
          .eq("user_id", user.id);

        const hasAdmin = roles?.some((r: any) => r.role === "admin") ?? false;
        setIsAdmin(hasAdmin);

        // Check approval status
        const { data: profile } = await supabase
          .from("profiles")
          .select("approved")
          .eq("user_id", user.id)
          .single();

        setApproved(profile?.approved ?? false);
      } catch {
        setIsAdmin(false);
        setApproved(false);
      } finally {
        setLoading(false);
      }
    };

    fetchRoleAndApproval();
  }, [user]);

  return { isAdmin, approved, loading };
}
