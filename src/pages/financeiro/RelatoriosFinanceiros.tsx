import { useEffect, useMemo, useState } from "react";
import HowToUseCard from "@/components/financeiro/HowToUseCard";
import ModulePage from "@/components/layout/ModulePage";
import ManualHelpButton from "@/components/help/ManualHelpButton";
import {
  BarChart3, Download, TrendingUp, TrendingDown, DollarSign, Loader2, Search,
  Wallet, AlertTriangle, Target, Sparkles, Receipt, ArrowUpRight, ArrowDownRight,
  PieChart as PieIcon, Users, FileText, Scale, Briefcase, Building2,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useUnifiedTransacoes } from "@/hooks/useUnifiedTransacoes";
import { hojeFortaleza } from "@/lib/inadimplencia";
import { dataRecebimento, isRepasseDespesa, isRepasseReceita, unifiedToFinRow } from "@/lib/faturamentoPeriodos";
import { supabase } from "@/integrations/supabase/client";
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  Legend, BarChart, Bar, LineChart, Line,
} from "recharts";
import {
  format, parseISO, isAfter, isBefore, eachMonthOfInterval, startOfMonth,
  endOfMonth, subMonths, subDays, differenceInDays, startOfDay,
} from "date-fns";
import { ptBR } from "date-fns/locale";
import { exportToCSV, exportToPDF } from "@/lib/export-utils";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

