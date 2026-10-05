import { useState, useEffect, useRef, useMemo } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useUserRole } from "@/hooks/useUserRole";
import { useMessaging, type Conversation, type Message } from "@/hooks/useMessaging";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Popover, PopoverContent, PopoverTrigger,
} from "@/components/ui/popover";
import {
  MessageSquare, Send, Plus, Users, User as UserIcon, Search, ArrowLeft,
  Loader2, Mic, MicOff, Square, MoreVertical, Pencil, Trash2, X, Check, Reply, Volume2,
  Paperclip, Download, BookmarkPlus, BookMarked, File as FileIcon,
  Image as ImageIcon, Settings, UserPlus, UserMinus, Star, CheckCheck,
  LogOut, Sparkles, RefreshCw,
} from "lucide-react";
import { format, isToday, isYesterday, differenceInMinutes } from "date-fns";
import { ptBR } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

interface UserProfile {
  user_id: string;
  full_name: string;
  avatar_url: string | null;
  cargo?: string | null;
}

interface MessageTemplate {
  id: string;
  title: string;
  content: string;
  created_at: string;
}

interface AttachedFile {
  file: File;
  preview?: string;
}

const sanitizeFileName = (name: string) =>
  name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9._-]/g, "_");

const getInitials = (name?: string | null) => {
  if (!name) return "?";
  return name.split(" ").map((n) => n[0]).slice(0, 2).join("").toUpperCase();
};

const formatMessageTime = (date: string) => {
  const d = new Date(date);
  if (isToday(d)) return format(d, "HH:mm");
  if (isYesterday(d)) return "Ontem " + format(d, "HH:mm");
  return format(d, "dd/MM HH:mm", { locale: ptBR });
};

