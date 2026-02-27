import { useMemo } from "react";
import ModulePage from "@/components/layout/ModulePage";
import { DollarSign, TrendingUp, TrendingDown, AlertTriangle, CreditCard, Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAdvboxTransactions } from "@/hooks/useAdvbox";
import { useContasFinanceiras, useCobrancas } from "@/hooks/useFinanceiro";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";

const COLORS = ["hsl(160, 60%, 40%)", "hsl(0, 72%, 51%)", "hsl(215, 80%, 42%)", "hsl(45, 80%, 50%)"];

export default function Financeiro() {
  const { data: advboxTransData, isLoading: advboxLoading } = useAdvboxTransactions();
  const { data: contas } = useContasFinanceiras();
  const { data: cobrancas } = useCobrancas();

  const advboxTransactions = advboxTransData?.data || [];

  // ADVBOX financial KPIs
  const advboxStats = useMemo(() => {
    const receitas = advboxTransactions
      .filter((t: any) => t.type === "income")
      .reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0);
    const despesas = advboxTransactions
      .filter((t: any) => t.type !== "income")
      .reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0);
    const pendentes = advboxTransactions
      .filter((t: any) => !t.date_payment)
      .reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0);
    const pagas = advboxTransactions.filter((t: any) => !!t.date_payment).length;
    const abertas = advboxTransactions.filter((t: any) => !t.date_payment).length;
    return { receitas, despesas, pendentes, pagas, abertas, saldo: receitas - despesas };
  }, [advboxTransactions]);

  // Local fallback
  const localReceitas = contas?.filter((c) => c.tipo === "receita").reduce((s, c) => s + Number(c.valor), 0) || 0;
  const localDespesas = contas?.filter((c) => c.tipo === "despesa").reduce((s, c) => s + Number(c.valor), 0) || 0;
  const cobrancasAtivas = cobrancas?.filter((c) => c.status === "em_andamento").length || 0;

  // Use ADVBOX if available, fallback to local
  const hasAdvbox = advboxTransactions.length > 0;
  const receitas = hasAdvbox ? advboxStats.receitas : localReceitas;
  const despesas = hasAdvbox ? advboxStats.despesas : localDespesas;

  // Monthly chart from ADVBOX
  const monthlyData = useMemo(() => {
    if (!advboxTransactions.length) return [];
    const monthMap: Record<string, { Receitas: number; Despesas: number }> = {};
    advboxTransactions.forEach((t: any) => {
      const date = t.date_due || t.date_payment;
      if (!date) return;
      const month = date.substring(0, 7);
      if (!monthMap[month]) monthMap[month] = { Receitas: 0, Despesas: 0 };
      const amount = Number(t.amount) || 0;
      if (t.type === "income") monthMap[month].Receitas += amount;
      else monthMap[month].Despesas += amount;
    });
    return Object.entries(monthMap)
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-6)
      .map(([month, vals]) => ({
        mes: month.split("-").reverse().join("/"),
        ...vals,
      }));
  }, [advboxTransactions]);

  // By responsible
  const byResponsible = useMemo(() => {
    const map: Record<string, number> = {};
    advboxTransactions
      .filter((t: any) => t.type === "income")
      .forEach((t: any) => {
        const r = t.responsible || "Sem responsável";
        map[r] = (map[r] || 0) + (Number(t.amount) || 0);
      });
    return Object.entries(map).sort((a, b) => b[1] - a[1]).slice(0, 5);
  }, [advboxTransactions]);

  // Status distribution
  const statusData = useMemo(() => {
    return [
      { name: "Pagas", value: advboxStats.pagas },
      { name: "Pendentes", value: advboxStats.abertas },
    ].filter((d) => d.value > 0);
  }, [advboxStats]);

  return (
    <ModulePage title="Financeiro" description="Visão geral financeira sincronizada com ADVBOX" icon={DollarSign}>
      {advboxLoading && (
        <div className="flex items-center gap-2 mb-4 text-sm text-muted-foreground">
          <Loader2 className="w-4 h-4 animate-spin" /> Carregando dados do ADVBOX...
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-green-100 dark:bg-green-900/30"><TrendingUp className="text-green-600" size={20} /></div>
              <div>
                <p className="text-sm text-muted-foreground">Receitas</p>
                <p className="text-xl font-bold">R$ {receitas.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-red-100 dark:bg-red-900/30"><TrendingDown className="text-destructive" size={20} /></div>
              <div>
                <p className="text-sm text-muted-foreground">Despesas</p>
                <p className="text-xl font-bold">R$ {despesas.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-yellow-100 dark:bg-yellow-900/30"><AlertTriangle className="text-yellow-600" size={20} /></div>
              <div>
                <p className="text-sm text-muted-foreground">Pendentes</p>
                <p className="text-xl font-bold">R$ {advboxStats.pendentes.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-blue-100 dark:bg-blue-900/30"><CreditCard className="text-primary" size={20} /></div>
              <div>
                <p className="text-sm text-muted-foreground">Saldo</p>
                <p className={`text-xl font-bold ${advboxStats.saldo >= 0 ? "text-green-600" : "text-destructive"}`}>
                  R$ {advboxStats.saldo.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>Receitas vs Despesas</CardTitle></CardHeader>
          <CardContent>
            {monthlyData.length > 0 ? (
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={monthlyData}>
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

      {/* Receita por Responsável */}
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
                    <TableCell className="text-right font-mono text-green-600">
                      R$ {total.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Link to="/financeiro/pagar"><Card className="hover:shadow-md transition-shadow cursor-pointer"><CardContent className="pt-6 text-center"><DollarSign className="mx-auto mb-2 text-destructive" size={28} /><p className="font-medium">Contas a Pagar</p></CardContent></Card></Link>
        <Link to="/financeiro/receber"><Card className="hover:shadow-md transition-shadow cursor-pointer"><CardContent className="pt-6 text-center"><DollarSign className="mx-auto mb-2 text-green-600" size={28} /><p className="font-medium">Contas a Receber</p></CardContent></Card></Link>
        <Link to="/advbox/transacoes"><Card className="hover:shadow-md transition-shadow cursor-pointer"><CardContent className="pt-6 text-center"><CreditCard className="mx-auto mb-2 text-primary" size={28} /><p className="font-medium">Transações ADVBOX</p></CardContent></Card></Link>
      </div>
    </ModulePage>
  );
}