type Periodo = "hoje" | "7d" | "30d" | "3m" | "6m" | "1a" | "custom";
const PERIODO_LABEL: Record<Periodo, string> = {
  hoje: "Hoje", "7d": "7 dias", "30d": "30 dias", "3m": "3 meses", "6m": "6 meses", "1a": "1 ano", custom: "Personalizado",
};
const fmt = (v: number) => `R$ ${(v || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtK = (v: number) => Math.abs(v) >= 1000 ? `R$ ${(v / 1000).toFixed(1).replace(".", ",")}k` : `R$ ${v.toFixed(0)}`;
const pct = (v: number) => `${v >= 0 ? "+" : ""}${v.toFixed(1).replace(".", ",")}%`;

function getRange(p: Periodo, custom: { from?: Date; to?: Date }): { start: Date; end: Date } {
  // "Hoje" de Fortaleza, à meia-noite: os limites dos períodos não mudam de dia perto da meia-noite.
  const today = startOfDay(parseISO(hojeFortaleza()));
  switch (p) {
    case "hoje": return { start: startOfDay(today), end: today };
    case "7d": return { start: subDays(today, 6), end: today };
    case "30d": return { start: subDays(today, 29), end: today };
    case "3m": return { start: subMonths(startOfMonth(today), 2), end: endOfMonth(today) };
    case "6m": return { start: subMonths(startOfMonth(today), 5), end: endOfMonth(today) };
    case "1a": return { start: subMonths(startOfMonth(today), 11), end: endOfMonth(today) };
    case "custom": return { start: custom.from || startOfMonth(today), end: custom.to || today };
  }
}

const JURIDICO_FILTERS = [
  { key: "todos", label: "Todos" },
  { key: "honor", label: "Honorários" },
  { key: "rpv", label: "RPV" },
  { key: "precat", label: "Precatórios" },
  { key: "cust", label: "Custas" },
  { key: "trabalh", label: "Trabalhista" },
  { key: "previd", label: "Previdenciário" },
  { key: "banc", label: "Bancário" },
  { key: "civel", label: "Cível" },
  { key: "crim", label: "Criminal" },
] as const;

const STATUS_FILTERS = [
  { key: "todos", label: "Todos" },
  { key: "pagos", label: "Pagos" },
  { key: "pendentes", label: "Pendentes" },
  { key: "atrasados", label: "Atrasados" },
] as const;

const TIPO_FILTERS = [
  { key: "todos", label: "Todos" },
  { key: "income", label: "Entradas" },
  { key: "expense", label: "Saídas" },
] as const;

function KpiCard({
  icon: Icon, label, value, sub, delta, tone = "neutral",
}: {
  icon: any; label: string; value: string; sub?: string; delta?: number;
  tone?: "neutral" | "positive" | "negative" | "warning" | "info";
}) {
  const toneMap: Record<string, string> = {
    positive: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
    negative: "bg-red-500/10 text-red-600 dark:text-red-400",
    warning: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
    info: "bg-sky-500/10 text-sky-600 dark:text-sky-400",
    neutral: "bg-primary/10 text-primary",
  };
  return (
    <Card className="rounded-2xl shadow-sm border-border/60 hover:shadow-md transition-shadow">
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div className={cn("p-2 rounded-xl", toneMap[tone])}><Icon className="w-4 h-4" /></div>
          {delta !== undefined && Number.isFinite(delta) && (
            <span className={cn("text-xs font-medium flex items-center gap-0.5",
              delta >= 0 ? "text-emerald-600" : "text-red-600")}>
              {delta >= 0 ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
              {pct(delta)}
            </span>
          )}
        </div>
        <p className="text-xs text-muted-foreground mt-3">{label}</p>
        <p className="text-xl font-bold tracking-tight mt-0.5">{value}</p>
        {sub && <p className="text-[11px] text-muted-foreground mt-1">{sub}</p>}
      </CardContent>
    </Card>
  );
}

const matchJuridico = (t: any, key: string) => {
  if (key === "todos") return true;
  const hay = `${t.category || ""} ${t.description || ""} ${t.name || ""}`.toLowerCase();
  return hay.includes(key);
};

export default function RelatoriosFinanceiros() {
  // Fonte ÚNICA (mesmo pipeline do Painel, Transações e Inadimplência): inclui Asaas, manuais e ADVBox já
  // deduplicados, sem cobranças excluídas/substituídas. Antes lia só a API do ADVBox (limitada a 3.000 linhas).
  const { unified, isLoading } = useUnifiedTransacoes("1900-01-01", "2999-12-31", { groups: false });
  const transactions = useMemo(
    () =>
      unified
        .filter((t) => t.status !== "cancelado")
        .map((t) => {
          const f = unifiedToFinRow(t);
          const pago = t.status === "recebido" || t.status === "pago";
          return {
            id: f.id,
            entry_type: t.tipo === "receita" ? "income" : "expense",
            // data do pagamento só para o que está PAGO (sem data, vale o vencimento — regra comum a todas as telas)
            date_payment: pago ? dataRecebimento(f) : null,
            date_due: t.data_vencimento,
            amount: t.valor,
            category: f.categoria || t.categoria,
            description: t.descricao,
            name: t.cliente_nome,
            customers: [{ name: t.cliente_nome }],
            // Repasse de cliente (reembolso/despesa adiantada) não é receita nem custo do escritório
            __repasseReceita: isRepasseReceita(f),
            __repasseDespesa: isRepasseDespesa(f),
          } as any;
        }),
    [unified],
  );

  const [period, setPeriod] = useState<Periodo>("30d");
  const [customRange, setCustomRange] = useState<{ from?: Date; to?: Date }>({});
  const [tipo, setTipo] = useState<string>("todos");
  const [statusF, setStatusF] = useState<string>("todos");
  const [juridico, setJuridico] = useState<string>("todos");
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState("overview");

  const range = useMemo(() => getRange(period, customRange), [period, customRange]);
  const prevRange = useMemo(() => {
    const days = differenceInDays(range.end, range.start) + 1;
    return { start: subDays(range.start, days), end: subDays(range.end, days) };
  }, [range]);

  const todayStr = hojeFortaleza();

  const inRange = (t: any, r: { start: Date; end: Date }) => {
    const d = t.date_payment || t.date_due;
    if (!d) return false;
    const date = parseISO(d);
    return (isAfter(date, r.start) || date.getTime() === r.start.getTime()) &&
           (isBefore(date, r.end) || date.getTime() === r.end.getTime());
  };

  const applyFilters = (list: any[]) =>
    list.filter((t) => {
      if (tipo !== "todos") {
        const isInc = t.entry_type === "income";
        if (tipo === "income" && !isInc) return false;
        if (tipo === "expense" && isInc) return false;
      }
      if (statusF !== "todos") {
        const paid = !!t.date_payment;
        const overdue = !paid && t.date_due && t.date_due < todayStr;
        if (statusF === "pagos" && !paid) return false;
        if (statusF === "pendentes" && (paid || overdue)) return false;
        if (statusF === "atrasados" && !overdue) return false;
      }
      if (!matchJuridico(t, juridico)) return false;
      if (search) {
        const hay = `${t.name || ""} ${t.description || ""} ${t.category || ""} ${(t.customers?.[0]?.name || "")}`.toLowerCase();
        if (!hay.includes(search.toLowerCase())) return false;
      }
      return true;
    });

  const filtered = useMemo(() => applyFilters(transactions.filter((t: any) => inRange(t, range))),
    [transactions, range, tipo, statusF, juridico, search]);
  const filteredPrev = useMemo(() => applyFilters(transactions.filter((t: any) => inRange(t, prevRange))),
    [transactions, prevRange, tipo, statusF, juridico, search]);

  const sumPaidIncome = (l: any[]) => l.filter(t => t.entry_type === "income" && t.date_payment && !t.__repasseReceita).reduce((s, t) => s + Number(t.amount || 0), 0);
  const sumPaidExpense = (l: any[]) => l.filter(t => t.entry_type !== "income" && t.date_payment && !t.__repasseDespesa).reduce((s, t) => s + Number(t.amount || 0), 0);
  // "Em aberto" = a vencer. O atrasado fica só em "Em atraso" (antes entrava nos dois e o Faturamento somava o atraso 2 vezes).
  const sumPending = (l: any[]) => l.filter(t => !t.date_payment && t.entry_type === "income" && !t.__repasseReceita && !(t.date_due && t.date_due < todayStr)).reduce((s, t) => s + Number(t.amount || 0), 0);
  const sumOverdue = (l: any[]) => l.filter(t => !t.date_payment && t.date_due && t.date_due < todayStr && t.entry_type === "income" && !t.__repasseReceita).reduce((s, t) => s + Number(t.amount || 0), 0);

  const kpis = useMemo(() => {
    const receitas = sumPaidIncome(filtered);
    const despesas = sumPaidExpense(filtered);
    const lucro = receitas - despesas;
    const aberto = sumPending(filtered);
    const atraso = sumOverdue(filtered);
    // Ticket médio = média dos recebimentos PAGOS (antes dividia pelo total de receitas, inclusive não pagas).
    const incCount = filtered.filter(t => t.entry_type === "income" && t.date_payment && !t.__repasseReceita).length;
    const ticket = incCount > 0 ? receitas / incCount : 0;
    const margem = receitas > 0 ? (lucro / receitas) * 100 : 0;
    const faturamento = receitas + aberto + atraso;

    const receitasPrev = sumPaidIncome(filteredPrev);
    const despesasPrev = sumPaidExpense(filteredPrev);
    const lucroPrev = receitasPrev - despesasPrev;
    const fatPrev = receitasPrev + sumPending(filteredPrev) + sumOverdue(filteredPrev);

    const delta = (cur: number, prev: number) => prev > 0 ? ((cur - prev) / prev) * 100 : (cur > 0 ? 100 : 0);

    return {
      receitas, despesas, lucro, aberto, atraso, ticket, margem, faturamento,
      dReceitas: delta(receitas, receitasPrev),
      dDespesas: delta(despesas, despesasPrev),
      dLucro: delta(lucro, lucroPrev),
      dFat: delta(faturamento, fatPrev),
    };
  }, [filtered, filteredPrev]);

  // Evolução mensal (apenas pagos)
  const months = useMemo(() => {
    try { return eachMonthOfInterval({ start: startOfMonth(range.start), end: endOfMonth(range.end) }); }
    catch { return [new Date()]; }
  }, [range]);

  const evolucao = useMemo(() => {
    let saldoAcc = 0;
    return months.map((m) => {
      const ms = startOfMonth(m), me = endOfMonth(m);
      const inMonth = filtered.filter((t: any) => {
        if (!t.date_payment) return false;
        const d = parseISO(t.date_payment);
        return d >= ms && d <= me;
      });
      const receitas = inMonth.filter(t => t.entry_type === "income" && !t.__repasseReceita).reduce((s, t) => s + Number(t.amount || 0), 0);
      const despesas = inMonth.filter(t => t.entry_type !== "income" && !t.__repasseDespesa).reduce((s, t) => s + Number(t.amount || 0), 0);
      saldoAcc += receitas - despesas;
      return { mes: format(m, "MMM/yy", { locale: ptBR }), Receitas: receitas, Despesas: despesas, Lucro: receitas - despesas, Saldo: saldoAcc };
    });
  }, [filtered, months]);

  const categorias = useMemo(() => {
    const map: Record<string, number> = {};
    filtered.filter(t => t.entry_type !== "income" && !t.__repasseDespesa).forEach((t: any) => {
      const cat = t.category || t.responsible || "Outros";
      map[cat] = (map[cat] || 0) + Number(t.amount || 0);
    });
    return Object.entries(map).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 8);
  }, [filtered]);

  const topClientes = useMemo(() => {
    const map: Record<string, number> = {};
    filtered.filter(t => t.entry_type === "income" && t.date_payment && !t.__repasseReceita).forEach((t: any) => {
      const cli = t.customers?.[0]?.name || t.name || "—";
      map[cli] = (map[cli] || 0) + Number(t.amount || 0);
    });
    return Object.entries(map).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 8);
  }, [filtered]);

  const breakdownLegal = useMemo(() => {
    const cats = ["honor", "rpv", "precat", "cust"];
    const labels: Record<string, string> = { honor: "Honorários", rpv: "RPV", precat: "Precatórios", cust: "Custas" };
    return cats.map((k) => {
      const total = filtered.filter((t: any) => {
        const hay = `${t.category || ""} ${t.description || ""}`.toLowerCase();
        return hay.includes(k) && t.entry_type === "income" && t.date_payment && !t.__repasseReceita;
      }).reduce((s, t) => s + Number(t.amount || 0), 0);
      return { name: labels[k], value: total };
    });
  }, [filtered]);

  const inadimplentes = useMemo(() => {
    return filtered
      .filter((t: any) => !t.date_payment && t.date_due && t.date_due < todayStr && t.entry_type === "income" && !t.__repasseReceita)
      .map((t: any) => ({
        cliente: t.customers?.[0]?.name || t.name || "—",
        descricao: t.description || t.category || "",
        vencimento: t.date_due,
        valor: Number(t.amount || 0),
        dias: differenceInDays(parseISO(todayStr), parseISO(t.date_due)),
      }))
      .sort((a, b) => b.valor - a.valor);
  }, [filtered, todayStr]);

  const insights = useMemo(() => {
    const out: { tone: "positive" | "negative" | "warning" | "info"; text: string }[] = [];
    if (kpis.dReceitas > 5) out.push({ tone: "positive", text: `Receitas cresceram ${pct(kpis.dReceitas)} vs período anterior.` });
    if (kpis.dReceitas < -5) out.push({ tone: "negative", text: `Receitas caíram ${pct(kpis.dReceitas)} vs período anterior.` });
    if (kpis.margem >= 20) out.push({ tone: "positive", text: `Margem líquida saudável: ${kpis.margem.toFixed(1).replace(".", ",")}%.` });
    if (kpis.margem < 10 && kpis.receitas > 0) out.push({ tone: "warning", text: `Margem líquida apertada: ${kpis.margem.toFixed(1).replace(".", ",")}%.` });
    const topLegal = [...breakdownLegal].sort((a, b) => b.value - a.value)[0];
    if (topLegal && topLegal.value > 0) out.push({ tone: "info", text: `Maior receita veio de ${topLegal.name} (${fmt(topLegal.value)}).` });
    if (inadimplentes.length > 0) out.push({ tone: "warning", text: `${inadimplentes.length} cliente(s) inadimplente(s) totalizando ${fmt(inadimplentes.reduce((s, i) => s + i.valor, 0))}.` });
    if (categorias[0] && categorias[0].value > 0) out.push({ tone: "info", text: `Maior categoria de despesa: ${categorias[0].name} (${fmt(categorias[0].value)}).` });
    if (kpis.dDespesas > 15) out.push({ tone: "warning", text: `Despesas subiram ${pct(kpis.dDespesas)} vs período anterior.` });
    return out.slice(0, 6);
  }, [kpis, breakdownLegal, inadimplentes, categorias]);

  // ---------- Quick Reports ----------
  const periodLabel = `${format(range.start, "dd/MM/yy")} a ${format(range.end, "dd/MM/yy")}`;

  const buildRows = (rows: any[]) =>
    rows.map((t: any) => ({
      data: t.date_payment || t.date_due || "",
      tipo: t.entry_type === "income" ? "Entrada" : "Saída",
      cliente: t.customers?.[0]?.name || t.name || "",
      descricao: t.description || "",
      categoria: t.category || "",
      valor: Number(t.amount || 0).toFixed(2),
      status: t.date_payment ? "Pago" : (t.date_due && t.date_due < todayStr ? "Atrasado" : "Pendente"),
    }));

  const REL_COLS = [
    { key: "data", label: "Data" },
    { key: "tipo", label: "Tipo" },
    { key: "cliente", label: "Cliente" },
    { key: "descricao", label: "Descrição" },
    { key: "categoria", label: "Categoria" },
    { key: "valor", label: "Valor (R$)" },
    { key: "status", label: "Status" },
  ];

  const exportar = (kind: "csv" | "pdf", subset: any[], title: string) => {
    if (subset.length === 0) { toast.warning("Sem dados para exportar"); return; }
    const rows = buildRows(subset);
    const fileName = `${title.toLowerCase().replace(/\s+/g, "-")}-${format(new Date(), "yyyyMMdd-HHmm")}`;
    if (kind === "csv") exportToCSV(rows, REL_COLS, fileName);
    else exportToPDF(rows, REL_COLS, `${title} — ${periodLabel}`);
    toast.success(`${title} exportado`);
  };

  const QUICK_REPORTS = [
    { id: "fat", label: "Faturamento", icon: Receipt, getter: () => filtered },
    { id: "ent", label: "Entradas", icon: ArrowUpRight, getter: () => filtered.filter(t => t.entry_type === "income") },
    { id: "sai", label: "Saídas", icon: ArrowDownRight, getter: () => filtered.filter(t => t.entry_type !== "income") },
    { id: "lucro", label: "Lucro Líquido", icon: TrendingUp, getter: () => filtered.filter(t => !!t.date_payment) },
    { id: "inad", label: "Inadimplência", icon: AlertTriangle, getter: () => filtered.filter(t => !t.date_payment && t.date_due && t.date_due < todayStr) },
    { id: "honor", label: "Honorários", icon: Briefcase, getter: () => filtered.filter(t => `${t.category || ""} ${t.description || ""}`.toLowerCase().includes("honor")) },
    { id: "rpv", label: "RPVs", icon: Scale, getter: () => filtered.filter(t => `${t.category || ""} ${t.description || ""}`.toLowerCase().includes("rpv")) },
    { id: "precat", label: "Precatórios", icon: Building2, getter: () => filtered.filter(t => `${t.category || ""} ${t.description || ""}`.toLowerCase().includes("precat")) },
    { id: "custas", label: "Custas", icon: FileText, getter: () => filtered.filter(t => `${t.category || ""} ${t.description || ""}`.toLowerCase().includes("cust")) },
    { id: "completo", label: "Financeiro Completo", icon: BarChart3, getter: () => filtered },
  ] as const;

  return (
    <ModulePage title="Relatórios Financeiros" description="Centro executivo de relatórios, indicadores e análises" icon={BarChart3} headerAction={<ManualHelpButton section="fin-relatorios" />}>
      <HowToUseCard
        title="Como usar — Relatórios Financeiros"
        bullets={[
          "Indicadores executivos da operação: receita, despesa e margem.",
          "Use os filtros de período rápidos (mês, trimestre, ano, personalizado) no topo.",
          "Alterne entre as abas para ver DRE, fluxo, por cliente ou por categoria.",
          "Exporte qualquer tabela em CSV ou PDF pelo botão 'Exportar' do bloco.",
        ]}
      />

      {/* ===== CTA: Faturamento por Cliente (relatório executivo p/ Dra. Sueli) ===== */}
      <Card className="rounded-2xl border-primary/30 bg-gradient-to-r from-primary/5 to-transparent mb-4">
        <CardContent className="p-4 flex flex-wrap items-center gap-3">
          <div className="p-2 rounded-xl bg-primary/15 text-primary">
            <Receipt className="w-5 h-5" />
          </div>
          <div className="flex-1 min-w-[240px]">
            <p className="text-sm font-semibold">Faturamento por Cliente</p>
            <p className="text-xs text-muted-foreground">
              Relatório executivo: contratado, recebido, a receber e projeção 6 meses. Exporta PDF/Excel.
            </p>
          </div>
          <Button size="sm" asChild>
            <a href="/financeiro/faturamento-cliente">
              Abrir relatório <ArrowUpRight className="w-3 h-3 ml-1" />
            </a>
          </Button>
        </CardContent>
      </Card>
      {isLoading && (
        <div className="flex items-center gap-2 mb-3 text-xs text-muted-foreground">
          <Loader2 className="w-3.5 h-3.5 animate-spin" /> Sincronizando com ADVBOX...
        </div>
      )}

      {/* ===== Filtros ===== */}
      <Card className="rounded-2xl border-border/60 mb-4">
        <CardContent className="p-3 flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-1">
            {(Object.keys(PERIODO_LABEL) as Periodo[]).map((p) => (
              <Button key={p} size="sm" variant={period === p ? "default" : "outline"}
                className="h-8 px-3 text-xs rounded-lg" onClick={() => setPeriod(p)}>
                {PERIODO_LABEL[p]}
              </Button>
            ))}
          </div>
          {period === "custom" && (
            <div className="flex items-center gap-1.5">
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" size="sm" className="h-8 text-xs">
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
          <div className="ml-auto flex flex-wrap gap-2 items-center">
            <Select value={tipo} onValueChange={setTipo}>
              <SelectTrigger className="h-8 w-[120px] text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>{TIPO_FILTERS.map(t => <SelectItem key={t.key} value={t.key}>{t.label}</SelectItem>)}</SelectContent>
            </Select>
            <Select value={statusF} onValueChange={setStatusF}>
              <SelectTrigger className="h-8 w-[120px] text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>{STATUS_FILTERS.map(s => <SelectItem key={s.key} value={s.key}>{s.label}</SelectItem>)}</SelectContent>
            </Select>
            <Select value={juridico} onValueChange={setJuridico}>
              <SelectTrigger className="h-8 w-[140px] text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>{JURIDICO_FILTERS.map(j => <SelectItem key={j.key} value={j.key}>{j.label}</SelectItem>)}</SelectContent>
            </Select>
            <div className="relative">
              <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cliente, descrição..."
                className="h-8 pl-7 text-xs w-[200px]" />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* ===== KPIs ===== */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-4 xl:grid-cols-8 gap-3 mb-4">
        <KpiCard icon={Receipt} label="Faturamento Total" value={fmt(kpis.faturamento)} delta={kpis.dFat} tone="info" />
        <KpiCard icon={ArrowUpRight} label="Entradas Recebidas" value={fmt(kpis.receitas)} delta={kpis.dReceitas} tone="positive" />
        <KpiCard icon={ArrowDownRight} label="Saídas Pagas" value={fmt(kpis.despesas)} delta={kpis.dDespesas} tone="negative" />
        <KpiCard icon={TrendingUp} label="Lucro Líquido" value={fmt(kpis.lucro)} delta={kpis.dLucro} tone={kpis.lucro >= 0 ? "positive" : "negative"} />
        <KpiCard icon={Wallet} label="A Vencer no Período" value={fmt(kpis.aberto)} tone="warning" />
        <KpiCard icon={AlertTriangle} label="Em Atraso" value={fmt(kpis.atraso)} tone="negative" />
        <KpiCard icon={DollarSign} label="Ticket Médio" value={fmt(kpis.ticket)} tone="neutral" />
        <KpiCard icon={Target} label="Margem Líquida" value={`${kpis.margem.toFixed(1).replace(".", ",")}%`} tone={kpis.margem >= 15 ? "positive" : "warning"} />
      </div>

      {/* ===== Quick reports ===== */}
      <Card className="rounded-2xl border-border/60 mb-4">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-primary" /> Relatórios Rápidos
            <Badge variant="outline" className="ml-2 text-[10px] font-normal">{periodLabel}</Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-2">
            {QUICK_REPORTS.map((r) => {
              const Icon = r.icon;
              const subset = r.getter();
              return (
                <div key={r.id} className="border border-border/60 rounded-xl p-2.5 flex items-center gap-2 hover:border-primary/40 transition-colors">
                  <div className="p-1.5 rounded-lg bg-primary/10 text-primary"><Icon className="w-3.5 h-3.5" /></div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium truncate">{r.label}</p>
                    <p className="text-[10px] text-muted-foreground">{subset.length} reg.</p>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <Button size="sm" variant="ghost" className="h-6 px-1.5 text-[10px]"
                      onClick={() => exportar("pdf", subset, r.label)}>PDF</Button>
                    <Button size="sm" variant="ghost" className="h-6 px-1.5 text-[10px]"
                      onClick={() => exportar("csv", subset, r.label)}>CSV</Button>
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* ===== Tabs ===== */}
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="h-9 flex-wrap justify-start">
          <TabsTrigger value="overview" className="text-xs">Visão Geral</TabsTrigger>
          <TabsTrigger value="entradas" className="text-xs">Entradas</TabsTrigger>
          <TabsTrigger value="saidas" className="text-xs">Saídas</TabsTrigger>
          <TabsTrigger value="inad" className="text-xs">Inadimplência</TabsTrigger>
          <TabsTrigger value="legal" className="text-xs">Honorários / RPV / Precatórios</TabsTrigger>
          <TabsTrigger value="dre" className="text-xs">DRE</TabsTrigger>
          <TabsTrigger value="fluxo" className="text-xs">Fluxo de Caixa</TabsTrigger>
          <TabsTrigger value="indic" className="text-xs">Indicadores</TabsTrigger>
          <TabsTrigger value="balanco" className="text-xs">Balanço</TabsTrigger>
        </TabsList>

        {/* Visão Geral */}
        <TabsContent value="overview" className="mt-4 space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <Card className="rounded-2xl shadow-sm lg:col-span-2 border-border/60">
              <CardHeader className="pb-1"><CardTitle className="text-sm">Evolução Financeira</CardTitle></CardHeader>
              <CardContent>
                {evolucao.some(e => e.Receitas + e.Despesas > 0) ? (
                  <ResponsiveContainer width="100%" height={280}>
                    <AreaChart data={evolucao}>
                      <defs>
                        <linearGradient id="gR" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="hsl(160,60%,45%)" stopOpacity={0.35} />
                          <stop offset="100%" stopColor="hsl(160,60%,45%)" stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="gD" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="hsl(0,72%,55%)" stopOpacity={0.3} />
                          <stop offset="100%" stopColor="hsl(0,72%,55%)" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                      <XAxis dataKey="mes" fontSize={11} stroke="hsl(var(--muted-foreground))" />
                      <YAxis fontSize={11} tickFormatter={fmtK} stroke="hsl(var(--muted-foreground))" />
                      <Tooltip formatter={(v: number) => fmt(v)} contentStyle={{ borderRadius: 12, fontSize: 12, border: "1px solid hsl(var(--border))" }} />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Area type="monotone" dataKey="Receitas" stroke="hsl(160,60%,45%)" fill="url(#gR)" strokeWidth={2} />
                      <Area type="monotone" dataKey="Despesas" stroke="hsl(0,72%,55%)" fill="url(#gD)" strokeWidth={2} />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : <p className="text-xs text-muted-foreground text-center py-12">Sem dados no período</p>}
              </CardContent>
            </Card>

            <Card className="rounded-2xl shadow-sm border-border/60">
              <CardHeader className="pb-1"><CardTitle className="text-sm flex items-center gap-2"><Sparkles className="w-4 h-4 text-primary" /> Insights</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                {insights.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-6 text-center">Sem insights neste período</p>
                ) : insights.map((i, idx) => (
                  <div key={idx} className={cn("text-xs p-2.5 rounded-lg border-l-2",
                    i.tone === "positive" && "bg-emerald-500/5 border-emerald-500 text-emerald-700 dark:text-emerald-400",
                    i.tone === "negative" && "bg-red-500/5 border-red-500 text-red-700 dark:text-red-400",
                    i.tone === "warning" && "bg-amber-500/5 border-amber-500 text-amber-700 dark:text-amber-400",
                    i.tone === "info" && "bg-sky-500/5 border-sky-500 text-sky-700 dark:text-sky-400")}>
                    {i.text}
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card className="rounded-2xl shadow-sm border-border/60">
              <CardHeader className="pb-1"><CardTitle className="text-sm flex items-center gap-2"><PieIcon className="w-4 h-4" /> Categorias de Despesa</CardTitle></CardHeader>
              <CardContent>
                {categorias.length > 0 ? (
                  <ResponsiveContainer width="100%" height={260}>
                    <BarChart data={categorias} layout="vertical" margin={{ left: 8, right: 16 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" horizontal={false} />
                      <XAxis type="number" fontSize={11} tickFormatter={fmtK} stroke="hsl(var(--muted-foreground))" />
                      <YAxis type="category" dataKey="name" fontSize={11} width={120} stroke="hsl(var(--muted-foreground))" />
                      <Tooltip formatter={(v: number) => fmt(v)} contentStyle={{ borderRadius: 12, fontSize: 12, border: "1px solid hsl(var(--border))" }} />
                      <Bar dataKey="value" fill="hsl(0,72%,55%)" radius={[0, 6, 6, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : <p className="text-xs text-muted-foreground text-center py-12">Sem dados</p>}
              </CardContent>
            </Card>

            <Card className="rounded-2xl shadow-sm border-border/60">
              <CardHeader className="pb-1"><CardTitle className="text-sm flex items-center gap-2"><Users className="w-4 h-4" /> Top Clientes (Receita)</CardTitle></CardHeader>
              <CardContent>
                {topClientes.length > 0 ? (
                  <ResponsiveContainer width="100%" height={260}>
                    <BarChart data={topClientes} layout="vertical" margin={{ left: 8, right: 16 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" horizontal={false} />
                      <XAxis type="number" fontSize={11} tickFormatter={fmtK} stroke="hsl(var(--muted-foreground))" />
                      <YAxis type="category" dataKey="name" fontSize={11} width={120} stroke="hsl(var(--muted-foreground))" />
                      <Tooltip formatter={(v: number) => fmt(v)} contentStyle={{ borderRadius: 12, fontSize: 12, border: "1px solid hsl(var(--border))" }} />
                      <Bar dataKey="value" fill="hsl(160,60%,45%)" radius={[0, 6, 6, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : <p className="text-xs text-muted-foreground text-center py-12">Sem dados</p>}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Entradas */}
        <TabsContent value="entradas" className="mt-4">
          <RelatorioTabela
            title="Relatório de Entradas"
            rows={filtered.filter(t => t.entry_type === "income")}
            todayStr={todayStr}
            onExport={(k) => exportar(k, filtered.filter(t => t.entry_type === "income"), "Relatório de Entradas")}
          />
        </TabsContent>

        {/* Saídas */}
        <TabsContent value="saidas" className="mt-4">
          <RelatorioTabela
            title="Relatório de Saídas"
            rows={filtered.filter(t => t.entry_type !== "income")}
            todayStr={todayStr}
            onExport={(k) => exportar(k, filtered.filter(t => t.entry_type !== "income"), "Relatório de Saídas")}
          />
        </TabsContent>

        {/* Inadimplência */}
        <TabsContent value="inad" className="mt-4">
          <Card className="rounded-2xl shadow-sm border-border/60">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm">Inadimplência ({inadimplentes.length})</CardTitle>
              <div className="flex gap-1">
                <Button size="sm" variant="outline" className="h-7 text-xs"
                  onClick={() => exportar("pdf", filtered.filter(t => !t.date_payment && t.date_due && t.date_due < todayStr && t.entry_type === "income"), "Inadimplência")}>
                  <Download className="w-3 h-3 mr-1" /> PDF
                </Button>
                <Button size="sm" variant="outline" className="h-7 text-xs"
                  onClick={() => exportar("csv", filtered.filter(t => !t.date_payment && t.date_due && t.date_due < todayStr && t.entry_type === "income"), "Inadimplência")}>
                  <Download className="w-3 h-3 mr-1" /> CSV
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {inadimplentes.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-12">Sem inadimplência no período</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-xs">Cliente</TableHead>
                      <TableHead className="text-xs">Descrição</TableHead>
                      <TableHead className="text-xs">Vencimento</TableHead>
                      <TableHead className="text-xs text-right">Dias</TableHead>
                      <TableHead className="text-xs text-right">Valor</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {inadimplentes.slice(0, 50).map((i, idx) => (
                      <TableRow key={idx}>
                        <TableCell className="text-xs font-medium">{i.cliente}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">{i.descricao}</TableCell>
                        <TableCell className="text-xs">{format(parseISO(i.vencimento), "dd/MM/yyyy")}</TableCell>
                        <TableCell className="text-xs text-right">
                          <Badge variant={i.dias > 30 ? "destructive" : "secondary"} className="text-[10px]">{i.dias}d</Badge>
                        </TableCell>
                        <TableCell className="text-xs text-right font-semibold text-red-600">{fmt(i.valor)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Honorários / RPV / Precatórios */}
        <TabsContent value="legal" className="mt-4 space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {breakdownLegal.map((b) => (
              <Card key={b.name} className="rounded-2xl border-border/60">
                <CardContent className="p-4">
                  <p className="text-xs text-muted-foreground">{b.name}</p>
                  <p className="text-lg font-bold mt-1">{fmt(b.value)}</p>
                </CardContent>
              </Card>
            ))}
          </div>
          <Card className="rounded-2xl border-border/60">
            <CardHeader className="pb-1"><CardTitle className="text-sm">Distribuição por Categoria Jurídica</CardTitle></CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={breakdownLegal}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                  <XAxis dataKey="name" fontSize={11} stroke="hsl(var(--muted-foreground))" />
                  <YAxis fontSize={11} tickFormatter={fmtK} stroke="hsl(var(--muted-foreground))" />
                  <Tooltip formatter={(v: number) => fmt(v)} contentStyle={{ borderRadius: 12, fontSize: 12, border: "1px solid hsl(var(--border))" }} />
                  <Bar dataKey="value" fill="hsl(215,80%,50%)" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </TabsContent>

        {/* DRE */}
        <TabsContent value="dre" className="mt-4">
          <Card className="rounded-2xl shadow-sm border-border/60">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm">Demonstrativo de Resultado (DRE)</CardTitle>
              <div className="flex gap-1">
                <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => {
                  const rows = evolucao.map(r => ({ mes: r.mes, receitas: r.Receitas.toFixed(2), despesas: r.Despesas.toFixed(2), lucro: r.Lucro.toFixed(2) }));
                  exportToCSV(rows, [{ key: "mes", label: "Mês" }, { key: "receitas", label: "Receitas" }, { key: "despesas", label: "Despesas" }, { key: "lucro", label: "Resultado" }], `dre-${format(new Date(), "yyyyMMdd")}`);
                  toast.success("DRE exportado");
                }}><Download className="w-3 h-3 mr-1" /> CSV</Button>
              </div>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={evolucao}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                  <XAxis dataKey="mes" fontSize={11} stroke="hsl(var(--muted-foreground))" />
                  <YAxis fontSize={11} tickFormatter={fmtK} stroke="hsl(var(--muted-foreground))" />
                  <Tooltip formatter={(v: number) => fmt(v)} contentStyle={{ borderRadius: 12, fontSize: 12, border: "1px solid hsl(var(--border))" }} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="Receitas" fill="hsl(160,60%,45%)" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Despesas" fill="hsl(0,72%,55%)" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Lucro" fill="hsl(215,80%,50%)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
              <Table className="mt-4">
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-xs">Mês</TableHead>
                    <TableHead className="text-xs text-right">Receitas</TableHead>
                    <TableHead className="text-xs text-right">Despesas</TableHead>
                    <TableHead className="text-xs text-right">Resultado</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {evolucao.map(r => (
                    <TableRow key={r.mes}>
                      <TableCell className="text-xs font-medium">{r.mes}</TableCell>
                      <TableCell className="text-xs text-right text-emerald-600">{fmt(r.Receitas)}</TableCell>
                      <TableCell className="text-xs text-right text-red-600">{fmt(r.Despesas)}</TableCell>
                      <TableCell className={cn("text-xs text-right font-semibold", r.Lucro >= 0 ? "text-emerald-600" : "text-red-600")}>{fmt(r.Lucro)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Fluxo */}
        <TabsContent value="fluxo" className="mt-4">
          <Card className="rounded-2xl shadow-sm border-border/60">
            <CardHeader className="pb-1"><CardTitle className="text-sm">Fluxo de Caixa Acumulado</CardTitle></CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={evolucao}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                  <XAxis dataKey="mes" fontSize={11} stroke="hsl(var(--muted-foreground))" />
                  <YAxis fontSize={11} tickFormatter={fmtK} stroke="hsl(var(--muted-foreground))" />
                  <Tooltip formatter={(v: number) => fmt(v)} contentStyle={{ borderRadius: 12, fontSize: 12, border: "1px solid hsl(var(--border))" }} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Line type="monotone" dataKey="Receitas" stroke="hsl(160,60%,45%)" strokeWidth={2} dot={{ r: 3 }} />
                  <Line type="monotone" dataKey="Despesas" stroke="hsl(0,72%,55%)" strokeWidth={2} dot={{ r: 3 }} />
                  <Line type="monotone" dataKey="Saldo" stroke="hsl(215,80%,50%)" strokeWidth={2.5} dot={{ r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Indicadores */}
        <TabsContent value="indic" className="mt-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <KpiCard icon={Target} label="Margem Líquida" value={`${kpis.margem.toFixed(1).replace(".", ",")}%`} tone={kpis.margem >= 15 ? "positive" : "warning"} />
            <KpiCard icon={TrendingUp} label="Crescimento Receita" value={pct(kpis.dReceitas)} tone={kpis.dReceitas >= 0 ? "positive" : "negative"} />
            <KpiCard icon={AlertTriangle} label="Inadimplência" value={fmt(kpis.atraso)} sub={`${inadimplentes.length} cliente(s)`} tone="warning" />
            <KpiCard icon={DollarSign} label="Ticket Médio" value={fmt(kpis.ticket)} tone="info" />
            <KpiCard icon={TrendingDown} label="Custo Operacional" value={fmt(kpis.despesas)} delta={kpis.dDespesas} tone="negative" />
            <KpiCard icon={Briefcase} label="Lucro Operacional" value={fmt(kpis.lucro)} delta={kpis.dLucro} tone={kpis.lucro >= 0 ? "positive" : "negative"} />
            <KpiCard icon={Receipt} label="Faturamento Bruto" value={fmt(kpis.faturamento)} delta={kpis.dFat} tone="info" />
            <KpiCard icon={Wallet} label="A Receber" value={fmt(kpis.aberto)} tone="warning" />
          </div>
        </TabsContent>

        {/* Balanço */}
        <TabsContent value="balanco" className="mt-4">
          <Card className="rounded-2xl shadow-sm border-border/60">
            <CardHeader className="pb-1"><CardTitle className="text-sm">Balanço Patrimonial Simplificado</CardTitle></CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <h3 className="text-xs font-semibold mb-3 text-emerald-600 uppercase tracking-wide">Ativo</h3>
                  <Table>
                    <TableBody>
                      <TableRow><TableCell className="text-xs">Recebido</TableCell><TableCell className="text-xs text-right font-medium">{fmt(kpis.receitas)}</TableCell></TableRow>
                      <TableRow><TableCell className="text-xs">A Receber</TableCell><TableCell className="text-xs text-right font-medium">{fmt(kpis.aberto)}</TableCell></TableRow>
                      <TableRow><TableCell className="text-xs">Em Atraso</TableCell><TableCell className="text-xs text-right font-medium text-amber-600">{fmt(kpis.atraso)}</TableCell></TableRow>
                      <TableRow className="font-bold border-t-2"><TableCell className="text-xs">Total Ativo</TableCell><TableCell className="text-xs text-right">{fmt(kpis.receitas + kpis.aberto + kpis.atraso)}</TableCell></TableRow>
                    </TableBody>
                  </Table>
                </div>
                <div>
                  <h3 className="text-xs font-semibold mb-3 text-red-600 uppercase tracking-wide">Passivo</h3>
                  <Table>
                    <TableBody>
                      <TableRow><TableCell className="text-xs">Pago</TableCell><TableCell className="text-xs text-right font-medium">{fmt(kpis.despesas)}</TableCell></TableRow>
                      <TableRow><TableCell className="text-xs">A Pagar</TableCell><TableCell className="text-xs text-right font-medium">{fmt(filtered.filter(t => !t.date_payment && t.entry_type !== "income").reduce((s, t) => s + Number(t.amount || 0), 0))}</TableCell></TableRow>
                      <TableRow className="font-bold border-t-2"><TableCell className="text-xs">Total Passivo</TableCell><TableCell className="text-xs text-right">{fmt(kpis.despesas + filtered.filter(t => !t.date_payment && t.entry_type !== "income").reduce((s, t) => s + Number(t.amount || 0), 0))}</TableCell></TableRow>
                    </TableBody>
                  </Table>
                </div>
              </div>
              <div className="mt-6 p-4 rounded-xl bg-muted/40 text-center">
                <p className="text-xs text-muted-foreground">Patrimônio Líquido</p>
                <p className={cn("text-2xl font-bold mt-1", kpis.lucro >= 0 ? "text-emerald-600" : "text-red-600")}>{fmt(kpis.lucro)}</p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </ModulePage>
  );
}

function RelatorioTabela({ title, rows, todayStr, onExport }: { title: string; rows: any[]; todayStr: string; onExport: (k: "csv" | "pdf") => void }) {
  return (
    <Card className="rounded-2xl shadow-sm border-border/60">
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-sm">{title} ({rows.length})</CardTitle>
        <div className="flex gap-1">
          <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => onExport("pdf")}><Download className="w-3 h-3 mr-1" /> PDF</Button>
          <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => onExport("csv")}><Download className="w-3 h-3 mr-1" /> CSV</Button>
        </div>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="text-xs text-muted-foreground text-center py-12">Sem dados no período</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-xs">Data</TableHead>
                <TableHead className="text-xs">Cliente / Descrição</TableHead>
                <TableHead className="text-xs">Categoria</TableHead>
                <TableHead className="text-xs">Status</TableHead>
                <TableHead className="text-xs text-right">Valor</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.slice(0, 100).map((t: any, idx) => {
                const paid = !!t.date_payment;
                const overdue = !paid && t.date_due && t.date_due < todayStr;
                const dateStr = t.date_payment || t.date_due;
                return (
                  <TableRow key={idx}>
                    <TableCell className="text-xs">{dateStr ? format(parseISO(dateStr), "dd/MM/yy") : "—"}</TableCell>
                    <TableCell className="text-xs">
                      <div className="font-medium">{t.customers?.[0]?.name || t.name || "—"}</div>
                      {t.description && <div className="text-[10px] text-muted-foreground truncate max-w-[300px]">{t.description}</div>}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">{t.category || "—"}</TableCell>
                    <TableCell>
                      <Badge variant={paid ? "default" : overdue ? "destructive" : "secondary"} className="text-[10px]">
                        {paid ? "Pago" : overdue ? "Atrasado" : "Pendente"}
                      </Badge>
                    </TableCell>
                    <TableCell className={cn("text-xs text-right font-semibold",
                      t.entry_type === "income" ? "text-emerald-600" : "text-red-600")}>
                      {fmt(Number(t.amount || 0))}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
        {rows.length > 100 && <p className="text-[10px] text-muted-foreground text-center mt-2">Mostrando 100 de {rows.length}. Exporte para ver todos.</p>}
      </CardContent>
    </Card>
  );
}