export default function Mensagens() {
  const { user } = useAuth();
  const { isAdmin } = useUserRole();
  const location = useLocation();
  const navigate = useNavigate();
  const {
    conversations, loading, activeConversation, setActiveConversation,
    messages, loadingMessages, deliveries,
    sendMessage, createConversation, deleteConversation, editMessage,
    deleteMessage, addParticipants, removeParticipant,
  } = useMessaging();

  // Open from external nav state OU sessionStorage (clique em notificação nativa)
  useEffect(() => {
    const state = location.state as { openConversation?: string } | null;
    const fromSession = sessionStorage.getItem("open_conversation_after_nav");
    const targetId = state?.openConversation || fromSession;

    if (targetId && conversations.length > 0) {
      const conv = conversations.find((c) => c.id === targetId);
      if (conv && conv.id !== activeConversation?.id) {
        setActiveConversation(conv);
        setShowMobileChat(true);
      }
      if (fromSession) sessionStorage.removeItem("open_conversation_after_nav");
      if (state?.openConversation) {
        navigate(location.pathname, { replace: true, state: null });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.state, conversations]);

  // Expor conversa ativa para o hook de notificações (suprime notificação da conversa aberta)
  useEffect(() => {
    (window as any).__activeConversationId = activeConversation?.id || null;
    return () => {
      (window as any).__activeConversationId = null;
    };
  }, [activeConversation?.id]);

  const [newMessage, setNewMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [showNewConversation, setShowNewConversation] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [availableUsers, setAvailableUsers] = useState<UserProfile[]>([]);
  const [selectedUsers, setSelectedUsers] = useState<string[]>([]);
  const [groupName, setGroupName] = useState("");
  const [creatingConversation, setCreatingConversation] = useState(false);
  const [showMobileChat, setShowMobileChat] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingContent, setEditingContent] = useState("");
  const [deleteConversationId, setDeleteConversationId] = useState<string | null>(null);
  const [deleteMessageId, setDeleteMessageId] = useState<string | null>(null);
  const [replyingTo, setReplyingTo] = useState<Message | null>(null);
  const [attachedFiles, setAttachedFiles] = useState<AttachedFile[]>([]);
  const [templates, setTemplates] = useState<MessageTemplate[]>([]);
  const [showSaveTemplate, setShowSaveTemplate] = useState(false);
  const [templateTitle, setTemplateTitle] = useState("");
  const [showGroupManagement, setShowGroupManagement] = useState(false);
  const [groupSearch, setGroupSearch] = useState("");
  const [groupAvailableUsers, setGroupAvailableUsers] = useState<UserProfile[]>([]);
  const [selectedNewMembers, setSelectedNewMembers] = useState<string[]>([]);
  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  const [messageSearchTerm, setMessageSearchTerm] = useState("");
  const [showMessageSearch, setShowMessageSearch] = useState(false);
  const [showUnreadOnly, setShowUnreadOnly] = useState(false);
  const [showAiPopover, setShowAiPopover] = useState(false);
  const [aiContext, setAiContext] = useState("");
  const [aiTone, setAiTone] = useState<"formal" | "casual" | "curto" | "detalhado">("casual");
  const [aiLoading, setAiLoading] = useState(false);
  const [isRecordingAi, setIsRecordingAi] = useState(false);
  const [aiRecordingTime, setAiRecordingTime] = useState(0);
  const [aiTranscribing, setAiTranscribing] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const messagesScrollAreaRef = useRef<HTMLDivElement>(null);
  const prevMessageCountRef = useRef(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const aiMediaRecorderRef = useRef<MediaRecorder | null>(null);
  const aiAudioChunksRef = useRef<Blob[]>([]);
  const aiRecordingIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Load templates
  useEffect(() => {
    if (!user) return;
    supabase
      .from("internal_message_templates" as any)
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .then(({ data }) => data && setTemplates(data as any));
  }, [user]);

  // Load favorites
  useEffect(() => {
    if (!user) return;
    supabase
      .from("message_favorites" as any)
      .select("message_id")
      .eq("user_id", user.id)
      .then(({ data }) => {
        if (data) setFavorites(new Set((data as any[]).map((f) => f.message_id)));
      });
  }, [user, activeConversation?.id]);

  // Load available users for new conversation / group
  const loadAvailableUsers = async (excludeIds: string[] = []) => {
    const { data, error } = await supabase
      .from("profiles")
      .select("user_id, full_name, avatar_url, cargo")
      .eq("approved", true)
      .order("full_name", { ascending: true });
    if (error) console.error("[Mensagens] Falha ao carregar colaboradores", error.message);
    let list = ((data as any[]) || []).filter((u) => u.user_id !== user?.id);
    if (excludeIds.length) list = list.filter((u) => !excludeIds.includes(u.user_id));
    return list as UserProfile[];
  };

  useEffect(() => {
    if (showNewConversation) {
      loadAvailableUsers().then(setAvailableUsers);
    }
  }, [showNewConversation]);

  useEffect(() => {
    if (showGroupManagement && activeConversation) {
      const memberIds = activeConversation.participants?.map((p) => p.user_id) || [];
      loadAvailableUsers(memberIds).then(setGroupAvailableUsers);
    }
  }, [showGroupManagement, activeConversation]);

  // Auto-scroll
  useEffect(() => {
    if (loadingMessages || messages.length === 0) {
      prevMessageCountRef.current = messages.length;
      return;
    }
    const viewport = messagesScrollAreaRef.current?.querySelector("[data-radix-scroll-area-viewport]");
    if (viewport) {
      const isInitial = prevMessageCountRef.current === 0;
      requestAnimationFrame(() =>
        requestAnimationFrame(() =>
          viewport.scrollTo({ top: viewport.scrollHeight, behavior: isInitial ? "instant" : "smooth" })
        )
      );
      prevMessageCountRef.current = messages.length;
    }
  }, [messages, loadingMessages]);

  // Reset scroll tracking
  useEffect(() => {
    prevMessageCountRef.current = 0;
  }, [activeConversation?.id]);

  // ============ File handling ============
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    setAttachedFiles((prev) => [
      ...prev,
      ...files.map((file) => ({
        file,
        preview: file.type.startsWith("image/") ? URL.createObjectURL(file) : undefined,
      })),
    ]);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const removeAttachment = (idx: number) => {
    setAttachedFiles((prev) => {
      const next = [...prev];
      if (next[idx].preview) URL.revokeObjectURL(next[idx].preview!);
      next.splice(idx, 1);
      return next;
    });
  };

  const MAX_ANEXO_BYTES = 1024 * 1024 * 1024; // 1 GB por arquivo

  const uploadFile = async (file: File): Promise<string | null> => {
    if (file.size > MAX_ANEXO_BYTES) {
      toast.error(`"${file.name}" excede 1 GB`);
      return null;
    }
    const grande = file.size > 25 * 1024 * 1024;
    const aviso = grande
      ? toast.loading(
          `Enviando "${file.name}" (${(file.size / (1024 * 1024)).toFixed(0)} MB). Pode levar alguns minutos.`,
        )
      : null;
    const path = `${user!.id}/${Date.now()}_${sanitizeFileName(file.name)}`;
    const { error: upErr } = await supabase.storage
      .from("internal-messages")
      .upload(path, file, { contentType: file.type || "application/octet-stream", upsert: false });
    if (aviso) toast.dismiss(aviso);
    if (upErr) {
      console.error(upErr);
      toast.error(`Falha ao enviar "${file.name}": ${upErr.message}`);
      return null;
    }
    const { data } = await supabase.storage
      .from("internal-messages")
      .createSignedUrl(path, 31536000);
    return data?.signedUrl || null;
  };

  // ============ Send message ============
  const handleSend = async () => {
    if (!activeConversation || sending) return;
    if (!newMessage.trim() && attachedFiles.length === 0) return;
    setSending(true);
    try {
      let content = newMessage.trim();
      if (attachedFiles.length > 0) {
        toast.info(`Enviando ${attachedFiles.length} arquivo(s)...`);
        const lines: string[] = [];
        for (const att of attachedFiles) {
          const url = await uploadFile(att.file);
          if (url) {
            const isImg = att.file.type.startsWith("image/");
            lines.push(`${isImg ? "🖼️" : "📎"} ${att.file.name}: ${url}`);
          }
        }
        if (lines.length) content = content ? `${content}\n\n${lines.join("\n")}` : lines.join("\n");
      }
      if (content) await sendMessage(activeConversation.id, content, replyingTo?.id);
      setNewMessage("");
      setReplyingTo(null);
      setAttachedFiles([]);
    } finally {
      setSending(false);
      setTimeout(() => textareaRef.current?.focus(), 50);
    }
  };

  // ============ Audio ============
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : "audio/mp4";
      const rec = new MediaRecorder(stream, { mimeType });
      mediaRecorderRef.current = rec;
      audioChunksRef.current = [];
      rec.ondataavailable = (e) => e.data.size > 0 && audioChunksRef.current.push(e.data);
      rec.onstop = async () => {
        if (audioChunksRef.current.length === 0) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        await sendAudio(blob);
        stream.getTracks().forEach((t) => t.stop());
      };
      rec.start(100);
      setIsRecording(true);
      setRecordingTime(0);
      recordingIntervalRef.current = setInterval(() => setRecordingTime((t) => t + 1), 1000);
    } catch (e) {
      toast.error("Não foi possível acessar o microfone");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      if (mediaRecorderRef.current.state === "recording") mediaRecorderRef.current.requestData();
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (recordingIntervalRef.current) clearInterval(recordingIntervalRef.current);
    }
  };

  const cancelRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      audioChunksRef.current = [];
      mediaRecorderRef.current.onstop = null;
      if (mediaRecorderRef.current.state === "recording") mediaRecorderRef.current.stop();
      mediaRecorderRef.current.stream.getTracks().forEach((t) => t.stop());
      setIsRecording(false);
      setRecordingTime(0);
      if (recordingIntervalRef.current) clearInterval(recordingIntervalRef.current);
      toast.info("Gravação cancelada");
    }
  };

  const sendAudio = async (blob: Blob) => {
    if (!activeConversation || blob.size < 1000) {
      toast.error("Áudio vazio");
      return;
    }
    try {
      setSending(true);
      const ext = blob.type.includes("mp4") ? "mp4" : "webm";
      const path = `${user!.id}/audio_${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from("internal-messages")
        .upload(path, blob, { contentType: blob.type });
      if (upErr) throw upErr;
      const { data } = await supabase.storage
        .from("internal-messages")
        .createSignedUrl(path, 31536000);
      if (!data?.signedUrl) throw new Error("URL falhou");
      await sendMessage(activeConversation.id, `🎤 Mensagem de voz: ${data.signedUrl}`);
    } catch (e) {
      console.error(e);
      toast.error("Erro ao enviar áudio");
    } finally {
      setSending(false);
    }
  };

  const formatRecordingTime = (s: number) =>
    `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, "0")}`;

  // ============ Templates ============
  const saveTemplate = async () => {
    if (!templateTitle.trim() || !newMessage.trim() || !user) return;
    const { data, error } = await supabase
      .from("internal_message_templates" as any)
      .insert({ user_id: user.id, title: templateTitle, content: newMessage } as any)
      .select()
      .single();
    if (error) {
      toast.error("Erro ao salvar");
      return;
    }
    setTemplates((p) => [data as any, ...p]);
    toast.success("Template salvo");
    setShowSaveTemplate(false);
    setTemplateTitle("");
  };

  const deleteTemplate = async (id: string) => {
    await supabase.from("internal_message_templates" as any).delete().eq("id", id);
    setTemplates((p) => p.filter((t) => t.id !== id));
  };

  // ============ AI Suggest ============
  const handleAiSuggest = async (ctxOverride?: string) => {
    const ctx = (ctxOverride ?? aiContext).trim();
    if (!ctx) {
      toast.error("Descreva o que você quer dizer.");
      return;
    }
    setAiLoading(true);
    try {
      // Pega últimas mensagens da conversa atual como contexto
      const lastMessages = messages.slice(-6).map((m) => {
        const who = m.sender_id === user?.id ? "Eu" : (m.sender?.full_name || "Outro");
        return `${who}: ${m.content}`;
      });

      const { data, error } = await supabase.functions.invoke("ai-suggest-message", {
        body: { context: ctx, tone: aiTone, conversationHistory: lastMessages },
      });

      if (error) {
        const errCtx: any = (error as any).context;
        let msg = error.message || "Falha na sugestão";
        try {
          const parsed = errCtx && typeof errCtx.json === "function" ? await errCtx.json() : null;
          if (parsed?.error) msg = parsed.error;
        } catch {}
        toast.error(msg);
        return;
      }

      const suggestion = String(data?.suggestion || "").trim();
      if (!suggestion) {
        toast.error("Não foi possível gerar a sugestão");
        return;
      }
      setNewMessage(suggestion);
      toast.success("Sugestão pronta — edite se quiser antes de enviar");
      setShowAiPopover(false);
      setAiContext("");
      setTimeout(() => textareaRef.current?.focus(), 100);
    } finally {
      setAiLoading(false);
    }
  };

  // ============ AI Voice Recording ============
  const startAiRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : "audio/mp4";
      const rec = new MediaRecorder(stream, { mimeType });
      aiMediaRecorderRef.current = rec;
      aiAudioChunksRef.current = [];

      rec.ondataavailable = (e) => {
        if (e.data.size > 0) aiAudioChunksRef.current.push(e.data);
      };

      rec.onstop = async () => {
        if (aiRecordingIntervalRef.current) {
          clearInterval(aiRecordingIntervalRef.current);
          aiRecordingIntervalRef.current = null;
        }
        stream.getTracks().forEach((t) => t.stop());
        if (aiAudioChunksRef.current.length === 0) {
          setAiTranscribing(false);
          return;
        }
        const blob = new Blob(aiAudioChunksRef.current, { type: mimeType });
        await transcribeAndSuggest(blob, mimeType);
      };

      rec.start();
      setIsRecordingAi(true);
      setAiRecordingTime(0);
      aiRecordingIntervalRef.current = setInterval(() => {
        setAiRecordingTime((p) => p + 1);
      }, 1000);
    } catch (err) {
      console.error("Erro ao acessar microfone:", err);
      toast.error("Não foi possível acessar o microfone");
    }
  };

  const stopAiRecording = () => {
    const rec = aiMediaRecorderRef.current;
    if (!rec || !isRecordingAi) return;
    setIsRecordingAi(false);
    setAiTranscribing(true);
    if (rec.state === "recording") {
      try { rec.requestData(); } catch {}
      rec.stop();
    }
  };

  const cancelAiRecording = () => {
    const rec = aiMediaRecorderRef.current;
    if (!rec) return;
    aiAudioChunksRef.current = [];
    rec.onstop = null as any;
    if (rec.state === "recording") {
      try { rec.stop(); } catch {}
    }
    rec.stream?.getTracks().forEach((t) => t.stop());
    setIsRecordingAi(false);
    setAiRecordingTime(0);
    setAiTranscribing(false);
    if (aiRecordingIntervalRef.current) {
      clearInterval(aiRecordingIntervalRef.current);
      aiRecordingIntervalRef.current = null;
    }
  };

  const transcribeAndSuggest = async (audioBlob: Blob, mimeType: string) => {
    try {
      const arrayBuffer = await audioBlob.arrayBuffer();
      const bytes = new Uint8Array(arrayBuffer);
      let binary = "";
      const chunkSize = 0x8000;
      for (let i = 0; i < bytes.length; i += chunkSize) {
        binary += String.fromCharCode.apply(
          null,
          Array.from(bytes.subarray(i, i + chunkSize))
        );
      }
      const base64Audio = btoa(binary);

      const { data, error } = await supabase.functions.invoke("voice-to-text", {
        body: { audio: base64Audio, mimeType },
      });

      if (error) {
        const errCtx: any = (error as any).context;
        let msg = error.message || "Falha na transcrição";
        try {
          const parsed = errCtx && typeof errCtx.json === "function" ? await errCtx.json() : null;
          if (parsed?.error) msg = parsed.error;
        } catch {}
        toast.error(msg);
        setAiTranscribing(false);
        return;
      }

      const text = String(data?.text || "").trim();
      if (!text) {
        toast.error("Não foi possível transcrever o áudio");
        setAiTranscribing(false);
        return;
      }
      setAiContext(text);
      setAiTranscribing(false);
      await handleAiSuggest(text);
    } catch (err) {
      console.error("Erro na transcrição:", err);
      toast.error("Erro ao processar o áudio");
      setAiTranscribing(false);
    }
  };

  // ============ Favorites ============
  const toggleFavorite = async (messageId: string) => {
    if (!user) return;
    if (favorites.has(messageId)) {
      await supabase
        .from("message_favorites" as any)
        .delete()
        .eq("user_id", user.id)
        .eq("message_id", messageId);
      setFavorites((p) => {
        const n = new Set(p);
        n.delete(messageId);
        return n;
      });
    } else {
      await supabase
        .from("message_favorites" as any)
        .insert({ user_id: user.id, message_id: messageId } as any);
      setFavorites((p) => new Set(p).add(messageId));
    }
  };

  // ============ Conversation ops ============
  const handleCreateConversation = async () => {
    if (selectedUsers.length === 0) return;
    setCreatingConversation(true);
    try {
      const isGroup = selectedUsers.length > 1;
      const conv = await createConversation(selectedUsers, isGroup ? groupName : undefined, isGroup);
      if (conv) {
        setActiveConversation(conv as any);
        setShowMobileChat(true);
      }
      setShowNewConversation(false);
      setSelectedUsers([]);
      setGroupName("");
    } finally {
      setCreatingConversation(false);
    }
  };

  const handleAddMembers = async () => {
    if (!activeConversation || selectedNewMembers.length === 0) return;
    await addParticipants(activeConversation.id, selectedNewMembers);
    setSelectedNewMembers([]);
    const updated = conversations.find((c) => c.id === activeConversation.id);
    if (updated) setActiveConversation(updated);
  };

  const canEditMessage = (msg: Message) => {
    if (isAdmin) return true;
    if (msg.sender_id === user?.id) {
      return differenceInMinutes(new Date(), new Date(msg.created_at)) <= 15;
    }
    return false;
  };

  const handleStartEdit = (msg: Message) => {
    setEditingMessageId(msg.id);
    setEditingContent(msg.content);
  };

  const handleSaveEdit = async () => {
    if (!editingMessageId || !editingContent.trim()) return;
    const ok = await editMessage(editingMessageId, editingContent);
    if (ok) {
      setEditingMessageId(null);
      setEditingContent("");
    }
  };

  // ============ Conversation display name ============
  const getConvName = (conv: Conversation) => {
    if (conv.is_group) return conv.name || "Grupo";
    const other = conv.participants?.find((p) => p.user_id !== user?.id);
    return other?.profile?.full_name || "Conversa";
  };

  const getConvAvatar = (conv: Conversation) => {
    if (conv.is_group) return null;
    const other = conv.participants?.find((p) => p.user_id !== user?.id);
    return other?.profile?.avatar_url || null;
  };

  // Filtered conversation list
  const filteredConvs = useMemo(() => {
    let list = conversations;
    if (showUnreadOnly) list = list.filter((c) => (c.unread_count || 0) > 0);
    if (searchTerm.trim()) {
      const t = searchTerm.toLowerCase();
      list = list.filter((c) => getConvName(c).toLowerCase().includes(t));
    }
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversations, searchTerm, showUnreadOnly, user]);

  const filteredMessages = useMemo(() => {
    if (!messageSearchTerm.trim()) return messages;
    const t = messageSearchTerm.toLowerCase();
    return messages.filter((m) => m.content.toLowerCase().includes(t));
  }, [messages, messageSearchTerm]);

  // ============ Read status ============
  const getMsgStatus = (msg: Message): "sent" | "delivered" | "read" => {
    if (!activeConversation || msg.sender_id !== user?.id) return "sent";
    const others = activeConversation.participants?.filter((p) => p.user_id !== user.id) || [];
    if (others.length === 0) return "sent";
    const dlvSet = deliveries[msg.id] || new Set();
    const allDelivered = others.every((p) => dlvSet.has(p.user_id));
    const allRead = others.every((p) => new Date(p.last_read_at) >= new Date(msg.created_at));
    if (allRead) return "read";
    if (allDelivered) return "delivered";
    return "sent";
  };

  // ============ Render message content (audio + files) ============
  const renderContent = (content: string, isMe: boolean) => {
    const elements: JSX.Element[] = [];
    const lines = content.split("\n");
    let textBuf: string[] = [];

    const flush = () => {
      if (textBuf.length) {
        elements.push(
          <p key={`t-${elements.length}`} className="text-sm whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
            {textBuf.join("\n")}
          </p>
        );
        textBuf = [];
      }
    };

    for (const line of lines) {
      const audioM = line.match(/🎤\s*Mensagem de voz:\s*(https?:\/\/\S+)/i);
      if (audioM) {
        flush();
        const url = audioM[1];
        const id = `audio-${elements.length}`;
        elements.push(
          <div key={id} className="flex flex-col gap-2 my-2 min-w-0 w-full max-w-[360px]">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Volume2 className={cn("h-4 w-4", isMe ? "text-primary-foreground" : "text-muted-foreground")} />
                <span className="text-xs opacity-70">Mensagem de voz</span>
              </div>
              <div className="flex gap-1">
                {[1, 1.5, 2].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      const a = document.getElementById(id + "-p") as HTMLAudioElement;
                      if (a) a.playbackRate = s;
                    }}
                    className={cn(
                      "text-[10px] px-1.5 py-0.5 rounded",
                      isMe ? "hover:bg-primary-foreground/20" : "hover:bg-muted"
                    )}
                  >
                    {s}x
                  </button>
                ))}
              </div>
            </div>
            <audio id={id + "-p"} controls preload="auto" className="w-full h-10" src={url} />
          </div>
        );
        continue;
      }

      const fileM = line.match(/^(🖼️|📎)\s*(.+?):\s*(https?:\/\/\S+)$/);
      if (fileM) {
        flush();
        const [, icon, name, url] = fileM;
        const isImg = icon === "🖼️";
        elements.push(
          <div key={`f-${elements.length}`} className="my-2">
            {isImg ? (
              <a href={url} target="_blank" rel="noreferrer" className="block">
                <img src={url} alt={name} className="max-w-full sm:max-w-[280px] max-h-[280px] rounded-md object-cover" />
                <p className="text-xs mt-1 opacity-70">{name}</p>
              </a>
            ) : (
              <a
                href={url}
                target="_blank"
                rel="noreferrer"
                className={cn(
                  "flex items-center gap-2 p-2 rounded-md border hover:bg-accent/30 transition-colors",
                  isMe ? "border-primary-foreground/30" : "border-border"
                )}
              >
                <FileIcon className="h-5 w-5 shrink-0" />
                <span className="text-sm truncate flex-1">{name}</span>
                <Download className="h-4 w-4 shrink-0 opacity-70" />
              </a>
            )}
          </div>
        );
        continue;
      }
      textBuf.push(line);
    }
    flush();
    return elements;
  };

  // ============ Render ============
  return (
    <div className="flex min-w-0 h-[calc(100dvh-3.5rem)] -m-6 bg-background overflow-hidden">
      {/* Conversations sidebar */}
      <div
        className={cn(
          "w-full md:w-64 lg:w-80 shrink-0 border-r border-border flex flex-col bg-card",
          showMobileChat && "hidden md:flex"
        )}
      >
        <div className="p-4 border-b border-border space-y-3">
          <div className="flex items-center justify-between">
            <h1 className="text-lg font-display font-bold flex items-center gap-2">
              <MessageSquare className="w-5 h-5 text-primary" />
              Mensagens
            </h1>
            <Button size="icon" variant="default" className="h-8 w-8" onClick={() => setShowNewConversation(true)}>
              <Plus className="w-4 h-4" />
            </Button>
          </div>
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Buscar conversa..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 h-9"
            />
          </div>
          <div className="flex items-center gap-2 text-xs">
            <Checkbox
              id="unreadOnly"
              checked={showUnreadOnly}
              onCheckedChange={(v) => setShowUnreadOnly(!!v)}
            />
            <Label htmlFor="unreadOnly" className="cursor-pointer">Apenas não lidas</Label>
          </div>
        </div>

        <ScrollArea className="flex-1">
          {loading ? (
            <div className="p-3 space-y-2">
              {[1, 2, 3].map((i) => <Skeleton key={i} className="h-16 w-full" />)}
            </div>
          ) : filteredConvs.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground">
              <MessageSquare className="w-10 h-10 mx-auto opacity-30 mb-3" />
              {searchTerm || showUnreadOnly ? "Nenhuma conversa encontrada" : "Nenhuma conversa ainda. Clique em + para iniciar."}
            </div>
          ) : (
            <div className="divide-y divide-border">
              {filteredConvs.map((conv) => {
                const isActive = activeConversation?.id === conv.id;
                const name = getConvName(conv);
                const avatar = getConvAvatar(conv);
                const last = conv.last_message;
                const unread = conv.unread_count || 0;
                const hasUnread = unread > 0 && !isActive;
                return (
                  <button
                    key={conv.id}
                    onClick={() => {
                      setActiveConversation(conv);
                      setShowMobileChat(true);
                    }}
                    className={cn(
                      "w-full flex items-center gap-3 px-4 py-3 hover:bg-accent/40 transition-colors text-left",
                      isActive && "bg-accent/60"
                    )}
                  >
                    <Avatar className="h-10 w-10 shrink-0">
                      {avatar && <img src={avatar} alt={name} />}
                      <AvatarFallback className={conv.is_group ? "bg-primary/15 text-primary" : ""}>
                        {conv.is_group ? <Users className="w-4 h-4" /> : getInitials(name)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className={cn("text-sm truncate", hasUnread ? "font-bold text-foreground" : "font-medium")}>
                          {name}
                        </p>
                        {last && (
                          <span className={cn("text-[10px] shrink-0", hasUnread ? "text-primary font-semibold" : "text-muted-foreground")}>
                            {formatMessageTime(last.created_at)}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-0.5">
                        <p className={cn("text-xs truncate", hasUnread ? "text-foreground font-semibold" : "text-muted-foreground")}>
                          {last?.content?.split("\n")[0] || "Sem mensagens"}
                        </p>
                        {hasUnread && (
                          <Badge
                            aria-label={`${unread} mensagens não lidas`}
                            className="h-5 min-w-5 px-1.5 rounded-full bg-primary text-primary-foreground text-[10px] font-bold justify-center"
                          >
                            {unread > 99 ? "99+" : unread}
                          </Badge>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </ScrollArea>
      </div>

      {/* Chat area */}
      <div className={cn("flex-1 min-w-0 min-h-0 flex flex-col bg-background", !showMobileChat && "hidden md:flex")}>
        {!activeConversation ? (
          <div className="flex-1 flex flex-col items-center justify-center text-muted-foreground">
            <MessageSquare className="w-20 h-20 opacity-20 mb-4" />
            <p className="text-lg font-medium">Selecione uma conversa</p>
            <p className="text-sm">Ou clique em + para iniciar uma nova</p>
          </div>
        ) : (
          <>
            {/* Header */}
            <div className="h-14 border-b border-border bg-card/50 flex items-center justify-between px-4 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <Button
                  variant="ghost"
                  size="icon"
                  className="md:hidden h-8 w-8"
                  onClick={() => setShowMobileChat(false)}
                >
                  <ArrowLeft className="w-4 h-4" />
                </Button>
                <Avatar className="h-9 w-9">
                  {getConvAvatar(activeConversation) && (
                    <img src={getConvAvatar(activeConversation)!} alt="" />
                  )}
                  <AvatarFallback className={activeConversation.is_group ? "bg-primary/15 text-primary" : ""}>
                    {activeConversation.is_group ? <Users className="w-4 h-4" /> : getInitials(getConvName(activeConversation))}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <p className="font-semibold text-sm truncate">{getConvName(activeConversation)}</p>
                  <p className="text-xs text-muted-foreground truncate">
                    {activeConversation.is_group
                      ? `${activeConversation.participants?.length || 0} membros`
                      : "Conversa direta"}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setShowMessageSearch((v) => !v)}>
                  <Search className="w-4 h-4" />
                </Button>
                {activeConversation.is_group && (
                  <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setShowGroupManagement(true)}>
                    <Settings className="w-4 h-4" />
                  </Button>
                )}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-8 w-8">
                      <MoreVertical className="w-4 h-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    {activeConversation.is_group && (
                      <DropdownMenuItem
                        onClick={() => removeParticipant(activeConversation.id, user!.id)}
                      >
                        <LogOut className="w-4 h-4 mr-2" /> Sair do grupo
                      </DropdownMenuItem>
                    )}
                    {(isAdmin || activeConversation.created_by === user?.id) && (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          className="text-destructive"
                          onClick={() => setDeleteConversationId(activeConversation.id)}
                        >
                          <Trash2 className="w-4 h-4 mr-2" /> Excluir conversa
                        </DropdownMenuItem>
                      </>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>

            {showMessageSearch && (
              <div className="px-4 py-2 border-b border-border bg-card/30">
                <div className="relative">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    autoFocus
                    placeholder="Buscar nesta conversa..."
                    value={messageSearchTerm}
                    onChange={(e) => setMessageSearchTerm(e.target.value)}
                    className="pl-9 h-8"
                  />
                </div>
              </div>
            )}

            {/* Messages */}
            <ScrollArea className="flex-1 min-w-0 min-h-0 px-4 [&_[data-radix-scroll-area-viewport]>div]:!block [&_[data-radix-scroll-area-viewport]>div]:!min-w-0 [&_[data-radix-scroll-area-viewport]>div]:!w-full" ref={messagesScrollAreaRef as any}>
              {loadingMessages ? (
                <div className="space-y-3 py-4">
                  {[1, 2, 3].map((i) => <Skeleton key={i} className="h-16 w-2/3" />)}
                </div>
              ) : filteredMessages.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-muted-foreground py-20">
                  <MessageSquare className="w-12 h-12 opacity-20 mb-2" />
                  <p className="text-sm">{messageSearchTerm ? "Nenhuma mensagem encontrada" : "Nenhuma mensagem ainda"}</p>
                </div>
              ) : (
                <div className="py-4 space-y-2">
                  {filteredMessages.map((msg) => {
                    const isMe = msg.sender_id === user?.id;
                    const isFav = favorites.has(msg.id);
                    const status = getMsgStatus(msg);
                    return (
                      <div key={msg.id} className={cn("flex min-w-0 w-full group", isMe ? "justify-end" : "justify-start")}>
                        {!isMe && activeConversation.is_group && (
                          <Avatar className="h-7 w-7 mr-2 mt-1 shrink-0">
                            {msg.sender?.avatar_url && <AvatarImage src={msg.sender.avatar_url} alt={msg.sender.full_name} />}
                            <AvatarFallback className="text-[10px]">
                              {getInitials(msg.sender?.full_name)}
                            </AvatarFallback>
                          </Avatar>
                        )}
                        <div className="max-w-[85%] sm:max-w-[75%] min-w-0 flex flex-col items-end">
                          <div
                            className={cn(
                              "rounded-2xl px-3 py-2 relative min-w-0 max-w-full break-words [overflow-wrap:anywhere]",
                              isMe ? "bg-primary text-primary-foreground rounded-br-sm" : "bg-muted text-foreground rounded-bl-sm"
                            )}
                          >
                            {!isMe && activeConversation.is_group && (
                              <div className="mb-1">
                                <p className="text-[11px] font-semibold text-primary">
                                  {msg.sender?.full_name || "Conta removida"}
                                </p>
                                {msg.sender?.cargo && (
                                  <p className="text-[10px] text-muted-foreground">
                                    {msg.sender.cargo}
                                  </p>
                                )}
                              </div>
                            )}
                            {msg.reply_to && (
                              <div
                                className={cn(
                                  "text-xs px-2 py-1 mb-1.5 rounded border-l-2 truncate",
                                  isMe ? "bg-primary-foreground/15 border-primary-foreground/40" : "bg-background/50 border-primary"
                                )}
                              >
                                 <p className="font-semibold">{msg.reply_to.sender?.full_name || "Conta removida"}</p>
                                <p className="opacity-80 truncate">{msg.reply_to.content.split("\n")[0]}</p>
                              </div>
                            )}

                            {editingMessageId === msg.id ? (
                              <div className="flex flex-col gap-2 min-w-[200px]">
                                <Textarea
                                  value={editingContent}
                                  onChange={(e) => setEditingContent(e.target.value)}
                                  className="min-h-[60px] text-sm bg-background text-foreground"
                                  autoFocus
                                />
                                <div className="flex gap-1 justify-end">
                                  <Button size="sm" variant="ghost" className="h-7" onClick={() => setEditingMessageId(null)}>
                                    <X className="w-3 h-3" />
                                  </Button>
                                  <Button size="sm" className="h-7" onClick={handleSaveEdit}>
                                    <Check className="w-3 h-3" />
                                  </Button>
                                </div>
                              </div>
                            ) : (
                              renderContent(msg.content, isMe)
                            )}

                            <div className={cn("flex items-center gap-1 mt-1 text-[10px]", isMe ? "text-primary-foreground/70 justify-end" : "text-muted-foreground")}>
                              {msg.is_edited && <span className="italic">editada</span>}
                              <span>{format(new Date(msg.created_at), "HH:mm")}</span>
                              {isMe && (
                                <>
                                  {status === "sent" && <Check className="w-3 h-3" />}
                                  {status === "delivered" && <CheckCheck className="w-3 h-3" />}
                                  {status === "read" && <CheckCheck className="w-3 h-3 text-blue-300" />}
                                </>
                              )}
                              {isFav && <Star className="w-3 h-3 fill-current text-yellow-400" />}
                            </div>
                          </div>

                          {/* Actions on hover */}
                          {!editingMessageId && (
                            <div className="opacity-0 group-hover:opacity-100 transition-opacity flex gap-0.5 mt-1">
                              <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => toggleFavorite(msg.id)}>
                                <Star className={cn("w-3 h-3", isFav && "fill-yellow-400 text-yellow-400")} />
                              </Button>
                              <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => setReplyingTo(msg)}>
                                <Reply className="w-3 h-3" />
                              </Button>
                              {canEditMessage(msg) && msg.sender_id === user?.id && (
                                <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => handleStartEdit(msg)}>
                                  <Pencil className="w-3 h-3" />
                                </Button>
                              )}
                              {isAdmin && (
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="h-6 w-6 text-destructive"
                                  onClick={() => setDeleteMessageId(msg.id)}
                                >
                                  <Trash2 className="w-3 h-3" />
                                </Button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </ScrollArea>

            {/* Reply preview */}
            {replyingTo && (
              <div className="px-4 py-2 border-t border-border bg-accent/30 flex items-center gap-2">
                <Reply className="w-4 h-4 text-primary shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold">Respondendo a {replyingTo.sender?.full_name || "Conta removida"}</p>
                  <p className="text-xs text-muted-foreground truncate">{replyingTo.content.split("\n")[0]}</p>
                </div>
                <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => setReplyingTo(null)}>
                  <X className="w-3 h-3" />
                </Button>
              </div>
            )}

            {/* Attachments preview */}
            {attachedFiles.length > 0 && (
              <div className="px-4 py-2 border-t border-border bg-card/30 flex gap-2 overflow-x-auto">
                {attachedFiles.map((att, i) => (
                  <div key={i} className="relative shrink-0">
                    {att.preview ? (
                      <img src={att.preview} alt="" className="h-16 w-16 object-cover rounded-md border" />
                    ) : (
                      <div className="h-16 w-16 flex flex-col items-center justify-center rounded-md border bg-muted text-[10px] p-1 text-center">
                        <FileIcon className="w-4 h-4 mb-1" />
                        <span className="truncate w-full">{att.file.name}</span>
                      </div>
                    )}
                    <button
                      onClick={() => removeAttachment(i)}
                      className="absolute -top-1 -right-1 bg-destructive text-destructive-foreground rounded-full w-5 h-5 flex items-center justify-center"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Recording indicator */}
            {isRecording && (
              <div className="px-4 py-2 border-t border-border bg-destructive/10 flex items-center gap-3">
                <div className="w-2 h-2 rounded-full bg-destructive animate-pulse" />
                <span className="text-sm font-mono">{formatRecordingTime(recordingTime)}</span>
                <span className="text-xs text-muted-foreground flex-1">Gravando áudio...</span>
                <Button size="sm" variant="ghost" onClick={cancelRecording}>Cancelar</Button>
                <Button size="sm" onClick={stopRecording}>Enviar</Button>
              </div>
            )}

            {/* Input */}
            <div className="p-3 border-t border-border bg-card/30">
              <div className="flex items-end gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  className="hidden"
                  onChange={handleFileSelect}
                />
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-9 w-9 shrink-0"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isRecording}
                >
                  <Paperclip className="w-4 h-4" />
                </Button>

                <Popover>
                  <PopoverTrigger asChild>
                    <Button size="icon" variant="ghost" className="h-9 w-9 shrink-0" disabled={isRecording}>
                      <BookMarked className="w-4 h-4" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-72 p-0">
                    <div className="p-3 border-b">
                      <p className="text-sm font-semibold">Templates</p>
                    </div>
                    <ScrollArea className="max-h-64">
                      {templates.length === 0 ? (
                        <p className="p-4 text-xs text-muted-foreground text-center">Nenhum template ainda</p>
                      ) : (
                        <div className="divide-y">
                          {templates.map((t) => (
                            <div key={t.id} className="p-2 hover:bg-accent/50 flex items-start gap-2">
                              <button onClick={() => setNewMessage(t.content)} className="flex-1 text-left">
                                <p className="text-xs font-semibold">{t.title}</p>
                                <p className="text-xs text-muted-foreground line-clamp-2">{t.content}</p>
                              </button>
                              <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => deleteTemplate(t.id)}>
                                <Trash2 className="w-3 h-3" />
                              </Button>
                            </div>
                          ))}
                        </div>
                      )}
                    </ScrollArea>
                    {newMessage.trim() && (
                      <div className="p-2 border-t">
                        <Button size="sm" variant="outline" className="w-full" onClick={() => setShowSaveTemplate(true)}>
                          <BookmarkPlus className="w-3 h-3 mr-1" /> Salvar texto atual
                        </Button>
                      </div>
                    )}
                  </PopoverContent>
                </Popover>

                {/* Botão IA — sugerir mensagem */}
                <Popover open={showAiPopover} onOpenChange={setShowAiPopover}>
                  <PopoverTrigger asChild>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-9 w-9 shrink-0 text-purple-500 hover:text-purple-600 hover:bg-purple-500/10"
                      disabled={isRecording}
                      title="Sugerir mensagem com IA"
                    >
                      <Sparkles className="w-4 h-4" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-80 p-3" align="end">
                    <div className="flex items-center gap-2 mb-2">
                      <Sparkles className="w-4 h-4 text-purple-500" />
                      <p className="text-sm font-semibold">Sugestão por IA</p>
                    </div>

                    {isRecordingAi ? (
                      <div className="flex flex-col items-center gap-3 py-4">
                        <div className="flex items-center gap-2 text-red-500">
                          <span className="relative flex h-3 w-3">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500"></span>
                          </span>
                          <span className="text-sm font-medium">
                            Gravando... {String(Math.floor(aiRecordingTime / 60)).padStart(2, "0")}:
                            {String(aiRecordingTime % 60).padStart(2, "0")}
                          </span>
                        </div>
                        <div className="flex gap-2 w-full">
                          <Button
                            size="sm"
                            variant="outline"
                            className="flex-1"
                            onClick={cancelAiRecording}
                          >
                            <X className="w-3.5 h-3.5 mr-1.5" /> Cancelar
                          </Button>
                          <Button
                            size="sm"
                            className="flex-1 bg-red-500 hover:bg-red-600"
                            onClick={stopAiRecording}
                          >
                            <Square className="w-3.5 h-3.5 mr-1.5" /> Parar e transcrever
                          </Button>
                        </div>
                      </div>
                    ) : aiTranscribing ? (
                      <div className="flex flex-col items-center gap-2 py-6">
                        <Loader2 className="w-6 h-6 animate-spin text-purple-500" />
                        <p className="text-xs text-muted-foreground">Transcrevendo áudio...</p>
                      </div>
                    ) : aiLoading ? (
                      <div className="flex flex-col items-center gap-2 py-6">
                        <Loader2 className="w-6 h-6 animate-spin text-purple-500" />
                        <p className="text-xs text-muted-foreground">Gerando mensagem...</p>
                      </div>
                    ) : (
                      <>
                        <p className="text-xs text-muted-foreground mb-3">
                          Descreva o que você quer dizer (texto ou áudio), escolha o tom e a IA gera a mensagem.
                        </p>
                        <Textarea
                          placeholder="Ex: avisar que vou atrasar 15 min na reunião..."
                          value={aiContext}
                          onChange={(e) => setAiContext(e.target.value)}
                          className="min-h-[70px] text-sm mb-2"
                          disabled={aiLoading}
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="w-full mb-2 border-purple-500/30 text-purple-600 hover:bg-purple-500/10 hover:text-purple-700"
                          onClick={startAiRecording}
                        >
                          <Mic className="w-3.5 h-3.5 mr-1.5" /> Gravar áudio
                        </Button>
                        <div className="flex flex-wrap gap-1.5 mb-3">
                          {(["formal", "casual", "curto", "detalhado"] as const).map((t) => (
                            <button
                              key={t}
                              onClick={() => setAiTone(t)}
                              disabled={aiLoading}
                              className={cn(
                                "px-2.5 py-1 text-[11px] rounded-full border transition-colors capitalize",
                                aiTone === t
                                  ? "bg-purple-500 text-white border-purple-500"
                                  : "border-border text-muted-foreground hover:bg-accent"
                              )}
                            >
                              {t}
                            </button>
                          ))}
                        </div>
                        <Button
                          size="sm"
                          className="w-full bg-purple-500 hover:bg-purple-600"
                          onClick={() => handleAiSuggest()}
                          disabled={aiLoading || !aiContext.trim()}
                        >
                          {newMessage.trim() ? (
                            <><RefreshCw className="w-3.5 h-3.5 mr-1.5" /> Refazer</>
                          ) : (
                            <><Sparkles className="w-3.5 h-3.5 mr-1.5" /> Gerar</>
                          )}
                        </Button>
                      </>
                    )}
                  </PopoverContent>
                </Popover>

                <Textarea
                  ref={textareaRef}
                  placeholder={isRecording ? "Gravando..." : "Digite uma mensagem..."}
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleSend();
                    }
                  }}
                  className="min-h-[40px] max-h-32 resize-none flex-1"
                  disabled={isRecording}
                />

                {newMessage.trim() || attachedFiles.length > 0 ? (
                  <Button size="icon" className="h-9 w-9 shrink-0" onClick={handleSend} disabled={sending}>
                    {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  </Button>
                ) : (
                  <Button
                    size="icon"
                    variant={isRecording ? "destructive" : "default"}
                    className="h-9 w-9 shrink-0"
                    onClick={isRecording ? stopRecording : startRecording}
                  >
                    <Mic className="w-4 h-4" />
                  </Button>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      {/* New conversation dialog */}
      <Dialog open={showNewConversation} onOpenChange={setShowNewConversation}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Nova conversa</DialogTitle>
            <DialogDescription>
              Selecione 1 usuário para conversa direta ou 2+ para grupo.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {selectedUsers.length > 1 && (
              <div>
                <Label>Nome do grupo</Label>
                <Input placeholder="Ex: Equipe Jurídica" value={groupName} onChange={(e) => setGroupName(e.target.value)} />
              </div>
            )}
            <ScrollArea className="h-72 border rounded-md">
              <div className="divide-y">
                {availableUsers.map((u) => (
                  <label
                    key={u.user_id}
                    className="flex items-center gap-3 px-3 py-2 hover:bg-accent/50 cursor-pointer"
                  >
                    <Checkbox
                      checked={selectedUsers.includes(u.user_id)}
                      onCheckedChange={(v) => {
                        setSelectedUsers((prev) =>
                          v ? [...prev, u.user_id] : prev.filter((id) => id !== u.user_id)
                        );
                      }}
                    />
                    <Avatar className="h-8 w-8">
                      {u.avatar_url && <img src={u.avatar_url} alt="" />}
                      <AvatarFallback className="text-xs">{getInitials(u.full_name)}</AvatarFallback>
                    </Avatar>
                    <span className="text-sm">{u.full_name || "Sem nome"}</span>
                  </label>
                ))}
                {availableUsers.length === 0 && (
                  <p className="p-4 text-xs text-center text-muted-foreground">Nenhum usuário disponível</p>
                )}
              </div>
            </ScrollArea>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setShowNewConversation(false)}>Cancelar</Button>
            <Button
              onClick={handleCreateConversation}
              disabled={selectedUsers.length === 0 || creatingConversation || (selectedUsers.length > 1 && !groupName.trim())}
            >
              {creatingConversation ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              {selectedUsers.length > 1 ? "Criar grupo" : "Iniciar conversa"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Group management dialog */}
      <Dialog open={showGroupManagement} onOpenChange={setShowGroupManagement}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Gerenciar grupo</DialogTitle>
            <DialogDescription>{getConvName(activeConversation || ({} as Conversation))}</DialogDescription>
          </DialogHeader>
          {activeConversation && (
            <div className="space-y-4">
              <div>
                <p className="text-sm font-semibold mb-2">Membros ({activeConversation.participants?.length || 0})</p>
                <ScrollArea className="h-40 border rounded-md">
                  <div className="divide-y">
                    {activeConversation.participants?.map((p) => (
                      <div key={p.id} className="flex items-center gap-2 px-3 py-2">
                        <Avatar className="h-7 w-7">
                          {p.profile?.avatar_url && <img src={p.profile.avatar_url} alt="" />}
                          <AvatarFallback className="text-xs">{getInitials(p.profile?.full_name)}</AvatarFallback>
                        </Avatar>
                        <span className="text-sm flex-1">{p.profile?.full_name}</span>
                        {(activeConversation.created_by === user?.id || isAdmin) && p.user_id !== user?.id && (
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-destructive"
                            onClick={() => removeParticipant(activeConversation.id, p.user_id)}
                          >
                            <UserMinus className="w-3 h-3" />
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                </ScrollArea>
              </div>

              <div>
                <p className="text-sm font-semibold mb-2">Adicionar membros</p>
                <Input
                  placeholder="Buscar..."
                  value={groupSearch}
                  onChange={(e) => setGroupSearch(e.target.value)}
                  className="mb-2 h-8"
                />
                <ScrollArea className="h-32 border rounded-md">
                  <div className="divide-y">
                    {groupAvailableUsers
                      .filter((u) => !groupSearch || u.full_name?.toLowerCase().includes(groupSearch.toLowerCase()))
                      .map((u) => (
                        <label key={u.user_id} className="flex items-center gap-2 px-3 py-2 hover:bg-accent/50 cursor-pointer">
                          <Checkbox
                            checked={selectedNewMembers.includes(u.user_id)}
                            onCheckedChange={(v) =>
                              setSelectedNewMembers((prev) => (v ? [...prev, u.user_id] : prev.filter((id) => id !== u.user_id)))
                            }
                          />
                          <span className="text-sm">{u.full_name}</span>
                        </label>
                      ))}
                  </div>
                </ScrollArea>
                {selectedNewMembers.length > 0 && (
                  <Button size="sm" className="mt-2 w-full" onClick={handleAddMembers}>
                    <UserPlus className="w-3 h-3 mr-1" />
                    Adicionar {selectedNewMembers.length}
                  </Button>
                )}
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setShowGroupManagement(false)}>Fechar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Save template dialog */}
      <Dialog open={showSaveTemplate} onOpenChange={setShowSaveTemplate}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Salvar como template</DialogTitle>
          </DialogHeader>
          <Input placeholder="Título do template" value={templateTitle} onChange={(e) => setTemplateTitle(e.target.value)} />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setShowSaveTemplate(false)}>Cancelar</Button>
            <Button onClick={saveTemplate} disabled={!templateTitle.trim()}>Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete conversation alert */}
      <AlertDialog open={!!deleteConversationId} onOpenChange={(o) => !o && setDeleteConversationId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir conversa?</AlertDialogTitle>
            <AlertDialogDescription>Todas as mensagens serão removidas. Esta ação não pode ser desfeita.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={async () => {
                if (deleteConversationId) await deleteConversation(deleteConversationId);
                setDeleteConversationId(null);
              }}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete message alert */}
      <AlertDialog open={!!deleteMessageId} onOpenChange={(o) => !o && setDeleteMessageId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir mensagem?</AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={async () => {
                if (deleteMessageId) await deleteMessage(deleteMessageId);
                setDeleteMessageId(null);
              }}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
