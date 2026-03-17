import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { History, Search, CheckCircle2, XCircle, Clock, Bot, UserRound } from "lucide-react";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { History, Search, CheckCircle2, XCircle, Clock, Bot, UserRound, PhoneOff } from "lucide-react";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";

const STATUS_CONFIG: Record<string, { label: string; icon: React.ElementType; className: string }> = {
  sent: { label: "Enviado", icon: CheckCircle2, className: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400" },
  failed: { label: "Falhou", icon: XCircle, className: "bg-destructive/10 text-destructive" },
  no_phone: { label: "Sem telefone", icon: PhoneOff, className: "bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400" },
  skipped: { label: "Ignorado", icon: Clock, className: "bg-muted text-muted-foreground" },
};

const TYPE_CONFIG: Record<string, { label: string; icon: React.ElementType }> = {
  manual: { label: "Manual", icon: UserRound },
  automatic: { label: "Automático", icon: Bot },
};

export default function BirthdayHistoryPanel() {
  const [busca, setBusca] = useState("");
  const [statusFilter, setStatusFilter] = useState("todos");
  const [tipoFilter, setTipoFilter] = useState("todos");

  const { data: logs = [], isLoading } = useQuery({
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
    return logs.filter((l: any) => {
      if (statusFilter !== "todos" && l.status !== statusFilter) return false;
      if (tipoFilter !== "todos" && l.sent_type !== tipoFilter) return false;
      if (busca && !l.client_name?.toLowerCase().includes(busca.toLowerCase())) return false;
      return true;
    });
  }, [logs, statusFilter, tipoFilter, busca]);

  const stats = useMemo(() => {
    const sent = logs.filter((l: any) => l.status === "sent").length;
    const failed = logs.filter((l: any) => l.status === "failed").length;
    const manual = logs.filter((l: any) => l.sent_type === "manual").length;
    const auto = logs.filter((l: any) => l.sent_type === "automatic").length;
    return { sent, failed, manual, auto, total: logs.length };
  }, [logs]);

  return (
    <div className="space-y-4">
      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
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
          <p className="text-2xl font-bold text-primary">{stats.auto}</p>
          <p className="text-xs text-muted-foreground">Automáticos</p>
        </CardContent></Card>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input placeholder="Buscar cliente..." value={busca} onChange={e => setBusca(e.target.value)} className="pl-9" />
        </div>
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
      </div>

      {/* Table */}
      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-4 space-y-3">{[1,2,3,4].map(i => <Skeleton key={i} className="h-10 w-full" />)}</div>
          ) : filtered.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">Nenhum registro encontrado</p>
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
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((log: any) => {
                  const sc = STATUS_CONFIG[log.status] || STATUS_CONFIG.failed;
                  const tc = TYPE_CONFIG[log.sent_type] || TYPE_CONFIG.manual;
                  const StatusIcon = sc.icon;
                  const TypeIcon = tc.icon;
                  return (
                    <TableRow key={log.id}>
                      <TableCell className="text-xs whitespace-nowrap">
                        {log.created_at ? format(parseISO(log.created_at), "dd/MM/yyyy HH:mm", { locale: ptBR }) : log.sent_date}
                      </TableCell>
                      <TableCell className="font-medium text-sm">{log.client_name}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{log.client_phone}</TableCell>
                      <TableCell>
                        <Badge variant="secondary" className={`text-[10px] gap-1 ${sc.className}`}>
                          <StatusIcon className="w-3 h-3" /> {sc.label}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-[10px] gap-1">
                          <TypeIcon className="w-3 h-3" /> {tc.label}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-destructive max-w-[200px] truncate" title={log.error_message || ""}>
                        {log.error_message || "—"}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
