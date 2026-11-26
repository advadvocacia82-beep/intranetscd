import React, { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RefreshCw, Search, Trash2, CheckCircle2, XCircle, Clock, AlertTriangle, Info } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";

interface AgentLog {
  id: string;
  user_id: string;
  conversation_id: string | null;
  agent_id: string | null;
  action: string;
  status: string;
  details: string | null;
  api_name: string | null;
  api_status_code: number | null;
  api_response: string | null;
  created_at: string;
}

const STATUS_CONFIG: Record<string, { icon: React.ReactNode; color: string; label: string }> = {
  success: { icon: <CheckCircle2 size={14} />, color: "text-green-500 bg-green-500/10 border-green-500/30", label: "Sucesso" },
  error: { icon: <XCircle size={14} />, color: "text-red-500 bg-red-500/10 border-red-500/30", label: "Erro" },
  pending: { icon: <Clock size={14} />, color: "text-yellow-500 bg-yellow-500/10 border-yellow-500/30", label: "Aguardando" },
  warning: { icon: <AlertTriangle size={14} />, color: "text-orange-500 bg-orange-500/10 border-orange-500/30", label: "Aviso" },
  info: { icon: <Info size={14} />, color: "text-blue-500 bg-blue-500/10 border-blue-500/30", label: "Info" },
};

export default function LogsTab() {
  const { user } = useAuth();
  const [logs, setLogs] = useState<AgentLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const fetchLogs = async () => {
    if (!user?.id) return;
    setLoading(true);
    let query = supabase
      .from("agent_logs")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(200);

    if (filter !== "all") query = query.eq("status", filter);
    const { data } = await query;
    setLogs((data as AgentLog[]) || []);
    setLoading(false);
  };

  useEffect(() => { fetchLogs(); }, [user?.id, filter]);

  // Realtime subscription
  useEffect(() => {
    if (!user?.id) return;
    const channel = supabase
      .channel("agent-logs-realtime")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "agent_logs" }, (payload) => {
        const newLog = payload.new as AgentLog;
        if (newLog.user_id === user.id) {
          setLogs((prev) => [newLog, ...prev].slice(0, 200));
        }
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user?.id]);

  const clearLogs = async () => {
    if (!user?.id) return;
    const { error } = await supabase.from("agent_logs").delete().eq("user_id", user.id);
    // Sem permissão de exclusão o banco recusa sem exceção: não esvaziar a tela fingindo que apagou.
    if (error) { toast.error(`Não foi possível limpar os logs: ${error.message}`); return; }
    setLogs([]);
  };

  const filtered = search
    ? logs.filter((l) =>
        l.action.toLowerCase().includes(search.toLowerCase()) ||
        l.details?.toLowerCase().includes(search.toLowerCase()) ||
        l.api_name?.toLowerCase().includes(search.toLowerCase())
      )
    : logs;

  const stats = {
    total: logs.length,
    success: logs.filter((l) => l.status === "success").length,
    error: logs.filter((l) => l.status === "error").length,
    pending: logs.filter((l) => l.status === "pending").length,
  };

  return (
    <div className="flex flex-col h-full p-4 gap-4 text-[hsl(var(--wa-text-primary))]">
      {/* Stats */}
      <div className="grid grid-cols-4 gap-2">
        {[
          { label: "Total", value: stats.total, color: "text-foreground" },
          { label: "Sucesso", value: stats.success, color: "text-green-500" },
          { label: "Erros", value: stats.error, color: "text-red-500" },
          { label: "Pendente", value: stats.pending, color: "text-yellow-500" },
        ].map((s) => (
          <div key={s.label} className="rounded-lg border border-border bg-card p-3 text-center">
            <div className={`text-xl font-bold ${s.color}`}>{s.value}</div>
            <div className="text-[10px] text-muted-foreground">{s.label}</div>
          </div>
        ))}
      </div>

      {/* Controls */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search size={14} className="absolute left-2.5 top-2.5 text-muted-foreground" />
          <Input
            placeholder="Buscar nos logs..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-8 h-9 text-sm"
          />
        </div>
        <Select value={filter} onValueChange={setFilter}>
          <SelectTrigger className="w-32 h-9 text-sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos</SelectItem>
            <SelectItem value="success">Sucesso</SelectItem>
            <SelectItem value="error">Erros</SelectItem>
            <SelectItem value="pending">Pendente</SelectItem>
            <SelectItem value="info">Info</SelectItem>
          </SelectContent>
        </Select>
        <Button size="sm" variant="outline" onClick={fetchLogs} className="h-9">
          <RefreshCw size={14} />
        </Button>
        <Button size="sm" variant="outline" onClick={clearLogs} className="h-9 text-destructive hover:text-destructive">
          <Trash2 size={14} />
        </Button>
      </div>

      {/* Log entries */}
      <ScrollArea className="flex-1">
        {loading ? (
          <div className="flex items-center justify-center py-12 text-muted-foreground text-sm">Carregando logs...</div>
        ) : filtered.length === 0 ? (
          <div className="flex items-center justify-center py-12 text-muted-foreground text-sm">
            Nenhum log encontrado
          </div>
        ) : (
          <div className="space-y-1">
            {filtered.map((log) => {
              const cfg = STATUS_CONFIG[log.status] || STATUS_CONFIG.info;
              const isExpanded = expandedId === log.id;
              return (
                <div
                  key={log.id}
                  className="rounded-lg border border-border bg-card hover:bg-accent/30 cursor-pointer transition-colors"
                  onClick={() => setExpandedId(isExpanded ? null : log.id)}
                >
                  <div className="flex items-center gap-2 px-3 py-2">
                    <Badge variant="outline" className={`px-1.5 py-0.5 text-[10px] gap-1 shrink-0 ${cfg.color}`}>
                      {cfg.icon}
                      {cfg.label}
                    </Badge>
                    <span className="text-xs font-medium truncate flex-1">{log.action}</span>
                    {log.api_name && (
                      <Badge variant="secondary" className="text-[10px] py-0 h-4 shrink-0">
                        {log.api_name}
                      </Badge>
                    )}
                    {log.api_status_code && (
                      <span className={`text-[10px] font-mono ${log.api_status_code < 400 ? "text-green-500" : "text-red-500"}`}>
                        {log.api_status_code}
                      </span>
                    )}
                    <span className="text-[10px] text-muted-foreground shrink-0 whitespace-nowrap">
                      {formatDistanceToNow(new Date(log.created_at), { locale: ptBR, addSuffix: true })}
                    </span>
                  </div>
                  {isExpanded && (
                    <div className="px-3 pb-2 space-y-1 border-t border-border/50 pt-2">
                      {log.details && (
                        <div className="text-xs text-muted-foreground">
                          <span className="font-semibold">Detalhes:</span> {log.details}
                        </div>
                      )}
                      {log.api_response && (
                        <pre className="text-[10px] bg-muted rounded p-2 overflow-x-auto max-h-40 whitespace-pre-wrap break-all font-mono">
                          {log.api_response}
                        </pre>
                      )}
                      <div className="text-[10px] text-muted-foreground">
                        {new Date(log.created_at).toLocaleString("pt-BR")}
                        {log.conversation_id && ` • Conversa: ${log.conversation_id.substring(0, 8)}...`}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </ScrollArea>
    </div>
  );
}
