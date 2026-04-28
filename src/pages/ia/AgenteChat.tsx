import { useEffect, useRef, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import ReactMarkdown from "react-markdown";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, Bot, Send, Plus, Trash2, MessageSquare, Loader2, Heart, Briefcase, Shield, Banknote, FileCheck, Languages, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { MessageActions } from "@/components/ia/MessageActions";

const ICONS: Record<string, any> = { Bot, Heart, Briefcase, Shield, Banknote, FileCheck, Languages, Sparkles };

interface Msg {
  id?: string;
  role: "user" | "assistant" | "system";
  content: string;
}

export default function AgenteChat() {
  const { agentId = "" } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const { data: agent, isLoading } = useQuery({
    queryKey: ["agent", agentId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("intranet_agents")
        .select("*")
        .eq("id", agentId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!agentId,
  });

  const { data: conversations = [] } = useQuery({
    queryKey: ["agent-conversations", agentId, user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("intranet_agent_conversations")
        .select("*")
        .eq("agent_id", agentId)
        .eq("user_id", user?.id ?? "")
        .order("updated_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!agentId && !!user?.id,
  });

  // Load messages of selected conversation
  useEffect(() => {
    if (!conversationId) {
      setMessages([]);
      return;
    }
    (async () => {
      const { data, error } = await supabase
        .from("intranet_agent_messages")
        .select("*")
        .eq("conversation_id", conversationId)
        .order("created_at");
      if (error) {
        toast.error(error.message);
        return;
      }
      setMessages((data ?? []).map((m: any) => ({ id: m.id, role: m.role, content: m.content })));
    })();
  }, [conversationId]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  const ensureConversation = async (): Promise<string> => {
    if (conversationId) return conversationId;
    const title = input.slice(0, 60) || "Nova conversa";
    const { data, error } = await supabase
      .from("intranet_agent_conversations")
      .insert({ user_id: user?.id, agent_id: agentId, title })
      .select()
      .single();
    if (error) throw error;
    setConversationId(data.id);
    queryClient.invalidateQueries({ queryKey: ["agent-conversations", agentId, user?.id] });
    return data.id;
  };

  const handleSend = async () => {
    if (!input.trim() || isStreaming || !agent) return;
    const userText = input.trim();
    setInput("");
    setIsStreaming(true);

    try {
      const convId = await ensureConversation();
      const userMsg: Msg = { role: "user", content: userText };
      const baseMessages = [...messages, userMsg];
      setMessages(baseMessages);

      // Persist user message
      await supabase.from("intranet_agent_messages").insert({
        conversation_id: convId,
        role: "user",
        content: userText,
      });

      // Stream
      const session = await supabase.auth.getSession();
      const token = session.data.session?.access_token;

      abortRef.current = new AbortController();
      const resp = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/chat-with-agent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          signal: abortRef.current.signal,
          body: JSON.stringify({
            agentId,
            messages: baseMessages.map((m) => ({ role: m.role, content: m.content })),
          }),
        }
      );

      if (!resp.ok) {
        const err = await resp.json().catch(() => ({}));
        if (resp.status === 429) toast.error(err.error || "Muitas requisições. Tente em alguns instantes.");
        else if (resp.status === 402) toast.error(err.error || "Créditos da IA esgotados.");
        else toast.error(err.error || "Falha no chat");
        setIsStreaming(false);
        return;
      }

      let assistantText = "";
      setMessages((prev) => [...prev, { role: "assistant", content: "" }]);

      const reader = resp.body!.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let done = false;
      while (!done) {
        const { value, done: d } = await reader.read();
        if (d) break;
        buffer += decoder.decode(value, { stream: true });
        let idx: number;
        while ((idx = buffer.indexOf("\n")) !== -1) {
          let line = buffer.slice(0, idx);
          buffer = buffer.slice(idx + 1);
          if (line.endsWith("\r")) line = line.slice(0, -1);
          if (!line.startsWith("data: ")) continue;
          const json = line.slice(6).trim();
          if (json === "[DONE]") { done = true; break; }
          try {
            const parsed = JSON.parse(json);
            const delta = parsed.choices?.[0]?.delta?.content;
            if (delta) {
              assistantText += delta;
              setMessages((prev) => {
                const copy = [...prev];
                copy[copy.length - 1] = { role: "assistant", content: assistantText };
                return copy;
              });
            }
          } catch {
            buffer = line + "\n" + buffer;
            break;
          }
        }
      }

      // Persist assistant
      await supabase.from("intranet_agent_messages").insert({
        conversation_id: convId,
        role: "assistant",
        content: assistantText,
      });
      await supabase
        .from("intranet_agent_conversations")
        .update({ updated_at: new Date().toISOString() })
        .eq("id", convId);
    } catch (e: any) {
      if (e.name !== "AbortError") {
        toast.error(e.message || "Erro");
      }
    } finally {
      setIsStreaming(false);
      abortRef.current = null;
    }
  };

  const handleNewConversation = () => {
    setConversationId(null);
    setMessages([]);
  };

  const handleDeleteConversation = async (id: string) => {
    const { error } = await supabase.from("intranet_agent_conversations").delete().eq("id", id);
    if (error) return toast.error(error.message);
    queryClient.invalidateQueries({ queryKey: ["agent-conversations", agentId, user?.id] });
    if (conversationId === id) handleNewConversation();
  };

  if (isLoading) return <div className="p-6">Carregando agente...</div>;
  if (!agent) return <div className="p-6">Agente não encontrado. <Link to="/ia/agentes" className="underline">Voltar</Link></div>;

  const Icon = ICONS[agent.icon] ?? Bot;

  return (
    <div className="flex h-[calc(100vh-4rem)]">
      {/* Sidebar conversas */}
      <aside className="w-64 border-r bg-muted/30 flex flex-col">
        <div className="p-3 border-b">
          <Button onClick={handleNewConversation} variant="outline" className="w-full justify-start" size="sm">
            <Plus className="h-4 w-4 mr-2" /> Nova conversa
          </Button>
        </div>
        <ScrollArea className="flex-1">
          <div className="p-2 space-y-1">
            {conversations.length === 0 && (
              <p className="text-xs text-muted-foreground p-3 text-center">Nenhuma conversa ainda</p>
            )}
            {conversations.map((c: any) => (
              <div
                key={c.id}
                className={`group flex items-center justify-between px-2 py-2 rounded-lg cursor-pointer text-sm ${
                  conversationId === c.id ? "bg-accent" : "hover:bg-accent/50"
                }`}
                onClick={() => setConversationId(c.id)}
              >
                <div className="flex items-center gap-2 truncate flex-1">
                  <MessageSquare className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  <span className="truncate">{c.title}</span>
                </div>
                <Trash2
                  className="h-3.5 w-3.5 text-muted-foreground hover:text-destructive opacity-0 group-hover:opacity-100"
                  onClick={(e) => { e.stopPropagation(); handleDeleteConversation(c.id); }}
                />
              </div>
            ))}
          </div>
        </ScrollArea>
      </aside>

      {/* Chat */}
      <div className="flex-1 flex flex-col">
        <div className="border-b p-4 flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate("/ia/agentes")}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div
            className="h-10 w-10 rounded-xl flex items-center justify-center"
            style={{ backgroundColor: `${agent.color}22`, color: agent.color }}
          >
            <Icon className="h-5 w-5" />
          </div>
          <div className="flex-1">
            <h2 className="font-semibold">{agent.name}</h2>
            <p className="text-xs text-muted-foreground line-clamp-1">{agent.description}</p>
          </div>
          <Badge variant="outline">{agent.model.split("/").pop()}</Badge>
        </div>

        <ScrollArea className="flex-1" ref={scrollRef as any}>
          <div className="max-w-3xl mx-auto p-4 space-y-4">
            {messages.length === 0 && (
              <Card className="p-8 text-center">
                <Icon className="h-12 w-12 mx-auto mb-3" style={{ color: agent.color }} />
                <h3 className="font-semibold text-lg">{agent.name}</h3>
                <p className="text-sm text-muted-foreground mt-2">{agent.description}</p>
                <p className="text-xs text-muted-foreground mt-4">Comece sua conversa enviando uma mensagem abaixo.</p>
              </Card>
            )}
            {messages.map((m, i) => {
              const isLast = i === messages.length - 1;
              const showActions = m.role === "assistant" && m.content && (!isStreaming || !isLast);
              return (
                <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                  <div className={`max-w-[85%] ${m.role === "user" ? "" : "w-full"}`}>
                    <div className={`rounded-2xl px-4 py-2.5 ${
                      m.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted"
                    }`}>
                      {m.role === "assistant" ? (
                        <div className="prose prose-sm dark:prose-invert max-w-none">
                          <ReactMarkdown>{m.content || "..."}</ReactMarkdown>
                        </div>
                      ) : (
                        <p className="whitespace-pre-wrap">{m.content}</p>
                      )}
                    </div>
                    {showActions && (
                      <MessageActions
                        agentId={agentId}
                        agentName={agent.name}
                        content={m.content}
                        conversationTitle={conversations.find((c: any) => c.id === conversationId)?.title}
                      />
                    )}
                  </div>
                </div>
              );
            })}
            {isStreaming && messages[messages.length - 1]?.role !== "assistant" && (
              <div className="flex justify-start">
                <div className="bg-muted rounded-2xl px-4 py-2.5 flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span className="text-sm">Pensando...</span>
                </div>
              </div>
            )}
          </div>
        </ScrollArea>

        <div className="border-t p-4">
          <div className="max-w-3xl mx-auto flex gap-2">
            <Textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder={`Pergunte a ${agent.name}...`}
              className="min-h-[60px] max-h-[200px] resize-none"
              disabled={isStreaming}
            />
            <Button
              onClick={isStreaming ? () => abortRef.current?.abort() : handleSend}
              disabled={!isStreaming && !input.trim()}
              size="lg"
            >
              {isStreaming ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
