import { useState } from "react";
import { motion } from "framer-motion";
import { BarChart3, TrendingUp, DollarSign, Target, AlertTriangle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCrmOportunidades } from "@/hooks/useCrmOportunidades";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, FunnelChart, Funnel, LabelList, Cell } from "recharts";
import { format, isAfter, addDays } from "date-fns";

const STATUS_ORDER = ["prospeccao", "qualificacao", "proposta_enviada", "negociacao", "ganha"];
const STATUS_LABELS: Record<string, string> = {
  prospeccao: "Prospecção",
  qualificacao: "Qualificação",
  proposta_enviada: "Proposta",
  negociacao: "Negociação",
  ganha: "Ganha",
};
const FUNNEL_COLORS = ["hsl(215, 80%, 42%)", "hsl(215, 60%, 55%)", "hsl(35, 90%, 55%)", "hsl(0, 75%, 50%)", "hsl(160, 50%, 40%)"];

export default function DashboardComercial() {
  const { oportunidades, isLoading } = useCrmOportunidades();
  const [periodo, setPeriodo] = useState("ano");

  const ganhas = oportunidades.filter((o) => o.status === "ganha");
  const totalOps = oportunidades.filter((o) => o.status !== "perdida").length;
  const taxaConversao = totalOps > 0 ? ((ganhas.length / totalOps) * 100).toFixed(1) : "0";
  const ticketMedio = ganhas.length > 0 ? ganhas.reduce((s, o) => s + (o.valor_estimado || 0), 0) / ganhas.length : 0;
  const totalPipeline = oportunidades.filter((o) => !["ganha", "perdida"].includes(o.status)).reduce((s, o) => s + (o.valor_estimado || 0), 0);

  const funnelData = STATUS_ORDER.map((status) => ({
    name: STATUS_LABELS[status],
    value: oportunidades.filter((o) => o.status === status).length,
  }));

  // Metas vs Realizado (simulated monthly data)
  const metasData = Array.from({ length: 6 }, (_, i) => ({
    mes: format(new Date(2026, i, 1), "MMM"),
    meta: 50000 + Math.random() * 30000,
    realizado: ganhas.length > 0 ? (ganhas.reduce((s, o) => s + (o.valor_estimado || 0), 0) / 6) * (0.7 + Math.random() * 0.6) : Math.random() * 40000,
  }));

  const proximasAcoes = oportunidades
    .filter((o) => o.data_fechamento_esperada && !["ganha", "perdida"].includes(o.status))
    .sort((a, b) => new Date(a.data_fechamento_esperada!).getTime() - new Date(b.data_fechamento_esperada!).getTime())
    .slice(0, 5);

  const kpis = [
    { label: "Pipeline Total", value: `R$ ${totalPipeline.toLocaleString("pt-BR", { minimumFractionDigits: 0 })}`, icon: DollarSign, color: "text-primary" },
    { label: "Taxa de Conversão", value: `${taxaConversao}%`, icon: TrendingUp, color: "text-primary" },
    { label: "Ticket Médio", value: `R$ ${ticketMedio.toLocaleString("pt-BR", { minimumFractionDigits: 0 })}`, icon: Target, color: "text-primary" },
    { label: "Oportunidades Abertas", value: String(oportunidades.filter((o) => !["ganha", "perdida"].includes(o.status)).length), icon: BarChart3, color: "text-primary" },
  ];

  if (isLoading) return <div className="p-8 text-muted-foreground">Carregando...</div>;

  return (
    <div className="max-w-[1400px] space-y-6">
      <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-4">
        <div className="p-3 rounded-xl bg-primary/10 text-primary"><BarChart3 size={24} /></div>
        <div className="flex-1">
          <h1 className="text-2xl font-display font-bold text-foreground">Dashboard Comercial</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Pipeline de vendas e métricas comerciais</p>
        </div>
        <Select value={periodo} onValueChange={setPeriodo}>
          <SelectTrigger className="w-[180px]"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="30d">Últimos 30 dias</SelectItem>
            <SelectItem value="mes">Mês Atual</SelectItem>
            <SelectItem value="ano">Ano Atual</SelectItem>
          </SelectContent>
        </Select>
      </motion.div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi, i) => (
          <motion.div key={kpi.label} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
            <Card className="bg-card border-border">
              <CardContent className="p-5 flex items-center gap-4">
                <div className="p-2.5 rounded-xl bg-primary/10"><kpi.icon size={20} className={kpi.color} /></div>
                <div>
                  <p className="text-xs text-muted-foreground">{kpi.label}</p>
                  <p className="text-xl font-bold text-foreground">{kpi.value}</p>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="bg-card border-border">
          <CardHeader><CardTitle className="text-sm">Pipeline de Vendas (Funil)</CardTitle></CardHeader>
          <CardContent className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={funnelData} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis type="number" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} />
                <YAxis dataKey="name" type="category" width={100} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} />
                <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8 }} />
                <Bar dataKey="value" radius={[0, 4, 4, 0]}>
                  {funnelData.map((_, i) => <Cell key={i} fill={FUNNEL_COLORS[i]} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="bg-card border-border">
          <CardHeader><CardTitle className="text-sm">Metas vs. Realizado</CardTitle></CardHeader>
          <CardContent className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metasData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="mes" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} />
                <YAxis tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} />
                <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8 }} />
                <Bar dataKey="meta" name="Meta" fill="hsl(var(--muted-foreground))" radius={[4, 4, 0, 0]} />
                <Bar dataKey="realizado" name="Realizado" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Alertas */}
      <Card className="bg-card border-border">
        <CardHeader><CardTitle className="text-sm flex items-center gap-2"><AlertTriangle size={16} />Próximas Ações</CardTitle></CardHeader>
        <CardContent>
          {proximasAcoes.length === 0 ? (
            <p className="text-muted-foreground text-sm">Nenhuma oportunidade com data de fechamento próxima.</p>
          ) : (
            <div className="space-y-3">
              {proximasAcoes.map((o) => (
                <div key={o.id} className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                  <div>
                    <p className="text-sm font-medium text-foreground">{o.nome}</p>
                    <p className="text-xs text-muted-foreground">{STATUS_LABELS[o.status] || o.status} · R$ {(o.valor_estimado || 0).toLocaleString("pt-BR")}</p>
                  </div>
                  <p className="text-xs text-muted-foreground">{format(new Date(o.data_fechamento_esperada!), "dd/MM/yyyy")}</p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
