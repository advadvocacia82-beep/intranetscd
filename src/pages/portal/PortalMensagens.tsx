import { OuvirRespostaButton } from "@/components/voz/OuvirRespostaButton";
import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, MessageSquare, Send, X } from "lucide-react";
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
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [newMessage, setNewMessage] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const { data: messages = [], isLoading } = useQuery({
    queryKey: ["portal-messages", user?.id],
    queryFn: async () => {
      if (!user) return [] as ClientMessage[];
      const { data, error } = await supabase
        .from("client_messages" as any)
        .select("*")
        .or(`sender_id.eq.${user.id},recipient_id.eq.${user.id}`)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data || []) as unknown as ClientMessage[];
    },
    enabled: !!user,
  });

  useEffect(() => {
    if (!user) return;
    const channel = supabase
      .channel(`portal-messages-${user.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "client_messages" }, () => {
        queryClient.invalidateQueries({ queryKey: ["portal-messages", user.id] });
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [queryClient, user?.id]);

  // Auto-scroll only inside the messages area (avoid scrolling the whole page)
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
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

  const handleClose = () => {
    if (window.history.length > 1) navigate(-1);
    else navigate("/portal-cliente");
  };

  return (
    <div
      className="mx-auto flex flex-col overflow-hidden rounded-2xl border bg-card shadow-sm"
      style={{
        width: "calc(100vw - 24px)",
        maxWidth: "900px",
        height: "75dvh",
        maxHeight: "75dvh",
        paddingBottom: "env(safe-area-inset-bottom)",
      }}
    >
      {/* Cabeçalho fixo */}
      <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b bg-card/95 px-4 py-3 backdrop-blur">
        <div className="flex items-center gap-2 min-w-0">
          <MessageSquare className="h-5 w-5 shrink-0 text-primary" />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold leading-tight">Mensagens</p>
            <p className="truncate text-[11px] text-muted-foreground">Fale com o escritório</p>
          </div>
        </div>
        <Button
          onClick={handleClose}
          variant="ghost"
          size="icon"
          aria-label="Fechar"
          className="h-9 w-9 shrink-0 rounded-full hover:bg-muted"
        >
          <X className="h-5 w-5" />
        </Button>
      </div>

      {/* Área de mensagens (única com rolagem) */}
      <div
        ref={scrollRef}
        className="flex-1 space-y-3 overflow-x-hidden overflow-y-auto px-3 py-4 sm:px-4"
        style={{ overscrollBehavior: "contain" }}
      >
        {isLoading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
            <MessageSquare size={44} className="mb-3 opacity-30" />
            <p className="text-base font-medium">Nenhuma mensagem</p>
            <p className="text-xs">Envie uma mensagem para o escritório</p>
          </div>
        ) : (
          messages.map((msg) => {
            const isMe = msg.sender_type === "cliente" && msg.sender_id === user!.id;
            const isIA = msg.sender_type === "ia";
            return (
              <div key={msg.id} className={`flex ${isMe ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[85%] break-words rounded-2xl px-3.5 py-2 shadow-sm ${
                    isMe
                      ? "bg-primary text-primary-foreground"
                      : isIA
                      ? "border border-violet-500/30 bg-violet-500/10 text-foreground"
                      : "bg-muted text-foreground"
                  }`}
                >
                  {isIA && (
                    <p className="mb-1 text-[10px] font-semibold text-violet-600">🤖 Assistente Virtual</p>
                  )}
                  {!isMe && !isIA && (
                    <p className="mb-1 text-[10px] font-semibold text-muted-foreground">Escritório</p>
                  )}
                  <p className="whitespace-pre-wrap text-sm leading-relaxed">{msg.content}</p>
{isIA && <OuvirRespostaButton messageId={msg.id} />}
                  <p
                    className={`mt-1 text-[10px] ${
                      isMe ? "text-primary-foreground/70" : "text-muted-foreground"
                    }`}
                  >
                    {format(new Date(msg.created_at), "dd/MM HH:mm", { locale: ptBR })}
                  </p>
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Campo de digitação fixo */}
      <div className="sticky bottom-0 z-10 border-t bg-card/95 px-3 py-2.5 backdrop-blur sm:px-4">
        <div className="flex items-end gap-2">
          <Textarea
            placeholder="Digite sua mensagem..."
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
            className="min-h-[44px] max-h-28 flex-1 resize-none overflow-y-auto"
            style={{ fontSize: "16px" }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
          />
          <Button
            onClick={handleSend}
            disabled={sendMessage.isPending || !newMessage.trim()}
            size="icon"
            className="h-11 w-11 shrink-0"
            aria-label="Enviar"
          >
            {sendMessage.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
