import { useMemo } from "react";
import ModulePage from "@/components/layout/ModulePage";
import { DollarSign, TrendingUp, TrendingDown, AlertTriangle, CreditCard } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useContasFinanceiras, useCobrancas } from "@/hooks/useFinanceiro";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import { format, startOfMonth, endOfMonth, eachMonthOfInterval, subMonths, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";

const COLORS = ["hsl(160, 60%, 40%)", "hsl(0, 72%, 51%)", "hsl(215, 80%, 42%)", "hsl(45, 80%, 50%)"];

export default function Financeiro() {
  const { data: contas } = useContasFinanceiras();
  const { data: cobrancas } = useCobrancas();

  const totalReceitas = contas?.filter((c) => c.tipo === "receita").reduce((s, c) => s + Number(c.valor), 0) || 0;
  const totalDespesas = contas?.filter((c) => c.tipo === "despesa").reduce((s, c) => s + Number(c.valor), 0) || 0;
  const contasVencidas = contas?.filter((c) => c.status === "vencido") || [];
  const cobrancasAtivas = cobrancas?.filter((c) => c.status === "em_andamento").length || 0;

  const monthlyData = useMemo(() => {
    if (!contas) return [];
    const end = new Date();
    const start = subMonths(end, 5);
    const months = eachMonthOfInterval({ start: startOfMonth(start), end: endOfMonth(end) });
    return months.map((month) => {
      const mStart = startOfMonth(month);
      const mEnd = endOfMonth(month);
      const inMonth = contas.filter((c) => { const d = parseISO(c.data_vencimento); return d >= mStart && d <= mEnd; });
      return {
        mes: format(month, "MMM/yy", { locale: ptBR }),
        Receitas: inMonth.filter((c) => c.tipo === "receita").reduce((s, c) => s + Number(c.valor), 0),
        Despesas: inMonth.filter((c) => c.tipo === "despesa").reduce((s, c) => s + Number(c.valor), 0),
      };
    });
  }, [contas]);

  const statusData = useMemo(() => {
    if (!contas) return [];
    const aberto = contas.filter((c) => c.status === "aberto").length;
    const pago = contas.filter((c) => c.status === "pago").length;
    const vencido = contas.filter((c) => c.status === "vencido").length;
    return [
      { name: "Aberto", value: aberto },
      { name: "Pago", value: pago },
      { name: "Vencido", value: vencido },
    ].filter((d) => d.value > 0);
  }, [contas]);

  return (
    <ModulePage title="Financeiro" description="Visão geral financeira do escritório" icon={DollarSign}>
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-green-100"><TrendingUp className="text-green-600" size={20} /></div>
              <div>
                <p className="text-sm text-muted-foreground">Receitas</p>
                <p className="text-xl font-bold">R$ {totalReceitas.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-red-100"><TrendingDown className="text-destructive" size={20} /></div>
              <div>
                <p className="text-sm text-muted-foreground">Despesas</p>
                <p className="text-xl font-bold">R$ {totalDespesas.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-yellow-100"><AlertTriangle className="text-yellow-600" size={20} /></div>
              <div>
                <p className="text-sm text-muted-foreground">Contas Vencidas</p>
                <p className="text-xl font-bold">{contasVencidas.length}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-blue-100"><CreditCard className="text-primary" size={20} /></div>
              <div>
                <p className="text-sm text-muted-foreground">Cobranças Ativas</p>
                <p className="text-xl font-bold">{cobrancasAtivas}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>Receitas vs Despesas (6 meses)</CardTitle></CardHeader>
          <CardContent>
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
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Status das Contas</CardTitle></CardHeader>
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

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Link to="/financeiro/pagar"><Card className="hover:shadow-md transition-shadow cursor-pointer"><CardContent className="pt-6 text-center"><DollarSign className="mx-auto mb-2 text-destructive" size={28} /><p className="font-medium">Contas a Pagar</p></CardContent></Card></Link>
        <Link to="/financeiro/receber"><Card className="hover:shadow-md transition-shadow cursor-pointer"><CardContent className="pt-6 text-center"><DollarSign className="mx-auto mb-2 text-green-600" size={28} /><p className="font-medium">Contas a Receber</p></CardContent></Card></Link>
        <Link to="/financeiro/cobrancas"><Card className="hover:shadow-md transition-shadow cursor-pointer"><CardContent className="pt-6 text-center"><CreditCard className="mx-auto mb-2 text-primary" size={28} /><p className="font-medium">Gestão de Cobranças</p></CardContent></Card></Link>
      </div>
    </ModulePage>
  );
}
