import { useState, useMemo } from "react";
import ModulePage from "@/components/layout/ModulePage";
import { DollarSign, Plus, Pencil, Trash2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCentrosCusto, useCreateCentroCusto, useUpdateCentroCusto, useDeleteCentroCusto, useContasFinanceiras, type CentroCusto } from "@/hooks/useFinanceiro";
import { useAdvboxAllTransactions } from "@/hooks/useAdvbox";
import { parseISO, isAfter, isBefore, format } from "date-fns";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from "recharts";
import FinancePeriodFilter, { type PeriodType, getPeriodRange } from "@/components/financeiro/FinancePeriodFilter";

const COLORS = ["hsl(215,80%,42%)", "hsl(160,60%,40%)", "hsl(0,72%,51%)", "hsl(45,80%,50%)", "hsl(280,60%,50%)", "hsl(30,80%,50%)", "hsl(190,70%,45%)"];
const fmt = (v: number) => `R$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`;

export default function CentrosCusto() {
  const { data: centros, isLoading: loadingCC } = useCentrosCusto();
  const { data: contas } = useContasFinanceiras();
  const { data: advboxData, isLoading: loadingAdvbox } = useAdvboxAllTransactions();
  const createCC = useCreateCentroCusto();
  const updateCC = useUpdateCentroCusto();
  const deleteCC = useDeleteCentroCusto();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<CentroCusto | null>(null);
  const [form, setForm] = useState({ nome: "", descricao: "", ativo: true });
  const [period, setPeriod] = useState<PeriodType>("mes_atual");
  const [customRange, setCustomRange] = useState<{ from?: Date; to?: Date }>({});

  const range = useMemo(() => getPeriodRange(period, customRange), [period, customRange]);

  const openNew = () => { setEditing(null); setForm({ nome: "", descricao: "", ativo: true }); setDialogOpen(true); };
  const openEdit = (cc: CentroCusto) => { setEditing(cc); setForm({ nome: cc.nome, descricao: cc.descricao || "", ativo: cc.ativo }); setDialogOpen(true); };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editing) {
      updateCC.mutate({ id: editing.id, ...form } as any, { onSuccess: () => setDialogOpen(false) });
    } else {
      createCC.mutate(form as any, { onSuccess: () => setDialogOpen(false) });
    }
  };

  // Group ADVBOX expenses by category + local expenses by centro_custo
  const expensesByCenter = useMemo(() => {
    const map: Record<string, { name: string; total: number; count: number }> = {};
    const advboxTransactions = advboxData?.data || [];

    // ADVBOX transactions (expenses) filtered by period
    advboxTransactions
      .filter((t: any) => t.entry_type !== "income")
      .filter((t: any) => {
        const d = t.date_payment || t.date_due;
        if (!d) return false;
        const date = parseISO(d);
        return (isAfter(date, range.start) || date.getTime() === range.start.getTime()) &&
               (isBefore(date, range.end) || date.getTime() === range.end.getTime());
      })
      .forEach((t: any) => {
        const cat = t.category || "Sem centro de custo";
        if (!map[cat]) map[cat] = { name: cat, total: 0, count: 0 };
        map[cat].total += Number(t.amount) || 0;
        map[cat].count++;
      });

    // Local contas_financeiras despesas filtered by period
    contas?.filter((c) => c.tipo === "despesa").filter((c) => {
      const date = parseISO(c.data_vencimento);
      return (isAfter(date, range.start) || date.getTime() === range.start.getTime()) &&
             (isBefore(date, range.end) || date.getTime() === range.end.getTime());
    }).forEach((c) => {
      const ccId = c.centro_custo_id;
      const ccName = ccId ? (centros?.find((cc) => cc.id === ccId)?.nome || "Centro não encontrado") : "Sem centro de custo";
      if (!map[ccName]) map[ccName] = { name: ccName, total: 0, count: 0 };
      map[ccName].total += Number(c.valor) || 0;
      map[ccName].count++;
    });

    return Object.values(map).sort((a, b) => b.total - a.total);
  }, [advboxData, contas, centros, range]);

  const totalDespesas = expensesByCenter.reduce((s, e) => s + e.total, 0);

  return (
    <ModulePage title="Centros de Custo" description="Organize suas despesas por categorias" icon={DollarSign}>
      {(loadingCC || loadingAdvbox) && (
        <div className="flex items-center gap-2 mb-4 text-sm text-muted-foreground">
          <Loader2 className="w-4 h-4 animate-spin" /> Carregando...
        </div>
      )}

      <Tabs defaultValue="analise">
        <TabsList className="mb-4">
          <TabsTrigger value="analise">Análise por Centro</TabsTrigger>
          <TabsTrigger value="cadastro">Cadastro</TabsTrigger>
        </TabsList>

        <TabsContent value="analise">
          <FinancePeriodFilter period={period} onPeriodChange={setPeriod} customRange={customRange} onCustomRangeChange={setCustomRange} />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
            <Card className="rounded-2xl shadow-sm">
              <CardHeader><CardTitle>Total de Despesas</CardTitle></CardHeader>
              <CardContent>
                <p className="text-3xl font-bold text-destructive">{fmt(totalDespesas)}</p>
                <p className="text-sm text-muted-foreground mt-1">{expensesByCenter.reduce((s, e) => s + e.count, 0)} lançamentos no período</p>
              </CardContent>
            </Card>
            <Card className="rounded-2xl shadow-sm">
              <CardHeader><CardTitle>Distribuição</CardTitle></CardHeader>
              <CardContent>
                {expensesByCenter.length > 0 ? (
                  <ResponsiveContainer width="100%" height={200}>
                    <PieChart>
                      <Pie data={expensesByCenter} dataKey="total" nameKey="name" cx="50%" cy="50%" outerRadius={80} label={({ name, percent }) => `${name.substring(0, 15)} (${(percent * 100).toFixed(0)}%)`}>
                        {expensesByCenter.map((_, idx) => <Cell key={idx} fill={COLORS[idx % COLORS.length]} />)}
                      </Pie>
                      <Tooltip formatter={(v: number) => fmt(v)} />
                    </PieChart>
                  </ResponsiveContainer>
                ) : <p className="text-muted-foreground text-center py-8">Sem despesas no período</p>}
              </CardContent>
            </Card>
          </div>

          <Card className="rounded-2xl shadow-sm">
            <CardHeader><CardTitle>Despesas por Centro de Custo</CardTitle></CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Centro de Custo</TableHead>
                    <TableHead className="text-right">Lançamentos</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    <TableHead className="text-right">% do Total</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {expensesByCenter.length === 0 ? (
                    <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground py-8">Nenhuma despesa no período</TableCell></TableRow>
                  ) : expensesByCenter.map((e) => (
                    <TableRow key={e.name}>
                      <TableCell className="font-medium">{e.name}</TableCell>
                      <TableCell className="text-right">{e.count}</TableCell>
                      <TableCell className="text-right text-destructive font-mono">{fmt(e.total)}</TableCell>
                      <TableCell className="text-right text-muted-foreground">{totalDespesas > 0 ? ((e.total / totalDespesas) * 100).toFixed(1) : 0}%</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="cadastro">
          <div className="flex justify-end mb-4">
            <Button onClick={openNew}><Plus size={16} className="mr-1" /> Novo Centro</Button>
          </div>

          <Card className="rounded-2xl shadow-sm">
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nome</TableHead>
                    <TableHead>Descrição</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loadingCC ? (
                    <TableRow><TableCell colSpan={4} className="text-center py-8 text-muted-foreground">Carregando...</TableCell></TableRow>
                  ) : !centros?.length ? (
                    <TableRow><TableCell colSpan={4} className="text-center py-8 text-muted-foreground">Nenhum centro de custo</TableCell></TableRow>
                  ) : centros.map((cc) => (
                    <TableRow key={cc.id}>
                      <TableCell className="font-medium">{cc.nome}</TableCell>
                      <TableCell>{cc.descricao || "—"}</TableCell>
                      <TableCell><Badge variant={cc.ativo ? "default" : "secondary"}>{cc.ativo ? "Ativo" : "Inativo"}</Badge></TableCell>
                      <TableCell className="text-right space-x-1">
                        <Button size="icon" variant="ghost" onClick={() => openEdit(cc)}><Pencil size={16} /></Button>
                        <Button size="icon" variant="ghost" onClick={() => deleteCC.mutate(cc.id)}><Trash2 size={16} className="text-destructive" /></Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editing ? "Editar Centro de Custo" : "Novo Centro de Custo"}</DialogTitle></DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div><Label>Nome *</Label><Input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} required /></div>
            <div><Label>Descrição</Label><Textarea value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} /></div>
            <div className="flex items-center gap-2"><Switch checked={form.ativo} onCheckedChange={(v) => setForm({ ...form, ativo: v })} /><Label>Ativo</Label></div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Cancelar</Button>
              <Button type="submit" disabled={createCC.isPending || updateCC.isPending}>Salvar</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </ModulePage>
  );
}
