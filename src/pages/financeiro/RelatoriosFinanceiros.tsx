import { useState, useMemo } from "react";
import ModulePage from "@/components/layout/ModulePage";
import { BarChart3, Download, TrendingUp, TrendingDown, DollarSign, Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAdvboxAllTransactions } from "@/hooks/useAdvbox";
import { useContasFinanceiras } from "@/hooks/useFinanceiro";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, LineChart, Line, PieChart, Pie, Cell } from "recharts";
import { format, parseISO, isAfter, isBefore, eachMonthOfInterval, startOfMonth, endOfMonth } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";
import FinancePeriodFilter, { type PeriodType, getPeriodRange } from "@/components/financeiro/FinancePeriodFilter";

const COLORS = ["hsl(160,60%,40%)", "hsl(0,72%,51%)", "hsl(215,80%,42%)", "hsl(45,80%,50%)", "hsl(280,60%,50%)"];
const fmt = (v: number) => `R$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`;

export default function RelatoriosFinanceiros() {
  const { data: advboxData, isLoading } = useAdvboxAllTransactions();
  const { data: contasLocal } = useContasFinanceiras();
  const transactions = advboxData?.data || [];

  const [period, setPeriod] = useState<PeriodType>("mes_atual");
  const [customRange, setCustomRange] = useState<{ from?: Date; to?: Date }>({});

  const range = useMemo(() => getPeriodRange(period, customRange), [period, customRange]);

  // Filter ADVBOX transactions by period
  const filtered = useMemo(() => {
    return transactions.filter((t: any) => {
      const d = t.date_payment || t.date_due;
      if (!d) return false;
      const date = parseISO(d);
      return (isAfter(date, range.start) || date.getTime() === range.start.getTime()) &&
             (isBefore(date, range.end) || date.getTime() === range.end.getTime());
    });
  }, [transactions, range]);

  const months = useMemo(() => eachMonthOfInterval({ start: startOfMonth(range.start), end: endOfMonth(range.end) }), [range]);

  // DRE data
  const dreData = useMemo(() => {
    return months.map((month) => {
      const mStart = startOfMonth(month);
      const mEnd = endOfMonth(month);
      const inMonth = filtered.filter((t: any) => {
        const d = t.date_payment || t.date_due;
        if (!d) return false;
        const date = parseISO(d);
        return date >= mStart && date <= mEnd;
      });
      const receitas = inMonth.filter((t: any) => t.entry_type === "income").reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0);
      const despesas = inMonth.filter((t: any) => t.entry_type !== "income").reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0);
      return { mes: format(month, "MMM/yy", { locale: ptBR }), Receitas: receitas, Despesas: despesas, Resultado: receitas - despesas };
    });
  }, [filtered, months]);

  // Fluxo de Caixa (acumulado, apenas pagos)
  const fluxoCaixaData = useMemo(() => {
    let saldo = 0;
    return months.map((month) => {
      const mStart = startOfMonth(month);
      const mEnd = endOfMonth(month);
      const inMonth = filtered.filter((t: any) => {
        if (!t.date_payment) return false;
        const date = parseISO(t.date_payment);
        return date >= mStart && date <= mEnd;
      });
      const entradas = inMonth.filter((t: any) => t.entry_type === "income").reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0);
      const saidas = inMonth.filter((t: any) => t.entry_type !== "income").reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0);
      saldo += entradas - saidas;
      return { mes: format(month, "MMM/yy", { locale: ptBR }), Entradas: entradas, Saídas: saidas, Saldo: saldo };
    });
  }, [filtered, months]);

  // Indicadores
  const todayStr = format(new Date(), "yyyy-MM-dd");
  const indicadores = useMemo(() => {
    const totalReceitas = filtered.filter((t: any) => t.entry_type === "income").reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0);
    const totalDespesas = filtered.filter((t: any) => t.entry_type !== "income").reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0);
    const vencidas = filtered.filter((t: any) => !t.date_payment && t.date_due && t.date_due < todayStr && t.entry_type === "income").reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0);
    const receitasCount = filtered.filter((t: any) => t.entry_type === "income").length;
    return {
      totalReceitas,
      totalDespesas,
      margemLiquida: totalReceitas > 0 ? ((totalReceitas - totalDespesas) / totalReceitas * 100) : 0,
      inadimplencia: totalReceitas > 0 ? (vencidas / totalReceitas * 100) : 0,
      ticketMedio: receitasCount > 0 ? totalReceitas / receitasCount : 0,
    };
  }, [filtered, todayStr]);

  // Categorias
  const categoriasData = useMemo(() => {
    const map: Record<string, number> = {};
    filtered.filter((t: any) => t.entry_type !== "income").forEach((t: any) => {
      const cat = t.category || t.responsible || "Outros";
      map[cat] = (map[cat] || 0) + (Number(t.amount) || 0);
    });
    return Object.entries(map).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 5);
  }, [filtered]);

  // Balanço
  const balanco = useMemo(() => {
    const paid = filtered.filter((t: any) => !!t.date_payment);
    const recebido = paid.filter((t: any) => t.entry_type === "income").reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0);
    const pago = paid.filter((t: any) => t.entry_type !== "income").reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0);
    const aReceber = filtered.filter((t: any) => !t.date_payment && t.entry_type === "income").reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0);
    const aPagar = filtered.filter((t: any) => !t.date_payment && t.entry_type !== "income").reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0);
    return { recebido, pago, aReceber, aPagar, totalAtivo: recebido + aReceber, totalPassivo: pago + aPagar };
  }, [filtered]);

  const exportCSV = (data: any[], filename: string) => {
    if (!data.length) return;
    const headers = Object.keys(data[0]).join(",");
    const rows = data.map((r) => Object.values(r).join(",")).join("\n");
    const blob = new Blob([headers + "\n" + rows], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = `${filename}.csv`; a.click();
    URL.revokeObjectURL(url);
    toast.success("Relatório exportado!");
  };

  return (
    <ModulePage title="Relatórios Financeiros" description="Análise financeira detalhada com dados ADVBOX" icon={BarChart3}>
      {isLoading && (
        <div className="flex items-center gap-2 mb-4 text-sm text-muted-foreground">
          <Loader2 className="w-4 h-4 animate-spin" /> Sincronizando com ADVBOX...
        </div>
      )}

      <FinancePeriodFilter period={period} onPeriodChange={setPeriod} customRange={customRange} onCustomRangeChange={setCustomRange} />

      <Tabs defaultValue="dre">
        <TabsList className="mb-4">
          <TabsTrigger value="dre">DRE</TabsTrigger>
          <TabsTrigger value="fluxo">Fluxo de Caixa</TabsTrigger>
          <TabsTrigger value="indicadores">Indicadores</TabsTrigger>
          <TabsTrigger value="balanco">Balanço</TabsTrigger>
        </TabsList>

        <TabsContent value="dre">
          <Card className="rounded-2xl shadow-sm">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Demonstrativo de Resultado (DRE)</CardTitle>
              <Button variant="outline" size="sm" onClick={() => exportCSV(dreData, "dre")}><Download size={16} className="mr-2" />Exportar</Button>
            </CardHeader>
            <CardContent>
              {dreData.some((d) => d.Receitas > 0 || d.Despesas > 0) ? (
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={dreData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="mes" fontSize={12} />
                    <YAxis fontSize={12} />
                    <Tooltip formatter={(v: number) => fmt(v)} contentStyle={{ borderRadius: 12, border: "1px solid hsl(var(--border))" }} />
                    <Legend />
                    <Bar dataKey="Receitas" fill="hsl(160,60%,40%)" radius={[4,4,0,0]} />
                    <Bar dataKey="Despesas" fill="hsl(0,72%,51%)" radius={[4,4,0,0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : <p className="text-muted-foreground text-center py-12">Sem dados no período</p>}
              <Table className="mt-4">
                <TableHeader>
                  <TableRow><TableHead>Mês</TableHead><TableHead className="text-right">Receitas</TableHead><TableHead className="text-right">Despesas</TableHead><TableHead className="text-right">Resultado</TableHead></TableRow>
                </TableHeader>
                <TableBody>
                  {dreData.map((row) => (
                    <TableRow key={row.mes}>
                      <TableCell className="font-medium">{row.mes}</TableCell>
                      <TableCell className="text-right text-green-600">{fmt(row.Receitas)}</TableCell>
                      <TableCell className="text-right text-destructive">{fmt(row.Despesas)}</TableCell>
                      <TableCell className={`text-right font-bold ${row.Resultado >= 0 ? "text-green-600" : "text-destructive"}`}>{fmt(row.Resultado)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="fluxo">
          <Card className="rounded-2xl shadow-sm">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Fluxo de Caixa Acumulado</CardTitle>
              <Button variant="outline" size="sm" onClick={() => exportCSV(fluxoCaixaData, "fluxo-caixa")}><Download size={16} className="mr-2" />Exportar</Button>
            </CardHeader>
            <CardContent>
              {fluxoCaixaData.some((d) => d.Entradas > 0 || d.Saídas > 0) ? (
                <ResponsiveContainer width="100%" height={300}>
                  <LineChart data={fluxoCaixaData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="mes" fontSize={12} />
                    <YAxis fontSize={12} />
                    <Tooltip formatter={(v: number) => fmt(v)} contentStyle={{ borderRadius: 12, border: "1px solid hsl(var(--border))" }} />
                    <Legend />
                    <Line type="monotone" dataKey="Entradas" stroke="hsl(160,60%,40%)" strokeWidth={2} />
                    <Line type="monotone" dataKey="Saídas" stroke="hsl(0,72%,51%)" strokeWidth={2} />
                    <Line type="monotone" dataKey="Saldo" stroke="hsl(215,80%,42%)" strokeWidth={2} dot={{ r: 4 }} />
                  </LineChart>
                </ResponsiveContainer>
              ) : <p className="text-muted-foreground text-center py-12">Sem dados no período</p>}
              <Table className="mt-4">
                <TableHeader>
                  <TableRow><TableHead>Mês</TableHead><TableHead className="text-right">Entradas</TableHead><TableHead className="text-right">Saídas</TableHead><TableHead className="text-right">Saldo</TableHead></TableRow>
                </TableHeader>
                <TableBody>
                  {fluxoCaixaData.map((row) => (
                    <TableRow key={row.mes}>
                      <TableCell className="font-medium">{row.mes}</TableCell>
                      <TableCell className="text-right text-green-600">{fmt(row.Entradas)}</TableCell>
                      <TableCell className="text-right text-destructive">{fmt(row.Saídas)}</TableCell>
                      <TableCell className={`text-right font-bold ${row.Saldo >= 0 ? "text-green-600" : "text-destructive"}`}>{fmt(row.Saldo)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="indicadores">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
            <Card className="rounded-2xl shadow-sm"><CardContent className="pt-6"><div className="flex items-center gap-3"><div className="p-2 rounded-lg bg-green-100 dark:bg-green-900/30"><TrendingUp className="text-green-600" size={20} /></div><div><p className="text-sm text-muted-foreground">Margem Líquida</p><p className="text-xl font-bold">{indicadores.margemLiquida.toFixed(1)}%</p></div></div></CardContent></Card>
            <Card className="rounded-2xl shadow-sm"><CardContent className="pt-6"><div className="flex items-center gap-3"><div className="p-2 rounded-lg bg-red-100 dark:bg-red-900/30"><TrendingDown className="text-destructive" size={20} /></div><div><p className="text-sm text-muted-foreground">Inadimplência</p><p className="text-xl font-bold">{indicadores.inadimplencia.toFixed(1)}%</p></div></div></CardContent></Card>
            <Card className="rounded-2xl shadow-sm"><CardContent className="pt-6"><div className="flex items-center gap-3"><div className="p-2 rounded-lg bg-blue-100 dark:bg-blue-900/30"><DollarSign className="text-primary" size={20} /></div><div><p className="text-sm text-muted-foreground">Ticket Médio</p><p className="text-xl font-bold">{fmt(indicadores.ticketMedio)}</p></div></div></CardContent></Card>
          </div>
          <Card className="rounded-2xl shadow-sm">
            <CardHeader><CardTitle>Top 5 Categorias de Despesa</CardTitle></CardHeader>
            <CardContent>
              {categoriasData.length > 0 ? (
                <ResponsiveContainer width="100%" height={300}>
                  <PieChart>
                    <Pie data={categoriasData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={100} label={({ name, percent }) => `${name.substring(0, 20)} (${(percent * 100).toFixed(0)}%)`}>
                      {categoriasData.map((_, idx) => <Cell key={idx} fill={COLORS[idx % COLORS.length]} />)}
                    </Pie>
                    <Tooltip formatter={(v: number) => fmt(v)} />
                  </PieChart>
                </ResponsiveContainer>
              ) : <p className="text-muted-foreground text-center py-12">Sem dados de despesas no período</p>}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="balanco">
          <Card className="rounded-2xl shadow-sm">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Balanço Patrimonial Simplificado</CardTitle>
              <Button variant="outline" size="sm" onClick={() => exportCSV([{ Ativo: balanco.totalAtivo, Passivo: balanco.totalPassivo, PL: balanco.totalAtivo - balanco.totalPassivo }], "balanco")}><Download size={16} className="mr-2" />Exportar</Button>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <h3 className="text-lg font-semibold mb-4 text-green-600">Ativo</h3>
                  <Table>
                    <TableBody>
                      <TableRow><TableCell>Contas a Receber</TableCell><TableCell className="text-right font-medium">{fmt(balanco.aReceber)}</TableCell></TableRow>
                      <TableRow><TableCell>Recebido</TableCell><TableCell className="text-right font-medium">{fmt(balanco.recebido)}</TableCell></TableRow>
                      <TableRow className="font-bold border-t-2"><TableCell>Total Ativo</TableCell><TableCell className="text-right">{fmt(balanco.totalAtivo)}</TableCell></TableRow>
                    </TableBody>
                  </Table>
                </div>
                <div>
                  <h3 className="text-lg font-semibold mb-4 text-destructive">Passivo</h3>
                  <Table>
                    <TableBody>
                      <TableRow><TableCell>Contas a Pagar</TableCell><TableCell className="text-right font-medium">{fmt(balanco.aPagar)}</TableCell></TableRow>
                      <TableRow><TableCell>Pago</TableCell><TableCell className="text-right font-medium">{fmt(balanco.pago)}</TableCell></TableRow>
                      <TableRow className="font-bold border-t-2"><TableCell>Total Passivo</TableCell><TableCell className="text-right">{fmt(balanco.totalPassivo)}</TableCell></TableRow>
                    </TableBody>
                  </Table>
                </div>
              </div>
              <Card className="mt-6 bg-muted/50">
                <CardContent className="pt-6 text-center">
                  <p className="text-sm text-muted-foreground">Patrimônio Líquido</p>
                  <p className={`text-2xl font-bold ${(balanco.totalAtivo - balanco.totalPassivo) >= 0 ? "text-green-600" : "text-destructive"}`}>{fmt(balanco.totalAtivo - balanco.totalPassivo)}</p>
                </CardContent>
              </Card>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </ModulePage>
  );
}
