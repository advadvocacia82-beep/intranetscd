import { useMemo, useState } from "react";
import { Receipt, Loader2, Search } from "lucide-react";
import ModulePage from "@/components/layout/ModulePage";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { useFinLancamentos } from "@/hooks/useFinanceiroLocal";
import { format, parseISO } from "date-fns";
import FinancePeriodFilter, { type PeriodType, getPeriodRange } from "@/components/financeiro/FinancePeriodFilter";

const STATUS_VARIANT: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  pago: "default",
  pendente: "secondary",
  atrasado: "destructive",
  cancelado: "outline",
};

export default function LancamentosFinanceiros() {
  const [period, setPeriod] = useState<PeriodType>("mes_atual");
  const [customRange, setCustomRange] = useState<{ from?: Date; to?: Date }>({});
  const [tipo, setTipo] = useState<string>("__all__");
  const [statusFilter, setStatusFilter] = useState<string>("__all__");
  const [busca, setBusca] = useState("");

  const range = useMemo(() => getPeriodRange(period, customRange), [period, customRange]);
  const { data: rows = [], isLoading } = useFinLancamentos({
    start: format(range.start, "yyyy-MM-dd"),
    end: format(range.end, "yyyy-MM-dd"),
    tipo: tipo === "__all__" ? undefined : (tipo as "receita" | "despesa"),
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

  return (
    <ModulePage
      title="Lançamentos Financeiros"
      description="Todas as receitas e despesas (sincronizadas do ADVBox + lançamentos manuais)"
      icon={Receipt}
    >
      <div className="space-y-4">
        <FinancePeriodFilter period={period} onPeriodChange={setPeriod} customRange={customRange} onCustomRangeChange={setCustomRange} />

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <Card className="rounded-2xl"><CardContent className="p-4">
            <div className="text-xs text-muted-foreground">Receitas</div>
            <div className="text-2xl font-semibold text-emerald-600">R$ {totalReceitas.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</div>
          </CardContent></Card>
          <Card className="rounded-2xl"><CardContent className="p-4">
            <div className="text-xs text-muted-foreground">Despesas</div>
            <div className="text-2xl font-semibold text-destructive">R$ {totalDespesas.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</div>
          </CardContent></Card>
          <Card className="rounded-2xl"><CardContent className="p-4">
            <div className="text-xs text-muted-foreground">Saldo</div>
            <div className="text-2xl font-semibold">R$ {(totalReceitas - totalDespesas).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</div>
          </CardContent></Card>
        </div>

        <Card className="rounded-2xl">
          <CardContent className="p-4">
            <div className="flex flex-wrap gap-2 items-end">
              <div className="relative flex-1 min-w-48">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input className="pl-9" placeholder="Buscar cliente, descrição, categoria..." value={busca} onChange={(e) => setBusca(e.target.value)} />
              </div>
              <Select value={tipo} onValueChange={setTipo}>
                <SelectTrigger className="w-40"><SelectValue placeholder="Tipo" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">Todos os tipos</SelectItem>
                  <SelectItem value="receita">Receitas</SelectItem>
                  <SelectItem value="despesa">Despesas</SelectItem>
                </SelectContent>
              </Select>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-40"><SelectValue placeholder="Status" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">Todos os status</SelectItem>
                  <SelectItem value="pago">Pago</SelectItem>
                  <SelectItem value="pendente">Pendente</SelectItem>
                  <SelectItem value="atrasado">Atrasado</SelectItem>
                  <SelectItem value="cancelado">Cancelado</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl">
          <CardContent className="p-0">
            {isLoading ? (
              <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>
            ) : filtered.length === 0 ? (
              <div className="text-center text-muted-foreground py-12 text-sm">
                Nenhum lançamento encontrado. Sincronize o ADVBox em <strong>Financeiro › Sincronizar ADVBox</strong>.
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tipo</TableHead>
                    <TableHead>Cliente</TableHead>
                    <TableHead>Categoria</TableHead>
                    <TableHead>Vencimento</TableHead>
                    <TableHead>Pagamento</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Origem</TableHead>
                    <TableHead className="text-right">Valor</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.slice(0, 500).map((r) => (
                    <TableRow key={r.id}>
                      <TableCell>
                        <Badge variant={r.tipo === "receita" ? "default" : "destructive"} className="text-[10px]">
                          {r.tipo}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm">{r.cliente_nome || "—"}</TableCell>
                      <TableCell className="text-xs">{r.categoria || "—"}</TableCell>
                      <TableCell className="text-xs">{r.data_vencimento ? format(parseISO(r.data_vencimento), "dd/MM/yyyy") : "—"}</TableCell>
                      <TableCell className="text-xs">{r.data_pagamento ? format(parseISO(r.data_pagamento), "dd/MM/yyyy") : "—"}</TableCell>
                      <TableCell>
                        <Badge variant={STATUS_VARIANT[r.status]} className="text-[10px]">{r.status}</Badge>
                      </TableCell>
                      <TableCell className="text-[10px] text-muted-foreground uppercase">{r.origem}</TableCell>
                      <TableCell className={`text-right font-mono text-sm ${r.tipo === "receita" ? "text-emerald-600" : "text-destructive"}`}>
                        R$ {Number(r.valor).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            {filtered.length > 500 && (
              <div className="text-center text-xs text-muted-foreground py-3 border-t">
                Mostrando 500 de {filtered.length}. Refine os filtros para ver mais.
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </ModulePage>
  );
}
