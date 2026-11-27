import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";

// ---- Types ----
export interface WConversation {
  id: string;
  user_id: string;
  contact_phone: string;
  contact_name: string | null;
  contact_lid: string | null;
  last_message_at: string | null;
  unread_count: number;
  lead_id: string | null;
  channel: string;
  channel_user_id: string | null;
  channel_page_id: string | null;
  profile_picture_url: string | null;
  ai_disabled: boolean;
  is_favorite: boolean;
  is_pinned?: boolean;
  is_archived?: boolean;
  is_muted_until?: string | null;
  is_new_contact?: boolean;
  agent_id: string | null;
  lead_status: string;
  last_message: string | null;
  created_at: string;
  updated_at: string;
  conversation_state?: Record<string, any> | null;
  is_group?: boolean;
  sector?: string | null;
  zapi_instance_id?: string | null;
  canonical_chat_id?: string | null;
  merged_into_id?: string | null;
  hidden_due_to_merge?: boolean;
}

export const LEAD_STATUS_OPTIONS = [
  { value: "novo", label: "Novo", color: "bg-gray-500" },
  { value: "lead", label: "Lead", color: "bg-blue-500" },
  { value: "qualificado", label: "Qualificado", color: "bg-purple-500" },
  { value: "em_negociacao", label: "Em Negociação", color: "bg-yellow-500" },
  { value: "cliente", label: "Cliente", color: "bg-green-500" },
  { value: "fechado", label: "Fechado", color: "bg-emerald-600" },
  { value: "perdido", label: "Perdido", color: "bg-red-500" },
] as const;

