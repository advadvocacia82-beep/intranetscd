import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

export interface AgentConfig {
  id: string;
  agente_id: string;
  user_id: string;
  horario_inicio: string;
  horario_fim: string;
  dias_atendimento: string[];
  duracao_consulta: number;
  endereco_escritorio: string | null;
  created_at: string;
  updated_at: string;
}

export function useAgentConfig(agentId: string | null) {
  const { user } = useAuth();

  const query = useQuery({
    queryKey: ["agent-config", agentId],
    queryFn: async () => {
      if (!agentId || !user) return null;
      const { data } = await supabase
        .from("agent_config")
        .select("*")
        .eq("agente_id", agentId)
        .eq("user_id", user.id)
        .maybeSingle();
      return data as AgentConfig | null;
    },
    enabled: !!agentId && !!user,
  });

  return query;
}

export function useSaveAgentConfig() {
  const { user } = useAuth();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async (params: {
      agente_id: string;
      horario_inicio?: string;
      horario_fim?: string;
      dias_atendimento?: string[];
      duracao_consulta?: number;
      endereco_escritorio?: string | null;
    }) => {
      if (!user) throw new Error("Not authenticated");
      const { agente_id, ...rest } = params;

      const { data: existing } = await supabase
        .from("agent_config")
        .select("id")
        .eq("agente_id", agente_id)
        .eq("user_id", user.id)
        .maybeSingle();

      if (existing) {
        const { error } = await supabase
          .from("agent_config")
          .update(rest)
          .eq("id", existing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("agent_config")
          .insert({ agente_id, user_id: user.id, ...rest });
        if (error) throw error;
      }
    },
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ["agent-config", vars.agente_id] });
    },
  });
}

export function useConversasComAgente(agentId: string | null) {
  return useQuery({
    queryKey: ["conversas-com-agente", agentId],
    queryFn: async () => {
      if (!agentId) return 0;
      const { count } = await supabase
        .from("whatsapp_conversations")
        .select("id", { count: "exact", head: true })
        .eq("agent_id", agentId)
        .eq("ai_disabled", false);
      return count || 0;
    },
    enabled: !!agentId,
  });
}
