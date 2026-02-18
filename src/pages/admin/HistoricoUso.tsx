import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  Activity, Search, Filter, Download, Users, Clock,
  BarChart3, TrendingUp, ChevronDown, ChevronUp,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { supabase } from "@/integrations/supabase/client";
import { format, subDays, startOfDay } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend,
} from "recharts";

interface AccessLog {
  id: string;
  user_id: string;
  user_email: string | null;
  event_type: string;
  status: string;
  ip_address: string | null;
  details: string | null;
  created_at: string;
}

interface ExpandedRow {
  [key: string]: boolean;
}

const PERIOD_OPTIONS = [
  { value: "7", label: "Últimos 7 dias" },
  { value: "30", label: "Últimos 30 dias" },
  { value: "90", label: "Últimos 90 dias" },
];

const STATUS_COLORS: Record<string, string> = {
  success: "hsl(142 76% 36%)",
  failure: "hsl(0 72% 51%)",
  warning: "hsl(38 92% 50%)",
};

const PIE_COLORS = [
  "hsl(var(--primary))",
  "hsl(142 76% 36%)",
  "hsl(217 91% 60%)",
  "hsl(38 92% 50%)",
  "hsl(280 70% 55%)",
];

export default function HistoricoUso() {
  const [logs, setLogs] = useState<AccessLog[]>([]);
  const [filtered, setFiltered] = useState<AccessLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [periodDays, setPeriodDays] = useState("30");
  const [statusFilter, setStatusFilter] = useState("all");
  const [expandedRows, setExpandedRows] = useState<ExpandedRow>({});

  useEffect(() => {
    fetchLogs();
  }, [periodDays]);

  const fetchLogs = async () => {
    setLoading(true);
    const since = startOfDay(subDays(new Date(), parseInt(periodDays))).toISOString();
    const { data, error } = await supabase
      .from("access_logs")
      .select("*")
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(500);

    if (!error && data) setLogs(data as AccessLog[]);
    setLoading(false);
  };

  useEffect(() => {
    let result = logs;
    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter(
        (l) =>
          l.user_email?.toLowerCase().includes(q) ||
          l.event_type.toLowerCase().includes(q) ||
          l.details?.toLowerCase().includes(q)
      );
    }
    if (statusFilter !== "all") {
      result = result.filter((l) => l.status === statusFilter);
    }
    setFiltered(result);
  }, [logs, search, statusFilter]);

  const toggleRow = (id: string) =>
    setExpandedRows((prev) => ({ ...prev, [id]: !prev[id] }));

  // --- Analytics derivations ---
  const uniqueUsers = new Set(logs.map((l) => l.user_id)).size;
  const successRate = logs.length
    ? Math.round((logs.filter((l) => l.status === "success").length / logs.length) * 100)
    : 0;

  // Events by type for bar chart
  const eventCounts = logs.reduce<Record<string, number>>((acc, l) => {
    acc[l.event_type] = (acc[l.event_type] || 0) + 1;
    return acc;
  }, {});
  const barData = Object.entries(eventCounts)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 8)
    .map(([name, count]) => ({ name, count }));

  // Status distribution for pie chart
  const statusCounts = logs.reduce<Record<string, number>>((acc, l) => {
    acc[l.status] = (acc[l.status] || 0) + 1;
    return acc;
  }, {});
  const pieData = Object.entries(statusCounts).map(([name, value]) => ({ name, value }));

  // Top users
  const userCounts = logs.reduce<Record<string, { email: string; count: number }>>((acc, l) => {
    const key = l.user_id;
    if (!acc[key]) acc[key] = { email: l.user_email || l.user_id, count: 0 };
    acc[key].count++;
    return acc;
  }, {});
  const topUsers = Object.values(userCounts)
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  const exportCSV = () => {
    const headers = ["Data/Hora", "Usuário", "Evento", "Status", "IP", "Detalhes"];
    const rows = filtered.map((l) => [
      format(new Date(l.created_at), "dd/MM/yyyy HH:mm:ss"),
      l.user_email || l.user_id,
      l.event_type,
      l.status,
      l.ip_address || "",
      l.details || "",
    ]);
    const csv = [headers, ...rows].map((r) => r.map((c) => `"${c}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `historico-uso-${format(new Date(), "yyyy-MM-dd")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 max-w-[1400px]">
      <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>
        <div className="flex items-center gap-3">
          <Activity className="h-8 w-8 text-primary" />
          <div>
            <h1 className="text-2xl font-display font-bold text-foreground">Histórico de Uso</h1>
            <p className="text-sm text-muted-foreground">Rastreie o acesso e uso do sistema pelos usuários</p>
          </div>
        </div>
      </motion.div>

      {/* KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: "Total de Eventos", value: logs.length, icon: BarChart3, color: "text-primary", bg: "bg-primary/10" },
          { label: "Usuários Únicos", value: uniqueUsers, icon: Users, color: "text-blue-600", bg: "bg-blue-100/50 dark:bg-blue-900/20" },
          { label: "Taxa de Sucesso", value: `${successRate}%`, icon: TrendingUp, color: "text-green-600", bg: "bg-green-100/50 dark:bg-green-900/20" },
          { label: "Tipos de Evento", value: Object.keys(eventCounts).length, icon: Clock, color: "text-violet-600", bg: "bg-violet-100/50 dark:bg-violet-900/20" },
        ].map((kpi) => (
          <Card key={kpi.label}>
            <CardContent className="pt-5">
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-lg ${kpi.bg} flex items-center justify-center shrink-0`}>
                  <kpi.icon className={`h-5 w-5 ${kpi.color}`} />
                </div>
                <div>
                  {loading ? (
                    <div className="h-6 w-12 bg-muted animate-pulse rounded" />
                  ) : (
                    <div className={`text-xl font-bold ${kpi.color}`}>{kpi.value}</div>
                  )}
                  <p className="text-xs text-muted-foreground">{kpi.label}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-primary" /> Eventos por Tipo
            </CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="h-48 bg-muted animate-pulse rounded" />
            ) : barData.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-12">Sem dados no período.</p>
            ) : (
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={barData} margin={{ top: 4, right: 8, left: -16, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip
                    contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }}
                  />
                  <Bar dataKey="count" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} name="Eventos" />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-primary" /> Status de Acesso
            </CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="h-48 bg-muted animate-pulse rounded" />
            ) : pieData.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-12">Sem dados.</p>
            ) : (
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie data={pieData} cx="50%" cy="50%" innerRadius={50} outerRadius={80} paddingAngle={3} dataKey="value">
                    {pieData.map((_, index) => (
                      <Cell key={index} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }} />
                  <Legend iconSize={10} wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Top Users */}
      {topUsers.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Users className="h-4 w-4 text-primary" /> Usuários Mais Ativos
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              {topUsers.map((u, i) => (
                <div key={u.email} className="flex items-center gap-2 bg-muted/50 rounded-full px-3 py-1.5">
                  <span className="text-xs font-bold text-primary">#{i + 1}</span>
                  <span className="text-xs text-foreground">{u.email}</span>
                  <Badge variant="secondary" className="text-[10px] py-0 h-4">{u.count}</Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Filters + Table */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Activity className="h-4 w-4 text-primary" /> Log Detalhado
            </CardTitle>
            <div className="flex flex-wrap gap-2 ml-auto">
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  placeholder="Buscar..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-8 h-8 w-48 text-xs"
                />
              </div>
              <Select value={periodDays} onValueChange={setPeriodDays}>
                <SelectTrigger className="h-8 w-40 text-xs">
                  <Filter className="h-3 w-3 mr-1" />
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PERIOD_OPTIONS.map((o) => (
                    <SelectItem key={o.value} value={o.value} className="text-xs">{o.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="h-8 w-36 text-xs">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all" className="text-xs">Todos os status</SelectItem>
                  <SelectItem value="success" className="text-xs">Sucesso</SelectItem>
                  <SelectItem value="failure" className="text-xs">Falha</SelectItem>
                </SelectContent>
              </Select>
              <Button variant="outline" size="sm" onClick={exportCSV} className="h-8 text-xs">
                <Download className="mr-1.5 h-3.5 w-3.5" /> Exportar CSV
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="space-y-2 p-4">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="h-10 bg-muted animate-pulse rounded" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-12">Nenhum evento encontrado.</p>
          ) : (
            <div className="overflow-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-xs w-36">Data/Hora</TableHead>
                    <TableHead className="text-xs">Usuário</TableHead>
                    <TableHead className="text-xs">Evento</TableHead>
                    <TableHead className="text-xs">Status</TableHead>
                    <TableHead className="text-xs">IP</TableHead>
                    <TableHead className="text-xs w-10"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.slice(0, 100).map((log) => (
                    <>
                      <TableRow
                        key={log.id}
                        className="cursor-pointer hover:bg-muted/40"
                        onClick={() => toggleRow(log.id)}
                      >
                        <TableCell className="text-xs whitespace-nowrap">
                          {format(new Date(log.created_at), "dd/MM/yy HH:mm:ss", { locale: ptBR })}
                        </TableCell>
                        <TableCell className="text-xs max-w-[160px] truncate">
                          {log.user_email || log.user_id.slice(0, 8) + "…"}
                        </TableCell>
                        <TableCell className="text-xs">
                          <Badge variant="outline" className="text-[10px] py-0 h-5">{log.event_type}</Badge>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className="text-[10px] py-0 h-5"
                            style={{
                              borderColor: STATUS_COLORS[log.status] || "hsl(var(--border))",
                              color: STATUS_COLORS[log.status] || "hsl(var(--muted-foreground))",
                            }}
                          >
                            {log.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">{log.ip_address || "—"}</TableCell>
                        <TableCell>
                          {expandedRows[log.id] ? (
                            <ChevronUp className="h-3.5 w-3.5 text-muted-foreground" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                          )}
                        </TableCell>
                      </TableRow>
                      {expandedRows[log.id] && (
                        <TableRow key={`${log.id}-detail`} className="bg-muted/20">
                          <TableCell colSpan={6} className="text-xs text-muted-foreground py-2 px-4">
                            <strong className="text-foreground">Detalhes:</strong>{" "}
                            {log.details ? (
                              <code className="bg-muted px-1.5 py-0.5 rounded text-[11px]">{log.details}</code>
                            ) : (
                              "Sem detalhes adicionais."
                            )}
                          </TableCell>
                        </TableRow>
                      )}
                    </>
                  ))}
                </TableBody>
              </Table>
              {filtered.length > 100 && (
                <p className="text-xs text-muted-foreground text-center py-3">
                  Exibindo 100 de {filtered.length} registros. Exporte o CSV para ver todos.
                </p>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
