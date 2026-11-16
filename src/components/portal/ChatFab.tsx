import { OuvirRespostaButton } from "@/components/voz/OuvirRespostaButton";
import { useEffect, useRef, useState, useCallback } from "react";
import { useLocation } from "react-router-dom";
import { MessageCircle, X, Send, Sparkles, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";

type ClientMessage = {
  id: string;
  processo_id: string | null;
  sender_id: string;
  sender_type: string;
  content: string;
  created_at: string;
};

const POS_KEY = "portal_chatfab_pos_v1";
const TIP_KEY = "portal_chatfab_tip_dismissed_v1";
const FAB_SIZE = 60;

const QUICK_SUGGESTIONS = [
  "Explique a última movimentação do meu processo",
  "Qual é o andamento do meu processo?",
  "Preciso enviar algum documento?",
  "Existe audiência marcada?",
  "Qual é o próximo passo?",
];


function clampPos(x: number, y: number) {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const pad = 8;
  return {
    x: Math.min(Math.max(pad, x), w - FAB_SIZE - pad),
    y: Math.min(Math.max(pad, y), h - FAB_SIZE - pad),
  };
}

function loadPos() {
  try {
    const raw = localStorage.getItem(POS_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      return clampPos(p.x, p.y);
    }
  } catch {}
  return clampPos(window.innerWidth - FAB_SIZE - 20, window.innerHeight - FAB_SIZE - 90);
}

export default function ChatFab() {
  const location = useLocation();
  const { user } = useAuth();

  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [ready, setReady] = useState(false);
  const [showTip, setShowTip] = useState(false);
  const dragRef = useRef<{ dragging: boolean; moved: boolean; offX: number; offY: number }>({
    dragging: false,
    moved: false,
    offX: 0,
    offY: 0,
  });

  const [messages, setMessages] = useState<ClientMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Init position + tip
  useEffect(() => {
    setPos(loadPos());
    setReady(true);
    if (!localStorage.getItem(TIP_KEY)) {
      setShowTip(true);
      const t = setTimeout(() => setShowTip(false), 6000);
      return () => clearTimeout(t);
    }
  }, []);

  // Reclamp on resize
  useEffect(() => {
    const onResize = () => setPos((p) => clampPos(p.x, p.y));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Limpa contexto ao trocar de usuário / logout
  useEffect(() => {
    setMessages([]);
    setInput("");
  }, [user?.id]);

  // Load messages — SEMPRE filtrado pelo usuário autenticado
  const loadMessages = useCallback(async () => {
    if (!user) {
      setMessages([]);
      return;
    }
    const { data, error } = await supabase
      .from("client_messages" as any)
      .select("*")
      .is("processo_id", null)
      .or(`sender_id.eq.${user.id},recipient_id.eq.${user.id}`)
      .order("created_at", { ascending: true })
      .limit(50);
    if (!error && data) setMessages(data as unknown as ClientMessage[]);
  }, [user]);

  useEffect(() => {
    if (open) loadMessages();
  }, [open, loadMessages]);

  // Realtime
  useEffect(() => {
    if (!user) return;
    const channel = supabase
      .channel("chatfab-messages")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "client_messages" },
        () => loadMessages(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, loadMessages]);

  // Autoscroll
  useEffect(() => {
    if (open && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, open, sending]);

  // Focus on open
  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 100);
  }, [open]);

  // Lock body scroll on mobile when open
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    if (window.innerWidth < 640) document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  const send = async (text: string) => {
    const content = text.trim();
    if (!content || !user || sending) return;
    setSending(true);
    setInput("");
    try {
      const { data, error } = await supabase
        .from("client_messages" as any)
        .insert({ content, sender_id: user.id, sender_type: "cliente" } as any)
        .select("id")
        .single();
      if (error) throw error;
      supabase.functions
        .invoke("portal-client-ai-reply", { body: { message_id: (data as any).id } })
        .catch(() => {});
    } catch (e: any) {
      toast.error(e?.message || "Erro ao enviar");
    } finally {
      setSending(false);
    }
  };

  // Pointer drag handlers
  const onPointerDown = (e: React.PointerEvent) => {
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      dragging: true,
      moved: false,
      offX: e.clientX - pos.x,
      offY: e.clientY - pos.y,
    };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragRef.current.dragging) return;
    const nx = e.clientX - dragRef.current.offX;
    const ny = e.clientY - dragRef.current.offY;
    if (Math.abs(nx - pos.x) > 4 || Math.abs(ny - pos.y) > 4) dragRef.current.moved = true;
    setPos(clampPos(nx, ny));
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const { moved } = dragRef.current;
    dragRef.current.dragging = false;
    try {
      (e.target as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {}
    if (moved) {
      const snapped = clampPos(pos.x, pos.y);
      localStorage.setItem(POS_KEY, JSON.stringify(snapped));
      setPos(snapped);
    } else {
      setOpen((v) => !v);
      if (showTip) {
        setShowTip(false);
        localStorage.setItem(TIP_KEY, "1");
      }
    }
  };

  const dismissTip = () => {
    setShowTip(false);
    localStorage.setItem(TIP_KEY, "1");
  };

  // Hide on own messages page
  if (location.pathname.startsWith("/portal-cliente/mensagens")) return null;
  if (!user || !ready) return null;

  const hasUserMessage = messages.some((m) => m.sender_type === "cliente");
  const isTipVisibleRight = pos.x + FAB_SIZE / 2 > window.innerWidth / 2;

  return (
    <>
      {/* Floating tooltip */}
      {showTip && !open && (
        <div
          className="fixed z-[60] max-w-[240px] rounded-2xl bg-card border border-border shadow-xl p-3 pr-8 text-xs text-foreground animate-in fade-in slide-in-from-bottom-2"
          style={{
            left: isTipVisibleRight ? undefined : pos.x + FAB_SIZE + 10,
            right: isTipVisibleRight ? window.innerWidth - pos.x + 10 : undefined,
            top: pos.y + 4,
          }}
        >
          <button
            onClick={dismissTip}
            aria-label="Fechar dica"
            className="absolute top-1 right-1 w-6 h-6 flex items-center justify-center rounded-full hover:bg-muted"
          >
            <X className="w-3.5 h-3.5" />
          </button>
          <p className="font-medium mb-0.5 flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5 text-primary" /> Assistente Virtual
          </p>
          <p className="text-muted-foreground leading-snug">
            Olá! Posso explicar seu processo ou responder uma dúvida.
          </p>
        </div>
      )}

      {/* FAB */}
      {!open && (
        <button
          aria-label="Abrir Assistente Virtual"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          className="fixed z-[55] rounded-full bg-primary text-primary-foreground shadow-xl active:scale-95 transition-transform flex items-center justify-center touch-none select-none"
          style={{
            left: pos.x,
            top: pos.y,
            width: FAB_SIZE,
            height: FAB_SIZE,
            boxShadow: "0 10px 30px rgba(0,0,0,0.25)",
          }}
        >
          <MessageCircle className="w-6 h-6" />
          <span className="absolute -top-1 -right-1 bg-background border border-primary rounded-full w-5 h-5 flex items-center justify-center">
            <Sparkles className="w-3 h-3 text-primary" />
          </span>
        </button>
      )}

      {/* Chat panel */}
      {open && (
        <>
          {/* Mobile backdrop */}
          <div
            className="sm:hidden fixed inset-0 z-[60] bg-black/30"
            onClick={() => setOpen(false)}
          />
          <div
            className="fixed z-[61] bg-card border border-border shadow-2xl flex flex-col overflow-hidden
                       inset-x-0 bottom-0 h-[85dvh] max-h-[85dvh] rounded-t-2xl
                       sm:inset-auto sm:bottom-6 sm:right-6 sm:w-[400px] sm:h-[600px] sm:max-h-[75vh] sm:rounded-2xl"
            style={{
              paddingBottom: "env(safe-area-inset-bottom)",
            }}
          >
            {/* Header */}
            <div className="sticky top-0 z-10 flex items-center justify-between px-4 py-3 bg-primary text-primary-foreground shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-9 h-9 rounded-full bg-primary-foreground/15 flex items-center justify-center shrink-0">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="font-semibold text-sm leading-tight truncate">Assistente Virtual</p>
                  <p className="text-[11px] opacity-80 leading-tight truncate">
                    Processos do cliente
                  </p>
                </div>
              </div>
              <button
                onClick={() => setOpen(false)}
                aria-label="Fechar assistente"
                className="w-9 h-9 rounded-full hover:bg-primary-foreground/20 flex items-center justify-center shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Messages */}
            <div
              ref={scrollRef}
              className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-3 py-3 space-y-2 bg-background"
            >
              {messages.length === 0 && (
                <div className="rounded-xl bg-violet-500/10 border border-violet-500/30 text-foreground px-3 py-2.5">
                  <p className="text-[10px] font-semibold text-violet-600 mb-1">
                    🤖 Assistente Virtual
                  </p>
                  <p className="text-sm">
                    Olá! Sou seu assistente virtual. Posso responder dúvidas sobre seu processo,
                    andamento, prazos, audiências e documentos. Como posso ajudar?
                  </p>
                </div>
              )}

              {messages.map((msg) => {
                const isMe = msg.sender_type === "cliente" && msg.sender_id === user.id;
                const isIA = msg.sender_type === "ia";
                return (
                  <div
                    key={msg.id}
                    className={`flex ${isMe ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-3 py-2 ${
                        isMe
                          ? "bg-primary text-primary-foreground rounded-br-sm"
                          : isIA
                          ? "bg-violet-500/10 border border-violet-500/30 text-foreground rounded-bl-sm"
                          : "bg-muted text-foreground rounded-bl-sm"
                      }`}
                    >
                      {isIA && (
                        <p className="text-[10px] font-semibold text-violet-600 mb-1">
                          🤖 Assistente Virtual
                        </p>
                      )}
                      <p className="text-sm whitespace-pre-wrap break-words">{msg.content}</p>
{isIA && <OuvirRespostaButton messageId={msg.id} />}
                    </div>
                  </div>
                );
              })}

              {sending && (
                <div className="flex justify-start">
                  <div className="bg-muted rounded-2xl px-3 py-2 flex items-center gap-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-muted-foreground" />
                    <span className="text-xs text-muted-foreground">Enviando...</span>
                  </div>
                </div>
              )}

              {/* Quick suggestions */}
              {!hasUserMessage && !sending && (
                <div className="pt-2 flex flex-wrap gap-2">
                  {QUICK_SUGGESTIONS.map((s) => (
                    <button
                      key={s}
                      onClick={() => send(s)}
                      className="text-xs px-3 py-1.5 rounded-full bg-muted hover:bg-muted/70 text-foreground border border-border"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Input */}
            <div className="sticky bottom-0 z-10 shrink-0 border-t border-border bg-card px-3 py-2.5">
              <div className="flex items-end gap-2">
                <textarea
                  ref={inputRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      send(input);
                    }
                  }}
                  rows={1}
                  placeholder="Digite sua mensagem..."
                  disabled={sending}
                  className="flex-1 resize-none rounded-2xl border border-border bg-background px-3 py-2 outline-none focus:ring-2 focus:ring-primary/40 disabled:opacity-50 max-h-24"
                  style={{ fontSize: "16px", lineHeight: "1.4" }}
                />
                <button
                  onClick={() => send(input)}
                  disabled={sending || !input.trim()}
                  aria-label="Enviar"
                  className="shrink-0 w-10 h-10 rounded-full bg-primary text-primary-foreground disabled:opacity-40 flex items-center justify-center active:scale-95 transition-transform"
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </>
  );
}
