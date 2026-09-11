import React, { useState, useRef, useEffect, useMemo } from "react";
import { formatDistanceToNow, isToday, isYesterday, differenceInCalendarDays, format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { supabase } from "@/integrations/supabase/client";
import {
  MessageCircle, Instagram, Search, Star, StarOff, Plus, RefreshCw, Send, Mic,
  MicOff, Paperclip, ChevronLeft, ChevronRight, Bot, User, Phone, Tag, StickyNote,
  Play, Pause, X, LayoutTemplate, Check, CheckCheck, Clock, Users, SearchX, FileText, Zap,
  Filter, Pin, BellOff, Archive, Trash2, MailOpen, Mail, SlidersHorizontal, PanelRight,
  StickyNote as StickyNoteIcon, Sparkles,
} from "lucide-react";
import WhatsAppChatDetails from "@/components/whatsapp/WhatsAppChatDetails";
import ConversationSummaryButton from "@/components/whatsapp/ConversationSummaryButton";
import InternalNoteBubble from "@/components/whatsapp/InternalNoteBubble";
import { useInternalNotes, useAddInternalNote, InternalNote } from "@/hooks/useWhatsAppNotes";
import WhatsAppHelpButton from "@/components/whatsapp/WhatsAppHelpButton";
import { WA_HELP_CONVERSAS } from "@/components/whatsapp/whatsappHelpContent";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger, ContextMenuSeparator } from "@/components/ui/context-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/useAuth";
import {
  useConversations, useMessages, useSendMessage, useMarkAsRead, useToggleFavorite,
  useToggleAiDisabled, useCreateConversation, useTemplates, useAssignees,
  useAgents, useSetConversationAgent, useUpdateLeadStatus, LEAD_STATUS_OPTIONS,
  useConversationActions, useToggleMessageStar, useDeleteMessage,
  WConversation, WMessage, WhatsappAgent,
} from "@/hooks/useWhatsapp";
import { Dialog as NewAgentDialogWrapper, DialogContent as NewAgentDC, DialogHeader as NewAgentDH, DialogTitle as NewAgentDT, DialogFooter as NewAgentDF } from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";

function getInitials(name: string | null, phone: string) {
  if (name) return name.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase();
  return phone.slice(-2);
}

function formatPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("55") && digits.length >= 12) {
    const ddd = digits.slice(2, 4);
    const rest = digits.slice(4);
    if (rest.length === 9) return `+55 (${ddd}) ${rest.slice(0, 5)}-${rest.slice(5)}`;
    if (rest.length === 8) return `+55 (${ddd}) ${rest.slice(0, 4)}-${rest.slice(4)}`;
  }
  return `+${digits}`;
}

function formatTime(dateStr: string | null) {
  if (!dateStr) return "";
  try { return formatDistanceToNow(new Date(dateStr), { locale: ptBR, addSuffix: false }); } catch { return ""; }
}

// Handoff helpers
const needsHuman = (c: WConversation) =>
  Boolean((c.conversation_state as any)?.needs_human_attention);
const handoffReasonOf = (c: WConversation) =>
  ((c.conversation_state as any)?.handoff_reason as string | undefined);
const handoffAtOf = (c: WConversation) =>
  ((c.conversation_state as any)?.handoff_at as string | undefined);

const HANDOFF_REASONS: Record<string, string> = {
  fora_escopo: "Fora do escopo da IA",
  cliente_nao_localizado: "Cliente não localizado",
  duvida_alta_complexidade: "Dúvida de alta complexidade",
  reclamacao: "Reclamação",
  pedido_explicito: "Cliente pediu humano",
  outro: "Outro motivo",
};


