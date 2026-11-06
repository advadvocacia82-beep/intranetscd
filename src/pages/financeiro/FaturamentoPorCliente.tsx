/**
 * Faturamento por Cliente — relatório executivo para a Dra. Sueli.
 *
 * 3 visões:
 *   1. KPIs no topo
 *   2. Tabela cliente-a-cliente (Contratado / Recebido / A Receber / Atraso / Despesas / Lucro)
 *   3. Projeção 6 meses (barras + tabela)
 *
 * Exporta PDF (formatado para apresentação) e Excel (3 abas).
 */
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { aggregateComContratos, fetchContratosEVinculos } from "@/lib/faturamentoContratos";
import ModulePage from "@/components/layout/ModulePage";
import ManualHelpButton from "@/components/help/ManualHelpButton";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Badge } from "@/components/ui/badge";
import {
  Receipt, FileText, Search, Loader2, Download, TrendingUp, Wallet,
  AlertTriangle, Calendar as CalendarIcon, FileSpreadsheet, DollarSign,
  TrendingDown, Percent, PiggyBank,
} from "lucide-react";
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, LabelList, Legend,
} from "recharts";
import { format } from "date-fns";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  computeDRE, exportExcel, exportPDF, fetchUnifiedAll,
  fmtBRL, Periodo, PERIODO_LABEL, projetar6Meses, rangeFor,
} from "@/lib/faturamentoCliente";

const fmtK = (v: number) =>
  Math.abs(v) >= 1000 ? `R$ ${(v / 1000).toFixed(1)}k` : `R$ ${v.toFixed(0)}`;

function KpiCard({
  icon: Icon, label, value, tone = "neutral",
}: {
  icon: any; label: string; value: string;
  tone?: "neutral" | "positive" | "warning" | "negative" | "info";
}) {
  const map: Record<string, string> = {
    positive: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
    negative: "bg-red-500/10 text-red-600 dark:text-red-400",
    warning: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
    info: "bg-sky-500/10 text-sky-600 dark:text-sky-400",
    neutral: "bg-primary/10 text-primary",
  };
  return (
    <Card className="rounded-2xl shadow-sm border-border/60">
      <CardContent className="p-4">
        <div className={cn("inline-flex p-2 rounded-xl", map[tone])}>
          <Icon className="w-4 h-4" />
        </div>
        <p className="text-xs text-muted-foreground mt-3">{label}</p>
        <p className="text-xl font-bold tracking-tight mt-0.5">{value}</p>
      </CardContent>
    </Card>
  );
}

