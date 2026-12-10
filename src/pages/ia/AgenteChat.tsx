import { useEffect, useMemo, useRef, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import {
  ArrowLeft,
  Bot,
  Send,
  Plus,
  Trash2,
  MessageSquare,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  Heart,
  Briefcase,
  Shield,
  Banknote,
  FileCheck,
  Languages,
  Sparkles,
  Paperclip,
  Mic,
  Square,
  FileText,
  Image as ImageIcon,
  Loader2,
  Pencil,
  Archive,
  ArchiveRestore,
  MoreHorizontal,
} from "lucide-react";
import { toast } from "sonner";
import { AgentMessageActions } from "@/components/ia/AgentMessageActions";
import MessageSources, { type AgentSource } from "@/components/ia/MessageSources";
import DocaiFontes, { type DocaiContexto } from "@/components/ia/DocaiFontes";
import {
  ListaMencaoClientes,
  BadgeClienteAtivo,
  type ClienteContexto,
} from "@/components/ia/MencaoClienteDocumentos";
import { MAX_ANEXO_BYTES, processFile, type Attachment } from "@/lib/fileExtract";
import { UserMessageWithAttachments } from "@/components/ia/UserMessageWithAttachments";
import { deriveProvider, providerSupportsImages } from "@/lib/aiProvider";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";



const ICONS: Record<string, any> = {
  Bot,
  Heart,
  Briefcase,
  Shield,
  Banknote,
  FileCheck,
  Languages,
  Sparkles,
};

interface Msg {
  id?: string;
  role: "user" | "assistant" | "system";
  content: string;
  /** Fontes da busca na web — apoio de conferência na tela; não vai para Word/PDF. */
  sources?: AgentSource[];
  /** Documentos do cliente realmente lidos para gerar a resposta. */
  docai?: DocaiContexto;
}

const titleFromMessage = (s: string) => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > 40 ? t.slice(0, 40) + "…" : t || "Nova conversa";
};

// Markdown components com tipografia rica
const mdComponents = {
  h1: (p: any) => <h1 className="text-lg font-medium mb-2 mt-1" {...p} />,
  h2: (p: any) => <h2 className="text-base font-medium mb-2 mt-3" {...p} />,
  h3: (p: any) => <h3 className="text-sm font-medium mb-1.5 mt-2" {...p} />,
  p: (p: any) => <p className="mb-2 leading-relaxed last:mb-0" {...p} />,
  ul: (p: any) => <ul className="list-disc pl-5 mb-2 space-y-0.5" {...p} />,
  ol: (p: any) => <ol className="list-decimal pl-5 mb-2 space-y-0.5" {...p} />,
  li: (p: any) => <li className="leading-relaxed" {...p} />,
  code: ({ inline, className, children, ...rest }: any) =>
    inline ? (
      <code
        className="bg-background/80 border border-border/60 px-1.5 py-0.5 rounded text-[13px] font-mono"
        {...rest}
      >
        {children}
      </code>
    ) : (
      <code className={className} {...rest}>
        {children}
      </code>
    ),
  pre: (p: any) => (
    <pre
      className="bg-background/80 border border-border/60 p-3 rounded-lg overflow-x-auto text-[13px] my-2"
      {...p}
    />
  ),
  blockquote: (p: any) => (
    <blockquote
      className="border-l-2 border-violet-600 pl-3 my-2 text-muted-foreground italic"
      {...p}
    />
  ),
  table: (p: any) => (
    <div className="overflow-x-auto my-2">
      <table className="w-full border-collapse text-[13px]" {...p} />
    </div>
  ),
  th: (p: any) => (
    <th className="border border-border/60 px-2.5 py-1.5 text-left font-medium bg-muted/60" {...p} />
  ),
  td: (p: any) => <td className="border border-border/60 px-2.5 py-1.5 align-top" {...p} />,
  a: (p: any) => <a className="text-violet-600 underline underline-offset-2" {...p} />,
};

