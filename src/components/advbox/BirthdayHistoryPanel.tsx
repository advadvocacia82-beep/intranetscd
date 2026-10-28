import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Search, CheckCircle2, XCircle, Clock, Bot, UserRound, PhoneOff, RefreshCw, Send, Loader2 } from "lucide-react";
import { format, parseISO, subDays } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";
import { BIRTHDAY_SECTOR } from "../../../supabase/functions/_shared/birthday-routing";

const STATUS_CONFIG: Record<string, { label: string; icon: React.ElementType; className: string }> = {
  sent: { label: "Enviado", icon: CheckCircle2, className: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400" },
  failed: { label: "Falhou", icon: XCircle, className: "bg-destructive/10 text-destructive" },
  no_phone: { label: "Sem telefone", icon: PhoneOff, className: "bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400" },
  skipped: { label: "Ignorado", icon: Clock, className: "bg-muted text-muted-foreground" },
};

const TYPE_CONFIG: Record<string, { label: string; icon: React.ElementType }> = {
  manual: { label: "Reenvio manual", icon: UserRound },
  automatic: { label: "Automático", icon: Bot },
};

function parseErrorMessage(raw: string | null): string {
  if (!raw) return "—";
  try {
    const parsed = JSON.parse(raw);
    return parsed.error || parsed.message || raw;
  } catch {
    return raw;
  }
}

function getDeliveryStatus(responseOk: boolean, result: any) {
  return responseOk && !result?.error && Boolean(result?.messageId || result?.id || result?.zaapId)
    ? "sent"
    : "failed";
}

function getTypeLabel(log: any) {
  if (log.sent_type === "manual") {
    return log.status === "sent" ? "Reenvio concluído" : "Reenvio falhou";
  }
  if (log.sent_type === "automatic") {
    return log.status === "failed" ? "Falha automática" : "Automático";
  }
  return TYPE_CONFIG[log.sent_type]?.label || "Manual";
}

export default function BirthdayHistoryPanel() {
  const [busca, setBusca] = useState("");
  const [statusFilter, setStatusFilter] = useState("todos");
  const [tipoFilter, setTipoFilter] = useState("todos");
  const [periodoFilter, setPeriodoFilter] = useState("todos");
  const [resendingId, setResendingId] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const { data: logs = [], isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ["birthday-history"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("birthday_greetings_log")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(500);
      if (error) throw error;
      return data || [];
    },
  });

  const filtered = useMemo(() => {
    const now = new Date();
    return logs.filter((l: any) => {
      if (statusFilter !== "todos" && l.status !== statusFilter) return false;
      if (tipoFilter !== "todos" && l.sent_type !== tipoFilter) return false;
      if (busca && !l.client_name?.toLowerCase().includes(busca.toLowerCase())) return false;
      if (periodoFilter !== "todos" && l.sent_date) {
        const logDate = new Date(l.sent_date);
        if (periodoFilter === "hoje") {
          const today = now.toISOString().split("T")[0];
          if (l.sent_date !== today) return false;
        } else if (periodoFilter === "7dias") {
          if (logDate < subDays(now, 7)) return false;
        } else if (periodoFilter === "30dias") {
          if (logDate < subDays(now, 30)) return false;
        }
      }
      return true;
    });
  }, [logs, statusFilter, tipoFilter, busca, periodoFilter]);

  const stats = useMemo(() => {
    const sent = filtered.filter((l: any) => l.status === "sent").length;
    const failed = filtered.filter((l: any) => l.status === "failed").length;
    const noPhone = filtered.filter((l: any) => l.status === "no_phone").length;
    const auto = filtered.filter((l: any) => l.sent_type === "automatic").length;
    return { sent, failed, noPhone, auto, total: filtered.length };
  }, [filtered]);

  const handleResend = async (log: any) => {
    if (!log.client_phone || log.client_phone === "N/A") {
      toast.error("Não é possível reenviar: cliente sem telefone.");
      return;
    }

    setResendingId(log.id);
    try {
      const projectId = import.meta.env.VITE_SUPABASE_PROJECT_ID;
      const session = await supabase.auth.getSession();
      const token = session.data.session?.access_token;

      const { data: tpl } = await supabase
        .from("birthday_message_templates" as any)
        .select("*")
        .eq("is_default", true)
        .maybeSingle();

      const msgTemplate = (tpl as any)?.message || `Prezado(a) {{NOME_DO_CLIENTE}},\n\nHoje é um dia especial! 🎉\n\nO escritório SCD Advocacia & Consultoria Jurídica – Dra. Sueli Pereira Dias deseja a você um feliz aniversário, com muita saúde, paz e conquistas.\n\nConte sempre conosco!\n\nAtenciosamente,\n\nSCD – Sueli Advocacia Individual`;
      const videoUrl = (tpl as any)?.video_url || null;
      const firstName = log.client_name?.split(" ")[0] || log.client_name || "Cliente";
      const today = new Date().toISOString().split("T")[0];

      const message = msgTemplate
        .replace(/\{\{NOME_DO_CLIENTE\}\}/g, log.client_name || "Cliente")
        .replace(/\{\{primeiro_nome\}\}/g, firstName)
        .replace(/\{\{data_aniversario\}\}/g, today)
        .replace(/\{\{DATA\}\}/g, today);

      const res = await fetch(`https://${projectId}.supabase.co/functions/v1/zapi-send-message`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY },
        body: JSON.stringify({
          phone: log.client_phone,
          content: message,
          sector: BIRTHDAY_SECTOR,
          messageType: videoUrl ? "video" : "text",
          ...(videoUrl ? { fileUrl: videoUrl } : {}),
          birthdayLog: {
            clientId: log.client_id,
            clientName: log.client_name,
            clientPhone: log.client_phone,
            sentBy: null,
            sentType: "manual",
          },
        }),
      });

      const result = await res.json();
      const status = getDeliveryStatus(res.ok, result);

      await queryClient.invalidateQueries({ queryKey: ["birthday-history"] });
      await queryClient.invalidateQueries({ queryKey: ["birthday-logs"] });

      if (status === "sent") {
        toast.success(`Reenviado com sucesso para ${log.client_name}!`);
      } else {
        const errorDetail = result?.error || result?.message || "Erro desconhecido";
        toast.error(`Falha ao reenviar para ${log.client_name}: ${errorDetail}`);
      }
    } catch (err: any) {
      toast.error(`Erro: ${err.message}`);
    } finally {
      setResendingId(null);
    }
  };

  return (
    <TooltipProvider>
      <div className="space-y-4">
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <Card><CardContent className="p-3 text-center">
            <p className="text-2xl font-bold text-foreground">{stats.total}</p>
            <p className="text-xs text-muted-foreground">Total</p>
          </CardContent></Card>
          <Card><CardContent className="p-3 text-center">
            <p className="text-2xl font-bold text-green-600">{stats.sent}</p>
            <p className="text-xs text-muted-foreground">Enviados</p>
          </CardContent></Card>
          <Card><CardContent className="p-3 text-center">
            <p className="text-2xl font-bold text-destructive">{stats.failed}</p>
            <p className="text-xs text-muted-foreground">Falharam</p>
          </CardContent></Card>
          <Card><CardContent className="p-3 text-center">
            <p className="text-2xl font-bold text-orange-600">{stats.noPhone}</p>
            <p className="text-xs text-muted-foreground">Sem Telefone</p>
          </CardContent></Card>
          <Card><CardContent className="p-3 text-center">
            <p className="text-2xl font-bold text-primary">{stats.auto}</p>
            <p className="text-xs text-muted-foreground">Automáticos</p>
          </CardContent></Card>
        </div>

        <div className="flex flex-wrap gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input placeholder="Buscar cliente..." value={busca} onChange={e => setBusca(e.target.value)} className="pl-9" />
          </div>
          <Select value={periodoFilter} onValueChange={setPeriodoFilter}>
            <SelectTrigger className="w-[150px]"><SelectValue placeholder="Período" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todo período</SelectItem>
              <SelectItem value="hoje">Hoje</SelectItem>
              <SelectItem value="7dias">Últimos 7 dias</SelectItem>
              <SelectItem value="30dias">Últimos 30 dias</SelectItem>
            </SelectContent>
          </Select>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-[140px]"><SelectValue placeholder="Status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos status</SelectItem>
              <SelectItem value="sent">Enviado</SelectItem>
              <SelectItem value="failed">Falhou</SelectItem>
              <SelectItem value="no_phone">Sem telefone</SelectItem>
              <SelectItem value="skipped">Ignorado</SelectItem>
            </SelectContent>
          </Select>
          <Select value={tipoFilter} onValueChange={setTipoFilter}>
            <SelectTrigger className="w-[140px]"><SelectValue placeholder="Tipo" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos tipos</SelectItem>
              <SelectItem value="manual">Manual</SelectItem>
              <SelectItem value="automatic">Automático</SelectItem>
            </SelectContent>
          </Select>
          <Button variant="outline" size="icon" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={`w-4 h-4 ${isFetching ? "animate-spin" : ""}`} />
          </Button>
        </div>

        <Card>
          <CardContent className="p-0">
            {isLoading ? (
              <div className="p-4 space-y-3">{[1,2,3,4].map(i => <Skeleton key={i} className="h-10 w-full" />)}</div>
            ) : error ? (
              <div className="text-center py-8 space-y-2">
                <p className="text-sm text-destructive">Erro ao carregar histórico: {(error as Error).message}</p>
                <Button variant="outline" size="sm" onClick={() => refetch()}>Tentar novamente</Button>
              </div>
            ) : filtered.length === 0 ? (
              <div className="text-center py-8 space-y-1">
                <p className="text-sm text-muted-foreground">Nenhum registro encontrado</p>
                <p className="text-xs text-muted-foreground/70">
                  {logs.length > 0 ? "Tente ajustar os filtros" : "Os registros aparecerão após o envio de mensagens de aniversário"}
                </p>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Data/Hora</TableHead>
                    <TableHead>Cliente</TableHead>
                    <TableHead>Telefone</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Tipo</TableHead>
                    <TableHead>Erro</TableHead>
                    <TableHead className="w-[80px]">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((log: any) => {
                    const sc = STATUS_CONFIG[log.status] || STATUS_CONFIG.failed;
                    const tc = TYPE_CONFIG[log.sent_type] || TYPE_CONFIG.manual;
                    const StatusIcon = sc.icon;
                    const TypeIcon = tc.icon;
                    const errorText = parseErrorMessage(log.error_message);
                    const isResending = resendingId === log.id;
                    const typeLabel = getTypeLabel(log);

                    return (
                      <TableRow key={log.id}>
                        <TableCell className="text-xs whitespace-nowrap">
                          {log.created_at ? format(parseISO(log.created_at), "dd/MM/yyyy HH:mm", { locale: ptBR }) : log.sent_date}
                        </TableCell>
                        <TableCell className="font-medium text-sm">{log.client_name}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">{log.client_phone === "N/A" ? "—" : log.client_phone}</TableCell>
                        <TableCell>
                          <Badge variant="secondary" className={`text-[10px] gap-1 ${sc.className}`}>
                            <StatusIcon className="w-3 h-3" /> {sc.label}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-[10px] gap-1">
                            <TypeIcon className="w-3 h-3" /> {typeLabel}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs text-destructive max-w-[200px]">
                          {errorText !== "—" ? (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <span className="truncate block cursor-help">{errorText}</span>
                              </TooltipTrigger>
                              <TooltipContent className="max-w-sm">
                                <p className="text-xs whitespace-pre-wrap">{log.error_message}</p>
                              </TooltipContent>
                            </Tooltip>
                          ) : "—"}
                        </TableCell>
                        <TableCell>
                          {log.status === "failed" && log.client_phone && log.client_phone !== "N/A" && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-xs gap-1"
                              onClick={() => handleResend(log)}
                              disabled={isResending}
                              title="Reenviar mensagem"
                            >
                              {isResending ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />}
                              Reenviar
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
        <p className="text-xs text-muted-foreground text-right">Exibindo {filtered.length} de {logs.length} registros</p>
      </div>
    </TooltipProvider>
  );
}
