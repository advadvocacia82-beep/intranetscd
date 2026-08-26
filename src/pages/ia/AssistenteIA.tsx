import { useState, useEffect, useRef, useCallback } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import MarkdownRenderer from "@/components/ia/MarkdownRenderer";
import jsPDF from "jspdf";
import {
  Bot, Plus, Send, Square, Paperclip, Mic, MicOff, BookMarked, Star,
  Download, Copy, Volume2, Trash2, Pin, PinOff, Sparkles, X, FileText, Loader2,
} from "lucide-react";

// ============================ TYPES ============================
interface Conversation {
  id: string;
  title: string;
  model: string;
  pinned: boolean;
  last_message_at: string;
}
interface Message {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  attachments?: Array<{ name: string; content?: string }>;
  created_at?: string;
}
interface PromptTemplate {
  id: string;
  title: string;
  category: string;
  prompt: string;
  description: string | null;
}
interface Favorite {
  id: string;
  content: string;
  model: string | null;
  notes: string | null;
  created_at: string;
}
interface Attachment { name: string; content: string }

// ============================ MODELS ============================
const MODEL_GROUPS = [
  {
    label: "Google Gemini (Lovable AI)",
    available: true,
    models: [
      { value: "google/gemini-2.5-flash", label: "Gemini 2.5 Flash (padrão)" },
      { value: "google/gemini-2.5-flash-lite", label: "Gemini 2.5 Flash Lite" },
      { value: "google/gemini-2.5-pro", label: "Gemini 2.5 Pro" },
      { value: "google/gemini-3-flash-preview", label: "Gemini 3 Flash Preview" },
      { value: "google/gemini-3.1-pro-preview", label: "Gemini 3.1 Pro Preview" },
    ],
  },
  {
    label: "OpenAI GPT (Lovable AI)",
    available: true,
    models: [
      { value: "openai/gpt-5.6-sol", label: "GPT-5.6 Sol (Top)" },
      { value: "openai/gpt-5.6-terra", label: "GPT-5.6 Terra (Equilibrado)" },
      { value: "openai/gpt-5.6-luna", label: "GPT-5.6 Luna (Rápido)" },
      { value: "openai/gpt-5.5", label: "GPT-5.5" },
    ],
  },
  {
    label: "Anthropic Claude (requer ANTHROPIC_API_KEY)",
    available: true, // secret already configured
    models: [
      { value: "anthropic/claude-opus-4-8", label: "Claude Opus 4.8" },
      { value: "anthropic/claude-sonnet-4-6", label: "Claude Sonnet 4.6" },
      { value: "anthropic/claude-haiku-4-5", label: "Claude Haiku 4.5" },
    ],
  },
  {
    label: "OpenAI Direto (requer OPENAI_API_KEY)",
    available: false,
    models: [
      { value: "openai-direct/gpt-4o", label: "GPT-4o" },
      { value: "openai-direct/gpt-4o-mini", label: "GPT-4o Mini" },
    ],
  },
  {
    label: "Perplexity (requer PERPLEXITY_API_KEY)",
    available: false,
    models: [
      { value: "perplexity/sonar", label: "Sonar" },
      { value: "perplexity/sonar-pro", label: "Sonar Pro" },
    ],
  },
];

