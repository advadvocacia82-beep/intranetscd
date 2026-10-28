import { Bell, Sun, Moon, MessageCircle, MessageSquare, X, Users, CheckCheck, Check } from "lucide-react";
import { Link } from "react-router-dom";
import { useTheme } from "@/hooks/useTheme";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useNavigate } from "react-router-dom";
import { useUnreadMessages } from "@/hooks/useUnreadMessages";
import NotificacoesSentencas, { useAvisosSentencas } from "@/components/sentencas/NotificacoesSentencas";


interface UnreadConv {
  id: string;
  contact_name: string | null;
  contact_phone: string;
  unread_count: number;
  last_message_at: string | null;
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

export default function TopBar() {
  const today = new Date().toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const { theme, toggleTheme } = useTheme();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [unreadConvs, setUnreadConvs] = useState<UnreadConv[]>([]);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const { total: unreadInternal, perConversation: internalConvs, markAsRead, markAllAsRead } = useUnreadMessages();
  const avisosSentencas = useAvisosSentencas();

  const initials = user?.user_metadata?.full_name
    ? user.user_metadata.full_name
        .split(" ")
        .map((n: string) => n[0])
        .slice(0, 2)
        .join("")
        .toUpperCase()
    : "U";

  const totalWhatsApp = unreadConvs.reduce((sum, c) => sum + c.unread_count, 0);
  const totalUnread = totalWhatsApp + unreadInternal + (avisosSentencas.data?.length || 0);

  const fetchUnread = async () => {
    if (!user) return;
    const { data } = await supabase
      .from("whatsapp_conversations")
      .select("id, contact_name, contact_phone, unread_count, last_message_at")
      .gt("unread_count", 0)
      .order("last_message_at", { ascending: false })
      .limit(10);
    setUnreadConvs((data || []) as UnreadConv[]);
  };

  // Buscar ao montar
  useEffect(() => {
    fetchUnread();
  }, [user]);

  // Realtime: escutar mudanças nas conversas WhatsApp
  useEffect(() => {
    if (!user) return;
    const ch = supabase
      .channel("topbar_conversations_realtime")
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "whatsapp_conversations",
      }, () => {
        fetchUnread();
      })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [user]);

  // Fechar dropdown ao clicar fora
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const handleGoToWhatsApp = () => {
    setOpen(false);
    navigate("/whatsapp/conversas");
  };

  const handleOpenInternalConv = (conversationId: string) => {
    setOpen(false);
    navigate("/comunicacao/mensagens", { state: { openConversation: conversationId } });
  };

  const handleGoToInternalAll = () => {
    setOpen(false);
    navigate("/comunicacao/mensagens");
  };

