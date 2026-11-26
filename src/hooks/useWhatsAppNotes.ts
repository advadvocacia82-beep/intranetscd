import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

export interface InternalNote {
  id: string;
  conversation_id: string;
  user_id: string;
  user_name: string | null;
  content: string;
  created_at: string;
}

export function useInternalNotes(conversationId: string | null) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const key = ["whatsapp_internal_notes", conversationId];

  const query = useQuery({
    queryKey: key,
    queryFn: async () => {
      if (!conversationId) return [] as InternalNote[];
      const { data, error } = await supabase
        .from("whatsapp_chat_internal_notes")
        .select("*")
        .eq("conversation_id", conversationId)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data || []) as InternalNote[];
    },
    enabled: !!conversationId && !!user,
    staleTime: 0,
  });

  useEffect(() => {
    if (!conversationId || !user) return;
    const ch = supabase
      .channel(`wa_notes_${conversationId}_${crypto.randomUUID()}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "whatsapp_chat_internal_notes",
          filter: `conversation_id=eq.${conversationId}`,
        },
        () => queryClient.invalidateQueries({ queryKey: key })
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId, user]);

  return query;
}

export function useAddInternalNote() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async ({ conversationId, content }: { conversationId: string; content: string }) => {
      if (!user) throw new Error("Não autenticado");
      const { data: prof } = await supabase
        .from("profiles")
        .select("full_name")
        .eq("user_id", user.id)
        .maybeSingle();
      const userName = (prof as any)?.full_name || user.email || "Usuário";
      const { data, error } = await supabase
        .from("whatsapp_chat_internal_notes")
        .insert({
          conversation_id: conversationId,
          user_id: user.id,
          user_name: userName,
          content,
        })
        .select()
        .single();
      if (error) throw error;
      return data as InternalNote;
    },
    onSuccess: (_d, vars) => {
      queryClient.invalidateQueries({ queryKey: ["whatsapp_internal_notes", vars.conversationId] });
    },
  });
}

export function useUpdateInternalNote() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, content, conversationId }: { id: string; content: string; conversationId: string }) => {
      const { error } = await supabase
        .from("whatsapp_chat_internal_notes")
        .update({ content })
        .eq("id", id);
      if (error) throw error;
      return { id, conversationId };
    },
    onSuccess: (r) => {
      queryClient.invalidateQueries({ queryKey: ["whatsapp_internal_notes", r.conversationId] });
    },
  });
}

export function useDeleteInternalNote() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, conversationId }: { id: string; conversationId: string }) => {
      const { error } = await supabase
        .from("whatsapp_chat_internal_notes")
        .delete()
        .eq("id", id);
      if (error) throw error;
      return { id, conversationId };
    },
    onSuccess: (r) => {
      queryClient.invalidateQueries({ queryKey: ["whatsapp_internal_notes", r.conversationId] });
    },
  });
}
