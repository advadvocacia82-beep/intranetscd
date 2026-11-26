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
import { todayISO, fetchContratosEVinculos } from "@/lib/faturamentoContratos";
import { aggregateComContratosFast, contarExitoIndefinidoFast, prepararAgregacao } from "@/lib/faturamentoContratosRapido";
import ModulePage from "@/components/layout/ModulePage";
import ManualHelpButton from "@/components/help/ManualHelpButton";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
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
  computeDRE, exportExcel, exportPDF,
  fmtBRL, Periodo, PERIODO_LABEL, projetar6Meses, rangeFor,
} from "@/lib/faturamentoCliente";
import { janelasFaturamento, repassesPendentes, resumirPeriodo, unifiedToFinRow } from "@/lib/faturamentoPeriodos";
import { useUnifiedTransacoes } from "@/hooks/useUnifiedTransacoes";
import { supabase } from "@/integrations/supabase/client";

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
  const [periodo, setPeriodo] = useState<Periodo | "ano" | "ano-anterior" | "mes-especifico">("6m");
  const anoAtual = Number(todayISO().slice(0, 4));
  const [anoTabela, setAnoTabela] = useState(anoAtual);
  const [mesEspecifico, setMesEspecifico] = useState(todayISO().slice(0, 7));
  const labels = { ...PERIODO_LABEL, ano: "Ano atual (desde 01/01)", "ano-anterior": "Ano anterior", "mes-especifico": "Mês/ano específico" };
  const [customRange, setCustomRange] = useState<{ from?: Date; to?: Date }>({});
  const [busca, setBusca] = useState("");
  const [exporting, setExporting] = useState<"pdf" | "xlsx" | null>(null);

  // MESMA fonte do Painel, Transações e Inadimplência (deduplicada, sem substituídas/excluídas):
  // os totais batem entre as telas. Só o mapa de centros de custo é buscado à parte.
  const { unified, isLoading: loadingUnif } = useUnifiedTransacoes("1900-01-01", "2999-12-31", { groups: false });
  const { data: centrosMap } = useQuery({
    queryKey: ["centros_custo_map"],
    staleTime: 10 * 60 * 1000,
    queryFn: async () => {
      const { data: cc } = await (supabase as any).from("centros_custo").select("id,nome");
      const m: Record<string, string> = {};
      for (const c of (cc || []) as any[]) m[c.id] = c.nome;
      return m;
    },
  });
  const data = useMemo(
    () => (loadingUnif || !centrosMap ? undefined : { rows: unified.map(unifiedToFinRow), centrosMap }),
    [unified, centrosMap, loadingUnif],
  );
  const isLoading = !data;
  const { data: contratosData, isLoading: loadingContratos } = useQuery({
    queryKey: ["fin-contratos"],
    queryFn: fetchContratosEVinculos,
    staleTime: 0,
    refetchOnMount: "always",
  });

  // O pipeline único já tira a duplicidade entre origens (Asaas × ADVBox × importação).
  const rows = useMemo(() => (data ? data.rows : []), [data]);

  const { start, end } = useMemo(
    () => {
      if (periodo === "ano" || periodo === "ano-anterior") {
        const ano = anoAtual - (periodo === "ano-anterior" ? 1 : 0);
        return { start: new Date(ano, 0, 1), end: new Date(ano, 11, 31) };
      }
      if (periodo === "mes-especifico") {
        const [ano, mes] = mesEspecifico.split("-").map(Number);
        return { start: new Date(ano, mes - 1, 1), end: new Date(ano, mes, 0) };
      }
      return rangeFor(periodo, customRange);
    },
    [periodo, customRange, mesEspecifico, anoAtual]
  );

  // O que não depende do período nem da busca (atribuição de contratos, eventos, normalização) é preparado UMA vez
  // e reaproveitado pelas 13 agregações abaixo (antes: 13 vezes, ~20 s com 10 mil linhas).
  const prep = useMemo(
    () => (data && contratosData ? prepararAgregacao(rows, data.centrosMap, contratosData.contratos, contratosData.vinculos) : null),
    [data, rows, contratosData],
  );
  const fatContratos = useMemo(() => {
    if (!prep) return null;
    return aggregateComContratosFast(prep, { start, end, search: busca });
  }, [prep, start, end, busca]);
  const linhas = fatContratos?.linhas ?? [];
  const meses = useMemo(() => Array.from({ length: 12 }, (_, mes) => ({
    nome: ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"][mes],
    kpis: prep ? aggregateComContratosFast(prep, { start: new Date(anoTabela, mes, 1), end: new Date(anoTabela, mes + 1, 0), search: busca }).kpis : { contratado: 0, recebido: 0, saldo: 0, emAtraso: 0 },
  })), [prep, anoTabela, busca]);
  const totalMeses = meses.reduce((a,m) => ({ contratado: a.contratado + m.kpis.contratado, recebido: a.recebido + m.kpis.recebido, emAtraso: a.emAtraso + m.kpis.emAtraso }), { contratado: 0, recebido: 0, emAtraso: 0 });
  const indefinidos = useMemo(
    () => (data && contratosData
      ? contarExitoIndefinidoFast(contratosData.contratos.filter(c => (!busca || c.cliente_nome.toLowerCase().includes(busca.toLowerCase())) && c.data_contrato >= format(start, "yyyy-MM-dd") && c.data_contrato <= format(end, "yyyy-MM-dd")), rows, contratosData.vinculos)
      : 0),
    [data, contratosData, rows, busca, start, end],
  );

  const projecao = useMemo(() => (data ? projetar6Meses(rows) : []), [data, rows]);
  const kpisC = fatContratos?.kpis ?? { contratado: 0, recebido: 0, saldo: 0, emAtraso: 0 };
  const kpis = useMemo(() => ({
    contratadoTotal: kpisC.contratado, recebidoTotal: kpisC.recebido,
    aReceber6m: kpisC.saldo, emAtrasoTotal: kpisC.emAtraso,
  }), [kpisC]);
  const dre = useMemo(() => (data ? computeDRE(rows, { start, end }) : null), [data, rows, start, end]);

  // Faturamento fixo: ano, últimos 3 e 6 meses (independe do período escolhido acima).
  const janelas = useMemo(() => janelasFaturamento(todayISO()), []);
  const resumosJanela = useMemo(
    () => janelas.map((j) => ({ j, r: resumirPeriodo(rows, j.ini, j.fim) })),
    [janelas, rows],
  );
  const pendRepasse = useMemo(() => repassesPendentes(rows), [rows]);
  // Recebido sem cliente identificado entra no faturamento, mas não aparece na tabela por cliente.
  const recebidoSemCliente = useMemo(() => {
    if (!dre) return 0;
    const porCliente = linhas.reduce((a, b) => a + b.recebido, 0);
    return busca ? 0 : Math.max(0, Math.round((dre.receitaTotal - porCliente) * 100) / 100);
  }, [dre, linhas, busca]);

  const periodoLabel = `${labels[periodo]} (${format(start, "dd/MM/yy")} → ${format(end, "dd/MM/yy")})`;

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
            {(Object.keys(labels) as Array<keyof typeof labels>).map((p) => (
              <Button
                key={p}
                size="sm"
                variant={periodo === p ? "default" : "outline"}
                className="h-8 px-3 text-xs rounded-lg"
                onClick={() => setPeriodo(p)}
              >
                {labels[p]}
              </Button>
            ))}
          </div>

          {periodo === "mes-especifico" && <Input type="month" aria-label="Mês/ano específico" className="w-[180px]" value={mesEspecifico} onChange={e => { if (e.target.value) setMesEspecifico(e.target.value); }} />}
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
          {/* Faturamento do escritório: ano / 3 meses / 6 meses (valores recebidos) */}
          <Card className="rounded-2xl border-border/60 mb-4">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm flex items-center gap-2">
                <TrendingUp className="w-4 h-4" /> Faturamento do escritório
                <Badge variant="outline" className="text-[10px] font-normal ml-1">recebido, sem repasses de clientes</Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-0 space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {resumosJanela.map(({ j, r }) => (
                  <Card key={j.chave} className="rounded-2xl shadow-sm border-border/60">
                    <CardContent className="p-4">
                      <p className="text-xs text-muted-foreground">{j.titulo}</p>
                      <p className="text-2xl font-bold tracking-tight mt-0.5 text-emerald-600 dark:text-emerald-400">{fmtBRL(r.receita)}</p>
                      <p className="text-[11px] text-muted-foreground mt-1">
                        {j.ini.split("-").reverse().join("/")} a {j.fim.split("-").reverse().join("/")} · {r.qtdReceitas} recebimento(s)
                      </p>
                      <div className="mt-2 space-y-0.5 text-[11px]">
                        <div className="flex justify-between"><span className="text-muted-foreground">Despesas do escritório</span><span className="font-medium">{fmtBRL(r.despesaEscritorio)}</span></div>
                        <div className="flex justify-between"><span className="text-muted-foreground">Resultado</span><span className={cn("font-semibold", r.resultado >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400")}>{fmtBRL(r.resultado)}</span></div>
                        <div className="flex justify-between border-t pt-0.5 mt-0.5"><span className="text-muted-foreground">Repasse a clientes (fora do resultado)</span><span className="font-medium">{fmtBRL(r.repasseDespesa)}</span></div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                Faturamento = valores <strong>efetivamente recebidos</strong> (pela data do pagamento), sem cancelados, sem cobranças repetidas entre Asaas/ADVBox
                e sem reembolsos de clientes. Despesas marcadas como <strong>reembolsáveis pelo cliente</strong> são repasse: não entram nas despesas
                nem no resultado do escritório.
                {pendRepasse.qtd > 0 && (
                  <span className="block mt-1">
                    A receber de clientes (repasses ainda não reembolsados): <strong>{fmtBRL(pendRepasse.valor)}</strong> em {pendRepasse.qtd} despesa(s).
                  </span>
                )}
              </p>
            </CardContent>
          </Card>

          {/* KPIs */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
            <KpiCard icon={Receipt} label="Total contratado" value={fmtBRL(kpisC.contratado)} tone="info" />
            <KpiCard icon={TrendingUp} label="Total recebido" value={fmtBRL(kpisC.recebido)} tone="positive" />
            <KpiCard icon={Wallet} label="Saldo a receber" value={fmtBRL(kpisC.saldo)} tone="warning" />
            <KpiCard icon={AlertTriangle} label="Valores em atraso" value={fmtBRL(kpisC.emAtraso)} tone="negative" />
          </div>
          <p className="text-xs text-muted-foreground -mt-2 mb-4">
            Contratado = contratos cadastrados + receitas sem contrato. Pagamentos de um contrato abatem o saldo e não aumentam o valor contratado.
            <span className="block mt-1">{indefinidos} contrato(s) de êxito com valor a definir</span>
            {recebidoSemCliente > 0 && (
              <span className="block mt-1">
                Há {fmtBRL(recebidoSemCliente)} recebidos no período sem cliente identificado: entram no faturamento do escritório e na Receita Total do DRE, mas não aparecem na tabela por cliente.
              </span>
            )}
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
                  <KpiCard icon={TrendingDown} label="Despesas do escritório" value={fmtBRL(dre.despesaTotal)} tone="negative" />
                  <KpiCard icon={Wallet} label="Lucro Líquido" value={fmtBRL(dre.lucroLiquido)} tone={dre.lucroLiquido >= 0 ? "positive" : "negative"} />
                  <KpiCard icon={Percent} label="Margem" value={`${dre.margem.toFixed(1)}%`} tone={dre.margem >= 0 ? "info" : "negative"} />
                  <KpiCard icon={PiggyBank} label="Saldo Acumulado" value={fmtBRL(dre.saldoAcumulado)} tone={dre.saldoAcumulado >= 0 ? "positive" : "negative"} />
                </div>
                {(dre.repasseDespesaTotal > 0 || dre.repasseReceitaTotal > 0) && (
                  <p className="text-xs text-muted-foreground">
                    Fora do resultado (repasse de clientes): despesas adiantadas <strong>{fmtBRL(dre.repasseDespesaTotal)}</strong>
                    {dre.repasseReceitaTotal > 0 && <> · reembolsos recebidos <strong>{fmtBRL(dre.repasseReceitaTotal)}</strong></>}.
                  </p>
                )}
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

          <section className="mb-6" aria-label="Faturamento mês a mês">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <h2 className="text-sm font-semibold">Faturamento mês a mês</h2>
              <Select value={String(anoTabela)} onValueChange={v => setAnoTabela(Number(v))}>
                <SelectTrigger className="w-[140px]" aria-label="Ano do faturamento mensal"><SelectValue /></SelectTrigger>
                <SelectContent>{Array.from(new Set([anoAtual, anoAtual - 1, ...(contratosData?.contratos || []).map(c => Number(c.data_contrato.slice(0,4))), ...(data?.rows || []).map(r => Number((r.data_pagamento || r.data_vencimento || todayISO()).slice(0,4)))])).sort((a,b) => b-a).map(ano => <SelectItem key={ano} value={String(ano)}>{ano}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <Table><TableHeader><TableRow><TableHead>Mês</TableHead><TableHead className="text-right">Contratado</TableHead><TableHead className="text-right">Recebido</TableHead><TableHead className="text-right">Em atraso</TableHead></TableRow></TableHeader>
              <TableBody>{meses.map(m => <TableRow key={m.nome}><TableCell>{m.nome}</TableCell><TableCell className="text-right">{fmtBRL(m.kpis.contratado)}</TableCell><TableCell className="text-right">{fmtBRL(m.kpis.recebido)}</TableCell><TableCell className="text-right">{fmtBRL(m.kpis.emAtraso)}</TableCell></TableRow>)}
                <TableRow className="font-bold"><TableCell>TOTAL</TableCell><TableCell className="text-right">{fmtBRL(totalMeses.contratado)}</TableCell><TableCell className="text-right">{fmtBRL(totalMeses.recebido)}</TableCell><TableCell className="text-right">{fmtBRL(totalMeses.emAtraso)}</TableCell></TableRow>
              </TableBody>
            </Table>
          </section>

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
