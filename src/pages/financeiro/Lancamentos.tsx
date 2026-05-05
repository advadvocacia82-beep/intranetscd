import { useMemo, useState } from "react";
import { Receipt, Plus, Loader2, Search, ArrowUpCircle, ArrowDownCircle, AlertCircle } from "lucide-react";
import ModulePage from "@/components/layout/ModulePage";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useFinLancamentos } from "@/hooks/useFinanceiroLocal";
import { format, parseISO } from "date-fns";
import FinancePeriodFilter, { type PeriodType, getPeriodRange } from "@/components/financeiro/FinancePeriodFilter";
import NovoLancamentoDialog from "@/components/financeiro/NovoLancamentoDialog";

const STATUS_VARIANT: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  pago: "default",
  pendente: "secondary",
  atrasado: "destructive",
  cancelado: "outline",
};

const STATUS_LABEL: Record<string, string> = {
  pago: "Pago",
  pendente: "Pendente",
  atrasado: "Atrasado",
  cancelado: "Cancelado",
};

export default function Lancamentos() {
  const [period, setPeriod] = useState<PeriodType>("mes_atual");
  const [customRange, setCustomRange] = useState<{ from?: Date; to?: Date }>({});
  const [tipoTab, setTipoTab] = useState<"todos" | "receita" | "despesa">("todos");
  const [statusFilter, setStatusFilter] = useState<string>("__all__");
  const [busca, setBusca] = useState("");
  const [openNew, setOpenNew] = useState(false);
  const [defaultTipoNew, setDefaultTipoNew] = useState<"receita" | "despesa">("despesa");

  const range = useMemo(() => getPeriodRange(period, customRange), [period, customRange]);
  const { data: rows = [], isLoading } = useFinLancamentos({
    start: format(range.start, "yyyy-MM-dd"),
    end: format(range.end, "yyyy-MM-dd"),
    tipo: tipoTab === "todos" ? undefined : tipoTab,
    status: statusFilter === "__all__" ? undefined : (statusFilter as any),
  });

  const filtered = useMemo(() => {
    if (!busca.trim()) return rows;
    const q = busca.toLowerCase();
    return rows.filter(
      (r) =>
        r.cliente_nome?.toLowerCase().includes(q) ||
        r.descricao?.toLowerCase().includes(q) ||
        r.categoria?.toLowerCase().includes(q),
    );
  }, [rows, busca]);

  const totalReceitas = filtered.filter((r) => r.tipo === "receita").reduce((s, r) => s + Number(r.valor), 0);
  const totalDespesas = filtered.filter((r) => r.tipo === "despesa").reduce((s, r) => s + Number(r.valor), 0);
  const pendingSync = filtered.filter((r: any) => r.pendente_sync_advbox).length;

  function handleNew(tipo: "receita" | "despesa") {
    setDefaultTipoNew(tipo);
    setOpenNew(true);
  }

  return (
    <ModulePage
      icon={Receipt}
      title="Lançamentos"
      description="Receitas e despesas centralizadas — Intranet + Asaas + ADVBox"
    >
      {/* Ações primárias — alinhadas à direita */}
      <div className="flex flex-wrap justify-end gap-2 mb-4">
        <Button onClick={() => handleNew("despesa")} variant="outline" className="gap-2">
          <ArrowDownCircle className="h-4 w-4" /> Nova Despesa
        </Button>
        <Button onClick={() => handleNew("receita")} className="gap-2">
          <ArrowUpCircle className="h-4 w-4" /> Nova Receita
        </Button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">Receitas no período</div>
            <div className="text-xl font-semibold text-green-600">
              R$ {totalReceitas.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">Despesas no período</div>
            <div className="text-xl font-semibold text-red-600">
              R$ {totalDespesas.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground flex items-center gap-1">
              <AlertCircle className="h-3 w-3" /> Pendentes sync ADVBox
            </div>
            <div className="text-xl font-semibold">{pendingSync}</div>
          </CardContent>
        </Card>
      </div>

      {/* Filtros */}
      <Card className="mb-4">
        <CardContent className="p-4 space-y-3">
          <FinancePeriodFilter period={period} onPeriodChange={setPeriod} customRange={customRange} onCustomRangeChange={setCustomRange} />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <Tabs value={tipoTab} onValueChange={(v) => setTipoTab(v as any)}>
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="todos">Todos</TabsTrigger>
                <TabsTrigger value="receita">Receitas</TabsTrigger>
                <TabsTrigger value="despesa">Despesas</TabsTrigger>
              </TabsList>
            </Tabs>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger><SelectValue placeholder="Status" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">Todos os status</SelectItem>
                <SelectItem value="pendente">Pendente</SelectItem>
                <SelectItem value="pago">Pago</SelectItem>
                <SelectItem value="atrasado">Atrasado</SelectItem>
                <SelectItem value="cancelado">Cancelado</SelectItem>
              </SelectContent>
            </Select>
            <div className="relative">
              <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input className="pl-8" placeholder="Buscar pessoa, categoria, descrição..." value={busca} onChange={(e) => setBusca(e.target.value)} />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Tabela */}
      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              Nenhum lançamento no período. Clique em "Lançar Receita" ou "Lançar Despesa".
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tipo</TableHead>
                    <TableHead>Vencimento</TableHead>
                    <TableHead>Pessoa</TableHead>
                    <TableHead>Categoria</TableHead>
                    <TableHead>Descrição</TableHead>
                    <TableHead className="text-right">Valor</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Sync</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((r: any) => (
                    <TableRow key={r.id}>
                      <TableCell>
                        {r.tipo === "receita" ? (
                          <Badge className="bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300">Receita</Badge>
                        ) : (
                          <Badge className="bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300">Despesa</Badge>
                        )}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {r.data_vencimento ? format(parseISO(r.data_vencimento), "dd/MM/yyyy") : "—"}
                      </TableCell>
                      <TableCell>{r.cliente_nome || "—"}</TableCell>
                      <TableCell>{r.categoria || "—"}</TableCell>
                      <TableCell className="max-w-xs truncate">{r.descricao || "—"}</TableCell>
                      <TableCell className="text-right font-medium">
                        R$ {Number(r.valor).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                      </TableCell>
                      <TableCell>
                        <Badge variant={STATUS_VARIANT[r.status] || "outline"}>
                          {STATUS_LABEL[r.status] || r.status}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {r.pendente_sync_advbox ? (
                          <Badge variant="outline" className="text-amber-600 border-amber-300">Pendente</Badge>
                        ) : r.advbox_transaction_id ? (
                          <Badge variant="outline" className="text-green-600 border-green-300">OK</Badge>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <NovoLancamentoDialog open={openNew} onOpenChange={setOpenNew} defaultTipo={defaultTipoNew} />
    </ModulePage>
  );
}
