import { useMemo } from "react";
import { motion } from "framer-motion";
import { LayoutDashboard, DollarSign, Scale, TrendingUp, RefreshCw } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAdvboxAllLawsuits, useAdvboxAllTransactions, useAdvboxCustomers } from "@/hooks/useAdvbox";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend, BarChart, Bar } from "recharts";
import { format, parseISO, subMonths, startOfMonth } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { useQueryClient } from "@tanstack/react-query";

const PIE_COLORS = ["hsl(215, 80%, 42%)", "hsl(0, 75%, 50%)", "hsl(160, 50%, 40%)", "hsl(35, 90%, 55%)", "hsl(280, 60%, 50%)"];

export default function DashboardExecutivo() {
  const { data: lawsuitsData, isLoading: loadingLawsuits } = useAdvboxAllLawsuits();
  const { data: transData, isLoading: loadingTrans } = useAdvboxAllTransactions();
  const { data: customersData, isLoading: loadingCustomers } = useAdvboxCustomers({ limit: "500" });
  const queryClient = useQueryClient();

  const lawsuits = lawsuitsData?.data || [];
  const transactions = transData?.data || [];
  const totalCustomers = customersData?.totalCount || (customersData?.data || []).length;
  const totalLawsuits = lawsuitsData?.totalCount || lawsuits.length;

  const isLoading = loadingLawsuits || loadingTrans || loadingCustomers;

  console.log("Dashboard Executivo - Processos:", lawsuits.length, "Transações:", transactions.length, "Clientes:", totalCustomers);

  // Financial KPIs from real transactions
  const financialStats = useMemo(() => {
    const paid = transactions.filter((t: any) => !!t.date_payment);
    const receitas = paid.filter((t: any) => t.entry_type === "income").reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0);
    const despesas = paid.filter((t: any) => t.entry_type !== "income").reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0);
    return { receitas, despesas, lucro: receitas - despesas };
  }, [transactions]);

  // Process stats
  const processosAtivos = useMemo(() => lawsuits.filter((l: any) => !l.status_closure).length, [lawsuits]);
  const processosInativos = useMemo(() => lawsuits.filter((l: any) => !!l.status_closure).length, [lawsuits]);

  // Distribution by type/area
  const byType = useMemo(() => {
    const map: Record<string, number> = {};
    lawsuits.forEach((l: any) => {
      const t = l.type || "Não definido";
      map[t] = (map[t] || 0) + 1;
    });
    return Object.entries(map)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, value]) => ({ name, value }));
  }, [lawsuits]);

  // Monthly revenue/expenses from real transactions (last 6 months)
  const evolucaoMensal = useMemo(() => {
    const now = new Date();
    const months: Record<string, { receita: number; despesa: number }> = {};
    for (let i = 5; i >= 0; i--) {
      const d = subMonths(now, i);
      months[format(d, "yyyy-MM")] = { receita: 0, despesa: 0 };
    }
    transactions.forEach((t: any) => {
      if (!t.date_payment) return;
      const key = format(parseISO(t.date_payment), "yyyy-MM");
      if (!(key in months)) return;
      const amount = Number(t.amount) || 0;
      if (t.entry_type === "income") months[key].receita += amount;
      else months[key].despesa += amount;
    });
    return Object.entries(months).map(([key, vals]) => ({
      mes: format(parseISO(key + "-01"), "MMM", { locale: ptBR }),
      ...vals,
    }));
  }, [transactions]);

  // Lawsuits by month (last 6 months)
  const lawsuitsByMonth = useMemo(() => {
    const now = new Date();
    const months: Record<string, number> = {};
    for (let i = 5; i >= 0; i--) {
      const d = subMonths(now, i);
      months[format(d, "yyyy-MM")] = 0;
    }
    lawsuits.forEach((l: any) => {
      const created = l.created_at || l.date_created;
      if (!created) return;
      const key = format(parseISO(created), "yyyy-MM");
      if (key in months) months[key]++;
    });
    return Object.entries(months).map(([key, count]) => ({
      mes: format(parseISO(key + "-01"), "MMM", { locale: ptBR }),
      processos: count,
    }));
  }, [lawsuits]);

  const fmtBRL = (v: number) => `R$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`;

  const handleRefresh = () => {
    queryClient.invalidateQueries({ queryKey: ["advbox"] });
  };

  return (
    <div className="max-w-[1400px] space-y-6">
      <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-4">
        <div className="p-3 rounded-xl bg-primary/10 text-primary"><LayoutDashboard size={24} /></div>
        <div className="flex-1">
          <h1 className="text-2xl font-display font-bold text-foreground">Dashboard Executivo</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Visão 360° do escritório — dados reais do ADVBOX</p>
        </div>
        <Button variant="outline" size="sm" onClick={handleRefresh} className="gap-2">
          <RefreshCw size={14} /> Atualizar
        </Button>
      </motion.div>

      {/* Financeiro */}
      <div>
        <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-3 flex items-center gap-2"><DollarSign size={14} />Financeiro</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
          {[
            { label: "Receita Total", value: fmtBRL(financialStats.receitas), color: "text-primary" },
            { label: "Despesa Total", value: fmtBRL(financialStats.despesas), color: "text-destructive" },
            { label: "Lucro Líquido", value: fmtBRL(financialStats.lucro), color: financialStats.lucro >= 0 ? "text-primary" : "text-destructive" },
          ].map((k) => (
            <Card key={k.label} className="bg-card border-border">
              <CardContent className="p-5">
                <p className="text-xs text-muted-foreground">{k.label}</p>
                {isLoading ? <Skeleton className="h-7 w-24 mt-1" /> : <p className={`text-xl font-bold ${k.color}`}>{k.value}</p>}
              </CardContent>
            </Card>
          ))}
        </div>
        <Card className="bg-card border-border">
          <CardHeader><CardTitle className="text-sm">Evolução Mensal (Receita vs Despesa)</CardTitle></CardHeader>
          <CardContent className="h-[280px]">
            {isLoading ? (
              <Skeleton className="h-[250px] w-full" />
            ) : (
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
            )}
          </CardContent>
        </Card>
      </div>

      {/* Processual + Comercial */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div>
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-3 flex items-center gap-2"><Scale size={14} />Processual</h2>
          <div className="grid grid-cols-3 gap-4 mb-4">
            <Card className="bg-card border-border"><CardContent className="p-5"><p className="text-xs text-muted-foreground">Total</p>{isLoading ? <Skeleton className="h-7 w-12 mt-1" /> : <p className="text-xl font-bold text-foreground">{totalLawsuits}</p>}</CardContent></Card>
            <Card className="bg-card border-border"><CardContent className="p-5"><p className="text-xs text-muted-foreground">Ativos</p>{isLoading ? <Skeleton className="h-7 w-12 mt-1" /> : <p className="text-xl font-bold text-foreground">{processosAtivos}</p>}</CardContent></Card>
            <Card className="bg-card border-border"><CardContent className="p-5"><p className="text-xs text-muted-foreground">Finalizados</p>{isLoading ? <Skeleton className="h-7 w-12 mt-1" /> : <p className="text-xl font-bold text-foreground">{processosInativos}</p>}</CardContent></Card>
          </div>
          <Card className="bg-card border-border">
            <CardHeader><CardTitle className="text-sm">Distribuição por Área</CardTitle></CardHeader>
            <CardContent className="h-[250px]">
              {isLoading ? (
                <Skeleton className="h-[220px] w-full" />
              ) : byType.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-8">Sem dados disponíveis</p>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={byType} cx="50%" cy="50%" outerRadius={90} dataKey="value" label={({ name, value }) => `${name}: ${value}`}>
                      {byType.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                    </Pie>
                    <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8 }} />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>
        </div>

        <div>
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-3 flex items-center gap-2"><TrendingUp size={14} />Comercial</h2>
          <div className="grid grid-cols-2 gap-4 mb-4">
            <Card className="bg-card border-border"><CardContent className="p-5"><p className="text-xs text-muted-foreground">Total Clientes</p>{isLoading ? <Skeleton className="h-7 w-12 mt-1" /> : <p className="text-xl font-bold text-foreground">{totalCustomers}</p>}</CardContent></Card>
            <Card className="bg-card border-border"><CardContent className="p-5"><p className="text-xs text-muted-foreground">Total Processos</p>{isLoading ? <Skeleton className="h-7 w-12 mt-1" /> : <p className="text-xl font-bold text-foreground">{totalLawsuits}</p>}</CardContent></Card>
          </div>
          <Card className="bg-card border-border">
            <CardHeader><CardTitle className="text-sm">Novos Processos por Mês</CardTitle></CardHeader>
            <CardContent className="h-[250px]">
              {isLoading ? (
                <Skeleton className="h-[220px] w-full" />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={lawsuitsByMonth}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="mes" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} />
                    <YAxis tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} allowDecimals={false} />
                    <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8 }} />
                    <Bar dataKey="processos" name="Processos" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
