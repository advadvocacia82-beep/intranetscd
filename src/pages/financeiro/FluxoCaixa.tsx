import { useState, useMemo } from "react";
import ModulePage from "@/components/layout/ModulePage";
import { DollarSign, Loader2, TrendingUp, TrendingDown, CreditCard } from "lucide-react";
import { parseISO, format, isAfter, isBefore, eachMonthOfInterval, startOfMonth, endOfMonth } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAdvboxAllTransactions } from "@/hooks/useAdvbox";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";
import FinancePeriodFilter, { type PeriodType, getPeriodRange } from "@/components/financeiro/FinancePeriodFilter";

const fmt = (v: number) => `R$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`;

export default function FluxoCaixa() {
  const { data: allData, isLoading } = useAdvboxAllTransactions();
  const transactions = allData?.data || [];

  const [period, setPeriod] = useState<PeriodType>("mes_atual");
  const [customRange, setCustomRange] = useState<{ from?: Date; to?: Date }>({});

  const range = useMemo(() => getPeriodRange(period, customRange), [period, customRange]);

  const filtered = useMemo(() => {
    return transactions.filter((t: any) => {
      const d = t.date_payment || t.date_due;
      if (!d) return false;
      const date = parseISO(d);
      return (isAfter(date, range.start) || date.getTime() === range.start.getTime()) &&
             (isBefore(date, range.end) || date.getTime() === range.end.getTime());
    });
  }, [transactions, range]);

  const stats = useMemo(() => {
    const paid = filtered.filter((t: any) => !!t.date_payment);
    const receitas = paid.filter((t: any) => t.entry_type === "income").reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0);
    const despesas = paid.filter((t: any) => t.entry_type !== "income").reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0);
    return { receitas, despesas, saldo: receitas - despesas };
  }, [filtered]);

  const chartData = useMemo(() => {
    if (!filtered.length) return [];
    const months = eachMonthOfInterval({ start: startOfMonth(range.start), end: endOfMonth(range.end) });
    return months.map((month) => {
      const mStart = startOfMonth(month);
      const mEnd = endOfMonth(month);
      const inMonth = filtered.filter((t: any) => {
        const d = t.date_payment || t.date_due;
        if (!d) return false;
        const date = parseISO(d);
        return date >= mStart && date <= mEnd;
      }).filter((t: any) => !!t.date_payment);

      const receitas = inMonth.filter((t: any) => t.entry_type === "income").reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0);
      const despesas = inMonth.filter((t: any) => t.entry_type !== "income").reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0);
      return {
        mes: format(month, "MMM/yy", { locale: ptBR }),
        Receitas: receitas,
        Despesas: despesas,
        Saldo: receitas - despesas,
      };
    });
  }, [filtered, range]);

  // Detailed paid transactions for the period
  const paidTransactions = useMemo(() => {
    return filtered
      .filter((t: any) => !!t.date_payment)
      .sort((a: any, b: any) => (b.date_payment || "").localeCompare(a.date_payment || ""));
  }, [filtered]);

  return (
    <ModulePage title="Fluxo de Caixa" description="Receitas e despesas sincronizados com ADVBOX" icon={DollarSign}>
      {isLoading && (
        <div className="flex items-center gap-2 mb-4 text-sm text-muted-foreground">
          <Loader2 className="w-4 h-4 animate-spin" /> Sincronizando com ADVBOX...
        </div>
      )}

      <FinancePeriodFilter period={period} onPeriodChange={setPeriod} customRange={customRange} onCustomRangeChange={setCustomRange} />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <Card className="rounded-2xl shadow-sm">
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-green-100 dark:bg-green-900/30"><TrendingUp className="text-green-600" size={20} /></div>
              <div>
                <p className="text-sm text-muted-foreground">Total Receitas</p>
                <p className="text-2xl font-bold text-green-600">{fmt(stats.receitas)}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="rounded-2xl shadow-sm">
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-red-100 dark:bg-red-900/30"><TrendingDown className="text-destructive" size={20} /></div>
              <div>
                <p className="text-sm text-muted-foreground">Total Despesas</p>
                <p className="text-2xl font-bold text-destructive">{fmt(stats.despesas)}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="rounded-2xl shadow-sm">
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-blue-100 dark:bg-blue-900/30"><CreditCard className="text-primary" size={20} /></div>
              <div>
                <p className="text-sm text-muted-foreground">Saldo</p>
                <p className={`text-2xl font-bold ${stats.saldo >= 0 ? "text-green-600" : "text-destructive"}`}>{fmt(stats.saldo)}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="mb-6 rounded-2xl shadow-sm">
        <CardHeader><CardTitle>Receitas vs Despesas por Mês</CardTitle></CardHeader>
        <CardContent>
          {chartData.length > 0 ? (
            <ResponsiveContainer width="100%" height={350}>
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="mes" fontSize={12} />
                <YAxis fontSize={12} />
                <Tooltip formatter={(v: number) => fmt(v)} contentStyle={{ borderRadius: 12, border: "1px solid hsl(var(--border))" }} />
                <Legend />
                <Bar dataKey="Receitas" fill="hsl(160, 60%, 40%)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Despesas" fill="hsl(0, 72%, 51%)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <p className="text-muted-foreground text-center py-12">Sem dados disponíveis no período selecionado</p>
          )}
        </CardContent>
      </Card>

      <Tabs defaultValue="resumo">
        <TabsList className="mb-4">
          <TabsTrigger value="resumo">Resumo Mensal</TabsTrigger>
          <TabsTrigger value="detalhes">Detalhamento ({paidTransactions.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="resumo">
          <Card className="rounded-2xl shadow-sm">
            <CardHeader><CardTitle>Detalhamento Mensal</CardTitle></CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Mês</TableHead>
                    <TableHead className="text-right">Receitas</TableHead>
                    <TableHead className="text-right">Despesas</TableHead>
                    <TableHead className="text-right">Saldo</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {chartData.length === 0 ? (
                    <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground py-8">Sem dados no período</TableCell></TableRow>
                  ) : chartData.map((row) => (
                    <TableRow key={row.mes}>
                      <TableCell className="font-medium">{row.mes}</TableCell>
                      <TableCell className="text-right text-green-600">{fmt(row.Receitas)}</TableCell>
                      <TableCell className="text-right text-destructive">{fmt(row.Despesas)}</TableCell>
                      <TableCell className={`text-right font-semibold ${row.Saldo >= 0 ? "text-green-600" : "text-destructive"}`}>{fmt(row.Saldo)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="detalhes">
          <Card className="rounded-2xl shadow-sm">
            <CardHeader><CardTitle>Movimentações Realizadas</CardTitle></CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Data Pgto</TableHead>
                    <TableHead>Cliente / Fornecedor</TableHead>
                    <TableHead>Descrição</TableHead>
                    <TableHead>Categoria</TableHead>
                    <TableHead>Banco</TableHead>
                    <TableHead>Tipo</TableHead>
                    <TableHead className="text-right">Valor</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paidTransactions.length === 0 ? (
                    <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground py-8">Sem movimentações no período</TableCell></TableRow>
                  ) : paidTransactions.slice(0, 100).map((t: any) => (
                    <TableRow key={t.id}>
                      <TableCell className="text-sm">{t.date_payment ? format(parseISO(t.date_payment), "dd/MM/yyyy") : "—"}</TableCell>
                      <TableCell className="font-medium text-sm">{t.name || t.responsible || "—"}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{t.description || "—"}</TableCell>
                      <TableCell className="text-sm">{t.category || "—"}</TableCell>
                      <TableCell className="text-sm">{t.debit_bank || t.credit_bank || "—"}</TableCell>
                      <TableCell>
                        <Badge variant={t.entry_type === "income" ? "default" : "destructive"} className="text-xs">
                          {t.entry_type === "income" ? "Receita" : "Despesa"}
                        </Badge>
                      </TableCell>
                      <TableCell className={`text-right font-mono ${t.entry_type === "income" ? "text-green-600" : "text-destructive"}`}>
                        {t.entry_type === "income" ? "+" : "-"}{fmt(Number(t.amount) || 0)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {paidTransactions.length > 100 && (
                <p className="text-xs text-center text-muted-foreground py-2">Mostrando 100 de {paidTransactions.length}</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </ModulePage>
  );
}