export function useUpdateLeadStatus() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      conversationId,
      lead_status,
      contactName,
      contactPhone,
    }: {
      conversationId: string;
      lead_status: string;
      contactName?: string | null;
      contactPhone: string;
    }) => {
      // Update conversation lead_status
      const { error } = await supabase
        .from("whatsapp_conversations")
        .update({ lead_status })
        .eq("id", conversationId);
      if (error) throw error;

      // Auto-create CRM oportunidade when classifying as lead or higher
      if (
        ["lead", "qualificado", "em_negociacao", "cliente", "fechado"].includes(
          lead_status,
        ) &&
        user
      ) {
        const { data: existing } = await supabase
          .from("crm_oportunidades")
          .select("id")
          .eq("nome", contactPhone)
          .maybeSingle();

        if (!existing) {
          // Find or create a CRM client first
          let clienteId: string | null = null;
          const { data: existingCliente } = await supabase
            .from("crm_clientes")
            .select("id")
            .eq("telefone", contactPhone)
            .maybeSingle();

          if (existingCliente) {
            clienteId = existingCliente.id;
          } else {
            const { data: newCliente } = await supabase
              .from("crm_clientes")
              .insert({
                nome: contactName || contactPhone,
                telefone: contactPhone,
                created_by: user.id,
                status: "ativo",
              })
              .select("id")
              .single();
            clienteId = newCliente?.id || null;
          }

          if (clienteId) {
            const statusMap: Record<string, string> = {
              lead: "prospeccao",
              qualificado: "qualificacao",
              em_negociacao: "negociacao",
              cliente: "fechado_ganho",
              fechado: "fechado_ganho",
            };
            await supabase.from("crm_oportunidades").insert({
              cliente_id: clienteId,
              nome: contactName || contactPhone,
              responsavel_id: user.id,
              status: statusMap[lead_status] || "prospeccao",
            });
          }
        }
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["whatsapp_conversations"] });
      queryClient.invalidateQueries({ queryKey: ["crm-oportunidades"] });
      toast({ title: "Status atualizado!" });
    },
    onError: (err: any) => {
      toast({
        title: "Erro ao atualizar status",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

export interface WMessage {
  id: string;
  conversation_id: string;
  user_id: string;
  message_type: string;
  content: string;
  is_from_contact: boolean;
  is_ai_response: boolean;
  zapi_message_id: string | null;
  status: string;
  channel: string | null;
  channel_message_id: string | null;
  created_at: string;
  replied_to_id?: string | null;
  is_starred?: boolean;
  delivered_at?: string | null;
  read_at?: string | null;
  media_url?: string | null;
  media_mime?: string | null;
  group_sender_name?: string | null;
  group_sender_phone?: string | null;
  webhook_received_at?: string | null;
  persisted_at?: string | null;
  provider_timestamp?: string | null;
  zapi_instance_id?: string | null;
  sector?: string | null;
}

const MESSAGE_PAGE_SIZE = 1000;

export async function fetchCompleteWhatsAppHistory(conversationId: string) {
  const pages: WMessage[][] = [];
  for (let from = 0; ; from += MESSAGE_PAGE_SIZE) {
    const { data, error } = await supabase
      .from("whatsapp_messages")
      .select("*")
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, from + MESSAGE_PAGE_SIZE - 1);
    if (error) throw error;
    const page = (data || []) as WMessage[];
    pages.push(page);
    if (page.length < MESSAGE_PAGE_SIZE) break;
  }
  const unique = new Map<string, WMessage>();
  pages.flat().forEach((message) => unique.set(message.id, message));
  return [...unique.values()].sort((a, b) =>
    a.created_at === b.created_at
      ? a.id.localeCompare(b.id)
      : new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
  );
}

export function mergeWhatsAppMessagePages(...pages: WMessage[][]) {
  const unique = new Map<string, WMessage>();
  pages.flat().forEach((message) => unique.set(message.id, message));
  return [...unique.values()].sort((a, b) =>
    a.created_at === b.created_at
      ? a.id.localeCompare(b.id)
      : new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
  );
}

export interface WContact {
  id: string;
  user_id: string;
  phone: string;
  name: string | null;
  lid: string | null;
  email: string | null;
  tags: string[];
  notes: string | null;
  bot_disabled: boolean;
  profile_picture_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface WhatsappAgent {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  zapi_instance_id: string | null;
  zapi_token: string | null;
  zapi_client_token: string | null;
  phone_number: string | null;
  is_default: boolean;
  is_active: boolean;
  webhook_configured: boolean;
  created_at: string;
  updated_at: string;
}

export interface WhatsAppAIPackAgent {
  id: string;
  instance_agent_id: string;
  sector: "atendimento" | "comercial" | string;
  name: string;
  description: string | null;
  modelo: string;
  temperatura: number;
  system_prompt: string;
  is_active: boolean;
  is_public: boolean;
  agent_color: string | null;
  created_at: string;
  updated_at: string;
}

export interface AiConfig {
  id: string;
  user_id: string;
  agent_id: string | null;
  agent_name: string;
  is_active: boolean;
  purpose: string;
  communication_style: string;
  company_name: string | null;
  company_description: string | null;
  behavior_prompt: string | null;
  restrict_topics: boolean;
  use_emojis: boolean;
  sign_agent_name: boolean;
  split_long_messages: boolean;
  allow_reminders: boolean;
  smart_training_search: boolean;
  voice_response_enabled: boolean;
  elevenlabs_voice_id: string | null;
  elevenlabs_enabled: boolean;
  response_delay_seconds: number;
  show_typing_indicator: boolean;
  inactivity_timeout_minutes: number | null;
  inactivity_action: string | null;
  inactivity_message: string | null;
  website_url: string | null;
  ai_model: string | null;
  temperature: number | null;
  max_tokens: number | null;
  initial_message: string | null;
  mode: string | null;
  working_hours_enabled: boolean | null;
  working_hours_start: string | null;
  working_hours_end: string | null;
  working_days: string | null;
  out_of_hours_message: string | null;
}

export interface TrainingDoc {
  id: string;
  user_id: string;
  agent_id: string | null;
  title: string;
  content: string;
  content_type: string;
  file_name: string | null;
  file_url: string | null;
  status: string;
  created_at: string;
}

export interface AiIntent {
  id: string;
  user_id: string;
  agent_id: string | null;
  intent_name: string;
  description: string | null;
  trigger_phrases: string[];
  action_type: string;
  action_value: string;
  is_active: boolean;
  created_at: string;
}

export interface MessageTemplate {
  id: string;
  user_id: string;
  name: string;
  content: string | null;
  template_type: string;
  category: string;
  file_type: string;
  file_url: string | null;
  file_name: string | null;
  created_at: string;
  updated_at: string;
}

export interface QuickResponse {
  id: string;
  user_id: string;
  shortcut: string;
  content: string;
  created_at: string;
}

export interface ScheduledMessage {
  id: string;
  user_id: string;
  conversation_id: string;
  content: string;
  scheduled_at: string;
  status: string;
  sent_at: string | null;
  error_message: string | null;
  created_at: string;
}

// ---- Agents ----
export function useAgents() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ["whatsapp_agents", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("whatsapp_agents")
        .select("*")
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data || []) as WhatsappAgent[];
    },
    enabled: !!user,
  });

  const createAgent = useMutation({
    mutationFn: async (agent: Partial<WhatsappAgent> & { name: string }) => {
      // Não copia credenciais Z-API de outro agente: isso podia fazer uma conta usar a instância da outra.
      const zapiData: Partial<WhatsappAgent> = {};
      const { data, error } = await supabase
        .from("whatsapp_agents")
        .insert({ ...zapiData, ...agent, user_id: user!.id })
        .select()
        .single();
      if (error) throw error;
      return data as WhatsappAgent;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["whatsapp_agents"] });
      toast({ title: "Agente criado!" });
    },
  });

  const updateAgent = useMutation({
    mutationFn: async ({
      id,
      ...updates
    }: Partial<WhatsappAgent> & { id: string }) => {
      const { error } = await supabase
        .from("whatsapp_agents")
        .update(updates)
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["whatsapp_agents"] });
      toast({ title: "Agente atualizado!" });
    },
  });

  const deleteAgent = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("whatsapp_agents")
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["whatsapp_agents"] });
      toast({ title: "Agente excluído!" });
    },
  });

  return { ...query, createAgent, updateAgent, deleteAgent };
}

