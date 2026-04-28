import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

export interface SidebarAgent {
  id: string;
  name: string;
  is_active: boolean;
  is_public: boolean;
  owner_id: string | null;
}

/**
 * Subscribes to intranet_agents in realtime and returns the list of agents
 * that the current user is allowed to see in the sidebar (public OR own).
 */
export function useSidebarAgents() {
  const { user } = useAuth();
  const [agents, setAgents] = useState<SidebarAgent[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    const load = async () => {
      const { data, error } = await supabase
        .from("intranet_agents")
        .select("id,name,is_active,is_public,owner_id")
        .eq("is_active", true)
        .order("name");
      if (!active) return;
      if (!error && data) {
        setAgents(
          data.filter((a: any) => a.is_public || a.owner_id === user?.id) as SidebarAgent[]
        );
      }
      setLoading(false);
    };
    load();

    const channel = supabase
      .channel("intranet_agents_sidebar")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "intranet_agents" },
        () => load()
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [user?.id]);

  return { agents, loading };
}
