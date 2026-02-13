import { useState } from "react";
import { motion } from "framer-motion";
import { LayoutDashboard, DollarSign, Scale, TrendingUp, Users } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useProcessos } from "@/hooks/useProcessos";
import { useCrmClientes } from "@/hooks/useCrmClientes";
import { useCrmOportunidades } from "@/hooks/useCrmOportunidades";
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from "recharts";
import { format } from "date-fns";

const PIE_COLORS = ["hsl(215, 80%, 42%)", "hsl(0, 75%, 50%)", "hsl(160, 50%, 40%)", "hsl(35, 90%, 55%)"];

export default function DashboardExecutivo() {
  const processosQuery = useProcessos();
  const processos = (processosQuery as any).data || [];
  const { clientes } = useCrmClientes();
  const { oportunidades } = useCrmOportunidades();
  const [periodo, setPeriodo] = useState("ano");

  const processosAtivos = processos.filter((p) => p.status === "em_andamento").length;
  const processosEncerrados = processos.filter((p) => p.status === "encerrado").length;
  const clientesAtivos = clientes.filter((c) => c.status === "ativo").length;
  const opsAbertas = oportunidades.filter((o) => !["ganha", "perdida"].includes(o.status)).length;
  const totalPipeline = oportunidades.filter((o) => !["ganha", "perdida"].includes(o.status)).reduce((s, o) => s + (o.valor_estimado || 0), 0);
  const totalGanho = oportunidades.filter((o) => o.status === "ganha").reduce((s, o) => s + (o.valor_estimado || 0), 0);

  // Simulated financial data
  const receitaTotal = totalGanho || 185000;
  const despesaTotal = receitaTotal * 0.4;
  const lucroLiquido = receitaTotal - despesaTotal;

  const evolucaoMensal = Array.from({ length: 6 }, (_, i) => ({
    mes: format(new Date(2026, i, 1), "MMM"),
    receita: (receitaTotal / 6) * (0.8 + Math.random() * 0.4),
    despesa: (despesaTotal / 6) * (0.8 + Math.random() * 0.4),
  }));

  const statusProcessos = [
    { name: "Em Andamento", value: processosAtivos },
    { name: "Suspenso", value: processos.filter((p) => p.status === "suspenso").length },
    { name: "Encerrado", value: processosEncerrados },
    { name: "Arquivado", value: processos.filter((p) => p.status === "arquivado").length },
  ].filter((s) => s.value > 0);

  const opsNovas = Array.from({ length: 6 }, (_, i) => ({
    mes: format(new Date(2026, i, 1), "MMM"),
    novas: Math.max(1, Math.floor(oportunidades.length / 6 * (0.5 + Math.random()))),
  }));

  // Simulated RH data
  const rhDistribuicao = [
    { name: "Jurídico", value: 8 },
    { name: "Administrativo", value: 3 },
    { name: "Estagiários", value: 4 },
    { name: "TI", value: 2 },
  ];

  const fmtBRL = (v: number) => `R$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 0 })}`;

  return (
    <div className="max-w-[1400px] space-y-6">
      <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-4">
        <div className="p-3 rounded-xl bg-primary/10 text-primary"><LayoutDashboard size={24} /></div>
        <div className="flex-1">
          <h1 className="text-2xl font-display font-bold text-foreground">Dashboard Executivo</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Visão 360° do escritório</p>
        </div>
        <Select value={periodo} onValueChange={setPeriodo}>
          <SelectTrigger className="w-[180px]"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="trimestre">Trimestre</SelectItem>
            <SelectItem value="ano">Ano Atual</SelectItem>
          </SelectContent>
        </Select>
      </motion.div>

      {/* Financeiro */}
      <div>
        <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-3 flex items-center gap-2"><DollarSign size={14} />Financeiro</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
          {[
            { label: "Receita Total", value: fmtBRL(receitaTotal), color: "text-primary" },
            { label: "Despesa Total", value: fmtBRL(despesaTotal), color: "text-destructive" },
            { label: "Lucro Líquido", value: fmtBRL(lucroLiquido), color: "text-primary" },
          ].map((k) => (
            <Card key={k.label} className="bg-card border-border">
              <CardContent className="p-5">
                <p className="text-xs text-muted-foreground">{k.label}</p>
                <p className={`text-xl font-bold ${k.color}`}>{k.value}</p>
              </CardContent>
            </Card>
          ))}
        </div>
        <Card className="bg-card border-border">
          <CardHeader><CardTitle className="text-sm">Evolução Mensal</CardTitle></CardHeader>
          <CardContent className="h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={evolucaoMensal}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="mes" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} />
                <YAxis tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} />
                <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8 }} />
                <Line type="monotone" dataKey="receita" name="Receita" stroke="hsl(var(--primary))" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="despesa" name="Despesa" stroke="hsl(var(--destructive))" strokeWidth={2} dot={false} />
                <Legend />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Processual + Comercial */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div>
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-3 flex items-center gap-2"><Scale size={14} />Processual</h2>
          <div className="grid grid-cols-2 gap-4 mb-4">
            <Card className="bg-card border-border"><CardContent className="p-5"><p className="text-xs text-muted-foreground">Ativos</p><p className="text-xl font-bold text-foreground">{processosAtivos}</p></CardContent></Card>
            <Card className="bg-card border-border"><CardContent className="p-5"><p className="text-xs text-muted-foreground">Encerrados</p><p className="text-xl font-bold text-foreground">{processosEncerrados}</p></CardContent></Card>
          </div>
          <Card className="bg-card border-border">
            <CardHeader><CardTitle className="text-sm">Status dos Processos</CardTitle></CardHeader>
            <CardContent className="h-[250px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={statusProcessos} cx="50%" cy="50%" outerRadius={90} dataKey="value" label={({ name, value }) => `${name}: ${value}`}>
                    {statusProcessos.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                  </Pie>
                  <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8 }} />
                </PieChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>

        <div>
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-3 flex items-center gap-2"><TrendingUp size={14} />Comercial</h2>
          <div className="grid grid-cols-3 gap-4 mb-4">
            <Card className="bg-card border-border"><CardContent className="p-5"><p className="text-xs text-muted-foreground">Clientes</p><p className="text-xl font-bold text-foreground">{clientesAtivos}</p></CardContent></Card>
            <Card className="bg-card border-border"><CardContent className="p-5"><p className="text-xs text-muted-foreground">Ops. Abertas</p><p className="text-xl font-bold text-foreground">{opsAbertas}</p></CardContent></Card>
            <Card className="bg-card border-border"><CardContent className="p-5"><p className="text-xs text-muted-foreground">Pipeline</p><p className="text-lg font-bold text-foreground">{fmtBRL(totalPipeline)}</p></CardContent></Card>
          </div>
          <Card className="bg-card border-border">
            <CardHeader><CardTitle className="text-sm">Novas Oportunidades/Mês</CardTitle></CardHeader>
            <CardContent className="h-[250px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={opsNovas}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="mes" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} />
                  <YAxis tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} />
                  <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8 }} />
                  <Bar dataKey="novas" name="Novas" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* RH */}
      <div>
        <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-3 flex items-center gap-2"><Users size={14} />Recursos Humanos</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
          <Card className="bg-card border-border"><CardContent className="p-5"><p className="text-xs text-muted-foreground">Total Colaboradores</p><p className="text-xl font-bold text-foreground">17</p></CardContent></Card>
          <Card className="bg-card border-border"><CardContent className="p-5"><p className="text-xs text-muted-foreground">Contratações (mês)</p><p className="text-xl font-bold text-foreground">2</p></CardContent></Card>
          <Card className="bg-card border-border"><CardContent className="p-5"><p className="text-xs text-muted-foreground">Turnover</p><p className="text-xl font-bold text-foreground">5.8%</p></CardContent></Card>
        </div>
        <Card className="bg-card border-border">
          <CardHeader><CardTitle className="text-sm">Distribuição por Área</CardTitle></CardHeader>
          <CardContent className="h-[250px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={rhDistribuicao} cx="50%" cy="50%" outerRadius={90} dataKey="value" label={({ name, value }) => `${name}: ${value}`}>
                  {rhDistribuicao.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                </Pie>
                <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8 }} />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
