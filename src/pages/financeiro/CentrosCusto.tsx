import { useState, useMemo } from "react";
import ModulePage from "@/components/layout/ModulePage";
import ManualHelpButton from "@/components/help/ManualHelpButton";

import HowToUseCard from "@/components/financeiro/HowToUseCard";
import { DollarSign, Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAdvboxAllTransactions } from "@/hooks/useAdvbox";
import { parseISO, isAfter, isBefore } from "date-fns";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from "recharts";
import FinancePeriodFilter, { type PeriodType, getPeriodRange } from "@/components/financeiro/FinancePeriodFilter";

const COLORS = ["hsl(215,80%,42%)", "hsl(160,60%,40%)", "hsl(0,72%,51%)", "hsl(45,80%,50%)", "hsl(280,60%,50%)", "hsl(30,80%,50%)", "hsl(190,70%,45%)", "hsl(340,60%,50%)"];
const fmt = (v: number) => `R$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`;

export default function CentrosCusto() {
  const { data: advboxData, isLoading } = useAdvboxAllTransactions();
  const transactions = advboxData?.data || [];

  const [period, setPeriod] = useState<PeriodType>("mes_atual");
  const [customRange, setCustomRange] = useState<{ from?: Date; to?: Date }>({});

  const range = useMemo(() => getPeriodRange(period, customRange), [period, customRange]);

  // Group ALL transactions by cost_center field from ADVBOX
  const expensesByCenter = useMemo(() => {
    const map: Record<string, { name: string; totalDespesa: number; totalReceita: number; count: number }> = {};

    transactions
      .filter((t: any) => {
        const d = t.date_payment || t.date_due;
        if (!d) return false;
        const date = parseISO(d);
        return (isAfter(date, range.start) || date.getTime() === range.start.getTime()) &&
               (isBefore(date, range.end) || date.getTime() === range.end.getTime());
      })
      .forEach((t: any) => {
        const cc = t.cost_center || "Sem centro de custo";
        if (!map[cc]) map[cc] = { name: cc, totalDespesa: 0, totalReceita: 0, count: 0 };
        const amt = Number(t.amount) || 0;
        if (t.entry_type === "income") map[cc].totalReceita += amt;
        else map[cc].totalDespesa += amt;
        map[cc].count++;
      });

    return Object.values(map).sort((a, b) => (b.totalDespesa + b.totalReceita) - (a.totalDespesa + a.totalReceita));
  }, [transactions, range]);

  const totalDespesas = expensesByCenter.reduce((s, e) => s + e.totalDespesa, 0);
  const totalReceitas = expensesByCenter.reduce((s, e) => s + e.totalReceita, 0);
  const totalGeral = totalReceitas + totalDespesas;

  const pieData = expensesByCenter.map((e) => ({ name: e.name, value: e.totalDespesa + e.totalReceita })).filter(d => d.value > 0);

  return (
    <ModulePage title="Centros de Custo" description="Agrupamento por centro de custo da ADVBOX" icon={DollarSign} headerAction={<ManualHelpButton section="fin-config" />}>
      <HowToUseCard
        title="Como usar — Centros de Custo"
        bullets={[
          "Agrupa receitas e despesas pelo centro de custo que veio do ADVBox.",
          "Os KPIs do topo mostram total de receitas, despesas e quantidade de centros no período.",
          "Use o filtro de período para comparar a distribuição mês a mês.",
          "O gráfico mostra o peso de cada centro no total movimentado.",
        ]}
      />
      {isLoading && (
        <div className="flex items-center gap-2 mb-4 text-sm text-muted-foreground">
          <Loader2 className="w-4 h-4 animate-spin" /> Sincronizando com ADVBOX...
        </div>
      )}

      <FinancePeriodFilter period={period} onPeriodChange={setPeriod} customRange={customRange} onCustomRangeChange={setCustomRange} />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <Card className="rounded-2xl shadow-sm">
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">Total Receitas</p>
            <p className="text-2xl font-bold text-green-600">{fmt(totalReceitas)}</p>
          </CardContent>
        </Card>
        <Card className="rounded-2xl shadow-sm">
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">Total Despesas</p>
            <p className="text-2xl font-bold text-destructive">{fmt(totalDespesas)}</p>
          </CardContent>
        </Card>
        <Card className="rounded-2xl shadow-sm">
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">Centros de Custo</p>
            <p className="text-2xl font-bold">{expensesByCenter.length}</p>
            <p className="text-xs text-muted-foreground mt-1">{expensesByCenter.reduce((s, e) => s + e.count, 0)} lançamentos</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <Card className="rounded-2xl shadow-sm">
          <CardHeader><CardTitle>Distribuição por Centro</CardTitle></CardHeader>
          <CardContent>
            {pieData.length > 0 ? (
              <ResponsiveContainer width="100%" height={300}>
                <PieChart>
                  <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={100} label={({ name, percent }) => `${name.substring(0, 18)} (${(percent * 100).toFixed(0)}%)`}>
                    {pieData.map((_, idx) => <Cell key={idx} fill={COLORS[idx % COLORS.length]} />)}
                  </Pie>
                  <Tooltip formatter={(v: number) => fmt(v)} />
                </PieChart>
              </ResponsiveContainer>
            ) : <p className="text-muted-foreground text-center py-12">Sem dados no período</p>}
          </CardContent>
        </Card>
      </div>

      <Card className="rounded-2xl shadow-sm">
        <CardHeader><CardTitle>Detalhamento por Centro de Custo</CardTitle></CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Centro de Custo</TableHead>
                <TableHead className="text-right">Lançamentos</TableHead>
                <TableHead className="text-right">Receitas</TableHead>
                <TableHead className="text-right">Despesas</TableHead>
                <TableHead className="text-right">Saldo</TableHead>
                <TableHead className="text-right">% do Total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {expensesByCenter.length === 0 ? (
                <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-8">Nenhum dado no período</TableCell></TableRow>
              ) : expensesByCenter.map((e) => {
                const saldo = e.totalReceita - e.totalDespesa;
                const total = e.totalReceita + e.totalDespesa;
                return (
                  <TableRow key={e.name}>
                    <TableCell className="font-medium">{e.name}</TableCell>
                    <TableCell className="text-right">{e.count}</TableCell>
                    <TableCell className="text-right text-green-600 font-mono">{fmt(e.totalReceita)}</TableCell>
                    <TableCell className="text-right text-destructive font-mono">{fmt(e.totalDespesa)}</TableCell>
                    <TableCell className={`text-right font-mono font-semibold ${saldo >= 0 ? "text-green-600" : "text-destructive"}`}>{fmt(saldo)}</TableCell>
                    <TableCell className="text-right text-muted-foreground">{totalGeral > 0 ? ((total / totalGeral) * 100).toFixed(1) : 0}%</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </ModulePage>
  );
}