export function useWhatsAppAIPackAgents(sector?: "atendimento" | "comercial") {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ["whatsapp_ai_agents_pack", sector],
    queryFn: async () => {
      let q = supabase
        .from("whatsapp_ai_agents_pack")
        .select(
          "id,instance_agent_id,sector,name,description,modelo,temperatura,system_prompt,is_active,is_public,agent_color,created_at,updated_at",
        )
        .order("org_position", { ascending: true })
        .order("created_at", { ascending: true });
      if (sector) q = q.eq("sector", sector);
      const { data, error } = await q;
      if (error) throw error;
      return (data || []) as WhatsAppAIPackAgent[];
    },
    enabled: !!user,
    staleTime: 30 * 1000,
  });

  useEffect(() => {
    if (!user) return;
    const channel = supabase
      .channel(`whatsapp_ai_agents_pack_${sector || "all"}_${crypto.randomUUID()}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "whatsapp_ai_agents_pack" },
        () => {
          queryClient.invalidateQueries({
            queryKey: ["whatsapp_ai_agents_pack"],
          });
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, queryClient, sector]);

  const toggleAgent = useMutation({
    mutationFn: async ({
      id,
      is_active,
    }: {
      id: string;
      is_active: boolean;
    }) => {
      const { error } = await supabase
        .from("whatsapp_ai_agents_pack")
        .update({ is_active })
        .eq("id", id);
      if (error) throw error;
    },
    onMutate: async ({ id, is_active }) => {
      await queryClient.cancelQueries({
        queryKey: ["whatsapp_ai_agents_pack"],
      });
      queryClient.setQueriesData(
        { queryKey: ["whatsapp_ai_agents_pack"] },
        (old: any) =>
          Array.isArray(old)
            ? old.map((a) => (a.id === id ? { ...a, is_active } : a))
            : old,
      );
    },
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["whatsapp_ai_agents_pack"] }),
    onError: (err: any) => {
      queryClient.invalidateQueries({ queryKey: ["whatsapp_ai_agents_pack"] });
      toast({
        title: "Erro ao alterar agente",
        description:
          err?.message ||
          "Verifique se seu perfil tem permissão de administrador.",
        variant: "destructive",
      });
    },
  });

  return { ...query, toggleAgent };
}

// ---- Conversations ----
export function useConversations(sector: "atendimento" | "comercial", channel = "whatsapp") {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ["whatsapp_conversations", sector, user?.id],
    queryFn: async () => {
      // Paginação completa — whatsapp_conversations cresce >1000 (cap silencioso PostgREST)
      const { fetchAllPaginated } = await import("@/lib/supabase-paginate");
      const data = await fetchAllPaginated((from, to) => {
        let q = supabase
          .from("whatsapp_conversations")
          .select("*")
          .order("last_message_at", { ascending: false, nullsFirst: false })
          .order("id", { ascending: true }) // desempate: sem isso, linhas somem/repetem entre páginas
          .range(from, to);
        q = q.eq("sector", sector).eq("channel", channel);
        q = q.or("hidden_due_to_merge.is.null,hidden_due_to_merge.eq.false");
        return q as any;
      });

      // Remove duplicatas por id (garantia extra contra repetição entre páginas).
      const convs = Array.from(new Map(((data || []) as WConversation[]).map((c) => [c.id, c])).values());

      // Enriquecer com nomes/fotos da tabela whatsapp_contacts para conversas incompletas
      const missingProfilePhones = convs
        .filter(
          (c) => (!c.contact_name || !c.profile_picture_url) && c.contact_phone,
        )
        .map((c) => c.contact_phone);

      if (missingProfilePhones.length > 0) {
        // Em lotes: milhares de telefones numa única consulta estouram o tamanho da URL e o erro era ignorado.
        const contacts: Array<{ phone: string; name: string | null; profile_picture_url: string | null }> = [];
        const uniquePhones = Array.from(new Set(missingProfilePhones));
        for (let i = 0; i < uniquePhones.length; i += 150) {
          const { data: part, error: partErr } = await supabase
            .from("whatsapp_contacts")
            .select("phone, name, profile_picture_url")
            .in("phone", uniquePhones.slice(i, i + 150));
          if (partErr) { console.warn("[useConversations] enriquecimento de contatos falhou", partErr.message); continue; }
          contacts.push(...((part || []) as any[]));
        }

        if (contacts?.length) {
          const contactMap: Record<
            string,
            { name?: string | null; profile_picture_url?: string | null }
          > = {};
          contacts.forEach((c) => {
            contactMap[c.phone] = c;
          });
          return convs.map((c) => {
            const contact = contactMap[c.contact_phone];
            if (!contact) return c;
            return {
              ...c,
              contact_name: c.contact_name || contact.name || null,
              profile_picture_url:
                c.profile_picture_url || contact.profile_picture_url || null,
            };
          });
        }
      }

      return convs;
    },
    enabled: !!user,
    staleTime: 10 * 1000,
    refetchInterval: 60_000,
  });

  // Realtime
  useEffect(() => {
    if (!user) return;
    const channel_sub = supabase
      .channel(`whatsapp_conversations_${sector}_${user.id}_${crypto.randomUUID()}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "whatsapp_conversations",
          filter: `sector=eq.${sector}`,
        },
        (payload: any) => {
          if (payload.eventType === "DELETE") {
            const deleted = payload.old as Partial<WConversation>;
            queryClient.setQueryData(
              ["whatsapp_conversations", sector, user.id],
              (old: any) =>
                Array.isArray(old)
                  ? old.filter((c) => c.id !== deleted.id)
                  : old,
            );
            return;
          }
          const row = payload.new as WConversation & { hidden_due_to_merge?: boolean | null };
          // Conversa mesclada (oculta) ou de outro canal nunca entra na lista; se já estava, sai.
          if (row.hidden_due_to_merge || (row as any).channel !== channel) {
            queryClient.setQueryData(
              ["whatsapp_conversations", sector, user.id],
              (old: any) => (Array.isArray(old) ? old.filter((c) => c.id !== row.id) : old),
            );
            return;
          }
          // Campos nulos do payload não podem apagar nome/foto já enriquecidos.
          const rowSemNulos = Object.fromEntries(Object.entries(row).filter(([, v]) => v !== null && v !== undefined));
          queryClient.setQueryData(
            ["whatsapp_conversations", sector, user.id],
            (old: any) => {
              if (!Array.isArray(old)) return old;
              const exists = old.some((c) => c.id === row.id);
              const next = exists
                ? old.map((c) => (c.id === row.id ? { ...c, ...rowSemNulos, unread_count: row.unread_count ?? c.unread_count } : c))
                : [row, ...old];
              return next.sort(
                (a, b) =>
                  new Date(b.last_message_at || 0).getTime() -
                  new Date(a.last_message_at || 0).getTime(),
              );
            },
          );
        },
      )
      .subscribe((status) => {
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          queryClient.invalidateQueries({ queryKey: ["whatsapp_conversations", sector, user.id] });
        }
      });

    const recover = () => {
      if (document.visibilityState === "visible" && navigator.onLine) {
        queryClient.invalidateQueries({ queryKey: ["whatsapp_conversations", sector, user.id] });
      }
    };
    window.addEventListener("online", recover);
    document.addEventListener("visibilitychange", recover);
    return () => {
      window.removeEventListener("online", recover);
      document.removeEventListener("visibilitychange", recover);
      supabase.removeChannel(channel_sub);
    };
  }, [user, queryClient, sector]);

  return query;
}