export default function AgenteChat() {
  const { agentId = "" } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [progressLabel, setProgressLabel] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [showArchived, setShowArchived] = useState(false);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [isProcessingFile, setIsProcessingFile] = useState(false);
  const [progressoArquivo, setProgressoArquivo] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  // Contexto documental: cliente selecionado com "@" (lê os arquivos da pasta dele)
  const [clienteContexto, setClienteContexto] = useState<ClienteContexto | null>(null);
  const [mencaoTermo, setMencaoTermo] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  // Guardas contra a corrida entre o stream e o recarregamento de mensagens
  const streamingRef = useRef(false);
  const skipLoadRef = useRef<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recorderStreamRef = useRef<MediaStream | null>(null);


  // Cronômetro do "pensando…" para o usuário ver que a resposta está em andamento
  useEffect(() => {
    if (!isStreaming) {
      setElapsed(0);
      return;
    }
    setElapsed(0);
    const t = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [isStreaming]);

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
      if (error) {
        // Falha de rede/RLS não deve derrubar a tela do agente
        console.error("[AgenteChat] falha ao listar conversas:", error);
        return [];
      }
      return data ?? [];
    },
    retry: 2,
    enabled: !!agentId && !!user?.id,

  });

  // Carregar mensagens da conversa selecionada.
  // IMPORTANTE: nunca sobrescrever a tela enquanto a resposta está sendo
  // transmitida — a conversa é criada durante o envio e este efeito disparava
  // no meio do stream, apagando o texto (usuário só via após dar F5).
  useEffect(() => {
    if (!conversationId) {
      if (!streamingRef.current) setMessages([]);
      return;
    }
    if (streamingRef.current || skipLoadRef.current === conversationId) {
      skipLoadRef.current = null;
      return;
    }
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase
        .from("intranet_agent_messages")
        .select("*")
        .eq("conversation_id", conversationId)
        .order("created_at");
      if (cancelled || streamingRef.current) return;
      if (error) {
        console.error("[AgenteChat] falha ao carregar mensagens:", error);
        toast.error("Não foi possível carregar as mensagens desta conversa.");
        return;
      }
      setMessages(
        (data ?? []).map((m: any) => ({
          id: m.id,
          role: m.role,
          content: m.content,
          sources: Array.isArray(m.sources) ? (m.sources as AgentSource[]) : undefined,
          docai: (m as any).docai_sources ?? undefined,
        }))
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [conversationId]);


  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  // Auto-resize textarea
  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight, 160) + "px";
  }, [input]);

  const ensureConversation = async (firstMessage: string): Promise<string> => {
    if (conversationId) return conversationId;
    const { data, error } = await supabase
      .from("intranet_agent_conversations")
      .insert({
        user_id: user?.id,
        agent_id: agentId,
        title: titleFromMessage(firstMessage),
      })
      .select()
      .single();
    if (error) throw error;
    // marca para o efeito não recarregar (e apagar) o stream em andamento
    skipLoadRef.current = data.id;
    setConversationId(data.id);
    queryClient.invalidateQueries({ queryKey: ["agent-conversations", agentId, user?.id] });

    return data.id;
  };

  // ---- Anexos ----
  const handlePickFiles = () => fileInputRef.current?.click();

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (!files.length) return;
    setIsProcessingFile(true);
    try {
      const processed: Attachment[] = [];
      for (const f of files) {
        if (f.size > MAX_ANEXO_BYTES) {
          toast.error(`${f.name}: máximo ${MAX_ANEXO_BYTES / 1024 / 1024} MB por arquivo`);
          continue;
        }
        try {
          setProgressoArquivo(`Lendo ${f.name}…`);
          const a = await processFile(f, setProgressoArquivo);
          processed.push(a);
          if (a.kind === "text" && a.aviso) toast.warning(`${f.name}: ${a.aviso}`);
          if (a.kind === "image" && !a.text) toast.warning(`${f.name}: não consegui ler o texto da imagem; ela vai só como imagem.`);
        } catch (err: any) {
          toast.error(`Falha ao ler ${f.name}: ${err?.message ?? "erro"}`);
        }
      }
      setAttachments((prev) => [...prev, ...processed]);
    } finally {
      setIsProcessingFile(false);
      setProgressoArquivo(null);
    }
  };

  const removeAttachment = (idx: number) =>
    setAttachments((prev) => prev.filter((_, i) => i !== idx));

  // ---- Áudio ----
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recorderStreamRef.current = stream;
      const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : "audio/webm";
      const rec = new MediaRecorder(stream, { mimeType: mime });
      recordedChunksRef.current = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordedChunksRef.current.push(ev.data);
      };
      rec.onstop = async () => {
        const blob = new Blob(recordedChunksRef.current, { type: mime });
        recorderStreamRef.current?.getTracks().forEach((t) => t.stop());
        recorderStreamRef.current = null;
        await transcribeBlob(blob);
      };
      rec.start();
      recorderRef.current = rec;
      setIsRecording(true);
    } catch (e: any) {
      toast.error("Não foi possível acessar o microfone");
      console.error(e);
    }
  };

  const stopRecording = () => {
    recorderRef.current?.stop();
    recorderRef.current = null;
    setIsRecording(false);
  };

  const transcribeBlob = async (blob: Blob) => {
    setIsTranscribing(true);
    try {
      const session = await supabase.auth.getSession();
      const token = session.data.session?.access_token;
      const fd = new FormData();
      fd.append("audio", new File([blob], "audio.webm", { type: blob.type }));
      const resp = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/transcribe-audio`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
          body: fd,
        }
      );
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        toast.error(data.error || "Falha ao transcrever áudio");
        return;
      }
      const text = (data.text || "").trim();
      if (!text) {
        toast.warning("Nenhum áudio detectado");
        return;
      }
      setInput((prev) => (prev ? prev + " " + text : text));
      toast.success("Áudio transcrito");
    } catch (e: any) {
      toast.error(e?.message || "Erro na transcrição");
    } finally {
      setIsTranscribing(false);
    }
  };

  const handleSend = async () => {
    const userText = input.trim();
    const hasAttachments = attachments.length > 0;
    if ((!userText && !hasAttachments) || isStreaming || !agent) return;
    setInput("");
    const sentAttachments = attachments;
    setAttachments([]);
    streamingRef.current = true;
    setIsStreaming(true);
    setProgressLabel(clienteContexto ? "Lendo documentos do cliente…" : "Pensando…");

    try {
      const imageAttachments = sentAttachments.filter((a) => a.kind === "image") as Extract<Attachment, { kind: "image" }>[];
      const textAttachments = sentAttachments.filter((a) => a.kind === "text");

      const convId = await ensureConversation(userText || sentAttachments[0]?.name || "Anexo");

      // Upload images to storage so the preview persists in history
      const uploadedImages: { name: string; publicUrl: string; dataUrl: string }[] = [];
      for (const img of imageAttachments) {
        try {
          const ext = (img.name.split(".").pop() || "png").toLowerCase();
          const path = `agents/${agentId}/chat/${convId}/${crypto.randomUUID()}.${ext}`;
          const fileObj = img.file ?? (await (await fetch(img.dataUrl)).blob());
          const { error: upErr } = await supabase.storage
            .from("ai-training-files")
            .upload(path, fileObj as any, { contentType: img.mime || "image/png", upsert: false });
          if (upErr) throw upErr;
          const { data: pub } = supabase.storage.from("ai-training-files").getPublicUrl(path);
          uploadedImages.push({ name: img.name, publicUrl: pub.publicUrl, dataUrl: img.dataUrl });
        } catch (e: any) {
          console.warn("[AgenteChat] image upload failed, using inline dataUrl", e);
          uploadedImages.push({ name: img.name, publicUrl: img.dataUrl, dataUrl: img.dataUrl });
        }
      }

      // Texto persistido com markdown de imagens + anexos textuais
      const textParts: string[] = [];
      if (userText) textParts.push(userText);
      for (const a of textAttachments) {
        const trimmed = (a as any).text?.slice(0, 200000) ?? "";
        textParts.push(`\n\n[Anexo: ${a.name}]\n${trimmed}\n[/Anexo]`);
      }
      // Texto que o GPT leu das imagens: vai para qualquer modelo e fica no histórico.
      for (const img of imageAttachments) {
        if (img.text) textParts.push(`\n\n[Anexo: ${img.name} — texto lido da imagem]\n${img.text.slice(0, 200000)}\n[/Anexo]`);
      }
      for (const u of uploadedImages) {
        textParts.push(`\n\n![${u.name}](${u.publicUrl})`);
      }
      const consolidatedText = textParts.join("");

      const userMsg: Msg = { role: "user", content: consolidatedText };
      const baseMessages = [...messages, userMsg];
      setMessages(baseMessages);

      await supabase.from("intranet_agent_messages").insert({
        conversation_id: convId,
        role: "user",
        content: consolidatedText,
      });

      const provider = (agent as any).provider ?? deriveProvider(agent.model);
      const supportsImages = providerSupportsImages(provider, agent.model);
      if (uploadedImages.length && !supportsImages) {
        toast.info("Este modelo não enxerga imagens: vai o texto lido da imagem.");
      }

      const lastUserContent: any =
        uploadedImages.length && supportsImages
          ? [
              { type: "text", text: consolidatedText.replace(/\n\n!\[[^\]]*\]\([^)]*\)/g, "") || "(ver imagens em anexo)" },
              ...uploadedImages.map((u) => ({
                type: "image_url",
                image_url: { url: u.dataUrl },
              })),
            ]
          : consolidatedText;

      const apiMessages = baseMessages.map((m, idx) =>
        idx === baseMessages.length - 1 && m.role === "user"
          ? { role: m.role, content: lastUserContent }
          : { role: m.role, content: m.content }
      );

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
            messages: apiMessages,
            docaiClientId: clienteContexto?.advboxId ?? null,
          }),
        }
      );

      if (!resp.ok) {
        const err = await resp.json().catch(() => ({}));
        if (resp.status === 429) toast.error(err.error || "Muitas requisições.");
        else if (resp.status === 402) toast.error(err.error || "Créditos esgotados.");
        else toast.error(err.error || "Falha no chat");
        setIsStreaming(false);
        return;
      }

      let assistantText = "";
      let sourcesRecebidas: AgentSource[] = [];
      let docaiRecebido: DocaiContexto | null = null;
      const headerDocai = resp.headers.get("X-Docai-Sources");
      if (headerDocai) {
        try {
          docaiRecebido = JSON.parse(decodeURIComponent(headerDocai)) as DocaiContexto;
        } catch (e) {
          console.warn("[AgenteChat] X-Docai-Sources inválido", e);
        }
      }
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: "", docai: docaiRecebido ?? undefined },
      ]);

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
          if (json === "[DONE]") {
            done = true;
            break;
          }
          try {
            const parsed = JSON.parse(json);
            if (Array.isArray(parsed.sources)) {
              sourcesRecebidas = parsed.sources as AgentSource[];
              setMessages((prev) => {
                const copy = [...prev];
                const last = copy[copy.length - 1];
                if (last?.role === "assistant") {
                  copy[copy.length - 1] = { ...last, sources: sourcesRecebidas };
                }
                return copy;
              });
              continue;
            }
            if (parsed.progress) {
              setProgressLabel(parsed.label || parsed.progress);
              continue;
            }
            if (parsed.error) {
              toast.error(parsed.error);
              continue;
            }
            const delta = parsed.choices?.[0]?.delta?.content;
            if (delta) {
              setProgressLabel(null);
              assistantText += delta;
              setMessages((prev) => {
                const copy = [...prev];
                const anterior = copy[copy.length - 1];
                copy[copy.length - 1] = { ...anterior, role: "assistant", content: assistantText };
                return copy;
              });
            }
          } catch {
            buffer = line + "\n" + buffer;
            break;
          }
        }
      }

      if (!assistantText.trim()) {
        // Stream terminou sem conteúdo: remove a bolha vazia e avisa,
        // em vez de gravar mensagem em branco no histórico.
        setMessages((prev) => {
          const copy = [...prev];
          if (copy.length && copy[copy.length - 1].role === "assistant" && !copy[copy.length - 1].content) {
            copy.pop();
          }
          return copy;
        });
        toast.error("A resposta não foi recebida. Tente enviar novamente.");
        return;
      }

      const { error: insErr } = await supabase.from("intranet_agent_messages").insert({
        conversation_id: convId,
        role: "assistant",
        content: assistantText,
        sources: sourcesRecebidas.length ? sourcesRecebidas : null,
        docai_sources: docaiRecebido ?? null,
      } as any);
      if (insErr) {
        console.error("[AgenteChat] falha ao salvar resposta:", insErr);
        toast.error("Resposta exibida, mas não foi salva no histórico.");
      }
      await supabase
        .from("intranet_agent_conversations")
        .update({ updated_at: new Date().toISOString() })
        .eq("id", convId);
      queryClient.invalidateQueries({
        queryKey: ["agent-conversations", agentId, user?.id],
      });
    } catch (e: any) {
      if (e.name !== "AbortError") {
        console.error("[AgenteChat] erro no envio:", e);
        toast.error(e?.message || "Erro ao enviar mensagem");
      }
    } finally {
      streamingRef.current = false;
      setIsStreaming(false);
      setProgressLabel(null);
      abortRef.current = null;
    }
  };

  const handleNewConversation = () => {
    if (isStreaming) abortRef.current?.abort();
    setConversationId(null);
    setMessages([]);
  };

  const handleDeleteConversation = async (id: string, title: string) => {
    if (!window.confirm(`Excluir conversa "${title}"? Mensagens, memória e contexto serão removidos.`)) return;
    if (!user?.id) return toast.error("Sessão expirada. Faça login novamente.");

    // Se a conversa aberta é a que está sendo excluída, encerra qualquer stream
    if (conversationId === id) handleNewConversation();

    // 1) apaga mensagens (o cascade cobre, mas garante em bancos antigos)
    await supabase.from("intranet_agent_messages").delete().eq("conversation_id", id);

    // 2) apaga a conversa escopada ao usuário e CONFIRMA que a linha saiu —
    // sem .select() o Supabase retorna sucesso mesmo quando o RLS filtra tudo,
    // e a conversa voltava a aparecer depois do F5.
    const { data, error } = await supabase
      .from("intranet_agent_conversations")
      .delete()
      .eq("id", id)
      .eq("user_id", user.id)
      .select("id");

    if (error) {
      console.error("[AgenteChat] falha ao excluir conversa:", error);
      return toast.error(error.message || "Não foi possível excluir a conversa");
    }
    if (!data || data.length === 0) {
      return toast.error("Não foi possível excluir a conversa (sem permissão).");
    }

    // remove do cache imediatamente e refaz a busca no servidor
    queryClient.setQueryData(
      ["agent-conversations", agentId, user.id],
      (old: any) => (Array.isArray(old) ? old.filter((c: any) => c.id !== id) : old)
    );
    await queryClient.refetchQueries({ queryKey: ["agent-conversations", agentId, user.id] });
    toast.success("Conversa excluída");
  };

  const handleRenameConversation = async (id: string, currentTitle: string) => {
    const novo = window.prompt("Renomear conversa:", currentTitle);
    if (!novo || novo.trim() === "" || novo === currentTitle) return;
    const { error } = await supabase
      .from("intranet_agent_conversations")
      .update({ title: novo.trim() })
      .eq("id", id);
    if (error) return toast.error(error.message);
    queryClient.invalidateQueries({ queryKey: ["agent-conversations", agentId, user?.id] });
    toast.success("Conversa renomeada");
  };

  const handleToggleArchive = async (id: string, archived: boolean) => {
    const { error } = await supabase
      .from("intranet_agent_conversations")
      .update({ archived: !archived } as any)
      .eq("id", id);
    if (error) return toast.error(error.message);
    queryClient.invalidateQueries({ queryKey: ["agent-conversations", agentId, user?.id] });
    toast.success(archived ? "Conversa desarquivada" : "Conversa arquivada");
  };

  const visibleConversations = (conversations as any[]).filter((c) =>
    showArchived ? c.archived : !c.archived
  );


  const Icon = useMemo(() => (agent ? ICONS[agent.icon] ?? Bot : Bot), [agent]);

  if (isLoading) return <div className="p-6">Carregando agente...</div>;
  if (!agent)
    return (
      <div className="p-6">
        Agente não encontrado.{" "}
        <Link to="/ia/agentes" className="underline">
          Voltar
        </Link>
      </div>
    );

  return (
    <div className="flex h-[calc(100vh-4rem)] bg-background">
      {/* Sidebar de conversas */}
      {sidebarOpen && (
        <aside className="w-60 border-r border-border/60 bg-muted/30 flex flex-col shrink-0">
          <div className="p-3 border-b border-border/60 space-y-2">
            <Button
              onClick={handleNewConversation}
              variant="outline"
              className="w-full justify-start gap-2"
              size="sm"
            >
              <Plus className="h-4 w-4" /> Nova conversa
            </Button>
            <button
              type="button"
              onClick={() => setShowArchived((v) => !v)}
              className="w-full text-[11px] text-muted-foreground hover:text-foreground flex items-center justify-center gap-1.5 py-1"
            >
              {showArchived ? (
                <>
                  <ArchiveRestore className="h-3 w-3" /> Voltar para ativas
                </>
              ) : (
                <>
                  <Archive className="h-3 w-3" /> Ver arquivadas
                </>
              )}
            </button>
          </div>
          <ScrollArea className="flex-1">
            <div className="p-2 space-y-0.5">
              {visibleConversations.length === 0 && (
                <p className="text-xs text-muted-foreground p-3 text-center">
                  {showArchived ? "Nenhuma conversa arquivada" : "Nenhuma conversa ainda"}
                </p>
              )}
              {visibleConversations.map((c: any) => (
                <div
                  key={c.id}
                  className={`group flex items-center gap-1.5 px-2 py-2 rounded-md cursor-pointer text-sm transition-colors ${
                    conversationId === c.id
                      ? "bg-accent text-accent-foreground"
                      : "hover:bg-accent/50"
                  }`}
                  onClick={() => setConversationId(c.id)}
                >
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button
                        className="shrink-0 p-1 rounded hover:bg-accent transition-colors text-muted-foreground hover:text-foreground"
                        onClick={(e) => e.stopPropagation()}
                        aria-label="Ações da conversa"
                      >
                        <MoreHorizontal className="h-4 w-4" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start" onClick={(e) => e.stopPropagation()}>
                      <DropdownMenuItem onClick={() => handleRenameConversation(c.id, c.title)}>
                        <Pencil className="h-3.5 w-3.5 mr-2" /> Renomear
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => handleToggleArchive(c.id, !!c.archived)}>
                        {c.archived ? (
                          <>
                            <ArchiveRestore className="h-3.5 w-3.5 mr-2" /> Desarquivar
                          </>
                        ) : (
                          <>
                            <Archive className="h-3.5 w-3.5 mr-2" /> Arquivar
                          </>
                        )}
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        className="text-destructive focus:text-destructive"
                        onClick={() => handleDeleteConversation(c.id, c.title)}
                      >
                        <Trash2 className="h-3.5 w-3.5 mr-2" /> Excluir
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <MessageSquare className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    <span className="truncate block">{c.title}</span>
                  </div>
                </div>
              ))}
            </div>
          </ScrollArea>
        </aside>
      )}

      {/* Chat */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <div className="border-b border-border/60 px-4 py-3 flex items-center gap-3">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => navigate("/ia/agentes")}
            aria-label="Voltar"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setSidebarOpen((v) => !v)}
            aria-label="Alternar histórico"
          >
            {sidebarOpen ? (
              <PanelLeftClose className="h-4 w-4" />
            ) : (
              <PanelLeftOpen className="h-4 w-4" />
            )}
          </Button>
          {(agent as any).avatar_url ? (
            <img
              src={(agent as any).avatar_url}
              alt={agent.name}
              className="h-9 w-9 rounded-xl object-cover shrink-0 border border-border"
            />
          ) : (
            <div
              className="h-9 w-9 rounded-xl flex items-center justify-center shrink-0"
              style={{ backgroundColor: `${agent.color}22`, color: agent.color }}
            >
              <Icon className="h-5 w-5" />
            </div>
          )}
          <div className="flex-1 min-w-0">
            <h2 className="font-semibold text-sm truncate">{agent.name}</h2>
            <p className="text-xs text-muted-foreground line-clamp-1">{agent.description}</p>
          </div>
          <Badge variant="outline" className="text-[10px] hidden sm:inline-flex">
            {agent.model.split("/").pop()}
          </Badge>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleNewConversation}
            className="hidden md:inline-flex gap-1.5"
          >
            <Plus className="h-3.5 w-3.5" /> Nova
          </Button>
        </div>

        {/* Mensagens */}
        <ScrollArea className="flex-1" ref={scrollRef as any}>
          <div className="max-w-3xl mx-auto px-4 py-6 flex flex-col gap-3">
            {messages.length === 0 && (
              <div className="text-center py-16">
                <div
                  className="h-14 w-14 rounded-2xl flex items-center justify-center mx-auto mb-3"
                  style={{ backgroundColor: `${agent.color}22`, color: agent.color }}
                >
                  <Icon className="h-7 w-7" />
                </div>
                <h3 className="font-semibold text-base">{agent.name}</h3>
                <p className="text-sm text-muted-foreground mt-2 max-w-md mx-auto">
                  {agent.description}
                </p>
                <p className="text-xs text-muted-foreground mt-6">
                  Comece sua conversa enviando uma mensagem abaixo.
                </p>
              </div>
            )}

            {messages.map((m, i) => {
              const isUser = m.role === "user";
              const isLast = i === messages.length - 1;
              const isStreamingHere = isStreaming && isLast && !isUser;
              const showActions = !isUser && m.content && !isStreamingHere;

              if (isUser) {
                return (
                  <div key={i} className="flex justify-end">
                    <div className="bg-violet-600 text-white rounded-[16px_16px_4px_16px] px-3.5 py-2.5 max-w-[75%] text-sm break-words shadow-sm">
                      <UserMessageWithAttachments content={m.content} />
                    </div>
                  </div>
                );
              }

              return (
                <div key={i} className="flex justify-start">
                  <div className="max-w-[85%] w-full">
                    <div className="bg-muted/60 border border-border/60 rounded-[16px_16px_16px_4px] px-3.5 py-3 text-sm shadow-sm">
                      {m.content ? (
                        <div className="prose prose-sm dark:prose-invert max-w-none text-foreground">
                          <ReactMarkdown remarkPlugins={[remarkGfm]} components={mdComponents}>
                            {m.content}
                          </ReactMarkdown>
                          {isStreamingHere && (
                            <span className="inline-block w-1.5 h-4 bg-current ml-0.5 animate-pulse align-middle" />
                          )}
                        </div>
                      ) : (
                        <span className="inline-block w-1.5 h-4 bg-current animate-pulse align-middle" />
                      )}
                    </div>
                    {isStreamingHere && (progressLabel || !m.content) && (
                      <div className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Loader2 className="h-3 w-3 animate-spin" />
                        <span>{progressLabel || "Pensando…"}</span>
                        <span className="tabular-nums opacity-70">{elapsed}s</span>
                      </div>
                    )}
                    {!!m.sources?.length && <MessageSources sources={m.sources} />}
                    {!!m.docai && <DocaiFontes contexto={m.docai} />}
                    {showActions && (
                      <AgentMessageActions
                        agentName={agent.name}
                        content={m.content}
                        usarTimbrado={(agent as any).usar_papel_timbrado ?? true}
                        timbrePath={(agent as any).peticao_timbre_path ?? null}
                        tituloDocumento={(agent as any).peticao_titulo ?? null}
                        exibirTitulo={(agent as any).peticao_exibir_titulo ?? false}
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </ScrollArea>

        {/* Input */}
        <div className="border-t border-border/60 px-4 py-3 bg-background">
          <div className="max-w-3xl mx-auto">
            {/* Chips de anexos */}
            {(attachments.length > 0 || isProcessingFile) && (
              <div className="flex flex-wrap gap-1.5 mb-2">
                {attachments.map((a, i) => (
                  <div
                    key={i}
                    className="flex items-center gap-1.5 bg-muted border border-border/60 rounded-lg pl-2 pr-1 py-1 text-xs"
                  >
                    {a.kind === "image" ? (
                      <ImageIcon className="h-3.5 w-3.5 text-violet-600" />
                    ) : (
                      <FileText className="h-3.5 w-3.5 text-violet-600" />
                    )}
                    <span className="max-w-[180px] truncate">{a.name}</span>
                    <button
                      onClick={() => removeAttachment(i)}
                      className="p-0.5 rounded hover:bg-destructive/10"
                      aria-label="Remover anexo"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
                {isProcessingFile && (
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground px-2 py-1">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    {progressoArquivo || "Processando arquivo..."}
                  </div>
                )}
              </div>
            )}

            {isTranscribing && (
              <div className="flex items-center gap-1.5 mb-2 text-xs text-violet-600">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Transcrevendo áudio...
              </div>
            )}

            {clienteContexto && (
              <BadgeClienteAtivo
                cliente={clienteContexto}
                onRemover={() => setClienteContexto(null)}
              />
            )}

            <div className="relative flex items-end gap-2">
              {mencaoTermo !== null && (
                <ListaMencaoClientes
                  termo={mencaoTermo}
                  onFechar={() => setMencaoTermo(null)}
                  onSelecionar={(c) => {
                    setClienteContexto(c);
                    setMencaoTermo(null);
                    setInput((v) => v.replace(/@[^@\n]*$/, ""));
                    toast.success(`Contexto ativo: documentos de ${c.nome}`);
                    textareaRef.current?.focus();
                  }}
                />
              )}
              <input
                ref={fileInputRef}
                type="file"
                multiple
                hidden
                accept=".pdf,.doc,.docx,.odt,.rtf,.txt,.md,.csv,.json,.xml,.html,.xls,.xlsx,.ods,.ppt,.pptx,.odp,image/*,audio/*,video/*"
                onChange={handleFilesSelected}
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-11 w-11 shrink-0 rounded-xl"
                onClick={handlePickFiles}
                disabled={isStreaming || isProcessingFile}
                aria-label="Anexar arquivo"
                title="Anexar qualquer documento (até 300 MB): PDF (até escaneado), foto, Word, planilha, apresentação, áudio ou vídeo"
              >
                <Paperclip className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant={isRecording ? "destructive" : "outline"}
                size="icon"
                className={`h-11 w-11 shrink-0 rounded-xl ${
                  isRecording ? "animate-pulse" : ""
                }`}
                onClick={isRecording ? stopRecording : startRecording}
                disabled={isStreaming || isTranscribing}
                aria-label={isRecording ? "Parar gravação" : "Gravar áudio"}
                title={isRecording ? "Parar e enviar para transcrição" : "Gravar áudio"}
              >
                {isRecording ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </Button>
              <Textarea
                ref={textareaRef}
                value={input}
                onChange={(e) => {
                  const v = e.target.value;
                  setInput(v);
                  // "@" no fim de uma palavra abre a seleção de cliente
                  const m = v.match(/(?:^|\s)@([^@\n]{0,40})$/);
                  setMencaoTermo(m ? m[1] : null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                placeholder={
                  isRecording
                    ? "Gravando... clique no quadrado para parar"
                    : clienteContexto
                      ? `Pergunte sobre os documentos de ${clienteContexto.nome}...`
                      : `Pergunte a ${agent.name}...  (digite @ para escolher um cliente)`
                }
                rows={1}
                className="min-h-[44px] max-h-[160px] resize-none rounded-xl text-sm px-3.5 py-2.5 border-border/60"
                disabled={isStreaming || isRecording}
              />
              <Button
                onClick={isStreaming ? () => abortRef.current?.abort() : handleSend}
                disabled={
                  !isStreaming && !input.trim() && attachments.length === 0
                }
                size="icon"
                className={`h-11 w-11 shrink-0 rounded-xl ${
                  isStreaming
                    ? "bg-destructive hover:bg-destructive/90"
                    : "bg-violet-600 hover:bg-violet-700"
                } text-white`}
                aria-label={isStreaming ? "Cancelar" : "Enviar"}
              >
                {isStreaming ? <X className="h-4 w-4" /> : <Send className="h-4 w-4" />}
              </Button>
            </div>
            <p className="text-[10px] text-muted-foreground text-center mt-1.5">
              Enter para enviar · Shift+Enter para quebrar linha · 📎 anexar · 🎤 áudio · <strong>@</strong> ler documentos de um cliente
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
