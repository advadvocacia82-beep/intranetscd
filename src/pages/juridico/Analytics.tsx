import { useMemo } from "react";
import { BarChart3, Scale, CheckSquare, Clock, TrendingUp, AlertTriangle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useProcessos } from "@/hooks/useProcessos";
import { useTarefas } from "@/hooks/useTarefas";
import { usePrazos } from "@/hooks/usePrazos";
import { TIPO_PROCESSO_LABELS, FASE_LABELS, STATUS_PROCESSO_LABELS } from "@/types/juridico";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from "recharts";
import { differenceInDays, parseISO, differenceInCalendarDays } from "date-fns";

const CHART_COLORS = [
  "hsl(215, 80%, 42%)", "hsl(0, 75%, 50%)", "hsl(160, 60%, 40%)",
  "hsl(35, 90%, 55%)", "hsl(215, 60%, 60%)", "hsl(0, 60%, 65%)",
  "hsl(280, 50%, 55%)", "hsl(180, 50%, 45%)", "hsl(45, 80%, 50%)",
];

export default function JuridicoAnalytics() {
  const { data: processos = [] } = useProcessos();
  const { data: tarefas = [] } = useTarefas();
  const { data: prazos = [] } = usePrazos();

  // KPIs
  const totalProcessos = processos.length;
  const emAndamento = processos.filter((p) => p.status === "em_andamento").length;
  const encerrados = processos.filter((p) => p.status === "encerrado").length;
  const tarefasPendentes = tarefas.filter((t) => t.status === "pendente" || t.status === "em_andamento").length;
  const prazosUrgentes = prazos.filter((p) => p.status === "pendente" && differenceInDays(parseISO(p.data_prazo), new Date()) <= 3).length;

  // Processes by type
  const byType = useMemo(() => {
    const counts: Record<string, number> = {};
    processos.forEach((p) => { counts[p.tipo] = (counts[p.tipo] || 0) + 1; });
    return Object.entries(counts).map(([tipo, count]) => ({
      name: TIPO_PROCESSO_LABELS[tipo as keyof typeof TIPO_PROCESSO_LABELS] || tipo,
      value: count,
    }));
  }, [processos]);

  // Processes by phase
  const byFase = useMemo(() => {
    const counts: Record<string, number> = {};
    processos.filter((p) => p.status === "em_andamento").forEach((p) => {
      counts[p.fase] = (counts[p.fase] || 0) + 1;
    });
    return Object.entries(counts).map(([fase, count]) => ({
      name: FASE_LABELS[fase as keyof typeof FASE_LABELS] || fase,
      processos: count,
    }));
  }, [processos]);

  // Success rate
  const withResult = processos.filter((p) => p.resultado);
  const favoraveis = withResult.filter((p) => p.resultado === "favoravel" || p.resultado === "parcialmente_favoravel").length;
  const taxaSucesso = withResult.length > 0 ? Math.round((favoraveis / withResult.length) * 100) : 0;

  const resultData = useMemo(() => {
    const counts: Record<string, number> = {};
    withResult.forEach((p) => { counts[p.resultado!] = (counts[p.resultado!] || 0) + 1; });
    return Object.entries(counts).map(([r, count]) => {
      const labels: Record<string, string> = { favoravel: "Favorável", desfavoravel: "Desfavorável", acordo: "Acordo", parcialmente_favoravel: "Parcial" };
      return { name: labels[r] || r, value: count };
    });
  }, [withResult]);

  // Bottlenecks - processes stuck in same phase for long
  const gargalos = useMemo(() => {
    return processos
      .filter((p) => p.status === "em_andamento")
      .map((p) => ({
        ...p,
        diasNaFase: differenceInCalendarDays(new Date(), parseISO(p.updated_at)),
      }))
      .filter((p) => p.diasNaFase > 30)
      .sort((a, b) => b.diasNaFase - a.diasNaFase)
      .slice(0, 10);
  }, [processos]);

  // Tasks by status
  const tarefasByStatus = useMemo(() => {
    const counts: Record<string, number> = {};
    tarefas.forEach((t) => { counts[t.status] = (counts[t.status] || 0) + 1; });
    const labels: Record<string, string> = { pendente: "Pendente", em_andamento: "Em Andamento", concluida: "Concluída", cancelada: "Cancelada" };
    return Object.entries(counts).map(([s, count]) => ({ name: labels[s] || s, value: count }));
  }, [tarefas]);

  return (
    <div className="space-y-6 max-w-[1400px]">
      <div>
        <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-3">
          <BarChart3 className="w-7 h-7 text-primary" />
          Analytics Processual
        </h1>
        <p className="text-sm text-muted-foreground mt-1">Indicadores de produtividade e performance jurídica</p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          { label: "Total de Processos", value: totalProcessos, icon: Scale, color: "text-primary" },
          { label: "Em Andamento", value: emAndamento, icon: TrendingUp, color: "text-blue-500" },
          { label: "Encerrados", value: encerrados, icon: CheckSquare, color: "text-green-500" },
          { label: "Tarefas Pendentes", value: tarefasPendentes, icon: CheckSquare, color: "text-yellow-500" },
          { label: "Prazos Urgentes", value: prazosUrgentes, icon: AlertTriangle, color: "text-red-500" },
        ].map(({ label, value, icon: Icon, color }) => (
          <Card key={label}>
            <CardContent className="p-4">
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs text-muted-foreground uppercase tracking-wider">{label}</p>
                <Icon className={`w-4 h-4 ${color}`} />
              </div>
              <p className="text-2xl font-bold font-display">{value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* By Type */}
        <Card>
          <CardHeader><CardTitle className="text-sm font-display">Processos por Tipo</CardTitle></CardHeader>
          <CardContent>
            {byType.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">Sem dados</p>
            ) : (
              <ResponsiveContainer width="100%" height={250}>
                <PieChart>
                  <Pie data={byType} cx="50%" cy="50%" innerRadius={50} outerRadius={90} dataKey="value" label={({ name, value }) => `${name}: ${value}`} labelLine={false}>
                    {byType.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* By Phase */}
        <Card>
          <CardHeader><CardTitle className="text-sm font-display">Processos em Andamento por Fase</CardTitle></CardHeader>
          <CardContent>
            {byFase.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">Sem dados</p>
            ) : (
              <ResponsiveContainer width="100%" height={250}>
                <BarChart data={byFase}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="processos" fill="hsl(215, 80%, 42%)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Success Rate */}
        <Card>
          <CardHeader><CardTitle className="text-sm font-display">Taxa de Sucesso</CardTitle></CardHeader>
          <CardContent>
            {resultData.length === 0 ? (
              <div className="text-center py-8">
                <p className="text-3xl font-bold font-display text-muted-foreground">—</p>
                <p className="text-sm text-muted-foreground mt-2">Nenhum processo com resultado definido</p>
              </div>
            ) : (
              <div className="flex items-center gap-6">
                <div className="text-center">
                  <p className="text-4xl font-bold font-display text-primary">{taxaSucesso}%</p>
                  <p className="text-xs text-muted-foreground mt-1">Taxa de Sucesso</p>
                </div>
                <ResponsiveContainer width="100%" height={180}>
                  <PieChart>
                    <Pie data={resultData} cx="50%" cy="50%" outerRadius={70} dataKey="value" label>
                      {resultData.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Tasks by Status */}
        <Card>
          <CardHeader><CardTitle className="text-sm font-display">Tarefas por Status</CardTitle></CardHeader>
          <CardContent>
            {tarefasByStatus.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">Sem dados</p>
            ) : (
              <ResponsiveContainer width="100%" height={250}>
                <PieChart>
                  <Pie data={tarefasByStatus} cx="50%" cy="50%" innerRadius={50} outerRadius={90} dataKey="value" label>
                    {tarefasByStatus.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Bottlenecks */}
      <Card>
        <CardHeader><CardTitle className="text-sm font-display">⚠️ Gargalos — Processos Parados há mais de 30 dias</CardTitle></CardHeader>
        <CardContent>
          {gargalos.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">Nenhum gargalo identificado ✅</p>
          ) : (
            <div className="space-y-2">
              {gargalos.map((p) => (
                <div key={p.id} className="flex items-center justify-between p-3 rounded-lg border bg-muted/30">
                  <div>
                    <p className="text-sm font-medium">{p.titulo}</p>
                    <p className="text-xs text-muted-foreground">{p.numero_processo} • {FASE_LABELS[p.fase]}</p>
                  </div>
                  <span className="text-sm font-bold text-red-500">{p.diasNaFase}d parado</span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