export default function FaturamentoPorCliente() {
  const [periodo, setPeriodo] = useState<Periodo>("6m");
  const [customRange, setCustomRange] = useState<{ from?: Date; to?: Date }>({});
  const [busca, setBusca] = useState("");
  const [exporting, setExporting] = useState<"pdf" | "xlsx" | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["faturamento-cliente"],
    queryFn: fetchUnifiedAll,
    staleTime: 0,
    refetchOnMount: "always",
  });
  const { data: contratosData, isLoading: loadingContratos } = useQuery({
    queryKey: ["fin-contratos"],
    queryFn: fetchContratosEVinculos,
    staleTime: 0,
    refetchOnMount: "always",
  });

  const { start, end } = useMemo(
    () => rangeFor(periodo, customRange),
    [periodo, customRange]
  );

  const fatContratos = useMemo(() => {
    if (!data || !contratosData) return null;
    return aggregateComContratos(data.rows, data.centrosMap, contratosData.contratos, contratosData.vinculos, { start, end, search: busca });
  }, [data, contratosData, start, end, busca]);
  const linhas = fatContratos?.linhas ?? [];

  const projecao = useMemo(() => (data ? projetar6Meses(data.rows) : []), [data]);
  const kpisC = fatContratos?.kpis ?? { contratado: 0, recebido: 0, saldo: 0, emAtraso: 0 };
  const kpis = useMemo(() => ({
    contratadoTotal: kpisC.contratado, recebidoTotal: kpisC.recebido,
    aReceber6m: kpisC.saldo, emAtrasoTotal: kpisC.emAtraso,
  }), [kpisC]);
  const dre = useMemo(() => (data ? computeDRE(data.rows, { start, end }) : null), [data, start, end]);

  const periodoLabel = `${PERIODO_LABEL[periodo]} (${format(start, "dd/MM/yy")} → ${format(end, "dd/MM/yy")})`;

  const totals = useMemo(() => ({
    contratado: linhas.reduce((a, b) => a + b.contratado, 0),
    recebido: linhas.reduce((a, b) => a + b.recebido, 0),
    aReceber: linhas.reduce((a, b) => a + b.aReceber, 0),
    emAtraso: linhas.reduce((a, b) => a + b.emAtraso, 0),
    despesas: linhas.reduce((a, b) => a + b.despesas, 0),
    lucro: linhas.reduce((a, b) => a + b.lucro, 0),
  }), [linhas]);

  const doExport = async (kind: "pdf" | "xlsx") => {
    try {
      setExporting(kind);
      const args = {
        titulo: "Relatório executivo",
        periodoLabel,
        kpis,
        linhas,
        projecao,
        dre: dre || undefined,
      };
      if (kind === "pdf") await exportPDF(args);
      else await exportExcel(args);
      toast.success(`Exportado em ${kind.toUpperCase()}`);
    } catch (e: any) {
      toast.error("Erro ao exportar: " + (e?.message || String(e)));
    } finally {
      setExporting(null);
    }
  };

  return (
    <ModulePage
      title="Faturamento por Cliente"
      description="Relatório executivo: valor contratado, recebido, a receber e projeção 6 meses"
      icon={Receipt}
      headerAction={<ManualHelpButton section="fin-faturamento-cliente" />}
    >
      {/* Header / exports */}
      <Card className="rounded-2xl border-border/60 mb-4">
        <CardContent className="p-3 flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-1">
            {(Object.keys(PERIODO_LABEL) as Periodo[]).map((p) => (
              <Button
                key={p}
                size="sm"
                variant={periodo === p ? "default" : "outline"}
                className="h-8 px-3 text-xs rounded-lg"
                onClick={() => setPeriodo(p)}
              >
                {PERIODO_LABEL[p]}
              </Button>
            ))}
          </div>

          {periodo === "custom" && (
            <div className="flex items-center gap-1.5">
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" size="sm" className="h-8 text-xs">
                    <CalendarIcon className="w-3 h-3 mr-1" />
                    {customRange.from ? format(customRange.from, "dd/MM/yy") : "De"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar mode="single" selected={customRange.from}
                    onSelect={(d) => setCustomRange({ ...customRange, from: d })}
                    className="p-3 pointer-events-auto" />
                </PopoverContent>
              </Popover>
              <span className="text-xs text-muted-foreground">até</span>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" size="sm" className="h-8 text-xs">
                    {customRange.to ? format(customRange.to, "dd/MM/yy") : "Até"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar mode="single" selected={customRange.to}
                    onSelect={(d) => setCustomRange({ ...customRange, to: d })}
                    className="p-3 pointer-events-auto" />
                </PopoverContent>
              </Popover>
            </div>
          )}

          <div className="relative">
            <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
            <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar cliente..."
              className="h-8 pl-7 text-xs w-[200px]" />
          </div>

          <div className="ml-auto flex gap-2">
            <Button size="sm" variant="default" className="h-8 text-xs"
              disabled={!!exporting || isLoading || linhas.length === 0}
              onClick={() => doExport("pdf")}>
              {exporting === "pdf" ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <Download className="w-3 h-3 mr-1" />}
              Exportar PDF
            </Button>
            <Button size="sm" variant="outline" className="h-8 text-xs"
              disabled={!!exporting || isLoading || linhas.length === 0}
              onClick={() => doExport("xlsx")}>
              {exporting === "xlsx" ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <FileSpreadsheet className="w-3 h-3 mr-1" />}
              Exportar Excel
            </Button>
          </div>
        </CardContent>
      </Card>

      {isLoading || loadingContratos ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground py-12 justify-center">
          <Loader2 className="w-4 h-4 animate-spin" /> Carregando dados financeiros...
        </div>
      ) : (
        <>
          {/* KPIs */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
            <KpiCard icon={Receipt} label="Total contratado" value={fmtBRL(kpisC.contratado)} tone="info" />
            <KpiCard icon={TrendingUp} label="Total recebido" value={fmtBRL(kpisC.recebido)} tone="positive" />
            <KpiCard icon={Wallet} label="Saldo a receber" value={fmtBRL(kpisC.saldo)} tone="warning" />
            <KpiCard icon={AlertTriangle} label="Valores em atraso" value={fmtBRL(kpisC.emAtraso)} tone="negative" />
          </div>
          <p className="text-xs text-muted-foreground -mt-2 mb-4">
            Contratado = contratos cadastrados + receitas avulsas sem contrato.
          </p>

          {/* DRE Consolidado */}
          {dre && (
            <Card className="rounded-2xl border-border/60 mb-4">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-2">
                  <DollarSign className="w-4 h-4" /> DRE Consolidado do Escritório
                  <Badge variant="outline" className="text-[10px] font-normal ml-1">{periodoLabel}</Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0 space-y-4">
                <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                  <KpiCard icon={TrendingUp} label="Receita Total" value={fmtBRL(dre.receitaTotal)} tone="positive" />
                  <KpiCard icon={TrendingDown} label="Despesas Totais" value={fmtBRL(dre.despesaTotal)} tone="negative" />
                  <KpiCard icon={Wallet} label="Lucro Líquido" value={fmtBRL(dre.lucroLiquido)} tone={dre.lucroLiquido >= 0 ? "positive" : "negative"} />
                  <KpiCard icon={Percent} label="Margem" value={`${dre.margem.toFixed(1)}%`} tone={dre.margem >= 0 ? "info" : "negative"} />
                  <KpiCard icon={PiggyBank} label="Saldo Acumulado" value={fmtBRL(dre.saldoAcumulado)} tone={dre.saldoAcumulado >= 0 ? "positive" : "negative"} />
                </div>
                <div>
                  <p className="text-xs text-muted-foreground mb-1">Evolução Mensal (Receita × Despesa × Lucro)</p>
                  <ResponsiveContainer width="100%" height={280}>
                    <BarChart data={dre.evolucaoMensal} margin={{ top: 16, right: 16, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                      <XAxis dataKey="mes" fontSize={11} stroke="hsl(var(--muted-foreground))" />
                      <YAxis fontSize={11} tickFormatter={fmtK} stroke="hsl(var(--muted-foreground))" />
                      <Tooltip
                        formatter={(v: number) => fmtBRL(v)}
                        contentStyle={{ borderRadius: 12, fontSize: 12, border: "1px solid hsl(var(--border))" }}
                      />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar dataKey="receita" name="Receita" fill="hsl(142,70%,45%)" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="despesa" name="Despesa" fill="hsl(0,75%,55%)" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="lucro" name="Lucro" fill="hsl(215,80%,55%)" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          )}


          {/* Tabela por Cliente */}
          <Card className="rounded-2xl border-border/60 mb-4">
            <CardHeader className="pb-2 flex flex-row items-center justify-between">
              <CardTitle className="text-sm flex items-center gap-2">
                <FileText className="w-4 h-4" /> Faturamento por Cliente
                <Badge variant="outline" className="text-[10px] font-normal ml-1">
                  {linhas.length} cliente(s)
                </Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              {linhas.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-12">
                  Nenhum cliente com faturamento no período selecionado.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="text-xs">Cliente</TableHead>
                        <TableHead className="text-xs text-right">Contratado</TableHead>
                        <TableHead className="text-xs text-right">Recebido</TableHead>
                        <TableHead className="text-xs text-right">Saldo a receber</TableHead>
                        <TableHead className="text-xs text-right">Em Atraso</TableHead>
                        <TableHead className="text-xs text-right">Despesas Alocadas</TableHead>
                        <TableHead className="text-xs text-right">Lucro</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {linhas.map((l) => (
                        <TableRow key={l.cliente}>
                          <TableCell className="text-xs font-medium max-w-[280px] truncate" title={l.cliente}>
                            {l.cliente}
                          </TableCell>
                          <TableCell className="text-xs text-right font-semibold">{fmtBRL(l.contratado)}</TableCell>
                          <TableCell className="text-xs text-right text-emerald-600">{fmtBRL(l.recebido)}</TableCell>
                          <TableCell className="text-xs text-right text-amber-600">{fmtBRL(l.aReceber)}</TableCell>
                          <TableCell className="text-xs text-right text-red-600">{fmtBRL(l.emAtraso)}</TableCell>
                          <TableCell className="text-xs text-right text-muted-foreground">{fmtBRL(l.despesas)}</TableCell>
                          <TableCell className={cn("text-xs text-right font-semibold",
                            l.lucro >= 0 ? "text-emerald-600" : "text-red-600")}>
                            {fmtBRL(l.lucro)}
                          </TableCell>
                        </TableRow>
                      ))}
                      <TableRow className="bg-muted/40 font-bold">
                        <TableCell className="text-xs">TOTAL</TableCell>
                        <TableCell className="text-xs text-right">{fmtBRL(totals.contratado)}</TableCell>
                        <TableCell className="text-xs text-right text-emerald-600">{fmtBRL(totals.recebido)}</TableCell>
                        <TableCell className="text-xs text-right text-amber-600">{fmtBRL(totals.aReceber)}</TableCell>
                        <TableCell className="text-xs text-right text-red-600">{fmtBRL(totals.emAtraso)}</TableCell>
                        <TableCell className="text-xs text-right">{fmtBRL(totals.despesas)}</TableCell>
                        <TableCell className={cn("text-xs text-right",
                          totals.lucro >= 0 ? "text-emerald-600" : "text-red-600")}>
                          {fmtBRL(totals.lucro)}
                        </TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Projeção 6 meses */}
          <Card className="rounded-2xl border-border/60">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm flex items-center gap-2">
                <TrendingUp className="w-4 h-4" /> Projeção — próximos 6 meses
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={projecao} margin={{ top: 16, right: 16, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                    <XAxis dataKey="mes" fontSize={11} stroke="hsl(var(--muted-foreground))" />
                    <YAxis fontSize={11} tickFormatter={fmtK} stroke="hsl(var(--muted-foreground))" />
                    <Tooltip
                      formatter={(v: number) => fmtBRL(v)}
                      contentStyle={{ borderRadius: 12, fontSize: 12, border: "1px solid hsl(var(--border))" }}
                    />
                    <Bar dataKey="totalPrevisto" fill="hsl(215,80%,50%)" radius={[6, 6, 0, 0]}>
                      <LabelList dataKey="totalPrevisto" position="top" formatter={(v: number) => fmtK(v)} style={{ fontSize: 10 }} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-xs">Mês</TableHead>
                      <TableHead className="text-xs text-right">Parcelas</TableHead>
                      <TableHead className="text-xs text-right">Total a Receber</TableHead>
                      <TableHead className="text-xs text-right">Clientes</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {projecao.map((p) => (
                      <TableRow key={p.mesISO}>
                        <TableCell className="text-xs font-medium">{p.mes}</TableCell>
                        <TableCell className="text-xs text-right">{p.parcelas}</TableCell>
                        <TableCell className="text-xs text-right font-semibold">{fmtBRL(p.totalPrevisto)}</TableCell>
                        <TableCell className="text-xs text-right">{p.clientes}</TableCell>
                      </TableRow>
                    ))}
                    <TableRow className="bg-muted/40 font-bold">
                      <TableCell className="text-xs">TOTAL</TableCell>
                      <TableCell className="text-xs text-right">
                        {projecao.reduce((a, b) => a + b.parcelas, 0)}
                      </TableCell>
                      <TableCell className="text-xs text-right">
                        {fmtBRL(projecao.reduce((a, b) => a + b.totalPrevisto, 0))}
                      </TableCell>
                      <TableCell className="text-xs text-right">—</TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </ModulePage>
  );
}
