import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  useConversations,
  useMessages,
  useSendMessage,
  useUpdateLeadStatus,
  LEAD_STATUS_OPTIONS,
  type WConversation,
  type WMessage,
} from "@/hooks/useWhatsapp";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Search,
  Send,
  Check,
  CheckCheck,
  Sparkles,
  Calendar as CalendarIcon,
  History,
  MessageCircle,
  Bot,
} from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { useSidebarAgents } from "@/hooks/useSidebarAgents";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

// ─── Auto-qualify toggle ───────────────────────────────────────────────────
function AutoQualifyToggle() {
  const qc = useQueryClient();
  const { agents } = useSidebarAgents();
  const { data } = useQuery({
    queryKey: ["comercial-auto-qualify-setting"],
    queryFn: async () => {
      const { data } = await supabase
        .from("system_settings")
        .select("value")
        .eq("key", "comercial_auto_qualify")
        .maybeSingle();
      return (data?.value as any) || { enabled: true, agent_id: null };
    },
  });
  const enabled = data?.enabled !== false;
  const agentId = data?.agent_id ?? null;

  const save = useMutation({
    mutationFn: async (patch: { enabled?: boolean; agent_id?: string | null }) => {
      const next = { enabled, agent_id: agentId, ...patch };
      await supabase
        .from("system_settings")
        .upsert(
          { key: "comercial_auto_qualify", value: next as any },
          { onConflict: "key" },
        );
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["comercial-auto-qualify-setting"] });
      toast({ title: "Configuração salva" });
    },
  });

  return (
    <div className="flex items-center gap-3 rounded-lg border bg-card px-3 py-1.5">
      <div className="flex items-center gap-2">
        <Bot className="h-4 w-4 text-primary" />
        <Select
          value={agentId ?? "__none__"}
          onValueChange={(v) =>
            save.mutate({ agent_id: v === "__none__" ? null : v })
          }
        >
          <SelectTrigger className="h-7 w-[180px] text-xs">
            <SelectValue placeholder="Agente IA" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__none__">Nenhum agente</SelectItem>
            {agents.map((a) => (
              <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="h-5 w-px bg-border" />
      <div className="flex items-center gap-2">
        <Sparkles className="h-4 w-4 text-primary" />
        <Label className="text-xs font-medium cursor-pointer">Auto-qualificação</Label>
        <Switch checked={enabled} onCheckedChange={(v) => save.mutate({ enabled: v })} />
        <Badge variant={enabled ? "default" : "secondary"} className="text-[10px]">
          {enabled ? "Ativa" : "Inativa"}
        </Badge>
      </div>
    </div>
  );
}

// ─── Helpers ───────────────────────────────────────────────────────────────
function initials(name: string | null | undefined, phone: string) {
  const s = (name || phone || "?").trim();
  return s.split(" ").map((p) => p[0]).filter(Boolean).slice(0, 2).join("").toUpperCase();
}
function fmtTime(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  const today = new Date();
  if (d.toDateString() === today.toDateString())
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}
function leadColor(status: string) {
  return LEAD_STATUS_OPTIONS.find((o) => o.value === status)?.color || "bg-gray-500";
}
function leadLabel(status: string) {
  return LEAD_STATUS_OPTIONS.find((o) => o.value === status)?.label || status;
}

// ─── Conv List ─────────────────────────────────────────────────────────────
function ConvRow({
  c,
  active,
  onClick,
}: {
  c: WConversation & { sector?: string | null };
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`w-full flex items-center gap-3 px-3 py-2.5 border-b text-left hover:bg-muted/50 transition-colors ${
        active ? "bg-muted" : ""
      }`}
      style={{ height: 72 }}
    >
      <Avatar className="h-11 w-11 shrink-0">
        {c.profile_picture_url && <AvatarImage src={c.profile_picture_url} />}
        <AvatarFallback className="text-xs">
          {initials(c.contact_name, c.contact_phone)}
        </AvatarFallback>
      </Avatar>
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <span className="font-medium text-sm truncate">
            {c.contact_name || c.contact_phone}
          </span>
          <span className="text-[10px] text-muted-foreground shrink-0">
            {fmtTime(c.last_message_at)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2 mt-0.5">
          <span className="text-xs text-muted-foreground truncate">
            {c.contact_phone}
          </span>
          <div className="flex items-center gap-1 shrink-0">
            <span className={`h-1.5 w-1.5 rounded-full ${leadColor(c.lead_status)}`} />
            {c.unread_count > 0 && (
              <Badge className="h-4 min-w-[16px] px-1 text-[10px]">{c.unread_count}</Badge>
            )}
          </div>
        </div>
      </div>
    </button>
  );
}

// ─── Bubble ────────────────────────────────────────────────────────────────
function Bubble({ m, showAvatar }: { m: WMessage; showAvatar: boolean }) {
  const mine = !m.is_from_contact;
  return (
    <div className={`flex gap-2 ${mine ? "justify-end" : "justify-start"} mb-1`}>
      <div
        className={`max-w-[70%] rounded-lg px-3 py-2 text-sm shadow-sm ${
          mine
            ? "bg-[hsl(142,71%,45%)] text-white"
            : "bg-card border"
        }`}
      >
        <div className="whitespace-pre-wrap break-words">{m.content}</div>
        <div
          className={`flex items-center justify-end gap-1 mt-0.5 text-[10px] ${
            mine ? "text-white/80" : "text-muted-foreground"
          }`}
        >
          <span>{fmtTime(m.created_at)}</span>
          {mine &&
            (m.read_at ? (
              <CheckCheck className="h-3 w-3" />
            ) : m.delivered_at ? (
              <CheckCheck className="h-3 w-3 opacity-70" />
            ) : (
              <Check className="h-3 w-3 opacity-70" />
            ))}
        </div>
      </div>
    </div>
  );
}

// ─── Lead Panel ────────────────────────────────────────────────────────────
function LeadPanel({ conv }: { conv: (WConversation & { sector?: string | null }) | null }) {
  const updateStatus = useUpdateLeadStatus();
  const { data: lead } = useQuery({
    queryKey: ["comercial-lead", conv?.contact_phone],
    enabled: !!conv?.contact_phone,
    queryFn: async () => {
      const { data } = await supabase
        .from("crm_leads")
        .select("*")
        .eq("telefone", conv!.contact_phone)
        .maybeSingle();
      return data;
    },
  });

  if (!conv) {
    return (
      <div className="h-full flex items-center justify-center text-center p-6 text-sm text-muted-foreground">
        Selecione uma conversa para ver os dados do lead.
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col overflow-y-auto">
      <div className="p-4 border-b flex flex-col items-center text-center">
        <Avatar className="h-20 w-20 mb-3">
          {conv.profile_picture_url && <AvatarImage src={conv.profile_picture_url} />}
          <AvatarFallback>{initials(conv.contact_name, conv.contact_phone)}</AvatarFallback>
        </Avatar>
        <div className="font-semibold">{conv.contact_name || "Sem nome"}</div>
        <div className="text-xs text-muted-foreground">{conv.contact_phone}</div>
        <Badge className={`mt-2 ${leadColor(conv.lead_status)} text-white`}>
          {leadLabel(conv.lead_status)}
        </Badge>
      </div>

      <div className="p-4 space-y-3 border-b">
        <div>
          <Label className="text-xs text-muted-foreground">Qualificar lead</Label>
          <Select
            value={conv.lead_status}
            onValueChange={(v) =>
              updateStatus.mutate({
                conversationId: conv.id,
                lead_status: v,
                contactName: conv.contact_name,
                contactPhone: conv.contact_phone,
              })
            }
          >
            <SelectTrigger className="mt-1 h-9">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {LEAD_STATUS_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <Button asChild variant="outline" className="w-full justify-start" size="sm">
          <Link to={`/comercial/agenda?lead=${encodeURIComponent(conv.contact_phone)}`}>
            <CalendarIcon className="h-4 w-4 mr-2" />
            Criar agendamento
          </Link>
        </Button>
        <Button asChild variant="outline" className="w-full justify-start" size="sm">
          <Link to={`/comercial/crm?phone=${encodeURIComponent(conv.contact_phone)}`}>
            <ExternalLink className="h-4 w-4 mr-2" />
            Abrir no CRM
          </Link>
        </Button>
      </div>

      {lead && (
        <div className="p-4 text-xs space-y-1.5">
          <div className="font-medium text-sm mb-2 flex items-center gap-1.5">
            <UserCheck className="h-4 w-4" /> Dados do CRM
          </div>
          {lead.email && (
            <div><span className="text-muted-foreground">Email: </span>{lead.email}</div>
          )}
          {lead.origem && (
            <div><span className="text-muted-foreground">Origem: </span>{lead.origem}</div>
          )}
          {lead.pontuacao != null && (
            <div><span className="text-muted-foreground">Score: </span>{lead.pontuacao}</div>
          )}
          {lead.observacoes && (
            <div className="pt-2 border-t mt-2">
              <div className="text-muted-foreground mb-1">Observações:</div>
              <div className="whitespace-pre-wrap">{lead.observacoes}</div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Main Page ─────────────────────────────────────────────────────────────
export default function ComercialWhatsApp() {
  const { data: allConvs = [] } = useConversations();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState("");
  const send = useSendMessage();
  const scrollRef = useRef<HTMLDivElement>(null);

  // filter to comercial sector (cast for sector field not yet typed)
  const convs = useMemo(() => {
    const list = (allConvs as Array<WConversation & { sector?: string | null }>).filter(
      (c) => (c.sector || "").toLowerCase() === "comercial",
    );
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (c) =>
        (c.contact_name || "").toLowerCase().includes(q) ||
        (c.contact_phone || "").toLowerCase().includes(q),
    );
  }, [allConvs, search]);

  const active = useMemo(
    () => convs.find((c) => c.id === activeId) || null,
    [convs, activeId],
  );

  const { data: messages = [] } = useMessages(activeId);

  // scroll to bottom on new messages / conv switch
  useEffect(() => {
    if (scrollRef.current)
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages.length, activeId]);

  const handleSend = () => {
    if (!active || !draft.trim() || send.isPending) return;
    send.mutate(
      {
        conversationId: active.id,
        phone: active.contact_phone,
        lid: active.contact_lid,
        content: draft.trim(),
        sector: "comercial",
      },
      {
        onSuccess: () => setDraft(""),
      },
    );
  };

  return (
    <div className="h-[calc(100vh-4rem)] flex flex-col bg-background">
      {/* Header */}
      <div className="flex items-center justify-between gap-4 px-4 py-3 border-b bg-card shrink-0">
        <div className="flex items-center gap-2">
          <MessageCircle className="h-5 w-5 text-primary" />
          <div>
            <h1 className="text-base font-bold leading-tight">WhatsApp Comercial</h1>
            <p className="text-[11px] text-muted-foreground leading-tight">
              Instância dedicada · qualificação automática de leads
            </p>
          </div>
        </div>
        <AutoQualifyToggle />
      </div>

      {/* 3-column grid — fixed widths, no reflow */}
      <div className="flex-1 min-h-0 grid grid-cols-[320px_1fr_320px]">
        {/* ── Left: conv list ── */}
        <div className="border-r flex flex-col min-h-0 bg-card">
          <div className="p-3 border-b shrink-0">
            <div className="relative">
              <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar contato..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8 h-9"
              />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto">
            {convs.length === 0 ? (
              <div className="p-6 text-center text-xs text-muted-foreground">
                Nenhuma conversa no setor Comercial ainda.
              </div>
            ) : (
              convs.map((c) => (
                <ConvRow
                  key={c.id}
                  c={c}
                  active={c.id === activeId}
                  onClick={() => setActiveId(c.id)}
                />
              ))
            )}
          </div>
        </div>

        {/* ── Center: chat ── */}
        <div className="flex flex-col min-h-0 bg-muted/20">
          {!active ? (
            <div className="flex-1 flex items-center justify-center text-sm text-muted-foreground">
              Selecione uma conversa para começar.
            </div>
          ) : (
            <>
              {/* Chat header */}
              <div className="px-4 py-3 border-b bg-card flex items-center gap-3 shrink-0">
                <Avatar className="h-10 w-10">
                  {active.profile_picture_url && (
                    <AvatarImage src={active.profile_picture_url} />
                  )}
                  <AvatarFallback>
                    {initials(active.contact_name, active.contact_phone)}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-sm truncate">
                    {active.contact_name || active.contact_phone}
                  </div>
                  <div className="text-xs text-muted-foreground truncate">
                    {active.contact_phone}
                  </div>
                </div>
                <Badge className={`${leadColor(active.lead_status)} text-white`}>
                  {leadLabel(active.lead_status)}
                </Badge>
              </div>

              {/* Messages scroll */}
              <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-3">
                {messages.length === 0 ? (
                  <div className="text-center text-xs text-muted-foreground py-8">
                    Sem mensagens.
                  </div>
                ) : (
                  messages.map((m, i) => (
                    <Bubble
                      key={m.id}
                      m={m}
                      showAvatar={
                        i === 0 || messages[i - 1].is_from_contact !== m.is_from_contact
                      }
                    />
                  ))
                )}
              </div>

              {/* Composer — fixed bottom */}
              <div className="border-t bg-card px-3 py-2 flex items-end gap-2 shrink-0">
                <textarea
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleSend();
                    }
                  }}
                  placeholder="Digite uma mensagem..."
                  rows={1}
                  className="flex-1 resize-none rounded-md border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-ring max-h-32"
                />
                <Button
                  onClick={handleSend}
                  disabled={!draft.trim() || send.isPending}
                  size="icon"
                  className="h-9 w-9 shrink-0"
                >
                  <Send className="h-4 w-4" />
                </Button>
              </div>
            </>
          )}
        </div>

        {/* ── Right: lead panel ── */}
        <div className="border-l bg-card min-h-0">
          <LeadPanel conv={active} />
        </div>
      </div>
    </div>
  );
}
