import React, { useState, useRef, useEffect } from "react";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";
import { supabase } from "@/integrations/supabase/client";
import {
  MessageCircle, Instagram, Search, Star, StarOff, Plus, RefreshCw, Send, Mic,
  MicOff, Paperclip, ChevronLeft, ChevronRight, Bot, User, Phone, Tag, StickyNote,
  Play, Pause, X, LayoutTemplate, Check, Clock,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/useAuth";
import {
  useConversations, useMessages, useSendMessage, useMarkAsRead, useToggleFavorite,
  useToggleAiDisabled, useCreateConversation, useTemplates,
  WConversation, WMessage,
} from "@/hooks/useWhatsapp";
import { toast } from "@/hooks/use-toast";

function getInitials(name: string | null, phone: string) {
  if (name) return name.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase();
  return phone.slice(-2);
}

function formatTime(dateStr: string | null) {
  if (!dateStr) return "";
  try {
    return formatDistanceToNow(new Date(dateStr), { locale: ptBR, addSuffix: false });
  } catch {
    return "";
  }
}

// Audio player mini
function AudioPlayer({ src }: { src: string }) {
  const [playing, setPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);
  const toggle = () => {
    if (!audioRef.current) return;
    if (playing) { audioRef.current.pause(); setPlaying(false); }
    else { audioRef.current.play(); setPlaying(true); }
  };
  return (
    <div className="flex items-center gap-2">
      <audio ref={audioRef} src={src} onEnded={() => setPlaying(false)} />
      <Button size="sm" variant="ghost" onClick={toggle}>
        {playing ? <Pause size={16} /> : <Play size={16} />}
      </Button>
      <span className="text-xs text-muted-foreground">Áudio</span>
    </div>
  );
}

// Message bubble
function MessageBubble({ msg }: { msg: WMessage }) {
  const [expanded, setExpanded] = useState(false);
  const isLong = msg.content.length > 300;
  const isAudio = msg.message_type === "audio" || msg.message_type === "ptt";

  return (
    <div className={cn("flex mb-2", msg.is_from_contact ? "justify-start" : "justify-end")}>
      <div
        className={cn(
          "max-w-[70%] rounded-2xl px-4 py-2 text-sm relative",
          msg.is_from_contact
            ? "bg-muted text-foreground rounded-tl-none"
            : "bg-primary text-primary-foreground rounded-tr-none"
        )}
      >
        {msg.is_ai_response && (
          <Badge variant="secondary" className="text-[10px] mb-1 py-0 h-4">
            <Bot size={10} className="mr-1" /> IA
          </Badge>
        )}
        {isAudio ? (
          <AudioPlayer src={msg.content} />
        ) : (
          <>
            <p className="whitespace-pre-wrap break-words">
              {isLong && !expanded ? msg.content.slice(0, 300) + "..." : msg.content}
            </p>
            {isLong && (
              <button onClick={() => setExpanded(!expanded)} className="text-xs underline opacity-70 mt-1">
                {expanded ? "Ver menos" : "Ver mais"}
              </button>
            )}
          </>
        )}
        <p className={cn("text-[10px] mt-1 text-right opacity-60")}>
          {new Date(msg.created_at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
          {!msg.is_from_contact && (
            <span className="ml-1">
              {msg.status === "read" ? <span>✓✓</span> : msg.status === "delivered" ? <span>✓✓</span> : <span>✓</span>}
            </span>
          )}
        </p>
      </div>
    </div>
  );
}

// Conversation item
function ConvItem({
  conv, selected, onClick, onFav,
}: {
  conv: WConversation; selected: boolean; onClick: () => void; onFav: (e: React.MouseEvent) => void;
}) {
  const initials = getInitials(conv.contact_name, conv.contact_phone);
  return (
    <div
      onClick={onClick}
      className={cn(
        "flex items-center gap-3 px-3 py-3 cursor-pointer hover:bg-accent/50 border-b border-border/40 transition-colors",
        selected && "bg-accent"
      )}
    >
      <div className="relative shrink-0">
        <Avatar className="h-10 w-10">
          <AvatarImage src={conv.profile_picture_url || undefined} />
          <AvatarFallback className="text-xs font-bold bg-primary/10 text-primary">{initials}</AvatarFallback>
        </Avatar>
        {conv.channel === "whatsapp" ? (
          <span className="absolute -bottom-1 -right-1 bg-green-500 rounded-full w-3.5 h-3.5 flex items-center justify-center">
            <MessageCircle size={8} className="text-white" />
          </span>
        ) : (
          <span className="absolute -bottom-1 -right-1 bg-pink-500 rounded-full w-3.5 h-3.5 flex items-center justify-center">
            <Instagram size={8} className="text-white" />
          </span>
        )}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between">
          <span className="font-medium text-sm truncate">{conv.contact_name || conv.contact_phone}</span>
          <span className="text-[10px] text-muted-foreground shrink-0 ml-1">{formatTime(conv.last_message_at)}</span>
        </div>
        <div className="flex items-center justify-between mt-0.5">
          <span className="text-xs text-muted-foreground truncate">{conv.contact_phone}</span>
          <div className="flex items-center gap-1 shrink-0">
            {conv.unread_count > 0 && (
              <Badge variant="default" className="h-4 min-w-4 text-[10px] px-1 py-0 bg-green-500">
                {conv.unread_count}
              </Badge>
            )}
            <button onClick={onFav} className="opacity-50 hover:opacity-100">
              {conv.is_favorite ? <Star size={12} className="fill-yellow-400 text-yellow-400" /> : <StarOff size={12} />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// New conversation dialog
function NewConvDialog({ open, onClose }: { open: boolean; onClose: (conv?: any) => void }) {
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const createConv = useCreateConversation();
  const sendMsg = useSendMessage();

  const handle = async () => {
    if (!phone) return;
    const conv = await createConv.mutateAsync({ phone, name }) as any;
    if (message && conv) {
      await sendMsg.mutateAsync({
        conversationId: conv.id,
        phone: conv.contact_phone || phone,
        lid: conv.contact_lid || null,
        content: message,
      });
    }
    onClose(conv);
    setPhone(""); setName(""); setMessage("");
  };

  return (
    <Dialog open={open} onOpenChange={() => onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Nova Conversa</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>Telefone *</Label>
            <Input placeholder="5511999999999" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
          <div>
            <Label>Nome (opcional)</Label>
            <Input placeholder="Nome do contato" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <Label>Mensagem inicial (opcional)</Label>
            <Textarea placeholder="Olá! Como posso ajudar?" value={message} onChange={(e) => setMessage(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onClose()}>Cancelar</Button>
          <Button onClick={handle} disabled={!phone || createConv.isPending}>Iniciar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// Detail sidebar
function DetailSidebar({
  conv, onClose,
}: { conv: WConversation; onClose: () => void }) {
  const toggleAi = useToggleAiDisabled();

  return (
    <div className="w-72 border-l border-border bg-background flex flex-col h-full">
      <div className="flex items-center justify-between px-4 py-3 border-b border-border">
        <h3 className="font-semibold text-sm">Detalhes</h3>
        <Button variant="ghost" size="sm" onClick={onClose}><X size={16} /></Button>
      </div>
      <ScrollArea className="flex-1 p-4">
        <div className="space-y-4">
          <div className="flex flex-col items-center gap-2 py-2">
            <Avatar className="h-16 w-16">
              <AvatarImage src={conv.profile_picture_url || undefined} />
              <AvatarFallback className="text-xl font-bold bg-primary/10 text-primary">
                {getInitials(conv.contact_name, conv.contact_phone)}
              </AvatarFallback>
            </Avatar>
            <p className="font-semibold">{conv.contact_name || conv.contact_phone}</p>
            <p className="text-xs text-muted-foreground flex items-center gap-1">
              <Phone size={11} /> {conv.contact_phone}
            </p>
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="flex items-center gap-1"><Bot size={13} /> IA Ativa</Label>
              <Switch
                checked={!conv.ai_disabled}
                onCheckedChange={(v) => toggleAi.mutate({ id: conv.id, ai_disabled: !v })}
              />
            </div>
          </div>
          <div>
            <Label className="flex items-center gap-1 mb-2"><Tag size={12} /> Canal</Label>
            <Badge variant="outline">{conv.channel}</Badge>
          </div>
          {conv.contact_lid && (
            <div>
              <Label className="text-xs text-muted-foreground">LID</Label>
              <p className="text-xs font-mono truncate">{conv.contact_lid}</p>
            </div>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}

// Message composer
function MessageComposer({
  conv, onSent,
}: { conv: WConversation; onSent?: () => void }) {
  const { user } = useAuth();
  const [text, setText] = useState("");
  const [recording, setRecording] = useState(false);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobEvent["data"][]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  const sendMsg = useSendMessage();
  const { data: templates } = useTemplates();

  const handleSend = async () => {
    if (audioBlob) {
      // Convert to base64
      const reader = new FileReader();
      reader.onloadend = async () => {
        const base64 = (reader.result as string).split(",")[1];
        await sendMsg.mutateAsync({
          conversationId: conv.id,
          phone: conv.contact_phone,
          lid: conv.contact_lid,
          content: "[Áudio]",
          messageType: "audio",
          fileBase64: base64,
          userId: user?.id,
        } as any);
        setAudioBlob(null); setAudioUrl(null);
        onSent?.();
      };
      reader.readAsDataURL(audioBlob);
      return;
    }

    if (!text.trim()) return;
    await sendMsg.mutateAsync({
      conversationId: conv.id,
      phone: conv.contact_phone,
      lid: conv.contact_lid,
      content: text,
    });
    setText("");
    onSent?.();
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream, { mimeType: "audio/webm" });
      chunksRef.current = [];
      mr.ondataavailable = (e) => chunksRef.current.push(e.data);
      mr.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        setAudioBlob(blob);
        setAudioUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((t) => t.stop());
      };
      mr.start();
      mediaRecorderRef.current = mr;
      setRecording(true);
    } catch {
      toast({ title: "Microfone não disponível", variant: "destructive" });
    }
  };

  const stopRecording = () => {
    mediaRecorderRef.current?.stop();
    setRecording(false);
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = async () => {
      const base64 = (reader.result as string).split(",")[1];
      const isImage = file.type.startsWith("image/");
      await sendMsg.mutateAsync({
        conversationId: conv.id,
        phone: conv.contact_phone,
        lid: conv.contact_lid,
        content: file.name,
        messageType: isImage ? "image" : "document",
        fileBase64: base64,
        fileName: file.name,
      });
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  return (
    <div className="border-t border-border p-3 bg-background">
      {audioUrl && (
        <div className="flex items-center gap-2 mb-2 bg-muted rounded-lg p-2">
          <AudioPlayer src={audioUrl} />
          <Button size="sm" variant="ghost" onClick={() => { setAudioBlob(null); setAudioUrl(null); }}>
            <X size={14} />
          </Button>
        </div>
      )}
      <div className="flex items-end gap-2">
        <div className="flex-1 relative">
          <Textarea
            placeholder="Digite uma mensagem... (Enter para enviar)"
            className="min-h-[44px] max-h-32 resize-none pr-2"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            disabled={!!audioBlob}
          />
        </div>
        <div className="flex flex-col gap-1">
          <div className="flex gap-1">
            {/* Templates */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" variant="outline" className="h-8 w-8 p-0">
                  <LayoutTemplate size={14} />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64 max-h-64 overflow-y-auto">
                {templates?.length === 0 && <DropdownMenuItem disabled>Nenhum template</DropdownMenuItem>}
                {templates?.map((t) => (
                  <DropdownMenuItem key={t.id} onClick={() => setText(t.content || "")}>
                    <div>
                      <p className="font-medium text-xs">{t.name}</p>
                      <p className="text-muted-foreground text-[10px] truncate">{t.content}</p>
                    </div>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            {/* Attach */}
            <Button size="sm" variant="outline" className="h-8 w-8 p-0" onClick={() => fileRef.current?.click()}>
              <Paperclip size={14} />
            </Button>
            <input ref={fileRef} type="file" className="hidden" accept="image/*,.pdf,.doc,.docx" onChange={handleFile} />
            {/* Mic */}
            {!recording && !audioBlob && (
              <Button size="sm" variant="outline" className="h-8 w-8 p-0" onClick={startRecording}>
                <Mic size={14} />
              </Button>
            )}
            {recording && (
              <Button size="sm" variant="destructive" className="h-8 w-8 p-0 animate-pulse" onClick={stopRecording}>
                <MicOff size={14} />
              </Button>
            )}
          </div>
          <Button size="sm" className="h-8 w-8 p-0" onClick={handleSend} disabled={sendMsg.isPending || (!text.trim() && !audioBlob)}>
            <Send size={14} />
          </Button>
        </div>
      </div>
    </div>
  );
}

// Main chat panel
export function ChatPanel({
  conv, onBack, isMobile,
}: { conv: WConversation; onBack?: () => void; isMobile?: boolean }) {
  const { data: messages = [], isLoading } = useMessages(conv.id);
  const markRead = useMarkAsRead();
  const [showDetails, setShowDetails] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    markRead.mutate(conv.id);
  }, [conv.id]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  return (
    <div className="flex flex-1 min-h-0 h-full">
      <div className="flex flex-col flex-1 min-h-0">
        {/* Header */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-border bg-background shrink-0">
          {isMobile && (
            <Button variant="ghost" size="sm" onClick={onBack}><ChevronLeft size={18} /></Button>
          )}
          <Avatar className="h-9 w-9">
            <AvatarImage src={conv.profile_picture_url || undefined} />
            <AvatarFallback className="text-xs font-bold">{getInitials(conv.contact_name, conv.contact_phone)}</AvatarFallback>
          </Avatar>
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-sm truncate">{conv.contact_name || conv.contact_phone}</p>
            <p className="text-xs text-muted-foreground">{conv.contact_phone}</p>
          </div>
          <div className="flex items-center gap-2">
            {conv.ai_disabled && <Badge variant="outline" className="text-[10px]"><Bot size={10} className="mr-1" />IA off</Badge>}
            <Button variant="ghost" size="sm" onClick={() => setShowDetails(!showDetails)}>
              {showDetails ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
            </Button>
          </div>
        </div>
        {/* Messages */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-1 bg-muted/20">
          {isLoading && <p className="text-center text-sm text-muted-foreground">Carregando...</p>}
          {messages.map((msg) => <MessageBubble key={msg.id} msg={msg} />)}
        </div>
        <MessageComposer conv={conv} />
      </div>
      {/* Details sidebar */}
      {showDetails && !isMobile && <DetailSidebar conv={conv} onClose={() => setShowDetails(false)} />}
    </div>
  );
}

// Conversations tab
export default function ConversasTab() {
  const [channel, setChannel] = useState<string>("whatsapp");
  const [search, setSearch] = useState("");
  const [filterFav, setFilterFav] = useState(false);
  const [selectedConv, setSelectedConv] = useState<WConversation | null>(null);
  const [newConvOpen, setNewConvOpen] = useState(false);
  const { data: convs = [], isLoading } = useConversations(channel);
  const toggleFav = useToggleFavorite();
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);

  useEffect(() => {
    const handler = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener("resize", handler);
    return () => window.removeEventListener("resize", handler);
  }, []);

  const { data: _, ...syncHistory } = useConversations(); // just for refetch
  const handleSync = async () => {
    try {
      const { data, error } = await supabase.functions.invoke("zapi-sync-history", { body: {} });
      if (error) toast({ title: "Erro ao sincronizar", description: error.message, variant: "destructive" });
      else toast({ title: "Sincronização concluída", description: `${(data as any)?.conversationsImported || 0} conversas importadas` });
    } catch (e: any) {
      toast({ title: "Erro ao sincronizar", description: e.message, variant: "destructive" });
    }
  };

  const filtered = convs.filter((c) => {
    const matchSearch = !search || (c.contact_name || "").toLowerCase().includes(search.toLowerCase()) || c.contact_phone.includes(search);
    const matchFav = !filterFav || c.is_favorite;
    return matchSearch && matchFav;
  });

  const showList = !isMobile || !selectedConv;
  const showPanel = !isMobile || !!selectedConv;

  return (
    <div className="flex h-full min-h-0">
      {/* Conversation list */}
      {showList && (
        <div className={cn("flex flex-col border-r border-border bg-background shrink-0", isMobile ? "w-full" : "w-72")}>
          {/* Channel tabs */}
          <div className="flex border-b border-border">
            {["whatsapp", "instagram"].map((ch) => (
              <button
                key={ch}
                onClick={() => setChannel(ch)}
                className={cn(
                  "flex-1 py-2.5 text-xs font-medium capitalize transition-colors",
                  channel === ch ? "text-primary border-b-2 border-primary" : "text-muted-foreground hover:text-foreground"
                )}
              >
                {ch === "whatsapp" ? <><MessageCircle size={13} className="inline mr-1" />WhatsApp</> : <><Instagram size={13} className="inline mr-1" />Instagram</>}
              </button>
            ))}
          </div>
          {/* Search & filters */}
          <div className="p-2 space-y-2 border-b border-border">
            <div className="relative">
              <Search size={13} className="absolute left-2.5 top-2.5 text-muted-foreground" />
              <Input placeholder="Buscar..." className="pl-8 h-8 text-xs" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <div className="flex gap-1">
              <Button size="sm" variant={filterFav ? "default" : "outline"} className="h-7 text-xs px-2" onClick={() => setFilterFav(!filterFav)}>
                <Star size={11} className="mr-1" /> Favoritos
              </Button>
              <Button size="sm" variant="outline" className="h-7 text-xs px-2 ml-auto" onClick={() => setNewConvOpen(true)}>
                <Plus size={11} className="mr-1" /> Nova
              </Button>
            </div>
            <Button size="sm" variant="outline" className="h-7 text-xs px-2 w-full" onClick={handleSync}>
              <RefreshCw size={11} className="mr-1" /> Sincronizar Histórico
            </Button>
          </div>
          {/* List */}
          <ScrollArea className="flex-1">
            {isLoading && <p className="text-center text-xs text-muted-foreground py-4">Carregando...</p>}
            {!isLoading && filtered.length === 0 && (
              <p className="text-center text-xs text-muted-foreground py-8">Nenhuma conversa</p>
            )}
            {filtered.map((conv) => (
              <ConvItem
                key={conv.id}
                conv={conv}
                selected={selectedConv?.id === conv.id}
                onClick={() => setSelectedConv(conv)}
                onFav={(e) => { e.stopPropagation(); toggleFav.mutate({ id: conv.id, is_favorite: !conv.is_favorite }); }}
              />
            ))}
          </ScrollArea>
        </div>
      )}

      {/* Chat panel */}
      {showPanel && (
        selectedConv ? (
          <ChatPanel
            conv={selectedConv}
            onBack={() => setSelectedConv(null)}
            isMobile={isMobile}
          />
        ) : (
          <div className="flex-1 flex items-center justify-center bg-muted/10">
            <div className="text-center">
              <MessageCircle size={48} className="mx-auto text-muted-foreground/30 mb-3" />
              <p className="text-muted-foreground text-sm">Selecione uma conversa</p>
            </div>
          </div>
        )
      )}

      <NewConvDialog open={newConvOpen} onClose={(conv) => { setNewConvOpen(false); if (conv) setSelectedConv(conv); }} />
    </div>
  );
}
