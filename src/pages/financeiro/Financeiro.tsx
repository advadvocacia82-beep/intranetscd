import { useMemo } from "react";
import ModulePage from "@/components/layout/ModulePage";
import { DollarSign, TrendingUp, TrendingDown, AlertTriangle, CreditCard, Loader2, Calendar, Clock } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAdvboxAllTransactions } from "@/hooks/useAdvbox";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import { Link } from "react-router-dom";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { format, parseISO, isBefore, startOfMonth, endOfMonth } from "date-fns";
import { ptBR } from "date-fns/locale";

const COLORS = ["hsl(160, 60%, 40%)", "hsl(0, 72%, 51%)", "hsl(215, 80%, 42%)", "hsl(45, 80%, 50%)"];

export default function Financeiro() {
  const { data: allTransData, isLoading } = useAdvboxAllTransactions();
  const transactions = allTransData?.data || [];

  const today = new Date();
  const monthStart = startOfMonth(today);
  const monthEnd = endOfMonth(today);

  // Core financial KPIs from ADVBOX
  const stats = useMemo(() => {
    // SALDO: only paid transactions (date_payment exists)
    const paidTransactions = transactions.filter((t: any) => !!t.date_payment);
    const totalReceitasRealizadas = paidTransactions
      .filter((t: any) => t.entry_type === "income")
      .reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0);
    const totalDespesasRealizadas = paidTransactions
      .filter((t: any) => t.entry_type !== "income")
      .reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0);
    const saldo = totalReceitasRealizadas - totalDespesasRealizadas;

    // Current month
    const currentMonthStr = format(today, "yyyy-MM");
    const mesReceitas = transactions
      .filter((t: any) => t.entry_type === "income" && (t.date_due || "").startsWith(currentMonthStr))
      .reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0);
    const mesReceitasRealizadas = transactions
      .filter((t: any) => t.entry_type === "income" && (t.date_payment || "").startsWith(currentMonthStr))
      .reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0);
    const mesDespesas = transactions
      .filter((t: any) => t.entry_type !== "income" && (t.date_due || "").startsWith(currentMonthStr))
      .reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0);
    const mesDespesasRealizadas = transactions
      .filter((t: any) => t.entry_type !== "income" && (t.date_payment || "").startsWith(currentMonthStr))
      .reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0);

    // Overdue: date_due < today AND no payment
    const todayStr = format(today, "yyyy-MM-dd");
    const emAtraso = transactions.filter((t: any) => {
      if (!t.date_due || t.date_payment) return false;
      return t.date_due < todayStr;
    });
    const totalEmAtraso = emAtraso.reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0);

    return {
      totalReceitasRealizadas, totalDespesasRealizadas, saldo,
      mesReceitas, mesReceitasRealizadas, mesDespesas, mesDespesasRealizadas,
      emAtraso, totalEmAtraso, totalTransacoes: allTransData?.totalCount || transactions.length
    };
  }, [transactions, allTransData]);

  // Monthly chart (last 6 months)
  const monthlyData = useMemo(() => {
    if (!transactions.length) return [];
    const monthMap: Record<string, { Receitas: number; Despesas: number }> = {};
    transactions.filter((t: any) => !!t.date_payment).forEach((t: any) => {
      const month = t.date_payment.substring(0, 7);
      if (!monthMap[month]) monthMap[month] = { Receitas: 0, Despesas: 0 };
      const amount = Number(t.amount) || 0;
      if (t.entry_type === "income") monthMap[month].Receitas += amount;
      else monthMap[month].Despesas += amount;
    });
    return Object.entries(monthMap)
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-6)
      .map(([month, vals]) => ({
        mes: month.split("-").reverse().join("/"),
        ...vals,
      }));
  }, [transactions]);

  // Revenue by responsible
  const byResponsible = useMemo(() => {
    const map: Record<string, number> = {};
    transactions
      .filter((t: any) => t.entry_type === "income" && !!t.date_payment)
      .forEach((t: any) => {
        const r = t.responsible || "Sem responsável";
        map[r] = (map[r] || 0) + (Number(t.amount) || 0);
      });
    return Object.entries(map).sort((a, b) => b[1] - a[1]).slice(0, 5);
  }, [transactions]);

  // Status distribution
  const statusData = useMemo(() => {
    const pagas = transactions.filter((t: any) => !!t.date_payment).length;
    const pendentes = transactions.filter((t: any) => !t.date_payment).length;
    return [
      { name: "Pagas", value: pagas },
      { name: "Pendentes", value: pendentes },
    ].filter((d) => d.value > 0);
  }, [transactions]);

  const fmt = (v: number) => `R$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`;

  return (
    <ModulePage title="Financeiro" description={`Sincronizado com ADVBOX • ${stats.totalTransacoes.toLocaleString()} transações`} icon={DollarSign}>
      {isLoading && (
        <div className="flex items-center gap-2 mb-4 text-sm text-muted-foreground">
          <Loader2 className="w-4 h-4 animate-spin" /> Carregando dados do ADVBOX...
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-blue-100 dark:bg-blue-900/30"><CreditCard className="text-primary" size={20} /></div>
              <div>
                <p className="text-sm text-muted-foreground">Saldo Realizado</p>
                <p className={`text-xl font-bold ${stats.saldo >= 0 ? "text-green-600" : "text-destructive"}`}>
                  {fmt(stats.saldo)}
                </p>
                <p className="text-xs text-muted-foreground mt-1">Somente pagamentos efetivados</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-green-100 dark:bg-green-900/30"><TrendingUp className="text-green-600" size={20} /></div>
              <div>
                <p className="text-sm text-muted-foreground">Receita Mensal</p>
                <p className="text-xl font-bold text-green-600">{fmt(stats.mesReceitasRealizadas)}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Previsto: {fmt(stats.mesReceitas)}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-red-100 dark:bg-red-900/30"><TrendingDown className="text-destructive" size={20} /></div>
              <div>
                <p className="text-sm text-muted-foreground">Despesa Mensal</p>
                <p className="text-xl font-bold text-destructive">{fmt(stats.mesDespesasRealizadas)}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Previsto: {fmt(stats.mesDespesas)}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className={stats.totalEmAtraso > 0 ? "border-yellow-300 dark:border-yellow-700" : ""}>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-yellow-100 dark:bg-yellow-900/30"><AlertTriangle className="text-yellow-600" size={20} /></div>
              <div>
                <p className="text-sm text-muted-foreground">Em Atraso</p>
                <p className="text-xl font-bold text-yellow-600">{fmt(stats.totalEmAtraso)}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  {stats.emAtraso.length} título{stats.emAtraso.length !== 1 ? "s" : ""} vencido{stats.emAtraso.length !== 1 ? "s" : ""}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>Receitas vs Despesas (últimos 6 meses)</CardTitle></CardHeader>
          <CardContent>
            {monthlyData.length > 0 ? (
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={monthlyData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="mes" />
                  <YAxis />
                  <Tooltip formatter={(v: number) => fmt(v)} />
                  <Legend />
                  <Bar dataKey="Receitas" fill="hsl(160, 60%, 40%)" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Despesas" fill="hsl(0, 72%, 51%)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <p className="text-muted-foreground text-center py-12">Sem dados financeiros</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Status Transações</CardTitle></CardHeader>
          <CardContent>
            {statusData.length > 0 ? (
              <ResponsiveContainer width="100%" height={300}>
                <PieChart>
                  <Pie data={statusData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={100} label>
                    {statusData.map((_, idx) => <Cell key={idx} fill={COLORS[idx % COLORS.length]} />)}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <p className="text-muted-foreground text-center py-12">Sem dados</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Overdue payments detail */}
      {stats.emAtraso.length > 0 && (
        <Card className="mb-6 border-yellow-200 dark:border-yellow-800">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-yellow-600" />
              Pagamentos em Atraso ({stats.emAtraso.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Cliente</TableHead>
                  <TableHead>Descrição</TableHead>
                  <TableHead>Vencimento</TableHead>
                  <TableHead className="text-right">Valor</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {stats.emAtraso.slice(0, 15).map((t: any) => (
                  <TableRow key={t.id}>
                    <TableCell className="font-medium text-sm">{t.name || "—"}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{t.description || t.category || "—"}</TableCell>
                    <TableCell className="text-sm">
                      <Badge variant="destructive" className="text-xs">
                        {t.date_due ? format(parseISO(t.date_due), "dd/MM/yyyy") : "—"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right font-mono text-yellow-600">{fmt(Number(t.amount) || 0)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {stats.emAtraso.length > 15 && (
              <p className="text-xs text-center text-muted-foreground py-2">
                Mostrando 15 de {stats.emAtraso.length} títulos em atraso
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {/* Revenue by responsible */}
      {byResponsible.length > 0 && (
        <Card className="mb-6">
          <CardHeader><CardTitle>Receita por Advogado/Responsável</CardTitle></CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Responsável</TableHead>
                  <TableHead className="text-right">Receita</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {byResponsible.map(([name, total]) => (
                  <TableRow key={name}>
                    <TableCell className="font-medium">{name}</TableCell>
                    <TableCell className="text-right font-mono text-green-600">{fmt(total)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* Quick Links */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Link to="/financeiro/pagar"><Card className="hover:shadow-md transition-shadow cursor-pointer"><CardContent className="pt-6 text-center"><DollarSign className="mx-auto mb-2 text-destructive" size={28} /><p className="font-medium">Contas a Pagar</p></CardContent></Card></Link>
        <Link to="/financeiro/receber"><Card className="hover:shadow-md transition-shadow cursor-pointer"><CardContent className="pt-6 text-center"><DollarSign className="mx-auto mb-2 text-green-600" size={28} /><p className="font-medium">Contas a Receber</p></CardContent></Card></Link>
        <Link to="/advbox/transacoes"><Card className="hover:shadow-md transition-shadow cursor-pointer"><CardContent className="pt-6 text-center"><CreditCard className="mx-auto mb-2 text-primary" size={28} /><p className="font-medium">Transações ADVBOX</p></CardContent></Card></Link>
      </div>
    </ModulePage>
  );
}