// ============================ COMPONENT ============================
export default function AssistenteIA() {
  const { user, session } = useAuth();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [model, setModel] = useState("google/gemini-2.5-flash");
  const [streaming, setStreaming] = useState(false);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [recording, setRecording] = useState(false);
  const [templates, setTemplates] = useState<PromptTemplate[]>([]);
  const [favorites, setFavorites] = useState<Favorite[]>([]);

  const abortRef = useRef<AbortController | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Load conversations
  useEffect(() => {
    if (!user) return;
    (supabase as any)
      .from("ai_conversations")
      .select("id,title,model,pinned,last_message_at")
      .order("pinned", { ascending: false })
      .order("last_message_at", { ascending: false })
      .then(({ data }: any) => setConversations(data || []));
    (supabase as any)
      .from("ai_prompt_templates")
      .select("*")
      .eq("is_active", true)
      .order("category")
      .then(({ data }: any) => setTemplates(data || []));
    (supabase as any)
      .from("ai_message_favorites")
      .select("*")
      .order("created_at", { ascending: false })
      .then(({ data }: any) => setFavorites(data || []));
  }, [user]);

  // Load messages when active conversation changes
  useEffect(() => {
    if (!activeId) { setMessages([]); return; }
    (supabase as any)
      .from("ai_messages")
      .select("id,role,content,attachments,created_at")
      .eq("conversation_id", activeId)
      .order("created_at")
      .then(({ data }: any) => setMessages(data || []));
  }, [activeId]);

  // Auto-scroll
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, streaming]);

  const refreshConversations = async () => {
    const { data } = await (supabase as any)
      .from("ai_conversations")
      .select("id,title,model,pinned,last_message_at")
      .order("pinned", { ascending: false })
      .order("last_message_at", { ascending: false });
    setConversations(data || []);
  };

  const newConversation = async () => {
    if (!user) return;
    const { data, error } = await (supabase as any)
      .from("ai_conversations")
      .insert({ user_id: user.id, title: "Nova conversa", model })
      .select()
      .single();
    if (error) { toast.error("Erro ao criar conversa"); return; }
    setActiveId(data.id);
    setMessages([]);
    refreshConversations();
  };

  const togglePin = async (id: string, pinned: boolean) => {
    await (supabase as any).from("ai_conversations").update({ pinned: !pinned }).eq("id", id);
    refreshConversations();
  };

  const deleteConversation = async (id: string) => {
    await (supabase as any).from("ai_conversations").delete().eq("id", id);
    if (activeId === id) { setActiveId(null); setMessages([]); }
    refreshConversations();
  };

  // ============== FILE ATTACHMENTS ==============
  const handleFiles = async (files: FileList | null) => {
    if (!files) return;
    const arr = Array.from(files).slice(0, 5 - attachments.length);
    const next: Attachment[] = [];
    for (const f of arr) {
      try {
        const text = await f.text();
        next.push({ name: f.name, content: text.slice(0, 50000) });
      } catch {
        next.push({ name: f.name, content: "(binário)" });
      }
    }
    setAttachments(prev => [...prev, ...next]);
  };

  // ============== VOICE ==============
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      chunksRef.current = [];
      mr.ondataavailable = e => chunksRef.current.push(e.data);
      mr.onstop = async () => {
        stream.getTracks().forEach(t => t.stop());
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        const reader = new FileReader();
        reader.onload = async () => {
          const base64 = (reader.result as string).split(",")[1];
          toast.loading("Transcrevendo áudio...", { id: "transcribe" });
          try {
            const { data, error } = await supabase.functions.invoke("voice-to-text", {
              body: { audio: base64 },
            });
            toast.dismiss("transcribe");
            if (error) throw error;
            if (data?.text) setInput(prev => prev ? `${prev} ${data.text}` : data.text);
          } catch (err: any) {
            toast.error("Erro na transcrição: " + err.message);
          }
        };
        reader.readAsDataURL(blob);
      };
      mr.start();
      recRef.current = mr;
      setRecording(true);
    } catch {
      toast.error("Permissão de microfone negada");
    }
  };
  const stopRecording = () => { recRef.current?.stop(); setRecording(false); };

  // ============== SEND ==============
  const send = useCallback(async () => {
    if (!input.trim() || streaming || !user || !session) return;

    let convId = activeId;
    if (!convId) {
      const { data, error } = await (supabase as any)
        .from("ai_conversations")
        .insert({ user_id: user.id, title: input.slice(0, 50), model })
        .select().single();
      if (error) { toast.error("Erro ao criar conversa"); return; }
      convId = data.id;
      setActiveId(convId);
      refreshConversations();
    }

    const userMsg: Message = {
      id: crypto.randomUUID(),
      role: "user",
      content: input,
      attachments: attachments.length ? attachments.map(a => ({ name: a.name })) : undefined,
    };
    setMessages(prev => [...prev, userMsg]);
    const currentInput = input;
    const currentAttachments = attachments;
    setInput("");
    setAttachments([]);

    await (supabase as any).from("ai_messages").insert({
      conversation_id: convId,
      role: "user",
      content: currentInput,
      attachments: currentAttachments.map(a => ({ name: a.name })),
    });

    setStreaming(true);
    const assistantId = crypto.randomUUID();
    setMessages(prev => [...prev, { id: assistantId, role: "assistant", content: "" }]);
    let assistantText = "";

    const ctrl = new AbortController();
    abortRef.current = ctrl;

    try {
      const resp = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/ai-assistant`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          messages: [...messages, userMsg].map(m => ({ role: m.role, content: m.content })),
          model,
          attachments: currentAttachments,
        }),
        signal: ctrl.signal,
      });

      if (resp.status === 429) { toast.error("Limite de requisições excedido. Tente em alguns minutos."); throw new Error("rate"); }
      if (resp.status === 402) { toast.error("Créditos insuficientes na Lovable AI."); throw new Error("credits"); }
      if (!resp.ok || !resp.body) {
        const err = await resp.json().catch(() => ({}));
        toast.error(err.error || "Erro no provedor de IA");
        throw new Error("api");
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      let done = false;
      while (!done) {
        const { done: d, value } = await reader.read();
        if (d) break;
        buf += decoder.decode(value, { stream: true });
        let nl: number;
        while ((nl = buf.indexOf("\n")) !== -1) {
          let line = buf.slice(0, nl);
          buf = buf.slice(nl + 1);
          if (line.endsWith("\r")) line = line.slice(0, -1);
          if (!line.startsWith("data: ")) continue;
          const json = line.slice(6).trim();
          if (json === "[DONE]") { done = true; break; }
          try {
            const p = JSON.parse(json);
            const content = p.choices?.[0]?.delta?.content;
            if (content) {
              assistantText += content;
              setMessages(prev => prev.map(m => m.id === assistantId ? { ...m, content: assistantText } : m));
            }
          } catch { buf = line + "\n" + buf; break; }
        }
      }

      // Persist assistant message
      await (supabase as any).from("ai_messages").insert({
        conversation_id: convId,
        role: "assistant",
        content: assistantText,
      });
      await (supabase as any).from("ai_conversations")
        .update({ last_message_at: new Date().toISOString(), model })
        .eq("id", convId);
      refreshConversations();
    } catch (e: any) {
      if (e.name !== "AbortError" && !["rate","credits","api"].includes(e.message)) {
        toast.error("Erro ao processar resposta");
      }
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  }, [input, streaming, user, session, activeId, model, attachments, messages]);

  const cancelStream = () => { abortRef.current?.abort(); setStreaming(false); };

  // ============== ACTIONS ==============
  const copyText = (t: string) => {
    navigator.clipboard.writeText(t);
    toast.success("Copiado!");
  };

  const speak = (t: string) => {
    if (!("speechSynthesis" in window)) { toast.error("TTS não suportado"); return; }
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(t);
    const v = window.speechSynthesis.getVoices().find(x => x.lang.startsWith("pt"));
    if (v) u.voice = v;
    u.lang = "pt-BR";
    window.speechSynthesis.speak(u);
  };

  const favorite = async (msg: Message) => {
    if (!user) return;
    const { error } = await (supabase as any).from("ai_message_favorites").insert({
      user_id: user.id,
      message_id: msg.id,
      conversation_id: activeId,
      content: msg.content,
      model,
    });
    if (error) toast.error("Erro ao favoritar");
    else {
      toast.success("Favoritado!");
      const { data } = await (supabase as any).from("ai_message_favorites").select("*").order("created_at", { ascending: false });
      setFavorites(data || []);
    }
  };

  const exportTxt = () => {
    const text = messages.map(m => `[${m.role.toUpperCase()}]\n${m.content}\n`).join("\n");
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = `conversa-${Date.now()}.txt`; a.click();
    URL.revokeObjectURL(url);
  };

  const exportPdf = () => {
    const doc = new jsPDF();
    let y = 15;
    doc.setFontSize(14); doc.text("Conversa - Assistente de IA", 10, y); y += 10;
    doc.setFontSize(10);
    messages.forEach(m => {
      const lines = doc.splitTextToSize(`[${m.role.toUpperCase()}]\n${m.content}\n`, 190);
      lines.forEach((l: string) => {
        if (y > 280) { doc.addPage(); y = 15; }
        doc.text(l, 10, y); y += 5;
      });
      y += 3;
    });
    doc.save(`conversa-${Date.now()}.pdf`);
  };

  const useTemplate = (t: PromptTemplate) => {
    setInput(t.prompt);
    toast.success(`Template "${t.title}" carregado`);
  };

  // ============================ RENDER ============================
  return (
    <div className="flex h-[calc(100vh-4rem)] bg-background">
      {/* Sidebar */}
      <aside className="w-72 border-r bg-card flex flex-col">
        <div className="p-3 border-b">
          <Button onClick={newConversation} className="w-full" size="sm">
            <Plus className="w-4 h-4 mr-2" /> Nova Conversa
          </Button>
        </div>
        <ScrollArea className="flex-1">
          <div className="p-2 space-y-1">
            {conversations.length === 0 && (
              <p className="text-xs text-muted-foreground p-3 text-center">Nenhuma conversa ainda</p>
            )}
            {conversations.map(c => (
              <div
                key={c.id}
                className={`group flex items-center gap-1 px-2 py-2 rounded-lg cursor-pointer text-sm ${activeId === c.id ? "bg-accent" : "hover:bg-muted"}`}
                onClick={() => setActiveId(c.id)}
              >
                {c.pinned && <Pin className="w-3 h-3 shrink-0 text-primary" />}
                <span className="flex-1 truncate">{c.title}</span>
                <button
                  onClick={(e) => { e.stopPropagation(); togglePin(c.id, c.pinned); }}
                  className="opacity-0 group-hover:opacity-100"
                  aria-label="Fixar"
                >
                  {c.pinned ? <PinOff className="w-3 h-3" /> : <Pin className="w-3 h-3" />}
                </button>
                <button
                  onClick={(e) => { e.stopPropagation(); deleteConversation(c.id); }}
                  className="opacity-0 group-hover:opacity-100 text-destructive"
                  aria-label="Excluir"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        </ScrollArea>
      </aside>

      {/* Main */}
      <main className="flex-1 flex flex-col">
        {/* Header */}
        <header className="border-b p-3 flex items-center gap-2 flex-wrap">
          <Bot className="w-5 h-5 text-primary" />
          <h1 className="font-semibold">Assistente de IA</h1>
          <div className="ml-auto flex items-center gap-2 flex-wrap">
            <Select value={model} onValueChange={setModel}>
              <SelectTrigger className="w-[260px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                {MODEL_GROUPS.map(g => (
                  <SelectGroup key={g.label}>
                    <SelectLabel className={!g.available ? "text-muted-foreground" : ""}>
                      {g.label} {!g.available && "🔒"}
                    </SelectLabel>
                    {g.models.map(m => (
                      <SelectItem key={m.value} value={m.value} disabled={!g.available}>
                        {m.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                ))}
              </SelectContent>
            </Select>

            {/* Templates */}
            <Dialog>
              <DialogTrigger asChild>
                <Button variant="outline" size="sm"><BookMarked className="w-4 h-4 mr-1" />Templates</Button>
              </DialogTrigger>
              <DialogContent className="max-w-2xl max-h-[70vh] overflow-auto">
                <DialogHeader><DialogTitle>Templates Jurídicos</DialogTitle></DialogHeader>
                <div className="space-y-2">
                  {templates.map(t => (
                    <div key={t.id} className="border rounded-lg p-3 hover:bg-muted/50 cursor-pointer" onClick={() => useTemplate(t)}>
                      <div className="flex items-center justify-between">
                        <h3 className="font-semibold text-sm">{t.title}</h3>
                        <Badge variant="secondary">{t.category}</Badge>
                      </div>
                      {t.description && <p className="text-xs text-muted-foreground mt-1">{t.description}</p>}
                    </div>
                  ))}
                </div>
              </DialogContent>
            </Dialog>

            {/* Favorites */}
            <Sheet>
              <SheetTrigger asChild>
                <Button variant="outline" size="sm"><Star className="w-4 h-4 mr-1" />Favoritos</Button>
              </SheetTrigger>
              <SheetContent className="w-[480px] sm:max-w-md">
                <SheetHeader><SheetTitle>Mensagens Favoritadas</SheetTitle></SheetHeader>
                <ScrollArea className="h-[calc(100vh-100px)] mt-4">
                  <div className="space-y-3 pr-2">
                    {favorites.length === 0 && <p className="text-sm text-muted-foreground">Nenhum favorito.</p>}
                    {favorites.map(f => (
                      <div key={f.id} className="border rounded-lg p-3 text-sm">
                        <div className="flex items-center justify-between mb-1">
                          {f.model && <Badge variant="outline" className="text-xs">{f.model}</Badge>}
                          <Button variant="ghost" size="icon" className="h-6 w-6" onClick={async () => {
                            await (supabase as any).from("ai_message_favorites").delete().eq("id", f.id);
                            setFavorites(prev => prev.filter(x => x.id !== f.id));
                          }}>
                            <Trash2 className="w-3 h-3" />
                          </Button>
                        </div>
                        <p className="line-clamp-4 whitespace-pre-wrap">{f.content}</p>
                      </div>
                    ))}
                  </div>
                </ScrollArea>
              </SheetContent>
            </Sheet>

            <Button variant="outline" size="sm" onClick={exportTxt} disabled={messages.length === 0}>
              <Download className="w-4 h-4 mr-1" />TXT
            </Button>
            <Button variant="outline" size="sm" onClick={exportPdf} disabled={messages.length === 0}>
              <Download className="w-4 h-4 mr-1" />PDF
            </Button>
          </div>
        </header>

        {/* Messages */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.length === 0 && (
            <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto">
              <Sparkles className="w-12 h-12 text-primary mb-3" />
              <h2 className="text-xl font-semibold mb-2">Como posso ajudar?</h2>
              <p className="text-sm text-muted-foreground">
                Faça perguntas jurídicas, anexe documentos, use templates ou grave sua dúvida por voz.
              </p>
              <div className="mt-4 text-xs">
                <Link to="/ia/pesquisa-jurisprudencial" className="text-primary hover:underline">
                  Quer pesquisar jurisprudência? →
                </Link>
              </div>
            </div>
          )}
          {messages.map(m => (
            <div key={m.id} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[80%] rounded-2xl px-4 py-3 ${m.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
                {m.role === "assistant" ? (
                  <MarkdownRenderer content={m.content || (streaming ? "▋" : "")} />
                ) : (
                  <div className="whitespace-pre-wrap text-sm">{m.content}</div>
                )}
                {m.attachments && m.attachments.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {m.attachments.map((a, i) => (
                      <Badge key={i} variant="secondary" className="text-xs">
                        <FileText className="w-3 h-3 mr-1" />{a.name}
                      </Badge>
                    ))}
                  </div>
                )}
                {m.role === "assistant" && m.content && (
                  <div className="flex gap-1 mt-2 -mb-1">
                    <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => copyText(m.content)}>
                      <Copy className="w-3 h-3" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => speak(m.content)}>
                      <Volume2 className="w-3 h-3" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => favorite(m)}>
                      <Star className="w-3 h-3" />
                    </Button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Input */}
        <div className="border-t p-3 space-y-2">
          {attachments.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {attachments.map((a, i) => (
                <Badge key={i} variant="secondary" className="gap-1">
                  <FileText className="w-3 h-3" />{a.name}
                  <button onClick={() => setAttachments(prev => prev.filter((_, idx) => idx !== i))}>
                    <X className="w-3 h-3" />
                  </button>
                </Badge>
              ))}
            </div>
          )}
          <div className="flex items-end gap-2">
            <input type="file" id="att-file" className="hidden" multiple onChange={e => handleFiles(e.target.files)} />
            <Button variant="outline" size="icon" disabled={attachments.length >= 5} onClick={() => document.getElementById("att-file")?.click()}>
              <Paperclip className="w-4 h-4" />
            </Button>
            <Button variant={recording ? "destructive" : "outline"} size="icon" onClick={recording ? stopRecording : startRecording}>
              {recording ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </Button>
            <Textarea
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
              placeholder="Digite sua mensagem... (Enter envia, Shift+Enter quebra linha)"
              className="resize-none min-h-[44px] max-h-32"
              rows={1}
              disabled={streaming}
            />
            {streaming ? (
              <Button variant="destructive" size="icon" onClick={cancelStream}>
                <Square className="w-4 h-4" />
              </Button>
            ) : (
              <Button size="icon" onClick={send} disabled={!input.trim()}>
                {streaming ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              </Button>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