export function useMessages(conversationId: string | null) {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ["whatsapp_messages", conversationId],
    queryFn: async () => {
      if (!conversationId) return [];
      const { data, error } = await supabase
        .from("whatsapp_messages")
        .select("*")
        .eq("conversation_id", conversationId)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(MESSAGE_PAGE_SIZE);
      if (error) throw error;
      const recent = ((data || []) as WMessage[]).reverse();
      if (recent.length === MESSAGE_PAGE_SIZE) {
        void fetchCompleteWhatsAppHistory(conversationId)
          .then((complete) => {
            queryClient.setQueryData(
              ["whatsapp_messages", conversationId],
              (current: WMessage[] | undefined) => mergeWhatsAppMessagePages(current || [], complete),
            );
          })
          .catch((historyError) => console.error("Falha ao completar histórico do WhatsApp", historyError));
      }
      return recent;
    },
    enabled: !!conversationId && !!user,
    staleTime: 0,
    refetchOnMount: true,
    refetchInterval: false,
  });

  // Realtime — escuta INSERT e UPDATE para refletir status em tempo real
  useEffect(() => {
    if (!conversationId || !user) return;
    const ch = supabase
      .channel(`whatsapp_messages_${conversationId}_${user.id}_${crypto.randomUUID()}`)
      .on(
        "postgres_changes",
        {
          event: "*", // INSERT + UPDATE + DELETE
          schema: "public",
          table: "whatsapp_messages",
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload: any) => {
          if (payload.eventType === "INSERT" && payload.new) {
            const msg = payload.new as WMessage;
            const shouldAutoRead =
              msg.is_from_contact &&
              !msg.read_at &&
              document.visibilityState === "visible" &&
              document.hasFocus();
            if (shouldAutoRead) {
              const now = new Date().toISOString();
              supabase
                .from("whatsapp_messages")
                .update({ read_at: now, status: "read" })
                .eq("id", msg.id)
                .then(() => null);
              supabase
                .from("whatsapp_conversations")
                .update({
                  unread_count: 0,
                  is_new_contact: false,
                  updated_at: now,
                })
                .eq("id", conversationId)
                .then(() => null);
              msg.read_at = now;
              msg.status = "read";
            }
            queryClient.setQueryData(
              ["whatsapp_messages", conversationId],
              (old: WMessage[] | undefined) => {
                const current = old || [];
                if (current.some((m) => m.id === msg.id)) return current;
                return [...current, msg].sort(
                  (a, b) => String(a.created_at).localeCompare(String(b.created_at)) || String(a.id).localeCompare(String(b.id)),
                );
              },
            );
            queryClient.setQueriesData(
              { queryKey: ["whatsapp_conversations"] },
              (old: any) => {
                if (!Array.isArray(old)) return old;
                return old
                  .map((c) =>
                    c.id === conversationId
                      ? {
                          ...c,
                          // Mensagem antiga (importada pelo histórico) não pode rebaixar a "última mensagem".
                          ...(!c.last_message_at || String(msg.created_at) >= String(c.last_message_at)
                            ? { last_message: msg.content, last_message_at: msg.created_at }
                            : {}),
                          // O contador de não lidas vem do UPDATE da conversa (servidor): somar aqui contava em dobro.
                          unread_count: shouldAutoRead ? 0 : c.unread_count,
                          is_new_contact: shouldAutoRead
                            ? false
                            : msg.is_from_contact
                              ? true
                              : c.is_new_contact,
                        }
                      : c,
                  )
                  .sort(
                    (a, b) =>
                      new Date(b.last_message_at || 0).getTime() -
                      new Date(a.last_message_at || 0).getTime(),
                  );
              },
            );
          } else if (payload.eventType === "UPDATE" && payload.new) {
            queryClient.setQueryData(
              ["whatsapp_messages", conversationId],
              (old: WMessage[] | undefined) =>
                (old || []).map((m) =>
                  m.id === payload.new.id ? { ...m, ...payload.new } : m,
                ),
            );
          } else {
            queryClient.invalidateQueries({
              queryKey: ["whatsapp_messages", conversationId],
            });
          }
        },
      )
      .subscribe((status) => {
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          queryClient.invalidateQueries({ queryKey: ["whatsapp_messages", conversationId] });
        }
      });

    const recover = () => {
      if (document.visibilityState === "visible" && navigator.onLine) {
        queryClient.invalidateQueries({ queryKey: ["whatsapp_messages", conversationId] });
      }
    };
    window.addEventListener("online", recover);
    document.addEventListener("visibilitychange", recover);
    return () => {
      window.removeEventListener("online", recover);
      document.removeEventListener("visibilitychange", recover);
      supabase.removeChannel(ch);
    };
  }, [conversationId, user, queryClient]);

  return query;
}

