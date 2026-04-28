import { useEffect, useMemo, useRef, useState } from "react";
import { Bot, Send, Plus, Trash2, Loader2, Sparkles, Pin, PinOff, MessageSquare, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import MarkdownRenderer from "@/components/ia/MarkdownRenderer";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";

const CHAT_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/ai-assistant-chat`;

type Msg = { id?: string; role: "user" | "assistant"; content: string };

type Conversation = {
  id: string;
  title: string;
  model: string;
  pinned: boolean;
  updated_at: string;
};

const MODELS = [
  { value: "google/gemini-2.5-flash", label: "Gemini 2.5 Flash (rápido)" },
  { value: "google/gemini-2.5-pro", label: "Gemini 2.5 Pro (avançado)" },
  { value: "google/gemini-2.5-flash-lite", label: "Gemini 2.5 Flash Lite (econômico)" },
  { value: "openai/gpt-5-mini", label: "GPT-5 Mini" },
  { value: "openai/gpt-5", label: "GPT-5 (potente)" },
];

export default function AssistenteIA() {
  const { user } = useAuth();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [model, setModel] = useState("google/gemini-2.5-flash");
  const [loading, setLoading] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Load conversations
  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data, error } = await supabase
        .from("ai_assistant_conversations")
        .select("id, title, model, pinned, updated_at")
        .order("pinned", { ascending: false })
        .order("updated_at", { ascending: false })
        .limit(50);
      if (error) {
        console.error(error);
        return;
      }
      setConversations(data || []);
    })();
  }, [user]);

  // Load messages of active conversation
  useEffect(() => {
    if (!activeId) {
      setMessages([]);
      return;
    }
    (async () => {
      setLoading(true);
      const { data, error } = await supabase
        .from("ai_assistant_messages")
        .select("id, role, content")
        .eq("conversation_id", activeId)
        .order("created_at");
      setLoading(false);
      if (error) {
        console.error(error);
        return;
      }
      setMessages(
        (data || [])
          .filter((m) => m.role === "user" || m.role === "assistant")
          .map((m) => ({ id: m.id, role: m.role as "user" | "assistant", content: m.content })),
      );
      const conv = conversations.find((c) => c.id === activeId);
      if (conv) setModel(conv.model);
    })();
  }, [activeId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-scroll
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, streaming]);

  const handleNewChat = () => {
    setActiveId(null);
    setMessages([]);
    setInput("");
  };

  const refreshConversations = async () => {
    const { data } = await supabase
      .from("ai_assistant_conversations")
      .select("id, title, model, pinned, updated_at")
      .order("pinned", { ascending: false })
      .order("updated_at", { ascending: false })
      .limit(50);
    setConversations(data || []);
  };

  const ensureConversation = async (firstMessage: string): Promise<string | null> => {
    if (activeId) return activeId;
    if (!user) return null;
    const title = firstMessage.slice(0, 60).replace(/\s+/g, " ").trim() || "Nova conversa";
    const { data, error } = await supabase
      .from("ai_assistant_conversations")
      .insert({ user_id: user.id, title, model })
      .select("id")
      .single();
    if (error || !data) {
      console.error(error);
      toast({ title: "Erro", description: "Não foi possível criar a conversa.", variant: "destructive" });
      return null;
    }
    setActiveId(data.id);
    await refreshConversations();
    return data.id;
  };

  const handleSend = async () => {
    const text = input.trim();
    if (!text || streaming) return;
    setInput("");

    const convId = await ensureConversation(text);
    if (!convId) return;

    const userMsg: Msg = { role: "user", content: text };
    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);

    // Persist user message
    await supabase.from("ai_assistant_messages").insert({
      conversation_id: convId,
      role: "user",
      content: text,
    });

    setStreaming(true);
    let assistantText = "";

    try {
      const controller = new AbortController();
      abortRef.current = controller;

      const resp = await fetch(CHAT_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}`,
        },
        body: JSON.stringify({
          model,
          messages: nextMessages.map((m) => ({ role: m.role, content: m.content })),
        }),
        signal: controller.signal,
      });

      if (resp.status === 429) throw new Error("Limite de requisições excedido. Tente novamente em alguns minutos.");
      if (resp.status === 402) throw new Error("Créditos insuficientes. Adicione créditos ao workspace.");
      if (!resp.ok || !resp.body) {
        const data = await resp.json().catch(() => ({}));
        throw new Error(data?.error || "Erro ao chamar assistente.");
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let done = false;

      const upsertAssistant = (chunk: string) => {
        assistantText += chunk;
        setMessages((prev) => {
          const last = prev[prev.length - 1];
          if (last?.role === "assistant") {
            return prev.map((m, i) => (i === prev.length - 1 ? { ...m, content: assistantText } : m));
          }
          return [...prev, { role: "assistant", content: assistantText }];
        });
      };

      while (!done) {
        const { done: rDone, value } = await reader.read();
        if (rDone) break;
        buffer += decoder.decode(value, { stream: true });
        let nl: number;
        while ((nl = buffer.indexOf("\n")) !== -1) {
          let line = buffer.slice(0, nl);
          buffer = buffer.slice(nl + 1);
          if (line.endsWith("\r")) line = line.slice(0, -1);
          if (!line || line.startsWith(":")) continue;
          if (!line.startsWith("data: ")) continue;
          const json = line.slice(6).trim();
          if (json === "[DONE]") {
            done = true;
            break;
          }
          try {
            const parsed = JSON.parse(json);
            const content = parsed?.choices?.[0]?.delta?.content;
            if (content) upsertAssistant(content);
          } catch {
            buffer = line + "\n" + buffer;
            break;
          }
        }
      }

      // Persist assistant message
      if (assistantText) {
        await supabase.from("ai_assistant_messages").insert({
          conversation_id: convId,
          role: "assistant",
          content: assistantText,
        });
        await supabase
          .from("ai_assistant_conversations")
          .update({ model, updated_at: new Date().toISOString() })
          .eq("id", convId);
        await refreshConversations();
      }
    } catch (err) {
      console.error("Chat error:", err);
      toast({
        title: "Erro",
        description: err instanceof Error ? err.message : "Falha ao chamar o assistente.",
        variant: "destructive",
      });
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  };

  const handleDelete = async (id: string) => {
    await supabase.from("ai_assistant_conversations").delete().eq("id", id);
    setConversations((prev) => prev.filter((c) => c.id !== id));
    if (activeId === id) handleNewChat();
  };

  const handleTogglePin = async (conv: Conversation) => {
    await supabase.from("ai_assistant_conversations").update({ pinned: !conv.pinned }).eq("id", conv.id);
    refreshConversations();
  };

  const sortedConversations = useMemo(() => conversations, [conversations]);

  return (
    <div className="flex flex-col h-[calc(100vh-8rem)] gap-4">
      <div className="flex items-center gap-3">
        <div className="p-3 rounded-xl bg-primary/10 text-primary">
          <Sparkles className="w-6 h-6" />
        </div>
        <div className="flex-1">
          <h1 className="text-2xl font-bold text-foreground">Assistente de IA</h1>
          <p className="text-sm text-muted-foreground">
            Converse com a IA para tirar dúvidas jurídicas, gerar textos e resumos.
          </p>
        </div>
        <Select value={model} onValueChange={setModel}>
          <SelectTrigger className="w-[220px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {MODELS.map((m) => (
              <SelectItem key={m.value} value={m.value}>
                {m.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-4 flex-1 min-h-0">
        {/* Sidebar conversations */}
        <Card className="flex flex-col min-h-0">
          <div className="p-3 border-b">
            <Button onClick={handleNewChat} className="w-full" size="sm">
              <Plus className="w-4 h-4 mr-1" /> Nova conversa
            </Button>
          </div>
          <ScrollArea className="flex-1">
            <div className="p-2 space-y-1">
              {sortedConversations.length === 0 && (
                <p className="text-xs text-muted-foreground text-center py-6">
                  Nenhuma conversa salva ainda.
                </p>
              )}
              {sortedConversations.map((c) => (
                <div
                  key={c.id}
                  className={`group flex items-start gap-2 p-2 rounded-lg cursor-pointer transition-colors ${
                    activeId === c.id ? "bg-primary/10" : "hover:bg-muted/60"
                  }`}
                  onClick={() => setActiveId(c.id)}
                >
                  <MessageSquare className="w-4 h-4 mt-0.5 text-muted-foreground shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium text-foreground truncate">{c.title}</p>
                    <p className="text-[10px] text-muted-foreground">
                      {formatDistanceToNow(new Date(c.updated_at), { addSuffix: true, locale: ptBR })}
                    </p>
                  </div>
                  <button
                    className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-foreground"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleTogglePin(c);
                    }}
                    title={c.pinned ? "Desafixar" : "Fixar"}
                  >
                    {c.pinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDelete(c.id);
                    }}
                    title="Excluir"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </ScrollArea>
        </Card>

        {/* Chat area */}
        <Card className="flex flex-col min-h-0">
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4">
            {loading && (
              <div className="flex items-center justify-center py-10 text-muted-foreground text-sm">
                <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Carregando conversa...
              </div>
            )}
            {!loading && messages.length === 0 && (
              <div className="flex flex-col items-center justify-center h-full text-center text-muted-foreground py-12">
                <Bot className="w-12 h-12 mb-3 text-primary/60" />
                <p className="text-sm">Comece uma nova conversa.</p>
                <p className="text-xs mt-1">Pergunte algo, peça um resumo ou rascunhe um texto.</p>
              </div>
            )}
            {messages.map((m, idx) => (
              <div
                key={m.id ?? idx}
                className={`flex gap-3 ${m.role === "user" ? "justify-end" : "justify-start"}`}
              >
                {m.role === "assistant" && (
                  <div className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <Bot className="w-4 h-4" />
                  </div>
                )}
                <div
                  className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm ${
                    m.role === "user"
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-foreground"
                  }`}
                >
                  {m.role === "assistant" ? (
                    <MarkdownRenderer content={m.content || "..."} />
                  ) : (
                    <p className="whitespace-pre-wrap">{m.content}</p>
                  )}
                </div>
                {m.role === "user" && (
                  <div className="w-8 h-8 rounded-full bg-secondary text-secondary-foreground flex items-center justify-center shrink-0">
                    <User className="w-4 h-4" />
                  </div>
                )}
              </div>
            ))}
            {streaming && messages[messages.length - 1]?.role !== "assistant" && (
              <div className="flex items-center gap-2 text-muted-foreground text-xs">
                <Loader2 className="w-3 h-3 animate-spin" /> Pensando...
              </div>
            )}
          </div>

          <div className="p-3 border-t">
            <div className="flex items-end gap-2">
              <Textarea
                placeholder="Digite sua mensagem... (Enter para enviar, Shift+Enter para quebrar linha)"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                disabled={streaming}
                className="min-h-[60px] max-h-[160px] resize-none"
              />
              <Button onClick={handleSend} disabled={!input.trim() || streaming} size="lg">
                {streaming ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              </Button>
            </div>
            <div className="flex items-center justify-between mt-2">
              <Badge variant="outline" className="text-[10px]">
                Modelo: {MODELS.find((m) => m.value === model)?.label}
              </Badge>
              <span className="text-[10px] text-muted-foreground">
                As respostas são geradas por IA. Confirme informações jurídicas críticas.
              </span>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
