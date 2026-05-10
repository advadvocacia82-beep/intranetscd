import { useState, useMemo } from "react";
import ModulePage from "@/components/layout/ModulePage";
import PageGuide from "@/components/help/PageGuide";
import { HELP_CONTENT } from "@/components/help/helpContent";
import { DollarSign, Search, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAdvboxAllTransactions } from "@/hooks/useAdvbox";
import { format, parseISO, isAfter, isBefore } from "date-fns";
import FinancePeriodFilter, { type PeriodType, getPeriodRange } from "@/components/financeiro/FinancePeriodFilter";

const fmt = (v: number) => `R$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`;

export default function ContasPagar() {
  const { data: allData, isLoading } = useAdvboxAllTransactions();
  const transactions = allData?.data || [];

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("todos");
  const [period, setPeriod] = useState<PeriodType>("mes_atual");
  const [customRange, setCustomRange] = useState<{ from?: Date; to?: Date }>({});

  const range = useMemo(() => getPeriodRange(period, customRange), [period, customRange]);
  const todayStr = format(new Date(), "yyyy-MM-dd");

  const filtered = useMemo(() => {
    return transactions
      .filter((t: any) => t.entry_type !== "income")
      .filter((t: any) => {
        const d = t.date_due || t.date_payment;
        if (!d) return false;
        const date = parseISO(d);
        return (isAfter(date, range.start) || date.getTime() === range.start.getTime()) &&
               (isBefore(date, range.end) || date.getTime() === range.end.getTime());
      })
      .filter((t: any) => {
        if (search) {
          const s = search.toLowerCase();
          return (t.name || "").toLowerCase().includes(s) || (t.description || "").toLowerCase().includes(s) || (t.responsible || "").toLowerCase().includes(s);
        }
        return true;
      })
      .filter((t: any) => {
        if (statusFilter === "todos") return true;
        if (statusFilter === "pago") return !!t.date_payment;
        if (statusFilter === "aberto") return !t.date_payment && (!t.date_due || t.date_due >= todayStr);
        if (statusFilter === "vencido") return !t.date_payment && t.date_due && t.date_due < todayStr;
        return true;
      })
      .sort((a: any, b: any) => (b.date_due || "").localeCompare(a.date_due || ""));
  }, [transactions, range, search, statusFilter, todayStr]);

  const total = filtered.reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0);
  const totalPago = filtered.filter((t: any) => !!t.date_payment).reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0);
  const totalAberto = filtered.filter((t: any) => !t.date_payment && (!t.date_due || t.date_due >= todayStr)).reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0);
  const totalVencido = filtered.filter((t: any) => !t.date_payment && t.date_due && t.date_due < todayStr).reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0);

  const getStatus = (t: any) => {
    if (t.date_payment) return "pago";
    if (t.date_due && t.date_due < todayStr) return "vencido";
    return "aberto";
  };

  const statusBadge = (status: string) => {
    const map: Record<string, string> = { aberto: "bg-yellow-100 text-yellow-800", pago: "bg-green-100 text-green-800", vencido: "bg-red-100 text-red-800" };
    const labels: Record<string, string> = { aberto: "Pendente", pago: "Pago", vencido: "Vencido" };
    return <Badge className={map[status] || ""}>{labels[status] || status}</Badge>;
  };

  return (
    <ModulePage title="Contas a Pagar" description="Despesas sincronizadas com ADVBOX" icon={DollarSign}>
      <PageGuide id="/financeiro/pagar" entry={HELP_CONTENT["/financeiro/pagar"]} />
      {isLoading && (
        <div className="flex items-center gap-2 mb-4 text-sm text-muted-foreground">
          <Loader2 className="w-4 h-4 animate-spin" /> Sincronizando com ADVBOX...
        </div>
      )}

      <FinancePeriodFilter period={period} onPeriodChange={setPeriod} customRange={customRange} onCustomRangeChange={setCustomRange} />

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <Card><CardContent className="pt-6"><p className="text-sm text-muted-foreground">Total</p><p className="text-2xl font-bold text-foreground">{fmt(total)}</p></CardContent></Card>
        <Card><CardContent className="pt-6"><p className="text-sm text-muted-foreground">Pago</p><p className="text-2xl font-bold text-green-600">{fmt(totalPago)}</p></CardContent></Card>
        <Card><CardContent className="pt-6"><p className="text-sm text-muted-foreground">Pendente</p><p className="text-2xl font-bold text-yellow-600">{fmt(totalAberto)}</p></CardContent></Card>
        <Card><CardContent className="pt-6"><p className="text-sm text-muted-foreground">Vencido</p><p className="text-2xl font-bold text-destructive">{fmt(totalVencido)}</p></CardContent></Card>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={16} />
          <Input placeholder="Buscar fornecedor ou descrição..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos</SelectItem>
            <SelectItem value="aberto">Pendente</SelectItem>
            <SelectItem value="pago">Pago</SelectItem>
            <SelectItem value="vencido">Vencido</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Fornecedor / Responsável</TableHead>
                <TableHead>Descrição</TableHead>
                <TableHead>Centro de Custo</TableHead>
                <TableHead>Valor</TableHead>
                <TableHead>Vencimento</TableHead>
                <TableHead>Pagamento</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">Carregando...</TableCell></TableRow>
              ) : filtered.length === 0 ? (
                <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">Nenhuma despesa encontrada no período</TableCell></TableRow>
              ) : (
                filtered.slice(0, 100).map((t: any) => (
                  <TableRow key={t.id}>
                    <TableCell className="font-medium text-sm">{t.name || t.responsible || "—"}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{t.description || "—"}</TableCell>
                    <TableCell className="text-sm">{t.cost_center || t.category || "—"}</TableCell>
                    <TableCell className="font-mono text-destructive">{fmt(Number(t.amount) || 0)}</TableCell>
                    <TableCell>{t.date_due ? format(parseISO(t.date_due), "dd/MM/yyyy") : "—"}</TableCell>
                    <TableCell>{t.date_payment ? format(parseISO(t.date_payment), "dd/MM/yyyy") : "—"}</TableCell>
                    <TableCell>{statusBadge(getStatus(t))}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
          {filtered.length > 100 && (
            <p className="text-xs text-center text-muted-foreground py-2">Mostrando 100 de {filtered.length} registros</p>
          )}
        </CardContent>
      </Card>
    </ModulePage>
  );
}