export function useMarkAsRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (conversationId: string) => {
      const now = new Date().toISOString();
      await supabase
        .from("whatsapp_messages")
        .update({ read_at: now, status: "read" })
        .eq("conversation_id", conversationId)
        .eq("is_from_contact", true)
        .is("read_at", null);
      await supabase
        .from("whatsapp_conversations")
        .update({ unread_count: 0, is_new_contact: false, updated_at: now })
        .eq("id", conversationId);
    },
    onMutate: async (conversationId) => {
      await queryClient.cancelQueries({ queryKey: ["whatsapp_conversations"] });
      queryClient.setQueriesData(
        { queryKey: ["whatsapp_conversations"] },
        (old: any) =>
          Array.isArray(old)
            ? old.map((c) =>
                c.id === conversationId
                  ? { ...c, unread_count: 0, is_new_contact: false }
                  : c,
              )
            : old,
      );
      queryClient.setQueryData(
        ["whatsapp_messages", conversationId],
        (old: WMessage[] | undefined) =>
          (old || []).map((m) =>
            m.is_from_contact && !m.read_at
              ? { ...m, read_at: new Date().toISOString(), status: "read" }
              : m,
          ),
      );
    },
    onSuccess: (_, conversationId) => {
      queryClient.invalidateQueries({ queryKey: ["whatsapp_conversations"] });
      queryClient.invalidateQueries({
        queryKey: ["whatsapp_messages", conversationId],
      });
    },
  });
}

export function useToggleFavorite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      is_favorite,
    }: {
      id: string;
      is_favorite: boolean;
    }) => {
      await supabase
        .from("whatsapp_conversations")
        .update({ is_favorite })
        .eq("id", id);
    },
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["whatsapp_conversations"] }),
  });
}

/**
 * Liga/desliga a IA numa conversa.
 * - qualquer sector diferente de 'atendimento' (comercial, chamadas legadas sem sector): comportamento legado (grava só ai_disabled).
 * - sector 'atendimento' (Escritório): "ligar" = opt-in explícito em conversation_state.ai_opt_in;
 *   a IA nunca responde sem ele. Desligar grava ai_opt_in=false.
 */
export function useToggleAiDisabled() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      ai_disabled,
      sector,
      currentState,
      userId,
    }: {
      id: string;
      ai_disabled: boolean;
      sector?: string | null;
      currentState?: Record<string, unknown> | null;
      userId?: string | null;
    }) => {
      if (sector !== "atendimento") {
        const { error } = await supabase
          .from("whatsapp_conversations")
          .update({ ai_disabled })
          .eq("id", id);
        if (error) throw error;
        return { id, ai_disabled };
      }
      // Relê o estado atual para não sobrescrever chaves gravadas por outros processos (handoff, trava).
      const { data: cur } = await supabase
        .from("whatsapp_conversations")
        .select("conversation_state")
        .eq("id", id)
        .maybeSingle();
      const base = ((cur?.conversation_state as Record<string, unknown>) ?? currentState ?? {}) as Record<string, unknown>;
      const uid = userId ?? (await supabase.auth.getUser()).data.user?.id ?? null;
      const nextState: Record<string, unknown> = ai_disabled
        ? { ...base, ai_opt_in: false }
        : {
            ...base,
            ai_opt_in: true,
            ai_opt_in_by: uid,
            ai_opt_in_at: new Date().toISOString(),
            // Ligar de novo encerra um handoff anterior pedido pela própria IA.
            needs_human_attention: false,
          };
      const { error } = await supabase
        .from("whatsapp_conversations")
        .update({ ai_disabled: ai_disabled ? true : false, conversation_state: nextState as any })
        .eq("id", id);
      if (error) throw error;
      return { id, ai_disabled };
    },
    onMutate: async ({ id, ai_disabled, sector, currentState, userId }) => {
      await queryClient.cancelQueries({ queryKey: ["whatsapp_conversations"] });
      const snapshots = queryClient.getQueriesData({ queryKey: ["whatsapp_conversations"] });
      queryClient.setQueriesData(
        { queryKey: ["whatsapp_conversations"] },
        (old: any) =>
          Array.isArray(old)
            ? old.map((c) => {
                if (c.id !== id) return c;
                if (sector !== "atendimento") return { ...c, ai_disabled };
                const base = (c.conversation_state ?? currentState ?? {}) as Record<string, unknown>;
                return {
                  ...c,
                  ai_disabled,
                  conversation_state: ai_disabled
                    ? { ...base, ai_opt_in: false }
                    : { ...base, ai_opt_in: true, ai_opt_in_by: userId ?? null, ai_opt_in_at: new Date().toISOString(), needs_human_attention: false },
                };
              })
            : old,
      );
      return { snapshots };
    },
    onSuccess: (_d, vars) => {
      queryClient.invalidateQueries({ queryKey: ["whatsapp_conversations"] });
      toast({
        title: vars.sector !== "atendimento"
          ? "IA da conversa atualizada"
          : vars.ai_disabled
            ? "IA desligada nesta conversa"
            : "IA ligada nesta conversa",
      });
    },
    onError: (e: any, _vars, ctx: any) => {
      // Rollback da atualização otimista
      for (const [key, data] of ctx?.snapshots ?? []) queryClient.setQueryData(key, data);
      queryClient.invalidateQueries({ queryKey: ["whatsapp_conversations"] });
      toast({
        title: "Erro ao alterar IA da conversa",
        description: e?.message || "Verifique a permissão do usuário.",
        variant: "destructive",
      });
    },
  });
}

export function useSetConversationAgent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      agent_id,
    }: {
      id: string;
      agent_id: string | null;
    }) => {
      await supabase
        .from("whatsapp_conversations")
        .update({ agent_id })
        .eq("id", id);
    },
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["whatsapp_conversations"] }),
  });
}

