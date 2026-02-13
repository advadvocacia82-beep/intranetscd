import { useState, useMemo } from "react";
import { motion } from "framer-motion";
import {
  BarChart3, Clock, Target, Users, Plus, TrendingUp,
  CalendarDays, Award,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useProdutividadeLogs, useProdutividadeMetas } from "@/hooks/useProdutividade";
import { useAuth } from "@/hooks/useAuth";
import { format, subDays, startOfWeek, endOfWeek, startOfMonth, endOfMonth } from "date-fns";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, LineChart, Line } from "recharts";

const TIPO_LABELS: Record<string, string> = {
  tarefa: "Tarefa",
  reuniao: "Reunião",
  pesquisa: "Pesquisa",
  redacao: "Redação",
  audiencia: "Audiência",
  atendimento: "Atendimento",
  administrativo: "Administrativo",
};

const COLORS = ["hsl(var(--primary))", "#8b5cf6", "#f59e0b", "#10b981", "#ef4444", "#6366f1", "#ec4899"];

type PeriodKey = "semana" | "mes" | "custom";

export default function RelatoriosProdutividade() {
  const { user } = useAuth();
  const [period, setPeriod] = useState<PeriodKey>("semana");
  const [showLogDialog, setShowLogDialog] = useState(false);
  const [showMetaDialog, setShowMetaDialog] = useState(false);
  const [logForm, setLogForm] = useState({ tipo_atividade: "tarefa", descricao: "", horas: "", data: format(new Date(), "yyyy-MM-dd") });
  const [metaForm, setMetaForm] = useState({ tipo: "horas_semana", meta_valor: "" });

  const dateRange = useMemo(() => {
    const now = new Date();
    if (period === "semana") return { start: format(startOfWeek(now, { weekStartsOn: 1 }), "yyyy-MM-dd"), end: format(endOfWeek(now, { weekStartsOn: 1 }), "yyyy-MM-dd") };
    return { start: format(startOfMonth(now), "yyyy-MM-dd"), end: format(endOfMonth(now), "yyyy-MM-dd") };
  }, [period]);

  const { logs, isLoading, createLog } = useProdutividadeLogs(dateRange);
  const { metas, upsertMeta } = useProdutividadeMetas();

  const myLogs = logs.filter((l) => l.user_id === user?.id);
  const totalHours = myLogs.reduce((sum, l) => sum + Number(l.horas), 0);
  const totalTasks = myLogs.length;
  const avgHoursPerDay = totalHours / (period === "semana" ? 5 : 22) || 0;

  const myMeta = metas.find((m) => m.user_id === user?.id && m.tipo === "horas_semana");
  const metaProgress = myMeta ? (totalHours / Number(myMeta.meta_valor)) * 100 : 0;

  // Chart data - hours by type
  const byType = useMemo(() => {
    const map: Record<string, number> = {};
    myLogs.forEach((l) => { map[l.tipo_atividade] = (map[l.tipo_atividade] || 0) + Number(l.horas); });
    return Object.entries(map).map(([tipo, horas]) => ({ tipo: TIPO_LABELS[tipo] || tipo, horas }));
  }, [myLogs]);

  // Chart data - hours by day
  const byDay = useMemo(() => {
    const map: Record<string, number> = {};
    myLogs.forEach((l) => { map[l.data] = (map[l.data] || 0) + Number(l.horas); });
    return Object.entries(map)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([data, horas]) => ({ data: format(new Date(data + "T12:00:00"), "dd/MM"), horas }));
  }, [myLogs]);

  const handleCreateLog = () => {
    if (!logForm.horas || Number(logForm.horas) <= 0) return;
    createLog.mutate({ ...logForm, horas: Number(logForm.horas) }, {
      onSuccess: () => {
        setShowLogDialog(false);
        setLogForm({ tipo_atividade: "tarefa", descricao: "", horas: "", data: format(new Date(), "yyyy-MM-dd") });
      },
    });
  };

  const handleSaveMeta = () => {
    if (!metaForm.meta_valor || Number(metaForm.meta_valor) <= 0) return;
    upsertMeta.mutate({ tipo: metaForm.tipo, meta_valor: Number(metaForm.meta_valor) }, {
      onSuccess: () => {
        setShowMetaDialog(false);
        setMetaForm({ tipo: "horas_semana", meta_valor: "" });
      },
    });
  };

  return (
    <div className="max-w-[1400px] space-y-6">
      <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="p-3 rounded-xl bg-primary/10 text-primary"><BarChart3 size={24} /></div>
          <div>
            <h1 className="text-2xl font-display font-bold text-foreground">Relatórios de Produtividade</h1>
            <p className="text-sm text-muted-foreground mt-0.5">Análise de desempenho individual e da equipe</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setShowMetaDialog(true)}><Target size={16} /> Metas</Button>
          <Button onClick={() => setShowLogDialog(true)}><Plus size={16} /> Registrar Horas</Button>
        </div>
      </motion.div>

      {/* Period selector */}
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}
        className="flex gap-2">
        {(["semana", "mes"] as PeriodKey[]).map((p) => (
          <Button key={p} variant={period === p ? "default" : "outline"} size="sm" onClick={() => setPeriod(p)}>
            {p === "semana" ? "Esta Semana" : "Este Mês"}
          </Button>
        ))}
      </motion.div>

      {/* KPI Cards */}
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-primary/10"><Clock size={20} className="text-primary" /></div>
            <div>
              <p className="text-xs text-muted-foreground">Total de Horas</p>
              <p className="text-xl font-bold text-foreground">{totalHours.toFixed(1)}h</p>
            </div>
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-green-500/10"><TrendingUp size={20} className="text-green-600" /></div>
            <div>
              <p className="text-xs text-muted-foreground">Atividades Registradas</p>
              <p className="text-xl font-bold text-foreground">{totalTasks}</p>
            </div>
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-blue-500/10"><CalendarDays size={20} className="text-blue-600" /></div>
            <div>
              <p className="text-xs text-muted-foreground">Média/Dia</p>
              <p className="text-xl font-bold text-foreground">{avgHoursPerDay.toFixed(1)}h</p>
            </div>
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 rounded-lg bg-yellow-500/10"><Award size={20} className="text-yellow-600" /></div>
            <div>
              <p className="text-xs text-muted-foreground">Meta {period === "semana" ? "Semanal" : "Mensal"}</p>
              <p className="text-xl font-bold text-foreground">{myMeta ? `${Math.min(metaProgress, 100).toFixed(0)}%` : "—"}</p>
            </div>
          </div>
          {myMeta && <Progress value={Math.min(metaProgress, 100)} className="h-2" />}
        </Card>
      </motion.div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}>
          <Card className="p-5">
            <h3 className="text-sm font-semibold text-foreground mb-4">Horas por Dia</h3>
            {byDay.length > 0 ? (
              <ResponsiveContainer width="100%" height={250}>
                <BarChart data={byDay}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="data" fontSize={11} stroke="hsl(var(--muted-foreground))" />
                  <YAxis fontSize={11} stroke="hsl(var(--muted-foreground))" />
                  <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "8px" }} />
                  <Bar dataKey="horas" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-[250px] flex items-center justify-center text-sm text-muted-foreground">Nenhum registro no período</div>
            )}
          </Card>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
          <Card className="p-5">
            <h3 className="text-sm font-semibold text-foreground mb-4">Distribuição por Atividade</h3>
            {byType.length > 0 ? (
              <ResponsiveContainer width="100%" height={250}>
                <PieChart>
                  <Pie data={byType} dataKey="horas" nameKey="tipo" cx="50%" cy="50%" innerRadius={50} outerRadius={90} label={({ tipo, percent }) => `${tipo} ${(percent * 100).toFixed(0)}%`} labelLine={false} fontSize={11}>
                    {byType.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-[250px] flex items-center justify-center text-sm text-muted-foreground">Nenhum registro no período</div>
            )}
          </Card>
        </motion.div>
      </div>

      {/* Activity Log Table */}
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }}>
        <Card className="overflow-hidden">
          <div className="p-4 border-b border-border">
            <h3 className="text-sm font-semibold text-foreground">Registros do Período</h3>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Data</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Descrição</TableHead>
                <TableHead>Horas</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {myLogs.length === 0 ? (
                <TableRow><TableCell colSpan={4} className="text-center py-8 text-muted-foreground">Nenhum registro no período</TableCell></TableRow>
              ) : myLogs.map((log) => (
                <TableRow key={log.id}>
                  <TableCell className="text-muted-foreground">{format(new Date(log.data + "T12:00:00"), "dd/MM/yyyy")}</TableCell>
                  <TableCell><Badge variant="outline">{TIPO_LABELS[log.tipo_atividade] || log.tipo_atividade}</Badge></TableCell>
                  <TableCell className="text-foreground">{log.descricao || "—"}</TableCell>
                  <TableCell className="font-medium text-foreground">{Number(log.horas).toFixed(1)}h</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      </motion.div>

      {/* Log Dialog */}
      <Dialog open={showLogDialog} onOpenChange={setShowLogDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Registrar Horas</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Tipo de Atividade</Label>
              <Select value={logForm.tipo_atividade} onValueChange={(v) => setLogForm({ ...logForm, tipo_atividade: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(TIPO_LABELS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div><Label>Descrição</Label><Input value={logForm.descricao} onChange={(e) => setLogForm({ ...logForm, descricao: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Horas</Label><Input type="number" step="0.5" min="0.5" value={logForm.horas} onChange={(e) => setLogForm({ ...logForm, horas: e.target.value })} /></div>
              <div><Label>Data</Label><Input type="date" value={logForm.data} onChange={(e) => setLogForm({ ...logForm, data: e.target.value })} /></div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowLogDialog(false)}>Cancelar</Button>
            <Button onClick={handleCreateLog} disabled={createLog.isPending}>{createLog.isPending ? "Salvando..." : "Salvar"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Meta Dialog */}
      <Dialog open={showMetaDialog} onOpenChange={setShowMetaDialog}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Configurar Meta</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Tipo</Label>
              <Select value={metaForm.tipo} onValueChange={(v) => setMetaForm({ ...metaForm, tipo: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="horas_semana">Horas por Semana</SelectItem>
                  <SelectItem value="horas_mes">Horas por Mês</SelectItem>
                  <SelectItem value="tarefas_dia">Tarefas por Dia</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div><Label>Valor da Meta</Label><Input type="number" min="1" value={metaForm.meta_valor} onChange={(e) => setMetaForm({ ...metaForm, meta_valor: e.target.value })} /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowMetaDialog(false)}>Cancelar</Button>
            <Button onClick={handleSaveMeta} disabled={upsertMeta.isPending}>{upsertMeta.isPending ? "Salvando..." : "Salvar"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
