import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./useAuth";

export function useUnreadMessages() {
  const { user } = useAuth();
  const [total, setTotal] = useState(0);
  const [perConversation, setPerConversation] = useState<
    Array<{ conversation_id: string; count: number; name: string | null; is_group: boolean; last_message_at: string | null }>
  >([]);

  const refresh = useCallback(async () => {
    if (!user) {
      setTotal(0);
      setPerConversation([]);
      return;
    }
    const { data: parts } = await supabase
      .from("conversation_participants" as any)
      .select("conversation_id, last_read_at")
      .eq("user_id", user.id);
    if (!parts || (parts as any[]).length === 0) {
      setTotal(0);
      setPerConversation([]);
      return;
    }

    const convIds = (parts as any[]).map((p) => p.conversation_id);
    const { data: convs } = await supabase
      .from("conversations" as any)
      .select("id, name, is_group, updated_at")
      .in("id", convIds);

    const oldestRead = (parts as any[]).reduce(
      (oldest, part) => part.last_read_at && part.last_read_at < oldest ? part.last_read_at : oldest,
      "1970-01-01",
    );
    const { data: unreadRows } = await supabase
      .from("messages" as any)
      .select("conversation_id, sender_id, created_at")
      .in("conversation_id", convIds)
      .neq("sender_id", user.id)
      .gt("created_at", oldestRead);
    const counts = new Map<string, number>();
    for (const row of (unreadRows as any[]) || []) {
      const part = (parts as any[]).find((item) => item.conversation_id === row.conversation_id);
      if (new Date(row.created_at) > new Date(part?.last_read_at || "1970-01-01")) {
        counts.set(row.conversation_id, (counts.get(row.conversation_id) || 0) + 1);
      }
    }

    let sum = 0;
    const list: typeof perConversation = [];
    for (const p of parts as any[]) {
      const c = counts.get(p.conversation_id) || 0;
      if (c > 0) {
        const conv = (convs as any[])?.find((x) => x.id === p.conversation_id);
        list.push({
          conversation_id: p.conversation_id,
          count: c,
          name: conv?.name || null,
          is_group: conv?.is_group || false,
          last_message_at: conv?.updated_at || null,
        });
        sum += c;
      }
    }
    list.sort((a, b) =>
      new Date(b.last_message_at || 0).getTime() - new Date(a.last_message_at || 0).getTime()
    );
    setTotal(sum);
    setPerConversation(list);
  }, [user]);

  const markAsRead = useCallback(
    async (conversationId: string) => {
      if (!user) return;
      const { error } = await supabase
        .from("conversation_participants" as any)
        .update({ last_read_at: new Date().toISOString() })
        .eq("conversation_id", conversationId)
        .eq("user_id", user.id);
      if (error) {
        console.error("markAsRead error:", error);
        return;
      }
      // Atualização otimista local
      setPerConversation((prev) => prev.filter((c) => c.conversation_id !== conversationId));
      setTotal((prev) => {
        const removed = perConversation.find((c) => c.conversation_id === conversationId)?.count || 0;
        return Math.max(0, prev - removed);
      });
      // Notifica outros listeners (sidebar, mensagens abertas, etc.)
      window.dispatchEvent(new Event("internal-messages-read"));
      // Refresh autoritativo
      refresh();
    },
    [user, refresh, perConversation]
  );

  const markAllAsRead = useCallback(async () => {
    if (!user || perConversation.length === 0) return;
    const ids = perConversation.map((c) => c.conversation_id);
    const { error } = await supabase
      .from("conversation_participants" as any)
      .update({ last_read_at: new Date().toISOString() })
      .in("conversation_id", ids)
      .eq("user_id", user.id);
    if (error) {
      console.error("markAllAsRead error:", error);
      return;
    }
    setPerConversation([]);
    setTotal(0);
    window.dispatchEvent(new Event("internal-messages-read"));
    refresh();
  }, [user, perConversation, refresh]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    if (!user) return;
    const ch = supabase
      .channel("unread-internal-msgs")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "messages" },
        () => refresh()
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "conversation_participants" },
        () => refresh()
      )
      .subscribe();

    const handler = () => refresh();
    window.addEventListener("internal-messages-read", handler);

    return () => {
      supabase.removeChannel(ch);
      window.removeEventListener("internal-messages-read", handler);
    };
  }, [user, refresh]);

  return { total, perConversation, refresh, markAsRead, markAllAsRead };
}