function LeadStatusBadge({ status }: { status: string }) {
  const opt = LEAD_STATUS_OPTIONS.find((o) => o.value === status);
  if (!opt || opt.value === "novo") return null;
  return (
    <span className={cn("inline-flex items-center rounded-full px-1.5 py-0.5 text-[9px] font-semibold text-white", opt.color)}>
      {opt.label}
    </span>
  );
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

// Date separator label (estilo WhatsApp Web)
function dateSeparatorLabel(d: Date): string {
  if (isToday(d)) return "Hoje";
  if (isYesterday(d)) return "Ontem";
  const diff = differenceInCalendarDays(new Date(), d);
  if (diff < 7) return format(d, "EEEE", { locale: ptBR });
  return format(d, "d 'de' MMMM 'de' yyyy", { locale: ptBR });
}

function DateSeparator({ date }: { date: Date }) {
  return (
    <div className="flex justify-center my-3">
      <span className="text-[11px] font-medium px-3 py-1 rounded-full bg-[hsl(var(--wa-bg-elevated))] text-[hsl(var(--wa-text-muted))] shadow-sm">
        {dateSeparatorLabel(date)}
      </span>
    </div>
  );
}

// Message bubble
function MessageBubble({ msg, sector }: { msg: WMessage; sector?: "atendimento" | "comercial" }) {
  const [expanded, setExpanded] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const del = useDeleteMessage();
  const isLong = msg.content.length > 300;
  const isAudio = msg.message_type === "audio" || msg.message_type === "ptt";

  return (
    <div className={cn("group flex mb-2 items-center gap-1", msg.is_from_contact ? "justify-start" : "justify-end")}>
      {!msg.is_from_contact && (
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              onClick={() => setConfirmDel(true)}
              className="opacity-0 group-hover:opacity-100 transition-opacity p-1.5 rounded-full text-[hsl(var(--wa-text-muted))] hover:text-destructive hover:bg-destructive/10"
              aria-label="Apagar mensagem"
            >
              <Trash2 size={14} />
            </button>
          </TooltipTrigger>
          <TooltipContent>Apagar mensagem</TooltipContent>
        </Tooltip>
      )}
      <Dialog open={confirmDel} onOpenChange={setConfirmDel}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Apagar mensagem?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            A mensagem será apagada no WhatsApp e removida desta conversa. Esta ação não pode ser desfeita.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDel(false)}>Cancelar</Button>
            <Button
              variant="destructive"
              disabled={del.isPending}
              onClick={() =>
                del.mutate(
                  { messageId: msg.id, conversationId: msg.conversation_id, sector },
                  { onSuccess: () => setConfirmDel(false) },
                )
              }
            >
              {del.isPending ? "Apagando..." : "Apagar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <div
        className={cn(
          "max-w-[70%] rounded-2xl px-4 py-2 text-sm relative",
          msg.is_from_contact
            ? "bg-[hsl(var(--wa-bg-elevated))] text-[hsl(var(--wa-text-primary))] rounded-tl-none"
            : msg.status === "draft"
              ? "bg-[hsl(var(--wa-accent-amber))]/20 text-[hsl(var(--wa-text-primary))] rounded-tr-none border border-[hsl(var(--wa-accent-amber))]/40"
              : "bg-[hsl(var(--wa-accent-blue))] text-white rounded-tr-none"
        )}
      >
        {msg.is_ai_response && (
          <Badge variant="secondary" className="text-[10px] mb-1 py-0 h-4">
            <Bot size={10} className="mr-1" /> IA
          </Badge>
        )}
        {msg.status === "draft" && (
          <Badge variant="outline" className="text-[10px] mb-1 py-0 h-4 border-yellow-500/40 text-yellow-700">
            Sugestão IA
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
        <p className={cn("text-[10px] mt-1 text-right opacity-60 flex items-center justify-end gap-1")}>
          {new Date(msg.created_at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
          {!msg.is_from_contact && msg.is_ai_response && (
            <span title="Resposta automática da IA">
              <Bot className="h-3 w-3 opacity-60" />
            </span>
          )}
          {!msg.is_from_contact && msg.status !== "draft" && (
            msg.status === "read"
              ? <CheckCheck size={14} style={{ color: "#34B7F1" }} />
              : msg.status === "delivered"
                ? <CheckCheck size={14} className="text-muted-foreground" />
                : <Check size={14} className="text-muted-foreground" />
          )}
        </p>
      </div>
    </div>
  );
}

// Conversation item
function ConvItem({
  conv, selected, onClick, onFav, agents, isFirstContact,
}: {
  conv: WConversation; selected: boolean; onClick: () => void; onFav: (e: React.MouseEvent) => void;
  agents?: { id: string; name: string }[];
  isFirstContact?: boolean;
}) {
  const initials = getInitials(conv.contact_name, conv.contact_phone);
  const activeAgent = agents?.find((a) => a.id === conv.agent_id);

  // Generate a consistent color from name hash
  const hashColor = (name: string) => {
    let hash = 0;
    for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
    const hue = Math.abs(hash % 360);
    return `hsl(${hue}, 60%, 45%)`;
  };

  const avatarBg = hashColor(conv.contact_name || conv.contact_phone);

  const actions = useConversationActions();
  const muted = conv.is_muted_until && new Date(conv.is_muted_until) > new Date();

  const handoffNeeded = needsHuman(conv);
  const handoffReason = handoffReasonOf(conv);
  const handoffAt = handoffAtOf(conv);

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div
          onClick={onClick}
          className={cn(
            "relative flex items-center gap-3 px-3 py-3 cursor-pointer transition-all border-l-2",
            selected
              ? "bg-[#1A2035] border-l-[hsl(var(--wa-accent-blue))] border-l-[3px]"
              : "border-l-transparent hover:bg-[hsl(var(--wa-bg-elevated))] hover:border-l-[hsl(var(--wa-accent-blue))]",
            conv.is_pinned && "bg-[hsl(var(--wa-bg-elevated))]/50"
          )}
        >
          {/* Indicador handoff (âmbar, fica embaixo) */}
          {handoffNeeded && (
            <div className="absolute left-0 top-0 bottom-0 w-[3px] bg-amber-500" />
          )}
          {/* Indicador novo cliente (vermelho, sobrepõe se ambos) */}
          {isFirstContact && (
            <div className="absolute left-0 top-0 bottom-0 w-1 bg-red-500" />
          )}
          <div className="relative shrink-0">
            <Avatar className="h-10 w-10">
              <AvatarImage src={conv.profile_picture_url || undefined} alt={conv.contact_name || conv.contact_phone} />
              <AvatarFallback
                className="text-white text-xs font-bold"
                style={{ backgroundColor: avatarBg }}
              >
                {initials}
              </AvatarFallback>
            </Avatar>
            {activeAgent && !conv.ai_disabled && (
              <span
                className="absolute -top-1 -left-1 bg-[hsl(var(--wa-accent-blue))] rounded-full w-4 h-4 flex items-center justify-center border-2 border-[hsl(var(--wa-bg-base))]"
                title={`Agente: ${activeAgent.name}`}
              >
                <Bot size={8} className="text-white" />
              </span>
            )}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-1">
              <div className="flex items-center gap-1.5 min-w-0">
                {conv.is_group && (
                  <Users size={12} className="shrink-0 text-[hsl(var(--wa-accent-blue))]" />
                )}
                <span className="font-semibold text-sm text-[hsl(var(--wa-text-primary))] truncate">
                  {conv.contact_name || (conv.is_group ? "Grupo sem nome" : formatPhone(conv.contact_phone))}
                </span>
                {conv.is_new_contact && (
                  <Badge variant="destructive" className="text-[9px] py-0 h-4 px-1.5">NOVO</Badge>
                )}
                {isFirstContact && (
                  <TooltipProvider delayDuration={200}>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Badge variant="destructive" className="text-[10px] py-0 h-4 px-1 inline-flex items-center gap-0.5">
                          <Sparkles className="h-2.5 w-2.5" /> Novo
                        </Badge>
                      </TooltipTrigger>
                      <TooltipContent>Cliente nunca foi respondido pelo escritório</TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                )}
                {handoffNeeded && (
                  <TooltipProvider delayDuration={200}>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Badge variant="outline" className="border-amber-500 text-amber-600 dark:text-amber-400 text-[10px] py-0 h-4 px-1 inline-flex items-center gap-0.5">
                          <Bot className="h-2.5 w-2.5" /> Aguarda humano
                        </Badge>
                      </TooltipTrigger>
                      <TooltipContent>
                        {(handoffReason && HANDOFF_REASONS[handoffReason]) || "Atenção humana solicitada"}
                        {handoffAt ? ` • ${formatDistanceToNow(new Date(handoffAt), { locale: ptBR, addSuffix: true })}` : ""}
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                )}
              </div>
              <span className="text-[11px] text-[hsl(var(--wa-text-muted))] shrink-0 flex items-center gap-1">
                {conv.is_pinned && <Pin size={10} />}
                {muted && <BellOff size={10} />}
                {formatTime(conv.last_message_at)}
              </span>
            </div>
            <div className="flex items-center justify-between mt-0.5">
              <span className="text-xs text-[hsl(var(--wa-text-muted))] truncate">
                {conv.contact_phone ? formatPhone(conv.contact_phone).slice(0, 20) : ""}
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                {conv.unread_count > 0 && (
                  <span className="h-[18px] min-w-[18px] flex items-center justify-center rounded-full bg-[hsl(var(--wa-accent-blue))] text-white text-[10px] font-bold px-1">
                    {conv.unread_count}
                  </span>
                )}
                <span className={cn(
                  "text-[9px] font-semibold px-1.5 py-0.5 rounded",
                  conv.ai_disabled ? "text-[hsl(var(--wa-text-muted))]" : "text-[hsl(var(--wa-accent-green))]"
                )}>
                  {conv.ai_disabled ? "OFF" : "ON"}
                </span>
              </div>
            </div>
          </div>
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent className="w-56">
        {conv.unread_count > 0 ? (
          <ContextMenuItem onClick={() => actions.markRead.mutate(conv.id)}>
            <MailOpen size={14} className="mr-2" /> Marcar como lida
          </ContextMenuItem>
        ) : (
          <ContextMenuItem onClick={() => actions.markUnread.mutate(conv.id)}>
            <Mail size={14} className="mr-2" /> Marcar como não lida
          </ContextMenuItem>
        )}
        <ContextMenuItem onClick={() => actions.togglePin.mutate({ id: conv.id, is_pinned: !conv.is_pinned })}>
          <Pin size={14} className="mr-2" /> {conv.is_pinned ? "Desafixar" : "Fixar"}
        </ContextMenuItem>
        <ContextMenuItem onClick={() => muted ? actions.unmute.mutate(conv.id) : actions.mute8h.mutate(conv.id)}>
          <BellOff size={14} className="mr-2" /> {muted ? "Reativar notificações" : "Silenciar 8h"}
        </ContextMenuItem>
        <ContextMenuItem onClick={() => actions.archive.mutate({ id: conv.id, is_archived: !conv.is_archived })}>
          <Archive size={14} className="mr-2" /> {conv.is_archived ? "Desarquivar" : "Arquivar"}
        </ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem className="text-destructive" onClick={() => {
          if (confirm("Excluir esta conversa? Esta ação não pode ser desfeita.")) actions.deleteConv.mutate(conv.id);
        }}>
          <Trash2 size={14} className="mr-2" /> Excluir conversa
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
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

// Send contract dialog
function SendContractDialog({
  open, onClose, conv,
}: { open: boolean; onClose: () => void; conv: WConversation }) {
  const { data: templates } = useTemplates();
  const sendMsg = useSendMessage();
  const { user } = useAuth();
  const docTemplates = templates?.filter((t) => t.template_type === "document" || t.file_url) || [];

  const handleSend = async (template: any) => {
    if (!template.file_url) {
      toast({ title: "Template sem arquivo", variant: "destructive" });
      return;
    }
    await sendMsg.mutateAsync({
      conversationId: conv.id,
      phone: conv.contact_phone,
      lid: conv.contact_lid,
      content: template.name,
      messageType: "document",
      fileUrl: template.file_url,
      fileName: template.file_name || `${template.name}.pdf`,
    } as any);
    toast({ title: "Contrato enviado!" });
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader><DialogTitle className="flex items-center gap-2"><FileText size={16} />Enviar Contrato</DialogTitle></DialogHeader>
        <ScrollArea className="h-64">
          {docTemplates.length === 0 && (
            <p className="text-center text-sm text-muted-foreground py-8">Nenhum template de documento cadastrado</p>
          )}
          {docTemplates.map((t) => (
            <div key={t.id} className="flex items-center justify-between p-3 border-b border-border hover:bg-accent/30 cursor-pointer"
              onClick={() => handleSend(t)}>
              <div>
                <p className="text-sm font-medium">{t.name}</p>
                <p className="text-xs text-muted-foreground">{t.file_name || "PDF"}</p>
              </div>
              <Button size="sm" variant="outline"><Send size={12} /></Button>
            </div>
          ))}
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}

// Detail sidebar
function DetailSidebar({
  conv, onClose,
}: { conv: WConversation; onClose: () => void }) {
  const toggleAi = useToggleAiDisabled();
  const { data: assignees = [], addAssignee, removeAssignee } = useAssignees(conv.id);
  const { user } = useAuth();
  const [notes, setNotes] = useState(conv.contact_name || "");
  const [editName, setEditName] = useState(conv.contact_name || "");

  const updateConv = async (updates: Record<string, any>) => {
    await supabase.from("whatsapp_conversations").update(updates).eq("id", conv.id);
  };

  return (
    <div className="w-72 border-l border-[hsl(var(--wa-border))] bg-[hsl(var(--wa-bg-surface))] flex flex-col h-full shrink-0">
      <div className="flex items-center justify-between px-4 py-3 border-b border-[hsl(var(--wa-border))]">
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
            <Input
              className="text-center font-semibold text-sm"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              onBlur={() => updateConv({ contact_name: editName })}
            />
            <p className="text-xs text-muted-foreground flex items-center gap-1">
              <Phone size={11} /> {formatPhone(conv.contact_phone)}
            </p>
            <LeadStatusBadge status={conv.lead_status || "novo"} />
          </div>

          {/* IA toggle */}
          <div className="flex items-center justify-between py-2 border-b border-border/50">
            <Label className="flex items-center gap-1"><Bot size={13} /> IA Ativa</Label>
            <Switch
              checked={!conv.ai_disabled}
              onCheckedChange={(v) => toggleAi.mutate({ id: conv.id, ai_disabled: !v })}
            />
          </div>

          {/* Assignees */}
          <div>
            <Label className="text-xs text-muted-foreground mb-2 block">Responsáveis</Label>
            <div className="space-y-1">
              {assignees.map((a: any) => (
                <div key={a.id} className="flex items-center justify-between text-xs bg-muted rounded px-2 py-1">
                  <span>{a.user_name}</span>
                  <button onClick={() => removeAssignee.mutate(a.id)} className="text-muted-foreground hover:text-destructive">
                    <X size={10} />
                  </button>
                </div>
              ))}
            </div>
            {user && (
              <Button
                size="sm"
                variant="outline"
                className="mt-1 h-7 text-xs w-full"
                onClick={() => addAssignee.mutate({ conversationId: conv.id, userId: user.id, userName: user.email || user.id })}
              >
                <User size={11} className="mr-1" /> Atribuir a mim
              </Button>
            )}
          </div>

          {/* Canal */}
          <div>
            <Label className="text-xs text-muted-foreground">Canal</Label>
            <Badge variant="outline" className="mt-1">{conv.channel}</Badge>
          </div>

          {/* LID */}
          {conv.contact_lid && (
            <div>
              <Label className="text-xs text-muted-foreground">LID</Label>
              <p className="text-xs font-mono truncate mt-1">{conv.contact_lid}</p>
            </div>
          )}

          {/* Notes */}
          <div>
            <Label className="text-xs text-muted-foreground flex items-center gap-1 mb-1"><StickyNote size={11} />Notas</Label>
            <Textarea
              className="text-xs resize-none"
              rows={3}
              placeholder="Anotações sobre este contato..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              onBlur={() => updateConv({ contact_name: editName })}
            />
          </div>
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
  const [noteMode, setNoteMode] = useState(false);
  const [recording, setRecording] = useState(false);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobEvent["data"][]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  const sendMsg = useSendMessage();
  const addNoteMut = useAddInternalNote();
  const { data: templates } = useTemplates();
  const [contractOpen, setContractOpen] = useState(false);

  // Group templates by category
  const templatesByCategory = templates?.reduce((acc, t) => {
    const cat = t.category || "geral";
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(t);
    return acc;
  }, {} as Record<string, typeof templates extends (infer T)[] | undefined ? T[] : never[]>) || {};

  const handleSend = async () => {
    if (noteMode) {
      if (!text.trim()) return;
      try {
        await addNoteMut.mutateAsync({ conversationId: conv.id, content: text.trim() });
        setText("");
        setNoteMode(false);
        toast({ title: "Anotação salva" });
      } catch (e: any) {
        toast({ title: "Erro ao salvar anotação", description: e?.message, variant: "destructive" });
      }
      return;
    }

    if (audioBlob) {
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
      userId: user?.id,
    } as any);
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
    <div
      className={cn(
        "border-t border-[hsl(var(--wa-border))] p-3 transition-colors",
        noteMode
          ? "bg-yellow-50 dark:bg-yellow-950/20"
          : "bg-[hsl(var(--wa-bg-surface))]"
      )}
    >
      {noteMode && (
        <div className="mb-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-yellow-800 dark:text-yellow-200">
          <span className="flex items-center gap-1.5">
            <StickyNoteIcon size={12} /> Modo anotação interna — só a equipe vê
          </span>
          <button
            type="button"
            className="opacity-70 hover:opacity-100"
            onClick={() => setNoteMode(false)}
            title="Sair do modo anotação"
          >
            <X size={12} />
          </button>
        </div>
      )}
      {audioUrl && !noteMode && (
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
            placeholder={
              noteMode
                ? "Escreva uma anotação interna (só a equipe vê)"
                : "Digite uma mensagem... (Enter para enviar)"
            }
            className={cn(
              "min-h-[44px] max-h-32 resize-none pr-2",
              noteMode && "bg-yellow-50/60 dark:bg-yellow-950/30 border-yellow-300 dark:border-yellow-900"
            )}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            disabled={!!audioBlob && !noteMode}
          />
        </div>
        <div className="flex flex-col gap-1">
          <div className="flex gap-1">
            {/* Toggle nota interna */}
            <TooltipProvider delayDuration={200}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    size="sm"
                    variant={noteMode ? "default" : "outline"}
                    className={cn(
                      "h-8 w-8 p-0",
                      noteMode && "bg-yellow-500 hover:bg-yellow-600 text-white border-yellow-500"
                    )}
                    onClick={() => setNoteMode((v) => !v)}
                  >
                    <StickyNoteIcon size={14} />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="top" className="max-w-[280px]">
                  <p className="font-semibold mb-1">Modo anotação interna</p>
                  <p className="text-xs">Quando ligado, o que você digitar é uma NOTA da equipe — NÃO vai pro cliente. Ideal pra deixar contexto pra outro colaborador (ex: "liguei pro cliente, ele pediu pra retornar amanhã às 14h").</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
            {!noteMode && (
              <>
                {/* Templates / Respostas Rápidas */}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button size="sm" variant="outline" className="h-8 w-8 p-0" title="Respostas Rápidas">
                      <Zap size={14} />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-72 max-h-72 overflow-y-auto">
                    {Object.keys(templatesByCategory).length === 0 && <DropdownMenuItem disabled>Nenhum template</DropdownMenuItem>}
                    {Object.entries(templatesByCategory).map(([cat, items]) => (
                      <React.Fragment key={cat}>
                        <div className="px-2 py-1.5 text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">{cat}</div>
                        {items.map((t) => (
                          <DropdownMenuItem key={t.id} onClick={() => setText(t.content || "")}>
                            <div>
                              <p className="font-medium text-xs">{t.name}</p>
                              <p className="text-muted-foreground text-[10px] truncate">{t.content}</p>
                            </div>
                          </DropdownMenuItem>
                        ))}
                        <DropdownMenuSeparator />
                      </React.Fragment>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
                {/* Send Contract */}
                <Button size="sm" variant="outline" className="h-8 w-8 p-0" title="Enviar Contrato" onClick={() => setContractOpen(true)}>
                  <FileText size={14} />
                </Button>
                {/* Attach */}
                <Button size="sm" variant="outline" className="h-8 w-8 p-0" onClick={() => fileRef.current?.click()}>
                  <Paperclip size={14} />
                </Button>
                <input ref={fileRef} type="file" className="hidden" accept="image/*,.pdf,.doc,.docx,video/*" onChange={handleFile} />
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
              </>
            )}
          </div>
          <Button
            size="sm"
            className={cn(
              "h-8 w-8 p-0",
              noteMode && "bg-yellow-500 hover:bg-yellow-600"
            )}
            onClick={handleSend}
            disabled={
              noteMode
                ? !text.trim() || addNoteMut.isPending
                : sendMsg.isPending || (!text.trim() && !audioBlob)
            }
            title={noteMode ? "Salvar anotação" : "Enviar"}
          >
            {noteMode ? <StickyNoteIcon size={14} /> : <Send size={14} />}
          </Button>
        </div>
      </div>
      <SendContractDialog open={contractOpen} onClose={() => setContractOpen(false)} conv={conv} />
    </div>
  );
}

// Inline new agent form (simplified - no Z-API fields, auto-filled from existing agents)
function InlineNewAgentForm({
  onCreate, onCancel, isPending,
}: {
  onCreate: (agent: { name: string }) => void;
  onCancel: () => void;
  isPending: boolean;
}) {
  const [name, setName] = useState("");
  return (
    <div className="space-y-3 pt-2">
      <div>
        <Label>Nome do Agente *</Label>
        <Input placeholder="Ex: Agente de Suporte" value={name} onChange={(e) => setName(e.target.value)} />
        <p className="text-xs text-muted-foreground mt-1">As credenciais Z-API serão preenchidas automaticamente</p>
      </div>
      <NewAgentDF>
        <Button variant="outline" onClick={onCancel}>Cancelar</Button>
        <Button disabled={!name.trim() || isPending} onClick={() => onCreate({ name: name.trim() })}>
          Criar e Vincular
        </Button>
      </NewAgentDF>
    </div>
  );
}

// Main chat panel
export function ChatPanel({
  conv, onBack, isMobile,
}: { conv: WConversation; onBack?: () => void; isMobile?: boolean }) {
  const { data: messages = [], isLoading } = useMessages(conv.id);
  const { data: notes = [] } = useInternalNotes(conv.id);
  const markRead = useMarkAsRead();
  const toggleAi = useToggleAiDisabled();
  const setConvAgent = useSetConversationAgent();
  const updateLeadStatus = useUpdateLeadStatus();
  const { data: agents = [], createAgent } = useAgents();
  const [showDetails, setShowDetails] = useState(false);
  const [newAgentOpen, setNewAgentOpen] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const convActions = useConversationActions();
  useEffect(() => {
    markRead.mutate(conv.id);
    if (conv.is_new_contact) convActions.clearNew.mutate(conv.id);
  }, [conv.id]);

  type TimelineItem =
    | { kind: "message"; created_at: string; id: string; data: WMessage }
    | { kind: "note"; created_at: string; id: string; data: InternalNote };

  const timeline: TimelineItem[] = useMemo(() => {
    const items: TimelineItem[] = [
      ...messages.map((m) => ({ kind: "message" as const, id: `m_${m.id}`, created_at: m.created_at, data: m })),
      ...notes.map((n) => ({ kind: "note" as const, id: `n_${n.id}`, created_at: n.created_at, data: n })),
    ];
    items.sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
    return items;
  }, [messages, notes]);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [timeline.length]);

  return (
    <div className="flex flex-1 min-h-0 h-full">
      <div className="flex flex-col flex-1 min-h-0">
        {/* Header */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-[hsl(var(--wa-border))] bg-[hsl(var(--wa-bg-surface))] shrink-0">
          {isMobile && (
            <Button variant="ghost" size="sm" onClick={onBack}><ChevronLeft size={18} /></Button>
          )}
          <Avatar className="h-9 w-9">
            <AvatarImage src={conv.profile_picture_url || undefined} />
            <AvatarFallback className="text-xs font-bold bg-[hsl(var(--wa-accent-blue))]/20 text-[hsl(var(--wa-accent-blue))]">{getInitials(conv.contact_name, conv.contact_phone)}</AvatarFallback>
          </Avatar>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              {conv.is_group && <Users size={14} className="shrink-0 text-[hsl(var(--wa-accent-blue))]" />}
              <p className="font-semibold text-sm text-[hsl(var(--wa-text-primary))] truncate">{conv.contact_name || (conv.is_group ? "Grupo sem nome" : formatPhone(conv.contact_phone))}</p>
              {conv.is_group && <Badge variant="outline" className="text-[9px] h-4 px-1.5">Grupo</Badge>}
              <LeadStatusBadge status={conv.lead_status || "novo"} />
              <ConversationSummaryButton conversationId={conv.id} />
            </div>
            <p className="text-xs text-[hsl(var(--wa-text-muted))]">{formatPhone(conv.contact_phone)}</p>
          </div>
          <div className="flex items-center gap-1.5">
            {/* Lead status classifier */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="h-7 text-xs gap-1">
                  <Tag size={12} /> Classificar
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                {LEAD_STATUS_OPTIONS.map((opt) => (
                  <DropdownMenuItem
                    key={opt.value}
                    onClick={() => updateLeadStatus.mutate({
                      conversationId: conv.id,
                      lead_status: opt.value,
                      contactName: conv.contact_name,
                      contactPhone: conv.contact_phone,
                    })}
                    className={conv.lead_status === opt.value ? "bg-accent" : ""}
                  >
                    <span className={cn("w-2 h-2 rounded-full mr-2", opt.color)} />
                    {opt.label}
                    {conv.lead_status === opt.value && <Check size={12} className="ml-auto" />}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Agent selector - improved with Popover */}
            <Popover>
              <PopoverTrigger asChild>
                <button
                  className={cn(
                    "flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium border transition-colors",
                    conv.ai_disabled
                      ? "border-border bg-muted text-muted-foreground hover:bg-muted/80"
                      : conv.agent_id
                        ? "border-green-500/40 bg-green-500/10 text-green-700 dark:text-green-400 hover:bg-green-500/20"
                        : "border-green-500/40 bg-green-500/10 text-green-700 dark:text-green-400 hover:bg-green-500/20"
                  )}
                >
                  <Bot size={12} />
                  <span>
                    {conv.ai_disabled
                      ? "Sem agente"
                      : conv.agent_id
                        ? agents.find((a) => a.id === conv.agent_id)?.name || "Agente IA"
                        : "IA Ativa"}
                  </span>
                  <span className={cn(
                    "w-1.5 h-1.5 rounded-full",
                    conv.ai_disabled ? "bg-muted-foreground" : "bg-green-500"
                  )} />
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-64 p-0">
                <div className="p-3 border-b border-border">
                  <p className="text-xs font-semibold text-muted-foreground">Vincular agente a esta conversa</p>
                </div>
                <div className="p-1">
                  {/* Manual option */}
                  <button
                    onClick={() => {
                      toggleAi.mutate({ id: conv.id, ai_disabled: true });
                      setConvAgent.mutate({ id: conv.id, agent_id: null });
                    }}
                    className={cn(
                      "w-full flex items-center gap-2 px-3 py-2 rounded text-sm hover:bg-accent transition-colors",
                      conv.ai_disabled && "bg-accent"
                    )}
                  >
                    <User size={14} className="text-muted-foreground" />
                    <div className="text-left">
                      <p className="font-medium text-sm">Sem agente</p>
                      <p className="text-[10px] text-muted-foreground">Atendimento manual</p>
                    </div>
                    {conv.ai_disabled && <Check size={12} className="ml-auto text-primary" />}
                  </button>

                  {agents.filter((a) => a.is_active).length > 0 && (
                    <div className="border-t border-border my-1" />
                  )}

                  {agents.filter((a) => a.is_active).map((agent) => (
                    <button
                      key={agent.id}
                      onClick={() => {
                        setConvAgent.mutate({ id: conv.id, agent_id: agent.id });
                        if (conv.ai_disabled) toggleAi.mutate({ id: conv.id, ai_disabled: false });
                        toast({ title: `Agente "${agent.name}" ativado nesta conversa` });
                      }}
                      className={cn(
                        "w-full flex items-center gap-2 px-3 py-2 rounded text-sm hover:bg-accent transition-colors",
                        conv.agent_id === agent.id && !conv.ai_disabled && "bg-accent"
                      )}
                    >
                      <Bot size={14} className="text-primary" />
                      <div className="text-left flex-1 min-w-0">
                        <p className="font-medium text-sm">{agent.name}</p>
                        {agent.phone_number && <p className="text-[10px] text-muted-foreground">{agent.phone_number}</p>}
                      </div>
                      {conv.agent_id === agent.id && !conv.ai_disabled && <Check size={12} className="text-primary shrink-0" />}
                    </button>
                  ))}
                </div>
                <div className="border-t border-border p-2">
                  <button
                    onClick={() => setNewAgentOpen(true)}
                    className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-primary hover:bg-primary/5 rounded transition-colors"
                  >
                    <Plus size={12} /> Criar novo agente
                  </button>
                </div>
              </PopoverContent>
            </Popover>
            <Button variant="ghost" size="sm" onClick={() => setShowDetails(!showDetails)} title="Detalhes">
              <PanelRight size={16} className={showDetails ? "text-[hsl(var(--wa-accent-blue))]" : ""} />
            </Button>
          </div>
        </div>
        {/* Messages */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-1 bg-[hsl(var(--wa-bg-base))]">
          {isLoading && <p className="text-center text-sm text-[hsl(var(--wa-text-muted))]">Carregando...</p>}
          {timeline.map((item, idx) => {
            const curDate = new Date(item.created_at);
            const prev = idx > 0 ? new Date(timeline[idx - 1].created_at) : null;
            const showSep = !prev || differenceInCalendarDays(curDate, prev) !== 0;
            return (
              <React.Fragment key={item.id}>
                {showSep && <DateSeparator date={curDate} />}
                {item.kind === "message" ? (
                  <MessageBubble msg={item.data} sector={(conv as any).sector} />
                ) : (
                  <InternalNoteBubble note={item.data} />
                )}
              </React.Fragment>
            );
          })}
        </div>
        <MessageComposer conv={conv} />
      </div>
      {/* Details sidebar */}
      {showDetails && !isMobile && (
        <WhatsAppChatDetails
          conversation={{
            id: conv.id,
            contact_phone: conv.contact_phone,
            contact_name: conv.contact_name,
            contact_lid: conv.contact_lid,
            profile_picture_url: conv.profile_picture_url,
            ai_disabled: conv.ai_disabled,
            conversation_state: conv.conversation_state,
          }}
          onClose={() => setShowDetails(false)}
        />
      )}
      {/* Inline new agent dialog */}
      <NewAgentDialogWrapper open={newAgentOpen} onOpenChange={setNewAgentOpen}>
        <NewAgentDC>
          <NewAgentDH><NewAgentDT>Novo Agente de IA</NewAgentDT></NewAgentDH>
          <InlineNewAgentForm
            onCreate={(agent) => {
              createAgent.mutate(agent, {
                onSuccess: (newAgent) => {
                  setConvAgent.mutate({ id: conv.id, agent_id: newAgent.id });
                  if (conv.ai_disabled) toggleAi.mutate({ id: conv.id, ai_disabled: false });
                  toast({ title: `Agente "${newAgent.name}" criado e vinculado!` });
                  setNewAgentOpen(false);
                },
              });
            }}
            onCancel={() => setNewAgentOpen(false)}
            isPending={createAgent.isPending}
          />
        </NewAgentDC>
      </NewAgentDialogWrapper>
    </div>
  );
}

// Global message search dialog
function GlobalSearchDialog({ open, onClose, onSelectConv }: { open: boolean; onClose: () => void; onSelectConv: (conv: WConversation) => void }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const doSearch = async () => {
    if (!query.trim()) return;
    setLoading(true);
    const { data } = await supabase
      .from("whatsapp_messages")
      .select("*, whatsapp_conversations(*)")
      .ilike("content", `%${query}%`)
      .limit(20);
    setResults(data || []);
    setLoading(false);
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle className="flex items-center gap-2"><Search size={16} />Busca Global em Mensagens</DialogTitle></DialogHeader>
        <div className="flex gap-2">
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar nas mensagens..." onKeyDown={(e) => e.key === "Enter" && doSearch()} />
          <Button onClick={doSearch} disabled={loading}><Search size={14} /></Button>
        </div>
        <ScrollArea className="h-64 mt-2">
          {results.length === 0 && !loading && <p className="text-center text-sm text-muted-foreground py-8">Nenhum resultado</p>}
          {results.map((r) => (
            <div key={r.id} className="p-2 border-b border-border hover:bg-accent/30 cursor-pointer"
              onClick={() => { onSelectConv((r as any).whatsapp_conversations); onClose(); }}>
              <p className="text-xs text-muted-foreground">{(r as any).whatsapp_conversations?.contact_name || (r as any).whatsapp_conversations?.contact_phone}</p>
              <p className="text-sm line-clamp-2">{r.content}</p>
            </div>
          ))}
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}

// Conversations tab
export default function ConversasTab({ sector }: { sector?: "atendimento" | "comercial" } = {}) {
  const [channel, setChannel] = useState<string>("whatsapp");
  const [search, setSearch] = useState("");
  const [filterFav, setFilterFav] = useState(false);
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [selectedConvId, setSelectedConvId] = useState<string | null>(null);
  const [newConvOpen, setNewConvOpen] = useState(false);
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [tagFilter, setTagFilter] = useState<string>("__all__");
  const [responsavelFilter, setResponsavelFilter] = useState<string>("__all__");
  const [filterFirstContact, setFilterFirstContact] = useState(false);
  const [filterHandoff, setFilterHandoff] = useState(false);
  const [tagOptions, setTagOptions] = useState<{ id: string; name: string; color: string }[]>([]);
  const [contactTagsMap, setContactTagsMap] = useState<Record<string, string[]>>({});
  const [responsavelOptions, setResponsavelOptions] = useState<{ user_id: string; full_name: string }[]>([]);
  const [assigneeMap, setAssigneeMap] = useState<Record<string, string[]>>({}); // conv_id -> user_ids
  const [firstContactIds, setFirstContactIds] = useState<Set<string>>(new Set());
  const { data: convs = [], isLoading } = useConversations(sector || "atendimento", channel);
  const toggleFav = useToggleFavorite();
  const { data: agents = [] } = useAgents();
  const selectedConv = convs.find((c) => c.id === selectedConvId) ?? null;
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);

  // Carrega lista de "primeiro contato" via RPC, com poll a cada 60s + refetch quando convs muda
  useEffect(() => {
    let cancelled = false;
    const loadFirstContacts = async () => {
      const { data, error } = await supabase.rpc("whatsapp_first_contact_conversation_ids");
      if (cancelled || error || !data) return;
      setFirstContactIds(new Set((data as any[]).map((r) => r.conversation_id)));
    };
    loadFirstContacts();
    const interval = setInterval(loadFirstContacts, 60_000);
    return () => { cancelled = true; clearInterval(interval); };
  }, [convs.length]);


  // Lazy-load filtros quando popover abre
  useEffect(() => {
    if (!filtersOpen) return;
    if (tagOptions.length === 0) {
      supabase.from("whatsapp_tags").select("id,name,color").order("name").then(({ data }) => {
        setTagOptions((data as any[]) || []);
      });
      (async () => {
        // Paginação completa — whatsapp_contacts >1000 (cap silencioso PostgREST)
        const { fetchAllPaginated } = await import("@/lib/supabase-paginate");
        const data = await fetchAllPaginated((from, to) =>
          supabase.from("whatsapp_contacts").select("phone, tags").range(from, to) as any
        );
        const map: Record<string, string[]> = {};
        (data || []).forEach((c: any) => { if (c.phone) map[c.phone] = c.tags || []; });
        setContactTagsMap(map);
      })();
    }
    if (responsavelOptions.length === 0) {
      supabase.rpc("get_all_profiles").then(({ data }) => {
        const list = ((data as any[]) || [])
          .filter((p) => p.approved)
          .map((p) => ({ user_id: p.user_id, full_name: p.full_name }));
        setResponsavelOptions(list);
      });
      supabase.from("whatsapp_conversation_assignees").select("conversation_id,user_id").then(({ data }) => {
        const map: Record<string, string[]> = {};
        (data || []).forEach((a: any) => {
          if (!map[a.conversation_id]) map[a.conversation_id] = [];
          map[a.conversation_id].push(a.user_id);
        });
        setAssigneeMap(map);
      });
    }
  }, [filtersOpen]);


  useEffect(() => {
    const handler = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener("resize", handler);
    return () => window.removeEventListener("resize", handler);
  }, []);

  const handleSync = async () => {
    try {
      const { data, error } = await supabase.functions.invoke("zapi-sync-history", { body: {} });
      if (error) toast({ title: "Erro ao sincronizar", description: error.message, variant: "destructive" });
      else toast({ title: "Sincronização concluída", description: `${(data as any)?.conversationsImported || 0} conversas importadas` });
    } catch (e: any) {
      toast({ title: "Erro ao sincronizar", description: e.message, variant: "destructive" });
    }
  };

  const handleSyncLeads = async () => {
    try {
      const { data: leads } = await supabase.from("crm_leads").select("nome, telefone").not("telefone", "is", null);
      if (!leads?.length) { toast({ title: "Nenhum lead com telefone encontrado" }); return; }
      const { data: sessionData } = await supabase.auth.getSession();
      const session = sessionData?.session;
      if (!session) return;
      let imported = 0;
      for (const lead of leads) {
        const phone = (lead.telefone || "").replace(/\D/g, "");
        if (!phone) continue;
        const { data: existing } = await supabase.from("whatsapp_conversations").select("id").eq("contact_phone", phone).maybeSingle();
        if (!existing) {
          await supabase.from("whatsapp_conversations").insert({ user_id: session.user.id, contact_phone: phone, contact_name: lead.nome, channel: "whatsapp" });
          imported++;
        }
      }
      toast({ title: "Leads sincronizados!", description: `${imported} novos contatos criados` });
    } catch (e: any) {
      toast({ title: "Erro ao sincronizar leads", description: e.message, variant: "destructive" });
    }
  };

  const filtered = convs
    .filter((c) => {
      const matchSearch = !search || (c.contact_name || "").toLowerCase().includes(search.toLowerCase()) || c.contact_phone.includes(search);
      const matchFav = !filterFav || c.is_favorite;
      const matchStatus = filterStatus === "all" || (c.lead_status || "novo") === filterStatus;
      const matchArchive = filterStatus === "arquivadas" ? !!c.is_archived : !c.is_archived;
      const matchTag = tagFilter === "__all__" || (contactTagsMap[c.contact_phone] || []).includes(tagFilter);
      const matchResp = responsavelFilter === "__all__" || (assigneeMap[c.id] || []).includes(responsavelFilter);
      const matchFirst = !filterFirstContact || firstContactIds.has(c.id);
      const matchHandoff = !filterHandoff || needsHuman(c);
      const matchSector = !sector || (c as any).sector === sector;
      return matchSearch && matchFav && matchStatus && matchArchive && matchTag && matchResp && matchFirst && matchHandoff && matchSector;
    })
    .sort((a, b) => {
      // Fixadas no topo, depois por last_message_at desc
      if (!!a.is_pinned !== !!b.is_pinned) return a.is_pinned ? -1 : 1;
      const ta = a.last_message_at ? new Date(a.last_message_at).getTime() : 0;
      const tb = b.last_message_at ? new Date(b.last_message_at).getTime() : 0;
      return tb - ta;
    });

  const showList = !isMobile || !selectedConv;
  const showPanel = !isMobile || !!selectedConv;

  return (
    <div className="flex h-full min-h-0">
      {showList && (
        <div className={cn("flex flex-col border-r border-[hsl(var(--wa-border))] bg-[hsl(var(--wa-bg-surface))] shrink-0", isMobile ? "w-full" : "w-80")}>
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-[hsl(var(--wa-border))]">
            <h2 className="text-sm font-bold text-[hsl(var(--wa-text-primary))]" style={{ fontFamily: "'Syne', sans-serif" }}>Conversas</h2>
            <div className="flex items-center gap-1.5">
              <WhatsAppHelpButton {...WA_HELP_CONVERSAS} />
              <Button
                size="sm"
                className="h-7 text-xs px-3 bg-[hsl(var(--wa-accent-blue))] hover:bg-[hsl(var(--wa-accent-blue))]/90 text-white rounded-lg"
                onClick={() => setNewConvOpen(true)}
              >
                <Plus size={12} className="mr-1" /> Nova
              </Button>
            </div>
          </div>

          {/* Search */}
          <div className="px-3 py-2 border-b border-[hsl(var(--wa-border))]">
            <div className="relative">
              <Search size={13} className="absolute left-3 top-2.5 text-[hsl(var(--wa-text-muted))]" />
              <Input
                placeholder="Buscar contato..."
                className="pl-9 h-9 text-xs bg-[hsl(var(--wa-bg-elevated))] border-[hsl(var(--wa-border))] rounded-[10px] text-[hsl(var(--wa-text-primary))] placeholder:text-[hsl(var(--wa-text-muted))]"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          {/* Pill filters */}
          <div className="flex gap-1.5 px-3 py-2 border-b border-[hsl(var(--wa-border))] overflow-x-auto">
            {[
              { key: "all", label: "Todas" },
              { key: "fav", label: "Favoritos" },
              { key: "arquivadas", label: "Arquivadas" },
              ...LEAD_STATUS_OPTIONS.slice(0, 4).map(o => ({ key: o.value, label: o.label })),
            ].map((pill) => (
              <button
                key={pill.key}
                onClick={() => {
                  if (pill.key === "fav") setFilterFav(!filterFav);
                  else if (pill.key === "all") { setFilterStatus("all"); setFilterFav(false); }
                  else setFilterStatus(filterStatus === pill.key ? "all" : pill.key);
                }}
                className={cn(
                  "wa-pill shrink-0",
                  (pill.key === "fav" && filterFav) || (pill.key !== "fav" && pill.key !== "all" && filterStatus === pill.key) || (pill.key === "all" && filterStatus === "all" && !filterFav)
                    ? "active"
                    : ""
                )}
              >
                {pill.label}
              </button>
            ))}
          </div>

          {/* Action buttons */}
          <div className="flex gap-1 px-3 py-1.5 border-b border-[hsl(var(--wa-border))]">
            <Button size="sm" variant="ghost" className="h-7 text-[10px] px-2 flex-1 text-[hsl(var(--wa-text-muted))] hover:text-[hsl(var(--wa-text-primary))] hover:bg-[hsl(var(--wa-bg-elevated))]" onClick={handleSync}>
              <RefreshCw size={10} className="mr-1" /> Histórico
            </Button>
            <Button size="sm" variant="ghost" className="h-7 text-[10px] px-2 flex-1 text-[hsl(var(--wa-text-muted))] hover:text-[hsl(var(--wa-text-primary))] hover:bg-[hsl(var(--wa-bg-elevated))]" onClick={handleSyncLeads}>
              <Users size={10} className="mr-1" /> Leads
            </Button>
            <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-[hsl(var(--wa-text-muted))] hover:text-[hsl(var(--wa-text-primary))] hover:bg-[hsl(var(--wa-bg-elevated))]" title="Busca global" onClick={() => setGlobalSearchOpen(true)}>
              <SearchX size={11} />
            </Button>
            <Popover open={filtersOpen} onOpenChange={setFiltersOpen}>
              <PopoverTrigger asChild>
                <Button size="sm" variant="ghost" className={cn("h-7 w-7 p-0 text-[hsl(var(--wa-text-muted))] hover:text-[hsl(var(--wa-text-primary))] hover:bg-[hsl(var(--wa-bg-elevated))]", (tagFilter !== "__all__" || responsavelFilter !== "__all__" || filterFirstContact || filterHandoff) && "text-[hsl(var(--wa-accent-blue))]")} title="Filtros avançados">
                  <SlidersHorizontal size={11} />
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-64 p-3 space-y-3">
                <div>
                  <Label className="text-xs">Tag</Label>
                  <Select value={tagFilter} onValueChange={setTagFilter}>
                    <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__all__">Todas</SelectItem>
                      {tagOptions.map((t) => (
                        <SelectItem key={t.id} value={t.name}>
                          <span className="inline-flex items-center gap-2">
                            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: t.color }} />
                            {t.name}
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-xs">Responsável</Label>
                  <Select value={responsavelFilter} onValueChange={setResponsavelFilter}>
                    <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__all__">Todos</SelectItem>
                      {responsavelOptions.map((p) => (
                        <SelectItem key={p.user_id} value={p.user_id}>{p.full_name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2 pt-1 border-t border-border">
                  <button
                    type="button"
                    onClick={() => setFilterFirstContact((v) => !v)}
                    className={cn(
                      "w-full flex items-center justify-between rounded-md border px-2 py-1.5 text-xs transition-colors",
                      filterFirstContact
                        ? "border-red-500 bg-red-500/10 text-red-600 dark:text-red-400"
                        : "border-border hover:bg-accent"
                    )}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Sparkles className="h-3 w-3" /> Primeiro contato
                    </span>
                    <Badge variant={filterFirstContact ? "destructive" : "secondary"} className="h-4 text-[10px] px-1.5">
                      {firstContactIds.size}
                    </Badge>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterHandoff((v) => !v)}
                    className={cn(
                      "w-full flex items-center justify-between rounded-md border px-2 py-1.5 text-xs transition-colors",
                      filterHandoff
                        ? "border-amber-500 bg-amber-500/10 text-amber-600 dark:text-amber-400"
                        : "border-border hover:bg-accent"
                    )}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Bot className="h-3 w-3" /> Aguardam humano
                    </span>
                    <Badge variant="outline" className="h-4 text-[10px] px-1.5 border-amber-500 text-amber-600">
                      {convs.filter(needsHuman).length}
                    </Badge>
                  </button>
                </div>
                {(tagFilter !== "__all__" || responsavelFilter !== "__all__" || filterFirstContact || filterHandoff) && (
                  <Button size="sm" variant="ghost" className="w-full h-7 text-xs" onClick={() => { setTagFilter("__all__"); setResponsavelFilter("__all__"); setFilterFirstContact(false); setFilterHandoff(false); }}>
                    Limpar filtros
                  </Button>
                )}
              </PopoverContent>
            </Popover>
          </div>

          {/* Conversation list */}
          <ScrollArea className="flex-1">
            {isLoading && <p className="text-center text-xs text-[hsl(var(--wa-text-muted))] py-4">Carregando...</p>}
            {!isLoading && filtered.length === 0 && (
              <p className="text-center text-xs text-[hsl(var(--wa-text-muted))] py-8">Nenhuma conversa</p>
            )}
            {filtered.map((conv) => (
              <ConvItem
                key={conv.id}
                conv={conv}
                selected={selectedConvId === conv.id}
                onClick={() => setSelectedConvId(conv.id)}
                onFav={(e) => { e.stopPropagation(); toggleFav.mutate({ id: conv.id, is_favorite: !conv.is_favorite }); }}
                agents={convs.length > 0 ? agents : []}
                isFirstContact={firstContactIds.has(conv.id)}
              />
            ))}
          </ScrollArea>
        </div>
      )}

      {showPanel && (
        selectedConv ? (
          <ChatPanel conv={selectedConv} onBack={() => setSelectedConvId(null)} isMobile={isMobile} />
        ) : (
          <div className="flex-1 flex items-center justify-center bg-[hsl(var(--wa-bg-base))]">
            <div className="text-center">
              <div className="w-16 h-16 rounded-full bg-[hsl(var(--wa-bg-elevated))] flex items-center justify-center mx-auto mb-4 animate-pulse">
                <MessageCircle size={28} className="text-[hsl(var(--wa-text-muted))]" />
              </div>
              <p className="text-[hsl(var(--wa-text-muted))] text-sm font-medium">Selecione uma conversa</p>
              <p className="text-[hsl(var(--wa-text-muted))]/60 text-xs mt-1">para iniciar o atendimento</p>
            </div>
          </div>
        )
      )}

      <NewConvDialog open={newConvOpen} onClose={(conv) => { setNewConvOpen(false); if (conv) setSelectedConvId(conv.id); }} />
      <GlobalSearchDialog open={globalSearchOpen} onClose={() => setGlobalSearchOpen(false)} onSelectConv={(conv) => setSelectedConvId(conv.id)} />
    </div>
  );
}
