import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { toast } from "sonner";
import { MessageSquare, Send, RefreshCw, Search } from "lucide-react";
import { formatDistanceToNow, format } from "date-fns";
import { ptBR } from "date-fns/locale";

type Msg = {
  id: string;
  processo_id: string | null;
  sender_id: string | null;
  sender_type: string | null;
  content: string;
  read_at: string | null;
  created_at: string;
};

type Thread = {
  processo_id: string | null;
  numero_processo: string | null;
  cliente_nome: string | null;
  cliente_user_id: string | null;
  last: Msg;
  unread: number;
  total: number;
};

export default function MensagensClientes() {
  const [loading, setLoading] = useState(true);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [processos, setProcessos] = useState<Record<string, { numero: string | null; cliente_user_id: string | null }>>({});
  const [clientes, setClientes] = useState<Record<string, string>>({});
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const { data: msgs, error } = await supabase
        .from("client_messages")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(2000);
      if (error) throw error;
      const list = (msgs || []) as Msg[];
      setMessages(list);

      const procIds = Array.from(new Set(list.map((m) => m.processo_id).filter(Boolean))) as string[];
      if (procIds.length) {
        const { data: procs } = await supabase
          .from("processos")
          .select("id, numero_processo, cliente_user_id")
          .in("id", procIds);
        const pmap: Record<string, any> = {};
        const userIds: string[] = [];
        (procs || []).forEach((p: any) => {
          pmap[p.id] = { numero: p.numero_processo, cliente_user_id: p.cliente_user_id };
          if (p.cliente_user_id) userIds.push(p.cliente_user_id);
        });
        setProcessos(pmap);

        const senderIds = list.map((m) => m.sender_id).filter(Boolean) as string[];
        const allUserIds = Array.from(new Set([...userIds, ...senderIds]));
        if (allUserIds.length) {
          const cmap: Record<string, string> = {};
          const { data: portais } = await supabase
            .from("portal_clientes")
            .select("user_id, nome")
            .in("user_id", allUserIds);
          (portais || []).forEach((p: any) => {
            if (p.user_id && p.nome) cmap[p.user_id] = p.nome;
          });
          const { data: profs } = await supabase
            .from("profiles")
            .select("user_id, full_name")
            .in("user_id", allUserIds);
          (profs || []).forEach((p: any) => {
            if (!cmap[p.user_id] && p.full_name) cmap[p.user_id] = p.full_name;
          });
          setClientes(cmap);
        }
      } else {
        const senderIds = Array.from(new Set(list.map((m) => m.sender_id).filter(Boolean))) as string[];
        if (senderIds.length) {
          const cmap: Record<string, string> = {};
          const { data: portais } = await supabase
            .from("portal_clientes")
            .select("user_id, nome")
            .in("user_id", senderIds);
          (portais || []).forEach((p: any) => {
            if (p.user_id && p.nome) cmap[p.user_id] = p.nome;
          });
          const { data: profs } = await supabase
            .from("profiles")
            .select("user_id, full_name")
            .in("user_id", senderIds);
          (profs || []).forEach((p: any) => {
            if (!cmap[p.user_id] && p.full_name) cmap[p.user_id] = p.full_name;
          });
          setClientes(cmap);
        }
      }
    } catch (e: any) {
      toast.error("Erro ao carregar mensagens: " + e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    const ch = supabase
      .channel("admin-client-messages")
      .on("postgres_changes", { event: "*", schema: "public", table: "client_messages" }, () => load())
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, []);

  const threads: Thread[] = useMemo(() => {
    const map = new Map<string, Thread>();
    for (const m of messages) {
      const key = m.processo_id || `direct:${m.sender_id}`;
      const proc = m.processo_id ? processos[m.processo_id] : null;
      const cliUid = proc?.cliente_user_id || m.sender_id || null;
      const cliNome = cliUid ? clientes[cliUid] : null;
      const existing = map.get(key);
      if (!existing) {
        map.set(key, {
          processo_id: m.processo_id,
          numero_processo: proc?.numero || null,
          cliente_nome: cliNome || "Cliente",
          cliente_user_id: cliUid,
          last: m,
          unread: m.sender_type === "cliente" && !m.read_at ? 1 : 0,
          total: 1,
        });
      } else {
        existing.total += 1;
        if (m.sender_type === "cliente" && !m.read_at) existing.unread += 1;
        if (new Date(m.created_at) > new Date(existing.last.created_at)) existing.last = m;
      }
    }
    const arr = Array.from(map.values());
    arr.sort((a, b) => new Date(b.last.created_at).getTime() - new Date(a.last.created_at).getTime());
    return arr;
  }, [messages, processos, clientes]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter(
      (t) =>
        (t.cliente_nome || "").toLowerCase().includes(q) ||
        (t.numero_processo || "").toLowerCase().includes(q) ||
        t.last.content.toLowerCase().includes(q),
    );
  }, [threads, search]);

  const currentThread = filtered.find((t) => (t.processo_id || `direct:${t.cliente_user_id}`) === selected);
  const currentMessages = useMemo(() => {
    if (!currentThread) return [];
    return messages
      .filter((m) =>
        currentThread.processo_id
          ? m.processo_id === currentThread.processo_id
          : m.sender_id === currentThread.cliente_user_id && !m.processo_id,
      )
      .slice()
      .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
  }, [currentThread, messages]);

  useEffect(() => {
    // marca como lidas ao abrir
    if (!currentThread) return;
    const unreadIds = currentMessages.filter((m) => m.sender_type === "cliente" && !m.read_at).map((m) => m.id);
    if (unreadIds.length) {
      supabase
        .from("client_messages")
        .update({ read_at: new Date().toISOString() })
        .in("id", unreadIds)
        .then(() => {});
    }
  }, [selected]);

  const sendReply = async () => {
    if (!reply.trim() || !currentThread) return;
    setSending(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      const { error } = await supabase.from("client_messages").insert({
        processo_id: currentThread.processo_id,
        sender_id: userData.user?.id,
        sender_type: "advogado",
        recipient_id: currentThread.cliente_user_id,
        content: reply.trim(),
      } as any);
      if (error) throw error;
      setReply("");
      toast.success("Resposta enviada");
      load();
    } catch (e: any) {
      toast.error("Erro ao enviar: " + e.message);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="grid gap-4 md:grid-cols-[360px,1fr] mt-4">
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base flex items-center gap-2">
              <MessageSquare className="w-4 h-4" /> Conversas
            </CardTitle>
            <Button size="icon" variant="ghost" onClick={load} disabled={loading}>
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </Button>
          </div>
          <div className="relative">
            <Search className="w-4 h-4 absolute left-2 top-2.5 text-muted-foreground" />
            <Input
              placeholder="Buscar cliente, processo ou texto…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8 h-9"
            />
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <ScrollArea className="h-[560px]">
            {loading && <p className="text-sm text-muted-foreground p-4">Carregando…</p>}
            {!loading && filtered.length === 0 && (
              <p className="text-sm text-muted-foreground p-4">Nenhuma mensagem encontrada.</p>
            )}
            {filtered.map((t) => {
              const key = t.processo_id || `direct:${t.cliente_user_id}`;
              const active = selected === key;
              return (
                <button
                  key={key}
                  onClick={() => setSelected(key)}
                  className={`w-full text-left px-4 py-3 border-b hover:bg-muted/50 transition-colors ${
                    active ? "bg-muted" : ""
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-medium text-sm truncate">{t.cliente_nome}</p>
                    {t.unread > 0 && <Badge className="bg-primary">{t.unread}</Badge>}
                  </div>
                  <p className="text-xs text-muted-foreground truncate">
                    {t.numero_processo || "Sem processo vinculado"}
                  </p>
                  <p className="text-xs text-muted-foreground truncate mt-1">
                    <span className="font-medium">
                      {t.last.sender_type === "cliente" ? "Cliente: " : t.last.sender_type === "ia" ? "Assistente IA: " : "Você: "}
                    </span>
                    {t.last.content}
                  </p>
                  <p className="text-[10px] text-muted-foreground mt-1">
                    {formatDistanceToNow(new Date(t.last.created_at), { addSuffix: true, locale: ptBR })}
                  </p>
                </button>
              );
            })}
          </ScrollArea>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3 border-b">
          <CardTitle className="text-base">
            {currentThread ? (
              <>
                {currentThread.cliente_nome}
                {currentThread.numero_processo && (
                  <span className="text-xs text-muted-foreground ml-2 font-normal">
                    · {currentThread.numero_processo}
                  </span>
                )}
              </>
            ) : (
              "Selecione uma conversa"
            )}
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0 flex flex-col h-[560px]">
          <ScrollArea className="flex-1 p-4">
            {!currentThread && (
              <p className="text-sm text-muted-foreground text-center mt-20">
                Escolha uma conversa à esquerda para visualizar e responder.
              </p>
            )}
            <div className="space-y-3">
              {currentMessages.map((m) => {
                const mine = m.sender_type !== "cliente";
                const isIA = m.sender_type === "ia";
                return (
                  <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                    <div
                      className={`max-w-[75%] rounded-lg px-3 py-2 text-sm ${
                        isIA ? "bg-violet-500/15 border border-violet-500/30 text-foreground"
                             : mine ? "bg-primary text-primary-foreground" : "bg-muted"
                      }`}
                    >
                      {isIA && <p className="text-[10px] font-semibold text-violet-500 mb-1">🤖 Assistente IA</p>}
                      <p className="whitespace-pre-wrap">{m.content}</p>
                      <p className={`text-[10px] mt-1 ${mine && !isIA ? "text-primary-foreground/70" : "text-muted-foreground"}`}>
                        {format(new Date(m.created_at), "dd/MM HH:mm", { locale: ptBR })}
                        {mine && m.read_at ? " · lida" : ""}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </ScrollArea>
          {currentThread && (
            <div className="border-t p-3 flex gap-2">
              <Input
                placeholder="Escreva sua resposta…"
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    sendReply();
                  }
                }}
                disabled={sending}
              />
              <Button onClick={sendReply} disabled={sending || !reply.trim()}>
                <Send className="w-4 h-4 mr-1" /> Enviar
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