// ---- Conversation actions (Onda 5) ----
export function useConversationActions() {
  const queryClient = useQueryClient();
  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["whatsapp_conversations"] });

  const update = (updates: Record<string, any>) =>
    useMutation({
      mutationFn: async (id: string) => {
        const { error } = await supabase
          .from("whatsapp_conversations")
          .update(updates)
          .eq("id", id);
        if (error) throw error;
      },
      onSuccess: invalidate,
    });

  return {
    markRead: useMutation({
      mutationFn: async (id: string) => {
        const { error } = await supabase
          .from("whatsapp_conversations")
          .update({ unread_count: 0 })
          .eq("id", id);
        if (error) throw error;
      },
      onSuccess: () => {
        invalidate();
        toast({ title: "Marcada como lida" });
      },
    }),
    markUnread: useMutation({
      mutationFn: async (id: string) => {
        const { error } = await supabase
          .from("whatsapp_conversations")
          .update({ unread_count: 1 })
          .eq("id", id);
        if (error) throw error;
      },
      onSuccess: () => {
        invalidate();
        toast({ title: "Marcada como não lida" });
      },
    }),
    togglePin: useMutation({
      mutationFn: async ({
        id,
        is_pinned,
      }: {
        id: string;
        is_pinned: boolean;
      }) => {
        const { error } = await supabase
          .from("whatsapp_conversations")
          .update({ is_pinned })
          .eq("id", id);
        if (error) throw error;
      },
      onSuccess: () => {
        invalidate();
        toast({ title: "Conversa atualizada" });
      },
    }),
    mute8h: useMutation({
      mutationFn: async (id: string) => {
        const until = new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString();
        const { error } = await supabase
          .from("whatsapp_conversations")
          .update({ is_muted_until: until })
          .eq("id", id);
        if (error) throw error;
      },
      onSuccess: () => {
        invalidate();
        toast({ title: "Silenciada por 8h" });
      },
    }),
    unmute: useMutation({
      mutationFn: async (id: string) => {
        const { error } = await supabase
          .from("whatsapp_conversations")
          .update({ is_muted_until: null })
          .eq("id", id);
        if (error) throw error;
      },
      onSuccess: invalidate,
    }),
    archive: useMutation({
      mutationFn: async ({
        id,
        is_archived,
      }: {
        id: string;
        is_archived: boolean;
      }) => {
        const { error } = await supabase
          .from("whatsapp_conversations")
          .update({ is_archived })
          .eq("id", id);
        if (error) throw error;
      },
      onSuccess: () => {
        invalidate();
        toast({ title: "Conversa arquivada" });
      },
    }),
    deleteConv: useMutation({
      mutationFn: async (id: string) => {
        const { error } = await supabase
          .from("whatsapp_conversations")
          .delete()
          .eq("id", id);
        if (error) throw error;
      },
      onSuccess: () => {
        invalidate();
        toast({ title: "Conversa excluída" });
      },
    }),
    clearNew: useMutation({
      mutationFn: async (id: string) => {
        await supabase
          .from("whatsapp_conversations")
          .update({ is_new_contact: false })
          .eq("id", id);
      },
      onSuccess: invalidate,
    }),
  };
}

export function useToggleMessageStar() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      is_starred,
      conversationId,
    }: {
      id: string;
      is_starred: boolean;
      conversationId: string;
    }) => {
      const { error } = await supabase
        .from("whatsapp_messages")
        .update({ is_starred })
        .eq("id", id);
      if (error) throw error;
      return conversationId;
    },
    onSuccess: (conversationId) =>
      queryClient.invalidateQueries({
        queryKey: ["whatsapp_messages", conversationId],
      }),
  });
}

// ---- Apagar mensagem (Z-API + local) ----
export function useDeleteMessage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (params: {
      messageId: string;
      conversationId: string;
      sector?: "atendimento" | "comercial";
    }) => {
      if (!params.sector) throw new Error("Conta de WhatsApp (setor) não informada.");
      const { data, error } = await supabase.functions.invoke("zapi-delete-message", {
        body: { messageId: params.messageId, sector: params.sector },
      });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);
      return data;
    },
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ["whatsapp_messages", vars.conversationId] });
      queryClient.invalidateQueries({ queryKey: ["whatsapp_conversations"] });
      toast({ title: "Mensagem apagada" });
    },
    onError: (err: any) =>
      toast({ title: "Erro ao apagar mensagem", description: err.message, variant: "destructive" }),
  });
}

