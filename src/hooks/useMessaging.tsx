import { useState, useEffect, useCallback, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./useAuth";
import { toast } from "sonner";

export interface Conversation {
  id: string;
  name: string | null;
  is_group: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
  participants?: ConversationParticipant[];
  last_message?: Message;
  unread_count?: number;
}

export interface ConversationParticipant {
  id: string;
  conversation_id: string;
  user_id: string;
  joined_at: string;
  last_read_at: string;
  profile?: {
    user_id: string;
    full_name: string;
    avatar_url: string | null;
    cargo?: string | null;
  };
}

export interface Message {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string;
  created_at: string;
  updated_at: string;
  is_edited?: boolean;
  reply_to_id?: string | null;
  reply_to?: Message | null;
  sender?: {
    id: string;
    full_name: string;
    avatar_url: string | null;
    cargo?: string | null;
  };
}

export const useMessaging = () => {
  const { user } = useAuth();

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeConversation, setActiveConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [deliveries, setDeliveries] = useState<Record<string, Set<string>>>({});

  const fetchConversations = useCallback(async () => {
    if (!user) return;

    try {
      if (conversations.length === 0) setLoading(true);

      const { data: participations, error: partError } = await supabase
        .from("conversation_participants" as any)
        .select("conversation_id")
        .eq("user_id", user.id);

      if (partError) throw partError;

      if (!participations || participations.length === 0) {
        setConversations([]);
        setLoading(false);
        return;
      }

      const conversationIds = (participations as any[]).map((p) => p.conversation_id);

      const { data: convData, error: convError } = await supabase
        .from("conversations" as any)
        .select("*")
        .in("id", conversationIds)
        .order("updated_at", { ascending: false });

      if (convError) throw convError;

      const { data: allParticipants } = await supabase
        .from("conversation_participants" as any)
        .select("*")
        .in("conversation_id", conversationIds);

      const userIds = [...new Set(((allParticipants as any[]) || []).map((p) => p.user_id))];
      const { data: profiles } = await supabase
        .from("profiles")
         .select("user_id, full_name, avatar_url, cargo")
        .in("user_id", userIds);

       const [{ data: lastMessages }, { data: unreadRows }] = await Promise.all([
         (supabase.rpc as any)("internal_latest_messages", { p_conversation_ids: conversationIds }),
         (supabase.rpc as any)("internal_unread_counts"),
       ]);
       const unreadByConversation = new Map<string, number>(
         ((unreadRows as any[]) || []).map((row) => [row.conversation_id, Number(row.unread_count || 0)]),
       );

      const enriched = ((convData as any[]) || []).map((conv) => {
        const convParts = ((allParticipants as any[]) || []).filter((p) => p.conversation_id === conv.id);
        const enrichedParts = convParts.map((p) => ({
          ...p,
          profile: (profiles as any[])?.find((pr) => pr.user_id === p.user_id),
        }));
         const lastMessage = ((lastMessages as any[]) || []).find((m) => m?.conversation_id === conv.id);
        const myPart = convParts.find((p) => p.user_id === user.id);
        return {
          ...conv,
          participants: enrichedParts,
          last_message: lastMessage,
           unread_count: unreadByConversation.get(conv.id) || 0,
        };
      });

      // Dedupe 1-1 conversations
      const dedup: typeof enriched = [];
      const seen = new Set<string>();
      for (const conv of enriched) {
        if (!conv.is_group && conv.participants?.length === 2) {
          const key = conv.participants.map((p: any) => p.user_id).sort().join("-");
          if (seen.has(key)) continue;
          seen.add(key);
        }
        dedup.push(conv);
      }

      setConversations(dedup as Conversation[]);
    } catch (err) {
      console.error("fetchConversations error:", err);
      toast.error("Erro ao carregar conversas");
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const fetchMessages = useCallback(
    async (conversationId: string, silent = false) => {
      if (!user) return;
      try {
        if (!silent) setLoadingMessages(true);

         const msgs: any[] = [];
         for (let from = 0; ; from += 1000) {
           const { data, error } = await supabase
             .from("messages" as any)
             .select("*")
             .eq("conversation_id", conversationId)
             .order("created_at", { ascending: true })
             .range(from, from + 999);
           if (error) throw error;
           const page = (data as any[]) || [];
           msgs.push(...page);
           if (page.length < 1000) break;
         }

        const senderIds = [...new Set(msgs.map((m) => m.sender_id))];
        const { data: profiles } = await supabase
          .from("profiles")
           .select("user_id, full_name, avatar_url, cargo")
          .in("user_id", senderIds);

        const enriched = msgs.map((msg) => {
          const reply = msg.reply_to_id ? msgs.find((m) => m.id === msg.reply_to_id) : null;
          const findP = (uid: string) => {
            const p = (profiles as any[])?.find((pr) => pr.user_id === uid);
             return p ? { id: p.user_id, full_name: p.full_name, avatar_url: p.avatar_url, cargo: p.cargo } : undefined;
          };
          return {
            ...msg,
            sender: findP(msg.sender_id),
            reply_to: reply ? { ...reply, sender: findP(reply.sender_id) } : null,
          };
        }) as Message[];

        setMessages(enriched);

        // Mark deliveries
        const incomingIds = msgs.filter((m) => m.sender_id !== user.id).map((m) => m.id);
        if (incomingIds.length > 0) {
          await supabase
            .from("message_deliveries" as any)
            .upsert(
              incomingIds.map((message_id) => ({ message_id, user_id: user.id })),
              { onConflict: "message_id,user_id", ignoreDuplicates: true } as any
            );
        }

        // Load existing deliveries
        const allIds = msgs.map((m) => m.id);
        if (allIds.length > 0) {
          const { data: deliveryRows } = await supabase
            .from("message_deliveries" as any)
            .select("message_id, user_id")
            .in("message_id", allIds);
          if (deliveryRows) {
            setDeliveries((prev) => {
              const next = { ...prev };
              for (const row of deliveryRows as any[]) {
                if (!next[row.message_id]) next[row.message_id] = new Set();
                next[row.message_id].add(row.user_id);
              }
              return next;
            });
          }
        }

        // Mark conversation as read
        await supabase
          .from("conversation_participants" as any)
          .update({ last_read_at: new Date().toISOString() })
          .eq("conversation_id", conversationId)
          .eq("user_id", user.id);

        setConversations((prev) =>
          prev.map((c) => (c.id === conversationId ? { ...c, unread_count: 0 } : c))
        );

        window.dispatchEvent(new Event("internal-messages-read"));
      } catch (err) {
        console.error("fetchMessages error:", err);
        toast.error("Erro ao carregar mensagens");
      } finally {
        setLoadingMessages(false);
      }
    },
    [user]
  );

  const sendMessage = async (conversationId: string, content: string, replyToId?: string) => {
    if (!user || !content.trim()) return;
    try {
      const { data, error } = await supabase
        .from("messages" as any)
        .insert({
          conversation_id: conversationId,
          sender_id: user.id,
          content: content.trim(),
          reply_to_id: replyToId || null,
        } as any)
        .select()
        .single();

      if (error) throw error;

      await supabase
        .from("conversations" as any)
        .update({ updated_at: new Date().toISOString() })
        .eq("id", conversationId);

      return data;
    } catch (err) {
      console.error("sendMessage error:", err);
      toast.error("Erro ao enviar mensagem");
      throw err;
    }
  };

  const createConversation = async (participantIds: string[], name?: string, isGroup = false) => {
    if (!user) return;
    try {
      // Check existing 1-1
      if (!isGroup && participantIds.length === 1) {
        const targetId = participantIds[0];
        const { data: myParts } = await supabase
          .from("conversation_participants" as any)
          .select("conversation_id")
          .eq("user_id", user.id);

        if (myParts && (myParts as any[]).length > 0) {
          const myConvIds = (myParts as any[]).map((p) => p.conversation_id);
          const { data: nonGroups } = await supabase
            .from("conversations" as any)
            .select("id")
            .in("id", myConvIds)
            .eq("is_group", false);

          if (nonGroups) {
            for (const conv of nonGroups as any[]) {
              const { data: targetPart } = await supabase
                .from("conversation_participants" as any)
                .select("id")
                .eq("conversation_id", conv.id)
                .eq("user_id", targetId)
                .maybeSingle();

              if (targetPart) {
                const existing = conversations.find((c) => c.id === conv.id);
                if (existing) return existing;
                const { data: full } = await supabase
                  .from("conversations" as any)
                  .select("*")
                  .eq("id", conv.id)
                  .single();
                await fetchConversations();
                return full as any;
              }
            }
          }
        }
      }

      // Generate id client-side to avoid RLS-blocked SELECT after INSERT
      // (SELECT policy on conversations requires the user to already be a participant)
      const newConvId = (typeof crypto !== "undefined" && "randomUUID" in crypto)
        ? crypto.randomUUID()
        : URL.createObjectURL(new Blob()).split("/").pop()!;

      const { error: convError } = await supabase
        .from("conversations" as any)
        .insert({
          id: newConvId,
          name: isGroup ? name : null,
          is_group: isGroup,
          created_by: user.id,
        } as any);

      if (convError) throw convError;

      const allParts = [user.id, ...participantIds];
      const { error: partError } = await supabase
        .from("conversation_participants" as any)
        .insert(
          allParts.map((uid) => ({
            conversation_id: newConvId,
            user_id: uid,
          })) as any
        );

      if (partError) throw partError;
      await fetchConversations();
      return {
        id: newConvId,
        name: isGroup ? name : null,
        is_group: isGroup,
        created_by: user.id,
      } as any;
    } catch (err) {
      console.error("createConversation error:", err);
      toast.error("Erro ao criar conversa");
      throw err;
    }
  };

  const deleteConversation = async (conversationId: string) => {
    if (!user) return;
    try {
      await supabase.from("messages" as any).delete().eq("conversation_id", conversationId);
      await supabase
        .from("conversation_participants" as any)
        .delete()
        .eq("conversation_id", conversationId);
      const { error } = await supabase
        .from("conversations" as any)
        .delete()
        .eq("id", conversationId);
      if (error) throw error;
      toast.success("Conversa excluída");
      setActiveConversation(null);
      await fetchConversations();
    } catch (err) {
      console.error("deleteConversation error:", err);
      toast.error("Erro ao excluir conversa");
    }
  };

  const editMessage = async (messageId: string, newContent: string) => {
    if (!user || !newContent.trim()) return false;
    try {
      const { error } = await supabase
        .from("messages" as any)
        .update({
          content: newContent.trim(),
          is_edited: true,
          updated_at: new Date().toISOString(),
        })
        .eq("id", messageId);
      if (error) throw error;
      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === messageId ? { ...msg, content: newContent.trim(), is_edited: true } : msg
        )
      );
      toast.success("Mensagem editada");
      return true;
    } catch (err) {
      console.error("editMessage error:", err);
      toast.error("Erro ao editar mensagem");
      return false;
    }
  };

  const deleteMessage = async (messageId: string) => {
    if (!user) return false;
    try {
      const { error } = await supabase.from("messages" as any).delete().eq("id", messageId);
      if (error) throw error;
      setMessages((prev) => prev.filter((m) => m.id !== messageId));
      toast.success("Mensagem excluída");
      return true;
    } catch (err) {
      console.error("deleteMessage error:", err);
      toast.error("Erro ao excluir mensagem");
      return false;
    }
  };

  const addParticipants = async (conversationId: string, userIds: string[]) => {
    if (!user || userIds.length === 0) return;
    try {
      const { error } = await supabase
        .from("conversation_participants" as any)
        .insert(userIds.map((uid) => ({ conversation_id: conversationId, user_id: uid })) as any);
      if (error) throw error;
      toast.success("Participante(s) adicionado(s)");
      await fetchConversations();
    } catch (err) {
      console.error("addParticipants error:", err);
      toast.error("Erro ao adicionar participantes");
    }
  };

  const removeParticipant = async (conversationId: string, userId: string) => {
    if (!user) return;
    try {
      const { error } = await supabase
        .from("conversation_participants" as any)
        .delete()
        .eq("conversation_id", conversationId)
        .eq("user_id", userId);
      if (error) throw error;
      toast.success("Participante removido");
      await fetchConversations();
    } catch (err) {
      console.error("removeParticipant error:", err);
      toast.error("Erro ao remover participante");
    }
  };

  // Realtime
  const activeRef = useRef<Conversation | null>(null);
  const convsRef = useRef<Conversation[]>([]);
  useEffect(() => { activeRef.current = activeConversation; }, [activeConversation]);
  useEffect(() => { convsRef.current = conversations; }, [conversations]);

  useEffect(() => {
    if (!user) return;
    const channel = supabase
      .channel("internal-messages-realtime")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages" },
        async (payload) => {
          const newMsg = payload.new as Message;
          const knownConv = convsRef.current.find((c) => c.id === newMsg.conversation_id);
          if (!knownConv) {
            fetchConversations();
            return;
          }

          if (newMsg.sender_id !== user.id) {
            supabase
              .from("message_deliveries" as any)
              .upsert(
                { message_id: newMsg.id, user_id: user.id },
                { onConflict: "message_id,user_id", ignoreDuplicates: true } as any
              )
              .then(() => {});
          }

          const currentActive = activeRef.current;
          if (currentActive && newMsg.conversation_id === currentActive.id) {
            const { data: prof } = await supabase
              .from("profiles")
               .select("user_id, full_name, avatar_url, cargo")
              .eq("user_id", newMsg.sender_id)
              .single();
            const senderProfile = prof
               ? { id: (prof as any).user_id, full_name: (prof as any).full_name, avatar_url: (prof as any).avatar_url, cargo: (prof as any).cargo }
              : undefined;
             setMessages((prev) => {
              if (prev.some((m) => m.id === newMsg.id)) return prev;
               const reply = newMsg.reply_to_id ? prev.find((message) => message.id === newMsg.reply_to_id) : null;
               return [...prev, { ...newMsg, sender: senderProfile, reply_to: reply || null }];
            });
            if (newMsg.sender_id !== user.id) {
              await supabase
                .from("conversation_participants" as any)
                .update({ last_read_at: new Date().toISOString() })
                .eq("conversation_id", newMsg.conversation_id)
                .eq("user_id", user.id);
              window.dispatchEvent(new Event("internal-messages-read"));
            }
          }

          setConversations((prev) => {
            const updated = prev.map((c) => {
              if (c.id !== newMsg.conversation_id) return c;
              const isActive = activeRef.current?.id === c.id;
              const isMine = newMsg.sender_id === user.id;
              return {
                ...c,
                last_message: newMsg,
                updated_at: newMsg.created_at,
                unread_count: isActive || isMine ? 0 : (c.unread_count || 0) + 1,
              };
            });
            return [...updated].sort(
              (a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
            );
          });
        }
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "message_deliveries" },
        (payload) => {
          const row = payload.new as { message_id: string; user_id: string };
          if (row.user_id === user.id) return;
          setDeliveries((prev) => {
            const next = { ...prev };
            if (!next[row.message_id]) next[row.message_id] = new Set();
            else next[row.message_id] = new Set(next[row.message_id]);
            next[row.message_id].add(row.user_id);
            return next;
          });
        }
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "conversation_participants" },
        (payload) => {
          const upd = payload.new as { conversation_id: string; user_id: string; last_read_at: string };
          if (upd.user_id === user.id) return;
          const currentActive = activeRef.current;
          if (currentActive && upd.conversation_id === currentActive.id) {
            setActiveConversation((prev) => {
              if (!prev) return prev;
              const newParts = prev.participants?.map((p) =>
                p.user_id === upd.user_id ? { ...p, last_read_at: upd.last_read_at } : p
              );
              return { ...prev, participants: newParts };
            });
          }
        }
      )
       .subscribe((status) => {
         if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
           fetchConversations();
           if (activeRef.current?.id) fetchMessages(activeRef.current.id);
         }
       });

    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  useEffect(() => {
    fetchConversations();
  }, [fetchConversations]);

  // Contadores de não lidas sempre atualizados ao voltar para a aba.
  useEffect(() => {
    if (!user) return;
    const onVisible = () => {
      if (document.visibilityState === "visible") fetchConversations();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [user, fetchConversations]);

  // Rede de segurança: se o tempo real cair (Wi‑Fi, aba em segundo plano,
  // proxy da empresa), buscamos a cada 8s as mensagens novas da conversa aberta
  // e a cada 30s a lista de conversas, para nada ficar "sumido" para quem recebe.
  const messagesRef = useRef<Message[]>([]);
  useEffect(() => { messagesRef.current = messages; }, [messages]);
  useEffect(() => {
    if (!user) return;
    const convId = activeConversation?.id;
    const tick = async () => {
      if (document.visibilityState !== "visible" || !convId) return;
      const list = messagesRef.current;
      const last = list.length ? list[list.length - 1].created_at : "1970-01-01T00:00:00Z";
      const { data, error } = await supabase
        .from("messages" as any)
        .select("*")
        .eq("conversation_id", convId)
        .gte("created_at", last)
        .order("created_at", { ascending: true })
        .limit(200);
      if (error || !data) return;
      const novas = (data as any[]).filter((m) => !list.some((x) => x.id === m.id));
      if (novas.length && activeRef.current?.id === convId) fetchMessages(convId, true);
    };
    const t1 = window.setInterval(tick, 8000);
    const t2 = window.setInterval(() => {
      if (document.visibilityState === "visible") fetchConversations();
    }, 30000);
    return () => { window.clearInterval(t1); window.clearInterval(t2); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, activeConversation?.id]);

  useEffect(() => {
    if (activeConversation?.id) fetchMessages(activeConversation.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeConversation?.id]);

  return {
    conversations,
    loading,
    activeConversation,
    setActiveConversation,
    messages,
    loadingMessages,
    deliveries,
    sendMessage,
    createConversation,
    fetchConversations,
    fetchMessages,
    deleteConversation,
    editMessage,
    deleteMessage,
    addParticipants,
    removeParticipant,
  };
};