  return (
    <header className="h-14 border-b border-border bg-card/50 backdrop-blur-sm flex items-center justify-between px-6 shrink-0">
      <div className="flex items-center gap-2 text-sm text-muted-foreground capitalize">
        {today}
      </div>
      <div className="flex items-center gap-2">
        <Button
          variant="ghost"
          size="icon"
          onClick={toggleTheme}
          className="h-9 w-9 text-muted-foreground"
        >
          {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
        </Button>

        {/* Sino com notificações (Internas + WhatsApp) */}
        <div className="relative" ref={dropdownRef}>
          <Button
            variant="ghost"
            size="icon"
            className="relative h-9 w-9 text-muted-foreground"
            onClick={() => setOpen((v) => !v)}
          >
            <Bell size={18} />
            {totalUnread > 0 && (
              <span className="absolute top-1 right-1 min-w-[16px] h-4 rounded-full bg-green-500 text-white text-[9px] font-bold flex items-center justify-center px-1 leading-none">
                {totalUnread > 99 ? "99+" : totalUnread}
              </span>
            )}
          </Button>

          {/* Dropdown de notificações */}
          {open && (
            <div className="absolute right-0 top-11 w-96 bg-popover border border-border rounded-xl shadow-lg z-50 overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 border-b border-border">
                <span className="text-sm font-semibold">Notificações</span>
                <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => setOpen(false)}>
                  <X size={13} />
                </Button>
              </div>

              <Tabs defaultValue={unreadInternal > 0 ? "internas" : "whatsapp"} className="w-full">
                <TabsList className="grid w-full grid-cols-3 rounded-none border-b border-border bg-transparent h-10">
                  <TabsTrigger value="sentencas" className="rounded-none">Sentenças {avisosSentencas.data?.length ? `(${avisosSentencas.data.length})` : ''}</TabsTrigger>
                  <TabsTrigger value="internas" className="data-[state=active]:bg-accent/50 rounded-none">
                    <MessageSquare size={13} className="mr-1.5" />
                    Internas
                    {unreadInternal > 0 && (
                      <Badge className="ml-1.5 bg-blue-500 text-white text-[9px] h-4 px-1 py-0">
                        {unreadInternal > 99 ? "99+" : unreadInternal}
                      </Badge>
                    )}
                  </TabsTrigger>
                  <TabsTrigger value="whatsapp" className="data-[state=active]:bg-accent/50 rounded-none">
                    <MessageCircle size={13} className="mr-1.5" />
                    WhatsApp
                    {totalWhatsApp > 0 && (
                      <Badge className="ml-1.5 bg-green-500 text-white text-[9px] h-4 px-1 py-0">
                        {totalWhatsApp > 99 ? "99+" : totalWhatsApp}
                      </Badge>
                    )}
                  </TabsTrigger>
                </TabsList>
                <TabsContent value="sentencas" className="m-0"><NotificacoesSentencas onClose={() => setOpen(false)} /></TabsContent>

                {/* Aba Internas */}
                <TabsContent value="internas" className="m-0">
                  {internalConvs.length === 0 ? (
                    <div className="px-4 py-8 text-center">
                      <MessageSquare size={28} className="mx-auto text-muted-foreground/30 mb-2" />
                      <p className="text-sm text-muted-foreground">Nenhuma mensagem interna não lida</p>
                    </div>
                  ) : (
                    <>
                      {/* Marcar todas como lidas */}
                      <div className="flex items-center justify-between px-3 py-2 bg-muted/40 border-b border-border">
                        <span className="text-[11px] text-muted-foreground">
                          {internalConvs.length} conversa{internalConvs.length > 1 ? "s" : ""} com não lidas
                        </span>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-6 px-2 text-[11px] text-blue-500 hover:text-blue-600 hover:bg-blue-500/10"
                          onClick={(e) => {
                            e.stopPropagation();
                            markAllAsRead();
                          }}
                        >
                          <CheckCheck size={12} className="mr-1" />
                          Marcar todas
                        </Button>
                      </div>
                      <div className="max-h-72 overflow-y-auto divide-y divide-border">
                        {internalConvs.map((c) => (
                          <div
                            key={c.conversation_id}
                            className="group w-full flex items-center gap-3 px-4 py-3 hover:bg-accent/50 transition-colors"
                          >
                            <button
                              className="flex items-center gap-3 flex-1 min-w-0 text-left"
                              onClick={() => handleOpenInternalConv(c.conversation_id)}
                            >
                              <div className="w-8 h-8 rounded-full bg-blue-500/15 flex items-center justify-center shrink-0">
                                {c.is_group ? (
                                  <Users size={14} className="text-blue-500" />
                                ) : (
                                  <MessageSquare size={14} className="text-blue-500" />
                                )}
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium truncate">
                                  {c.name || (c.is_group ? "Grupo" : "Conversa")}
                                </p>
                                <p className="text-xs text-muted-foreground truncate">
                                  {c.last_message_at &&
                                    formatDistanceToNow(new Date(c.last_message_at), {
                                      locale: ptBR,
                                      addSuffix: true,
                                    })}
                                </p>
                              </div>
                              <span className="min-w-[20px] h-5 rounded-full bg-blue-500 text-white text-[10px] font-bold flex items-center justify-center px-1.5 shrink-0">
                                {c.count}
                              </span>
                            </button>
                            <button
                              className="opacity-0 group-hover:opacity-100 transition-opacity p-1.5 rounded-md hover:bg-blue-500/15 text-muted-foreground hover:text-blue-500 shrink-0"
                              title="Marcar como lida"
                              onClick={(e) => {
                                e.stopPropagation();
                                markAsRead(c.conversation_id);
                              }}
                            >
                              <Check size={14} />
                            </button>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                  <div className="border-t border-border p-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="w-full text-xs text-muted-foreground"
                      onClick={handleGoToInternalAll}
                    >
                      Ver todas as mensagens internas →
                    </Button>
                  </div>
                </TabsContent>

                {/* Aba WhatsApp */}
                <TabsContent value="whatsapp" className="m-0">
                  {unreadConvs.length === 0 ? (
                    <div className="px-4 py-8 text-center">
                      <Bell size={28} className="mx-auto text-muted-foreground/30 mb-2" />
                      <p className="text-sm text-muted-foreground">Nenhuma mensagem não lida</p>
                    </div>
                  ) : (
                    <div className="max-h-72 overflow-y-auto divide-y divide-border">
                      {unreadConvs.map((conv) => (
                        <button
                          key={conv.id}
                          className="w-full flex items-center gap-3 px-4 py-3 hover:bg-accent/50 transition-colors text-left"
                          onClick={handleGoToWhatsApp}
                        >
                          <div className="w-8 h-8 rounded-full bg-green-500/15 flex items-center justify-center shrink-0">
                            <MessageCircle size={14} className="text-green-500" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium truncate">
                              {conv.contact_name || formatPhone(conv.contact_phone)}
                            </p>
                            <p className="text-xs text-muted-foreground truncate">
                              {formatPhone(conv.contact_phone)}
                              {conv.last_message_at && (
                                <> · {formatDistanceToNow(new Date(conv.last_message_at), { locale: ptBR, addSuffix: true })}</>
                              )}
                            </p>
                          </div>
                          <span className="min-w-[20px] h-5 rounded-full bg-green-500 text-white text-[10px] font-bold flex items-center justify-center px-1.5 shrink-0">
                            {conv.unread_count}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="border-t border-border p-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="w-full text-xs text-muted-foreground"
                      onClick={handleGoToWhatsApp}
                    >
                      Ver todas as conversas →
                    </Button>
                  </div>
                </TabsContent>
              </Tabs>
            </div>
          )}
        </div>

        <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-primary-foreground text-xs font-bold ml-1">
          {initials}
        </div>
      </div>
    </header>
  );
}
