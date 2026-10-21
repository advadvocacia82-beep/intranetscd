import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";

export type WAAIConfig = {
  id?: string;
  user_id?: string;
  agent_id?: string | null;
  is_active: boolean;
  agent_name: string;
  purpose: string;
  communication_style: string;
  company_name?: string | null;
  company_description?: string | null;
  behavior_prompt?: string | null;
  use_emojis: boolean;
  sign_agent_name: boolean;
  split_long_messages: boolean;
  voice_response_enabled: boolean;
  elevenlabs_voice_id?: string | null;
  show_typing_indicator: boolean;
  response_delay_seconds: number;
  inactivity_timeout_minutes?: number | null;
  inactivity_message?: string | null;
  website_url?: string | null;
  auto_load_chat_history: boolean;
  include_advbox_context: boolean;
  include_internal_notes: boolean;
};

export type WAAIDoc = {
  id?: string;
  user_id?: string;
  agent_id?: string | null;
  title: string;
  content: string;
  content_type: "text" | "file" | "url";
  category: string;
  priority: "baixa" | "normal" | "alta" | "critica";
  file_name?: string | null;
  file_url?: string | null;
  status?: string;
};

export type WAAIIntent = {
  id?: string;
  user_id?: string;
  agent_id?: string | null;
  intent_name: string;
  trigger_phrases: string[];
  action_type: "message" | "transfer_to_human" | "schedule_appointment" | "send_link" | "tag_conversation" | "assign_to_user";
  action_value: string;
  is_active: boolean;
};

export function useWhatsAppAIConfig(agentId?: string | null) {
  const qc = useQueryClient();
  const { user } = useAuth();
  const uid = user?.id;
  const agentKey = agentId ?? null;

  const configQ = useQuery({
    queryKey: ["wa-ai-config", uid, agentKey],
    enabled: !!uid,
    queryFn: async () => {
      let q = supabase.from("whatsapp_ai_config").select("*").eq("user_id", uid!);
      q = agentKey ? q.eq("agent_id", agentKey) : q.is("agent_id", null);
      const { data, error } = await q.maybeSingle();
      if (error) throw error;
      return (data as any) as WAAIConfig | null;
    },
  });

  const docsQ = useQuery({
    queryKey: ["wa-ai-docs", uid, agentKey],
    enabled: !!uid,
    queryFn: async () => {
      let q = supabase.from("whatsapp_ai_training_docs").select("*").eq("user_id", uid!);
      q = agentKey ? q.eq("agent_id", agentKey) : q.is("agent_id", null);
      const { data, error } = await q.order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []) as any as WAAIDoc[];
    },
  });

  const intentsQ = useQuery({
    queryKey: ["wa-ai-intents", uid, agentKey],
    enabled: !!uid,
    queryFn: async () => {
      let q = supabase.from("whatsapp_ai_intents").select("*").eq("user_id", uid!);
      q = agentKey ? q.eq("agent_id", agentKey) : q.is("agent_id", null);
      const { data, error } = await q.order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []) as any as WAAIIntent[];
    },
  });

  const updateConfig = useMutation({
    mutationFn: async (patch: Partial<WAAIConfig>) => {
      if (!uid) throw new Error("Não autenticado");
      const existing = configQ.data;
      const payload: any = { ...patch, user_id: uid, agent_id: agentKey };
      if (existing?.id) {
        const { error } = await supabase.from("whatsapp_ai_config").update(payload).eq("id", existing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("whatsapp_ai_config").insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["wa-ai-config", uid, agentKey] });
      toast.success("Configuração salva");
    },
    onError: (e: any) => toast.error(e.message || "Erro ao salvar"),
  });

  const addDoc = useMutation({
    mutationFn: async (doc: Omit<WAAIDoc, "id" | "user_id">) => {
      if (!uid) throw new Error("Não autenticado");
      const { error } = await supabase.from("whatsapp_ai_training_docs").insert({
        ...doc, user_id: uid, agent_id: agentKey, status: "active",
      } as any);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["wa-ai-docs", uid, agentKey] });
      toast.success("Documento adicionado");
    },
    onError: (e: any) => toast.error(e.message),
  });

  const updateDoc = useMutation({
    mutationFn: async ({ id, ...patch }: Partial<WAAIDoc> & { id: string }) => {
      const { error } = await supabase.from("whatsapp_ai_training_docs").update(patch as any).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["wa-ai-docs", uid, agentKey] });
      toast.success("Documento atualizado");
    },
    onError: (e: any) => toast.error(e.message),
  });

  const deleteDoc = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("whatsapp_ai_training_docs").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["wa-ai-docs", uid, agentKey] });
      toast.success("Documento removido");
    },
  });

  const addIntent = useMutation({
    mutationFn: async (intent: Omit<WAAIIntent, "id" | "user_id">) => {
      if (!uid) throw new Error("Não autenticado");
      const { error } = await supabase.from("whatsapp_ai_intents").insert({
        ...intent, user_id: uid, agent_id: agentKey,
      } as any);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["wa-ai-intents", uid, agentKey] });
      toast.success("Intenção adicionada");
    },
    onError: (e: any) => toast.error(e.message),
  });

  const updateIntent = useMutation({
    mutationFn: async ({ id, ...patch }: Partial<WAAIIntent> & { id: string }) => {
      const { error } = await supabase.from("whatsapp_ai_intents").update(patch as any).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["wa-ai-intents", uid, agentKey] });
      toast.success("Intenção atualizada");
    },
    onError: (e: any) => toast.error(e.message),
  });

  const deleteIntent = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("whatsapp_ai_intents").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["wa-ai-intents", uid, agentKey] });
      toast.success("Intenção removida");
    },
  });

  return {
    config: configQ.data,
    docs: docsQ.data || [],
    intents: intentsQ.data || [],
    isLoading: configQ.isLoading || docsQ.isLoading || intentsQ.isLoading,
    updateConfig: updateConfig.mutateAsync,
    addDoc: addDoc.mutateAsync,
    updateDoc: updateDoc.mutateAsync,
    deleteDoc: deleteDoc.mutateAsync,
    addIntent: addIntent.mutateAsync,
    updateIntent: updateIntent.mutateAsync,
    deleteIntent: deleteIntent.mutateAsync,
  };
}
