import { useState } from "react";
import { motion } from "framer-motion";
import {
  Activity, Download, Search, Filter, CheckCircle2, XCircle,
  UserCheck, UserX, ShieldCheck, Pencil, Trash2, LogIn, LogOut, AlertTriangle,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAccessLogs } from "@/hooks/useSeguranca";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

const ACTION_MAP: Record<string, { label: string; icon: any; color: string }> = {
  approved: { label: "Aprovação", icon: UserCheck, color: "text-green-600" },
  revoked: { label: "Revogação", icon: UserX, color: "text-destructive" },
  role_changed: { label: "Troca de Perfil", icon: ShieldCheck, color: "text-violet-600" },
  profile_edited: { label: "Edição de Perfil", icon: Pencil, color: "text-primary" },
  user_deleted: { label: "Exclusão", icon: Trash2, color: "text-destructive" },
};

function useActivityLogs() {
  return useQuery({
    queryKey: ["activity_logs_full"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("activity_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(500);
      if (error) throw error;
      return data || [];
    },
  });
}

export default function AdminLogs() {
  return (
    <div className="space-y-6 max-w-[1400px]">
      <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>
        <div className="flex items-center gap-3">
          <Activity className="h-8 w-8 text-primary" />
          <div>
            <h1 className="text-2xl font-display font-bold text-foreground">Logs de Auditoria</h1>
            <p className="text-sm text-muted-foreground">Rastreamento completo de ações e acessos no sistema</p>
          </div>
        </div>
      </motion.div>

      <Tabs defaultValue="activity">
        <TabsList>
          <TabsTrigger value="activity">Atividades Administrativas</TabsTrigger>
          <TabsTrigger value="access">Logs de Acesso</TabsTrigger>
        </TabsList>
        <TabsContent value="activity" className="mt-4">
          <ActivityLogsTab />
        </TabsContent>
        <TabsContent value="access" className="mt-4">
          <AccessLogsTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function ActivityLogsTab() {
  const { data: logs = [], isLoading } = useActivityLogs();
  const [search, setSearch] = useState("");
  const [actionFilter, setActionFilter] = useState("all");

  const filtered = logs.filter((log: any) => {
    const matchText = !search || (log.details || "").toLowerCase().includes(search.toLowerCase()) || log.action.includes(search.toLowerCase());
    const matchAction = actionFilter === "all" || log.action === actionFilter;
    return matchText && matchAction;
  });

  const exportCSV = () => {
    const header = "Data/Hora,Ação,Detalhes\n";
    const rows = filtered.map((l: any) =>
      `"${format(new Date(l.created_at), "dd/MM/yyyy HH:mm")}","${l.action}","${(l.details || "").replace(/"/g, '""')}"`
    ).join("\n");
    const blob = new Blob([header + rows], { type: "text/csv" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `auditoria_atividades_${format(new Date(), "yyyyMMdd")}.csv`;
    link.click();
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-3">
        <CardTitle className="text-base">Atividades Administrativas</CardTitle>
        <Button variant="outline" size="sm" onClick={exportCSV}>
          <Download className="mr-1.5 h-4 w-4" /> Exportar CSV
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Buscar nos logs..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 text-sm"
            />
          </div>
          <Select value={actionFilter} onValueChange={setActionFilter}>
            <SelectTrigger className="w-[180px]">
              <Filter size={14} className="mr-1.5 text-muted-foreground" />
              <SelectValue placeholder="Filtrar por ação" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas as ações</SelectItem>
              {Object.entries(ACTION_MAP).map(([key, val]) => (
                <SelectItem key={key} value={key}>{val.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="rounded-md border overflow-auto max-h-[600px]">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Data/Hora</TableHead>
                <TableHead>Ação</TableHead>
                <TableHead>Detalhes</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={3} className="text-center py-10 text-muted-foreground">
                    <div className="flex justify-center"><div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" /></div>
                  </TableCell>
                </TableRow>
              ) : filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={3} className="text-center py-10 text-muted-foreground">Nenhum log encontrado.</TableCell>
                </TableRow>
              ) : (
                filtered.map((log: any) => {
                  const actionConfig = ACTION_MAP[log.action] || { label: log.action, icon: Activity, color: "text-muted-foreground" };
                  const Icon = actionConfig.icon;
                  return (
                    <TableRow key={log.id}>
                      <TableCell className="text-xs whitespace-nowrap">
                        {format(new Date(log.created_at), "dd/MM/yy HH:mm", { locale: ptBR })}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className={`text-xs gap-1 ${actionConfig.color}`}>
                          <Icon size={11} />
                          {actionConfig.label}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground max-w-xs truncate">
                        {log.details || "—"}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
        <p className="text-xs text-muted-foreground">{filtered.length} registros encontrados</p>
      </CardContent>
    </Card>
  );
}

function AccessLogsTab() {
  const { data: logs = [], isLoading } = useAccessLogs();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [eventFilter, setEventFilter] = useState("all");

  const filtered = (logs as any[]).filter((log) => {
    const matchText = !search || (log.user_email || "").toLowerCase().includes(search.toLowerCase()) || log.event_type.toLowerCase().includes(search.toLowerCase());
    const matchStatus = statusFilter === "all" || log.status === statusFilter;
    const matchEvent = eventFilter === "all" || log.event_type === eventFilter;
    return matchText && matchStatus && matchEvent;
  });

  const exportCSV = () => {
    const header = "Data/Hora,Usuário,Evento,Status,IP,User Agent\n";
    const rows = filtered.map((l: any) =>
      `"${format(new Date(l.created_at), "dd/MM/yyyy HH:mm")}","${l.user_email || ""}","${l.event_type}","${l.status}","${l.ip_address || ""}","${(l.user_agent || "").replace(/"/g, '""')}"`
    ).join("\n");
    const blob = new Blob([header + rows], { type: "text/csv" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `logs_acesso_${format(new Date(), "yyyyMMdd")}.csv`;
    link.click();
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-3">
        <CardTitle className="text-base">Logs de Acesso ao Sistema</CardTitle>
        <Button variant="outline" size="sm" onClick={exportCSV}>
          <Download className="mr-1.5 h-4 w-4" /> Exportar CSV
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Buscar por e-mail ou evento..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 text-sm"
            />
          </div>
          <Select value={eventFilter} onValueChange={setEventFilter}>
            <SelectTrigger className="w-[150px]">
              <SelectValue placeholder="Evento" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os eventos</SelectItem>
              <SelectItem value="login">Login</SelectItem>
              <SelectItem value="logout">Logout</SelectItem>
              <SelectItem value="failed_login">Falha no Login</SelectItem>
            </SelectContent>
          </Select>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-[130px]">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos</SelectItem>
              <SelectItem value="success">Sucesso</SelectItem>
              <SelectItem value="failed">Falha</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="rounded-md border overflow-auto max-h-[600px]">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Data/Hora</TableHead>
                <TableHead>Usuário</TableHead>
                <TableHead>Evento</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>IP</TableHead>
                <TableHead>Detalhes</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-10 text-muted-foreground">
                    <div className="flex justify-center"><div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" /></div>
                  </TableCell>
                </TableRow>
              ) : filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-10 text-muted-foreground">Nenhum log encontrado.</TableCell>
                </TableRow>
              ) : (
                filtered.slice(0, 200).map((log: any) => (
                  <TableRow key={log.id}>
                    <TableCell className="text-xs whitespace-nowrap">
                      {format(new Date(log.created_at), "dd/MM/yy HH:mm", { locale: ptBR })}
                    </TableCell>
                    <TableCell className="text-xs max-w-[150px] truncate">{log.user_email || "—"}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-xs gap-1">
                        {log.event_type === "login" ? <LogIn size={10} /> : log.event_type === "logout" ? <LogOut size={10} /> : <AlertTriangle size={10} />}
                        {log.event_type === "login" ? "Login" : log.event_type === "logout" ? "Logout" : "Falha Login"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {log.status === "success" ? (
                        <Badge variant="outline" className="text-green-700 border-green-300 bg-green-50 text-xs gap-1">
                          <CheckCircle2 size={10} /> OK
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-destructive border-destructive/30 bg-destructive/5 text-xs gap-1">
                          <XCircle size={10} /> Falha
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">{log.ip_address || "—"}</TableCell>
                    <TableCell className="text-xs text-muted-foreground max-w-[180px] truncate">
                      {log.details || log.user_agent?.split("(")[0]?.trim() || "—"}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
        <p className="text-xs text-muted-foreground">{filtered.length} registros encontrados</p>
      </CardContent>
    </Card>
  );
}