// ---- Send Message ----
export function useSendMessage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (params: {
      conversationId: string;
      phone: string;
      lid?: string | null;
      content: string;
      messageType?: string;
      fileBase64?: string;
      fileUrl?: string;
      fileName?: string;
      sector?: "atendimento" | "comercial";
    }) => {
      // Nunca assumir a conta: sem setor, a mensagem poderia sair pelo número errado.
      if (!params.sector) throw new Error("Conta de WhatsApp (setor) não informada. Recarregue a tela e tente de novo.");
      const { data, error } = await supabase.functions.invoke(
        "zapi-send-message",
        {
          body: {
            conversationId: params.conversationId,
            phone: params.phone,
            lid: params.lid,
            content: params.content,
            messageType: params.messageType || "text",
            fileBase64: params.fileBase64,
            fileUrl: params.fileUrl,
            fileName: params.fileName,
            userId: user?.id,
            sector: params.sector,
          },
        },
      );
      if (error) throw error;
      // A função pode responder 200 com {success:false}: isso é falha, não envio.
      if ((data as any)?.success === false || (data as any)?.error) {
        throw new Error(String((data as any)?.error || (data as any)?.message || "Envio não confirmado pelo WhatsApp."));
      }
      return data;
    },
    onMutate: async (vars) => {
      await queryClient.cancelQueries({ queryKey: ["whatsapp_messages", vars.conversationId] });
      const optimisticId = `sending-${crypto.randomUUID()}`;
      const optimistic: WMessage = {
        id: optimisticId,
        conversation_id: vars.conversationId,
        user_id: user?.id || "",
        message_type: vars.messageType || "text",
        content: vars.content || vars.fileName || "",
        is_from_contact: false,
        is_ai_response: false,
        zapi_message_id: null,
        status: "sending",
        channel: "whatsapp",
        channel_message_id: null,
        created_at: new Date().toISOString(),
        media_url: vars.fileUrl || (vars.fileBase64?.startsWith("data:") ? vars.fileBase64 : null),
      };
      queryClient.setQueryData(
        ["whatsapp_messages", vars.conversationId],
        (old: WMessage[] | undefined) => [...(old || []), optimistic],
      );
      return { optimisticId };
    },
    onSuccess: (_, vars, context) => {
      queryClient.setQueryData(
        ["whatsapp_messages", vars.conversationId],
        (old: WMessage[] | undefined) => (old || []).filter((m) => m.id !== context?.optimisticId),
      );
      queryClient.invalidateQueries({
        queryKey: ["whatsapp_messages", vars.conversationId],
      });
      queryClient.invalidateQueries({ queryKey: ["whatsapp_conversations"] });
    },
    onError: (err: any, vars, context) => {
      queryClient.setQueryData(
        ["whatsapp_messages", vars.conversationId],
        (old: WMessage[] | undefined) =>
          (old || []).map((m) => m.id === context?.optimisticId ? { ...m, status: "failed" } : m),
      );
      toast({
        title: "Erro ao enviar mensagem",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

// ---- Contacts ----
export function useContacts() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ["whatsapp_contacts", user?.id],
    queryFn: async () => {
      // Paginação completa — whatsapp_contacts >1000 (cap silencioso PostgREST)
      const { fetchAllPaginated } = await import("@/lib/supabase-paginate");
      const data = await fetchAllPaginated(
        (from, to) =>
          supabase
            .from("whatsapp_contacts")
            .select("*")
            .order("created_at", { ascending: false })
            .range(from, to) as any,
      );
      return (data || []) as WContact[];
    },
    enabled: !!user,
  });

  const upsertContact = useMutation({
    mutationFn: async (contact: Partial<WContact> & { phone: string }) => {
      if (contact.id) {
        const { error } = await supabase
          .from("whatsapp_contacts")
          .update(contact)
          .eq("id", contact.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("whatsapp_contacts")
          .insert({ ...contact, user_id: user!.id });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["whatsapp_contacts"] });
      toast({ title: "Contato salvo!" });
    },
  });

  const deleteContact = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("whatsapp_contacts")
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["whatsapp_contacts"] });
      toast({ title: "Contato excluído!" });
    },
  });

  return { ...query, upsertContact, deleteContact };
}

// ---- AI Config ----
export function useAiConfig(agentId?: string | null) {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ["ai_assistant_config", user?.id, agentId],
    queryFn: async () => {
      let q = supabase
        .from("ai_assistant_config")
        .select("*")
        .eq("user_id", user!.id);

      if (agentId) {
        q = q.eq("agent_id", agentId);
      } else {
        q = q.is("agent_id", null);
      }

      const { data, error } = await q.maybeSingle();
      if (error) throw error;
      return data as AiConfig | null;
    },
    enabled: !!user,
  });

  const saveConfig = useMutation({
    mutationFn: async (config: Partial<AiConfig>) => {
      const payload = { ...config, user_id: user!.id };
      if (agentId) (payload as any).agent_id = agentId;

      if (query.data?.id) {
        const { error } = await supabase
          .from("ai_assistant_config")
          .update(payload)
          .eq("id", query.data.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("ai_assistant_config")
          .insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ai_assistant_config"] });
      toast({ title: "Configuração salva!" });
    },
  });

  return { ...query, saveConfig };
}

// ---- Training Documents ----
export function useTrainingDocs(agentId?: string | null) {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ["ai_training_documents", user?.id, agentId],
    queryFn: async () => {
      let q = supabase
        .from("ai_training_documents")
        .select("*")
        .eq("user_id", user!.id)
        .order("created_at", { ascending: false });

      if (agentId) {
        q = q.eq("agent_id", agentId);
      } else {
        q = q.is("agent_id", null);
      }

      const { data, error } = await q;
      if (error) throw error;
      return (data || []) as TrainingDoc[];
    },
    enabled: !!user,
  });

  const addDoc = useMutation({
    mutationFn: async (doc: {
      title: string;
      content: string;
      content_type?: string;
      file_name?: string;
      file_url?: string;
    }) => {
      const payload: any = { ...doc, user_id: user!.id };
      if (agentId) payload.agent_id = agentId;
      const { error } = await supabase
        .from("ai_training_documents")
        .insert(payload);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ai_training_documents"] });
      toast({ title: "Documento adicionado!" });
    },
  });

  const deleteDoc = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("ai_training_documents")
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ai_training_documents"] });
      toast({ title: "Documento excluído!" });
    },
  });

  return { ...query, addDoc, deleteDoc };
}

