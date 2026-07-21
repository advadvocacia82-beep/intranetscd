import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, MessageSquare, Send } from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";

interface ClientMessage {
  id: string;
  processo_id: string | null;
  sender_id: string;
  sender_type: string;
  content: string;
  read_at: string | null;
  created_at: string;
}

export default function PortalMensagens() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [newMessage, setNewMessage] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  const { data: messages = [], isLoading } = useQuery({
    queryKey: ["portal-messages"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("client_messages" as any)
        .select("*")
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data || []) as unknown as ClientMessage[];
    },
    enabled: !!user,
  });

  // Realtime subscription
  useEffect(() => {
    const channel = supabase
      .channel("portal-messages")
      .on("postgres_changes", { event: "*", schema: "public", table: "client_messages" }, () => {
        queryClient.invalidateQueries({ queryKey: ["portal-messages"] });
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [queryClient]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const sendMessage = useMutation({
    mutationFn: async (content: string) => {
      const { data, error } = await supabase
        .from("client_messages" as any)
        .insert({ content, sender_id: user!.id, sender_type: "cliente" } as any)
        .select("id")
        .single();
      if (error) throw error;

      const { error: aiError } = await supabase.functions.invoke("portal-client-ai-reply", {
        body: { message_id: (data as any).id },
      });
      if (aiError) {
        console.error("[PortalMensagens] Falha ao chamar assistente IA", aiError);
        toast.info("Mensagem enviada. A assistente está processando a resposta.");
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["portal-messages"] });
      setNewMessage("");
    },
    onError: (err: any) => toast.error(err.message || "Erro ao enviar"),
  });

  const handleSend = () => {
    const text = newMessage.trim();
    if (!text) return;
    sendMessage.mutate(text);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-3">
          <MessageSquare className="w-7 h-7 text-primary" />
          Mensagens
        </h1>
        <p className="text-sm text-muted-foreground mt-1">Comunique-se com o escritório</p>
      </div>

      <Card className="flex flex-col h-[60vh]">
        <CardContent className="flex-1 overflow-y-auto p-4 space-y-3">
          {isLoading ? (
            <div className="flex items-center justify-center py-20">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
            </div>
          ) : messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
              <MessageSquare size={48} className="mb-4 opacity-30" />
              <p className="text-lg font-medium">Nenhuma mensagem</p>
              <p className="text-sm">Envie uma mensagem para o escritório</p>
            </div>
          ) : (
            messages.map((msg) => {
              const isMe = msg.sender_type === "cliente" && msg.sender_id === user!.id;
              const isIA = msg.sender_type === "ia";
              return (
                <div key={msg.id} className={`flex ${isMe ? "justify-end" : "justify-start"}`}>
                  <div className={`max-w-[80%] rounded-xl px-4 py-2.5 ${
                    isMe ? "bg-primary text-primary-foreground"
                         : isIA ? "bg-violet-500/10 border border-violet-500/30 text-foreground"
                                : "bg-muted text-foreground"
                  }`}>
                    {isIA && <p className="text-[10px] font-semibold text-violet-600 mb-1">🤖 Assistente Virtual</p>}
                    <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
                    <p className={`text-[10px] mt-1 ${isMe ? "text-primary-foreground/60" : "text-muted-foreground"}`}>
                      {format(new Date(msg.created_at), "dd/MM HH:mm", { locale: ptBR })}
                    </p>
                  </div>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </CardContent>

        <div className="border-t p-4">
          <div className="flex gap-2">
            <Textarea
              placeholder="Digite sua mensagem..."
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              className="min-h-[44px] max-h-32 resize-none"
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); }
              }}
            />
            <Button onClick={handleSend} disabled={sendMessage.isPending || !newMessage.trim()} size="icon" className="shrink-0 h-11 w-11">
              <Send className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
