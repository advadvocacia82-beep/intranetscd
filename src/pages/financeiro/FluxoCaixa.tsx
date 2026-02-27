import { useState, useMemo } from "react";
import ModulePage from "@/components/layout/ModulePage";
import { DollarSign, Loader2 } from "lucide-react";
import { startOfMonth, endOfMonth, eachMonthOfInterval, subMonths, parseISO, format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAdvboxTransactions } from "@/hooks/useAdvbox";
import { useContasFinanceiras } from "@/hooks/useFinanceiro";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";

export default function FluxoCaixa() {
  const { data: advboxData, isLoading: advboxLoading } = useAdvboxTransactions();
  const { data: contas } = useContasFinanceiras();
  const [periodo, setPeriodo] = useState("6");

  const advboxTransactions = advboxData?.data || [];
  const hasAdvbox = advboxTransactions.length > 0;

  const chartData = useMemo(() => {
    if (hasAdvbox) {
      // Build from ADVBOX
      const monthMap: Record<string, { Receitas: number; Despesas: number; Saldo: number }> = {};
      advboxTransactions.filter((t: any) => !!t.date_payment).forEach((t: any) => {
        const month = t.date_payment.substring(0, 7);
        if (!monthMap[month]) monthMap[month] = { Receitas: 0, Despesas: 0, Saldo: 0 };
        const amount = Number(t.amount) || 0;
        if (t.entry_type === "income") monthMap[month].Receitas += amount;
        else monthMap[month].Despesas += amount;
      });
      return Object.entries(monthMap)
        .sort((a, b) => a[0].localeCompare(b[0]))
        .slice(-parseInt(periodo))
        .map(([month, vals]) => ({
          mes: month.split("-").reverse().join("/"),
          Receitas: vals.Receitas,
          Despesas: vals.Despesas,
          Saldo: vals.Receitas - vals.Despesas,
        }));
    }
    // Fallback to local data
    if (!contas) return [];
    const end = new Date();
    const start = subMonths(end, parseInt(periodo) - 1);
    const months = eachMonthOfInterval({ start: startOfMonth(start), end: endOfMonth(end) });
    return months.map((month: Date) => {
      const mStart = startOfMonth(month);
      const mEnd = endOfMonth(month);
      const inMonth = contas.filter((c) => { const d = parseISO(c.data_vencimento); return d >= mStart && d <= mEnd; });
      const receitas = inMonth.filter((c) => c.tipo === "receita").reduce((s: number, c: any) => s + Number(c.valor), 0);
      const despesas = inMonth.filter((c) => c.tipo === "despesa").reduce((s: number, c: any) => s + Number(c.valor), 0);
      return { mes: format(month, "MMM/yy", { locale: ptBR }), Receitas: receitas, Despesas: despesas, Saldo: receitas - despesas };
    });
  }, [advboxTransactions, contas, periodo, hasAdvbox]);

  const paidAdvbox = advboxTransactions.filter((t: any) => !!t.date_payment);
  const totalReceita = hasAdvbox
    ? paidAdvbox.filter((t: any) => t.entry_type === "income").reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0)
    : contas?.filter((c) => c.tipo === "receita").reduce((s, c) => s + Number(c.valor), 0) || 0;
  const totalDespesa = hasAdvbox
    ? paidAdvbox.filter((t: any) => t.entry_type !== "income").reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0)
    : contas?.filter((c) => c.tipo === "despesa").reduce((s, c) => s + Number(c.valor), 0) || 0;

  return (
    <ModulePage title="Fluxo de Caixa" description="Receitas e despesas sincronizados com ADVBOX" icon={DollarSign}>
      {advboxLoading && (
        <div className="flex items-center gap-2 mb-4 text-sm text-muted-foreground">
          <Loader2 className="w-4 h-4 animate-spin" /> Sincronizando com ADVBOX...
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <Card><CardContent className="pt-6"><p className="text-sm text-muted-foreground">Total Receitas</p><p className="text-2xl font-bold text-green-600">R$ {totalReceita.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</p></CardContent></Card>
        <Card><CardContent className="pt-6"><p className="text-sm text-muted-foreground">Total Despesas</p><p className="text-2xl font-bold text-destructive">R$ {totalDespesa.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</p></CardContent></Card>
        <Card><CardContent className="pt-6"><p className="text-sm text-muted-foreground">Saldo</p><p className={`text-2xl font-bold ${totalReceita - totalDespesa >= 0 ? "text-green-600" : "text-destructive"}`}>R$ {(totalReceita - totalDespesa).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</p></CardContent></Card>
      </div>

      <Card className="mb-6">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Receitas vs Despesas</CardTitle>
          <Select value={periodo} onValueChange={setPeriodo}>
            <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="3">3 meses</SelectItem>
              <SelectItem value="6">6 meses</SelectItem>
              <SelectItem value="12">12 meses</SelectItem>
            </SelectContent>
          </Select>
        </CardHeader>
        <CardContent>
          {chartData.length > 0 ? (
            <ResponsiveContainer width="100%" height={350}>
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="mes" />
                <YAxis />
                <Tooltip formatter={(v: number) => `R$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`} />
                <Legend />
                <Bar dataKey="Receitas" fill="hsl(160, 60%, 40%)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Despesas" fill="hsl(0, 72%, 51%)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <p className="text-muted-foreground text-center py-12">Sem dados disponíveis</p>
          )}
        </CardContent>
      </Card>

      <Card>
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
              {chartData.map((row: any) => (
                <TableRow key={row.mes}>
                  <TableCell className="font-medium">{row.mes}</TableCell>
                  <TableCell className="text-right text-green-600">R$ {row.Receitas.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</TableCell>
                  <TableCell className="text-right text-destructive">R$ {row.Despesas.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</TableCell>
                  <TableCell className={`text-right font-semibold ${row.Saldo >= 0 ? "text-green-600" : "text-destructive"}`}>R$ {row.Saldo.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </ModulePage>
  );
}