// ---- Upload Training File ----
export function useUploadTrainingFile() {
  return useMutation({
    mutationFn: async (
      file: File,
    ): Promise<{ url: string; fileName: string }> => {
      const ext = file.name.split(".").pop();
      const path = `${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from("ai-training-files")
        .upload(path, file, { contentType: file.type });
      if (uploadError) throw uploadError;

      const { data } = supabase.storage
        .from("ai-training-files")
        .getPublicUrl(path);
      return { url: data.publicUrl, fileName: file.name };
    },
  });
}

// ---- Intents ----
export function useIntents(agentId?: string | null) {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ["ai_intents", user?.id, agentId],
    queryFn: async () => {
      let q = supabase
        .from("ai_intents")
        .select("*")
        .eq("user_id", user!.id)
        .order("created_at", { ascending: false });

      if (agentId) {
        q = q.eq("agent_id", agentId);
      } else {
        q = q.is("agent_id", null);
      }

      const { data, error } = await q;
      if (error) throw error;
      return (data || []) as AiIntent[];
    },
    enabled: !!user,
  });

  const upsertIntent = useMutation({
    mutationFn: async (intent: Partial<AiIntent>) => {
      const payload: any = { ...intent, user_id: user!.id };
      if (agentId && !intent.agent_id) payload.agent_id = agentId;

      if (intent.id) {
        const { error } = await supabase
          .from("ai_intents")
          .update(payload)
          .eq("id", intent.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("ai_intents").insert([
          {
            intent_name: intent.intent_name!,
            action_value: intent.action_value!,
            ...payload,
          },
        ] as any);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ai_intents"] });
      toast({ title: "Intenção salva!" });
    },
  });

  const deleteIntent = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("ai_intents").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ai_intents"] });
    },
  });

  return { ...query, upsertIntent, deleteIntent };
}

// ---- Templates ----
export function useTemplates() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ["message_templates", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("message_templates")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []) as MessageTemplate[];
    },
    enabled: !!user,
  });

  const upsertTemplate = useMutation({
    mutationFn: async (tpl: Partial<MessageTemplate>) => {
      if (tpl.id) {
        const { error } = await supabase
          .from("message_templates")
          .update(tpl)
          .eq("id", tpl.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("message_templates")
          .insert([{ name: tpl.name!, ...tpl, user_id: user!.id }] as any);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["message_templates"] });
      toast({ title: "Template salvo!" });
    },
  });

  const deleteTemplate = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("message_templates")
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["message_templates"] }),
  });

  return { ...query, upsertTemplate, deleteTemplate };
}

// ---- Quick Responses ----
export function useQuickResponses() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ["quick_responses", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("quick_responses")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []) as QuickResponse[];
    },
    enabled: !!user,
  });

  const upsertQR = useMutation({
    mutationFn: async (qr: Partial<QuickResponse>) => {
      if (qr.id) {
        const { error } = await supabase
          .from("quick_responses")
          .update(qr)
          .eq("id", qr.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("quick_responses")
          .insert([
            {
              shortcut: qr.shortcut!,
              content: qr.content!,
              ...qr,
              user_id: user!.id,
            },
          ] as any);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["quick_responses"] });
      toast({ title: "Resposta rápida salva!" });
    },
  });

  const deleteQR = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("quick_responses")
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["quick_responses"] }),
  });

  return { ...query, upsertQR, deleteQR };
}

// ---- Scheduled Messages ----
export function useScheduledMessages() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ["scheduled_messages", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("scheduled_messages")
        .select("*")
        .order("scheduled_at", { ascending: true });
      if (error) throw error;
      return (data || []) as ScheduledMessage[];
    },
    enabled: !!user,
  });

  const createScheduled = useMutation({
    mutationFn: async (msg: {
      conversation_id: string;
      content: string;
      scheduled_at: string;
    }) => {
      const { error } = await supabase
        .from("scheduled_messages")
        .insert({ ...msg, user_id: user!.id });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["scheduled_messages"] });
      toast({ title: "Mensagem agendada!" });
    },
  });

  const cancelScheduled = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("scheduled_messages")
        .update({ status: "cancelled" })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["scheduled_messages"] }),
  });

  return { ...query, createScheduled, cancelScheduled };
}

// ---- Assignees ----
export function useAssignees(conversationId: string | null) {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ["conversation_assignees", conversationId],
    queryFn: async () => {
      if (!conversationId) return [];
      const { data, error } = await supabase
        .from("conversation_assignees")
        .select("*")
        .eq("conversation_id", conversationId);
      if (error) throw error;
      return data || [];
    },
    enabled: !!conversationId,
  });

  const addAssignee = useMutation({
    mutationFn: async ({
      conversationId: cid,
      userId,
      userName,
    }: {
      conversationId: string;
      userId: string;
      userName: string;
    }) => {
      const { error } = await supabase.from("conversation_assignees").insert({
        conversation_id: cid,
        user_id: userId,
        user_name: userName,
      });
      if (error) throw error;
    },
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["conversation_assignees"] }),
  });

  const removeAssignee = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("conversation_assignees")
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["conversation_assignees"] }),
  });

  return { ...query, addAssignee, removeAssignee };
}

// ---- New Conversation ----
export function useCreateConversation() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (params: {
      phone: string;
      name?: string;
      channel?: string;
      sector?: "atendimento" | "comercial";
    }) => {
      const sector = params.sector || "atendimento";
      // Procura na MESMA conta (setor) e canal — sem filtrar por usuário, para não duplicar entre atendentes.
      const { data: existingList } = await supabase
        .from("whatsapp_conversations")
        .select("id")
        .eq("contact_phone", params.phone)
        .eq("sector", sector)
        .eq("channel", params.channel || "whatsapp")
        .or("hidden_due_to_merge.is.null,hidden_due_to_merge.eq.false")
        .limit(1);
      const existing = existingList?.[0];
      if (existing) return existing;

      const { data, error } = await supabase
        .from("whatsapp_conversations")
        .insert({
          user_id: user!.id,
          contact_phone: params.phone,
          contact_name: params.name || null,
          channel: params.channel || "whatsapp",
          sector,
        })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["whatsapp_conversations"] }),
  });
}
