import { useState, useMemo } from "react";
import ModulePage from "@/components/layout/ModulePage";
import { BarChart3, Download, TrendingUp, TrendingDown, DollarSign, PieChart as PieIcon } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useContasFinanceiras } from "@/hooks/useFinanceiro";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, LineChart, Line, PieChart, Pie, Cell } from "recharts";
import { format, parseISO, startOfMonth, endOfMonth, eachMonthOfInterval, subMonths, getYear } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";

const COLORS = ["hsl(160,60%,40%)", "hsl(0,72%,51%)", "hsl(215,80%,42%)", "hsl(45,80%,50%)", "hsl(280,60%,50%)"];

export default function RelatoriosFinanceiros() {
  const { data: contas, isLoading } = useContasFinanceiras();
  const [periodo, setPeriodo] = useState("6");
  const currentYear = new Date().getFullYear();

  const meses = useMemo(() => {
    const end = new Date();
    const start = subMonths(end, parseInt(periodo) - 1);
    return eachMonthOfInterval({ start: startOfMonth(start), end: endOfMonth(end) });
  }, [periodo]);

  const dreData = useMemo(() => {
    if (!contas) return [];
    return meses.map((month) => {
      const mStart = startOfMonth(month);
      const mEnd = endOfMonth(month);
      const inMonth = contas.filter((c) => { const d = parseISO(c.data_vencimento); return d >= mStart && d <= mEnd; });
      const receitas = inMonth.filter((c) => c.tipo === "receita").reduce((s, c) => s + Number(c.valor), 0);
      const despesas = inMonth.filter((c) => c.tipo === "despesa").reduce((s, c) => s + Number(c.valor), 0);
      return { mes: format(month, "MMM/yy", { locale: ptBR }), Receitas: receitas, Despesas: despesas, Resultado: receitas - despesas };
    });
  }, [contas, meses]);

  const fluxoCaixaData = useMemo(() => {
    if (!contas) return [];
    let saldo = 0;
    return meses.map((month) => {
      const mStart = startOfMonth(month);
      const mEnd = endOfMonth(month);
      const inMonth = contas.filter((c) => { const d = parseISO(c.data_vencimento); return d >= mStart && d <= mEnd; });
      const entradas = inMonth.filter((c) => c.tipo === "receita" && c.status === "pago").reduce((s, c) => s + Number(c.valor), 0);
      const saidas = inMonth.filter((c) => c.tipo === "despesa" && c.status === "pago").reduce((s, c) => s + Number(c.valor), 0);
      saldo += entradas - saidas;
      return { mes: format(month, "MMM/yy", { locale: ptBR }), Entradas: entradas, Saídas: saidas, Saldo: saldo };
    });
  }, [contas, meses]);

  const indicadores = useMemo(() => {
    if (!contas) return { totalReceitas: 0, totalDespesas: 0, margemLiquida: 0, inadimplencia: 0, ticketMedio: 0 };
    const totalReceitas = contas.filter((c) => c.tipo === "receita").reduce((s, c) => s + Number(c.valor), 0);
    const totalDespesas = contas.filter((c) => c.tipo === "despesa").reduce((s, c) => s + Number(c.valor), 0);
    const vencidas = contas.filter((c) => c.status === "vencido").reduce((s, c) => s + Number(c.valor), 0);
    const receitasCount = contas.filter((c) => c.tipo === "receita").length;
    return {
      totalReceitas,
      totalDespesas,
      margemLiquida: totalReceitas > 0 ? ((totalReceitas - totalDespesas) / totalReceitas * 100) : 0,
      inadimplencia: totalReceitas > 0 ? (vencidas / totalReceitas * 100) : 0,
      ticketMedio: receitasCount > 0 ? totalReceitas / receitasCount : 0,
    };
  }, [contas]);

  const categoriasData = useMemo(() => {
    if (!contas) return [];
    const map: Record<string, number> = {};
    contas.filter((c) => c.tipo === "despesa").forEach((c) => {
      const cat = c.cliente_fornecedor || "Outros";
      map[cat] = (map[cat] || 0) + Number(c.valor);
    });
    return Object.entries(map).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 5);
  }, [contas]);

  const exportCSV = (data: any[], filename: string) => {
    if (!data.length) return;
    const headers = Object.keys(data[0]).join(",");
    const rows = data.map((r) => Object.values(r).join(",")).join("\n");
    const blob = new Blob([headers + "\n" + rows], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `${filename}.csv`; a.click();
    URL.revokeObjectURL(url);
    toast.success("Relatório exportado!");
  };

  const fmtCurrency = (v: number) => `R$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`;

  return (
    <ModulePage title="Relatórios Financeiros" description="Análise financeira detalhada do escritório" icon={BarChart3}>
      <div className="flex items-center gap-4 mb-6">
        <Select value={periodo} onValueChange={setPeriodo}>
          <SelectTrigger className="w-[180px]"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="3">Últimos 3 meses</SelectItem>
            <SelectItem value="6">Últimos 6 meses</SelectItem>
            <SelectItem value="12">Últimos 12 meses</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <Tabs defaultValue="dre">
        <TabsList className="mb-4">
          <TabsTrigger value="dre">DRE</TabsTrigger>
          <TabsTrigger value="fluxo">Fluxo de Caixa</TabsTrigger>
          <TabsTrigger value="indicadores">Indicadores</TabsTrigger>
          <TabsTrigger value="balanco">Balanço</TabsTrigger>
        </TabsList>

        <TabsContent value="dre">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Demonstrativo de Resultado (DRE)</CardTitle>
              <Button variant="outline" size="sm" onClick={() => exportCSV(dreData, "dre")}><Download size={16} className="mr-2" />Exportar</Button>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={dreData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="mes" />
                  <YAxis />
                  <Tooltip formatter={(v: number) => fmtCurrency(v)} />
                  <Legend />
                  <Bar dataKey="Receitas" fill="hsl(160,60%,40%)" radius={[4,4,0,0]} />
                  <Bar dataKey="Despesas" fill="hsl(0,72%,51%)" radius={[4,4,0,0]} />
                </BarChart>
              </ResponsiveContainer>
              <Table className="mt-4">
                <TableHeader>
                  <TableRow><TableHead>Mês</TableHead><TableHead className="text-right">Receitas</TableHead><TableHead className="text-right">Despesas</TableHead><TableHead className="text-right">Resultado</TableHead></TableRow>
                </TableHeader>
                <TableBody>
                  {dreData.map((row) => (
                    <TableRow key={row.mes}>
                      <TableCell className="font-medium">{row.mes}</TableCell>
                      <TableCell className="text-right text-green-600">{fmtCurrency(row.Receitas)}</TableCell>
                      <TableCell className="text-right text-destructive">{fmtCurrency(row.Despesas)}</TableCell>
                      <TableCell className={`text-right font-bold ${row.Resultado >= 0 ? "text-green-600" : "text-destructive"}`}>{fmtCurrency(row.Resultado)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="fluxo">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Fluxo de Caixa</CardTitle>
              <Button variant="outline" size="sm" onClick={() => exportCSV(fluxoCaixaData, "fluxo-caixa")}><Download size={16} className="mr-2" />Exportar</Button>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={fluxoCaixaData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="mes" />
                  <YAxis />
                  <Tooltip formatter={(v: number) => fmtCurrency(v)} />
                  <Legend />
                  <Line type="monotone" dataKey="Entradas" stroke="hsl(160,60%,40%)" strokeWidth={2} />
                  <Line type="monotone" dataKey="Saídas" stroke="hsl(0,72%,51%)" strokeWidth={2} />
                  <Line type="monotone" dataKey="Saldo" stroke="hsl(215,80%,42%)" strokeWidth={2} dot={{ r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
              <Table className="mt-4">
                <TableHeader>
                  <TableRow><TableHead>Mês</TableHead><TableHead className="text-right">Entradas</TableHead><TableHead className="text-right">Saídas</TableHead><TableHead className="text-right">Saldo</TableHead></TableRow>
                </TableHeader>
                <TableBody>
                  {fluxoCaixaData.map((row) => (
                    <TableRow key={row.mes}>
                      <TableCell className="font-medium">{row.mes}</TableCell>
                      <TableCell className="text-right text-green-600">{fmtCurrency(row.Entradas)}</TableCell>
                      <TableCell className="text-right text-destructive">{fmtCurrency(row.Saídas)}</TableCell>
                      <TableCell className={`text-right font-bold ${row.Saldo >= 0 ? "text-green-600" : "text-destructive"}`}>{fmtCurrency(row.Saldo)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="indicadores">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
            <Card><CardContent className="pt-6"><div className="flex items-center gap-3"><div className="p-2 rounded-lg bg-green-100"><TrendingUp className="text-green-600" size={20} /></div><div><p className="text-sm text-muted-foreground">Margem Líquida</p><p className="text-xl font-bold">{indicadores.margemLiquida.toFixed(1)}%</p></div></div></CardContent></Card>
            <Card><CardContent className="pt-6"><div className="flex items-center gap-3"><div className="p-2 rounded-lg bg-red-100"><TrendingDown className="text-destructive" size={20} /></div><div><p className="text-sm text-muted-foreground">Inadimplência</p><p className="text-xl font-bold">{indicadores.inadimplencia.toFixed(1)}%</p></div></div></CardContent></Card>
            <Card><CardContent className="pt-6"><div className="flex items-center gap-3"><div className="p-2 rounded-lg bg-blue-100"><DollarSign className="text-primary" size={20} /></div><div><p className="text-sm text-muted-foreground">Ticket Médio</p><p className="text-xl font-bold">{fmtCurrency(indicadores.ticketMedio)}</p></div></div></CardContent></Card>
          </div>
          <Card>
            <CardHeader><CardTitle>Top 5 Categorias de Despesa</CardTitle></CardHeader>
            <CardContent>
              {categoriasData.length > 0 ? (
                <ResponsiveContainer width="100%" height={300}>
                  <PieChart>
                    <Pie data={categoriasData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={100} label={({ name, percent }) => `${name} (${(percent * 100).toFixed(0)}%)`}>
                      {categoriasData.map((_, idx) => <Cell key={idx} fill={COLORS[idx % COLORS.length]} />)}
                    </Pie>
                    <Tooltip formatter={(v: number) => fmtCurrency(v)} />
                  </PieChart>
                </ResponsiveContainer>
              ) : <p className="text-muted-foreground text-center py-12">Sem dados de despesas</p>}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="balanco">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Balanço Patrimonial Simplificado</CardTitle>
              <Button variant="outline" size="sm" onClick={() => exportCSV([{ Ativo: indicadores.totalReceitas, Passivo: indicadores.totalDespesas, PL: indicadores.totalReceitas - indicadores.totalDespesas }], "balanco")}><Download size={16} className="mr-2" />Exportar</Button>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <h3 className="text-lg font-semibold mb-4 text-green-600">Ativo</h3>
                  <Table>
                    <TableBody>
                      <TableRow><TableCell>Contas a Receber</TableCell><TableCell className="text-right font-medium">{fmtCurrency(contas?.filter(c => c.tipo === "receita" && c.status !== "pago").reduce((s, c) => s + Number(c.valor), 0) || 0)}</TableCell></TableRow>
                      <TableRow><TableCell>Recebido</TableCell><TableCell className="text-right font-medium">{fmtCurrency(contas?.filter(c => c.tipo === "receita" && c.status === "pago").reduce((s, c) => s + Number(c.valor), 0) || 0)}</TableCell></TableRow>
                      <TableRow className="font-bold border-t-2"><TableCell>Total Ativo</TableCell><TableCell className="text-right">{fmtCurrency(indicadores.totalReceitas)}</TableCell></TableRow>
                    </TableBody>
                  </Table>
                </div>
                <div>
                  <h3 className="text-lg font-semibold mb-4 text-destructive">Passivo</h3>
                  <Table>
                    <TableBody>
                      <TableRow><TableCell>Contas a Pagar</TableCell><TableCell className="text-right font-medium">{fmtCurrency(contas?.filter(c => c.tipo === "despesa" && c.status !== "pago").reduce((s, c) => s + Number(c.valor), 0) || 0)}</TableCell></TableRow>
                      <TableRow><TableCell>Pago</TableCell><TableCell className="text-right font-medium">{fmtCurrency(contas?.filter(c => c.tipo === "despesa" && c.status === "pago").reduce((s, c) => s + Number(c.valor), 0) || 0)}</TableCell></TableRow>
                      <TableRow className="font-bold border-t-2"><TableCell>Total Passivo</TableCell><TableCell className="text-right">{fmtCurrency(indicadores.totalDespesas)}</TableCell></TableRow>
                    </TableBody>
                  </Table>
                </div>
              </div>
              <Card className="mt-6 bg-muted/50">
                <CardContent className="pt-6 text-center">
                  <p className="text-sm text-muted-foreground">Patrimônio Líquido</p>
                  <p className={`text-2xl font-bold ${(indicadores.totalReceitas - indicadores.totalDespesas) >= 0 ? "text-green-600" : "text-destructive"}`}>{fmtCurrency(indicadores.totalReceitas - indicadores.totalDespesas)}</p>
                </CardContent>
              </Card>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </ModulePage>
  );
}
