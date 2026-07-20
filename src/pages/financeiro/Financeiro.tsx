/**
 * PAINEL FINANCEIRO — Dashboard Executivo Premium (Fintech).
 *
 * Regra de ouro: consome EXCLUSIVAMENTE `useUnifiedTransacoes`, a mesma fonte
 * do menu Financeiro → Transações. Nenhum cálculo próprio, nenhuma query
 * paralela. Alterou Transações? O Painel reflete automaticamente.
 */
import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  DollarSign, TrendingUp, TrendingDown, ArrowRight, AlertTriangle, Wallet,
  Receipt, Users, HelpCircle, Plus, FileText, Loader2,
} from "lucide-react";
import { format, parseISO, startOfMonth, endOfMonth, subMonths } from "date-fns";
import { ptBR } from "date-fns/locale";
import ModulePage from "@/components/layout/ModulePage";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  Popover, PopoverContent, PopoverTrigger,
} from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend,
} from "recharts";
import NovoLancamentoDialog from "@/components/financeiro/NovoLancamentoDialog";
import { useUnifiedTransacoes } from "@/hooks/useUnifiedTransacoes";
import { STATUS_BADGE, type UnifiedTx } from "@/lib/unified-transacoes";

const BRL = (v: number) =>
  (v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const fmtDate = (d?: string | null) =>
  d ? format(parseISO(d.slice(0, 10)), "dd/MM/yy") : "—";

type QuickPeriod = "mes" | "3m" | "6m" | "year" | "custom";

// ============ KPI (Fintech) ============
const TONE: Record<string, { ring: string; text: string; bg: string; icon: string }> = {
  emerald: { ring: "ring-emerald-500/20", text: "text-emerald-600 dark:text-emerald-400", bg: "bg-emerald-500/10", icon: "text-emerald-600 dark:text-emerald-400" },
  blue:    { ring: "ring-sky-500/20",     text: "text-sky-600 dark:text-sky-400",         bg: "bg-sky-500/10",     icon: "text-sky-600 dark:text-sky-400" },
  orange:  { ring: "ring-orange-500/20",  text: "text-orange-600 dark:text-orange-400",   bg: "bg-orange-500/10",  icon: "text-orange-600 dark:text-orange-400" },
  red:     { ring: "ring-red-500/20",     text: "text-red-600 dark:text-red-400",         bg: "bg-red-500/10",     icon: "text-red-600 dark:text-red-400" },
  gray:    { ring: "ring-muted",          text: "text-foreground",                        bg: "bg-muted",          icon: "text-muted-foreground" },
};

function KpiCard({
  icon: Icon, label, value, sub, tone = "gray",
}: {
  icon: any; label: string; value: string; sub?: string;
  tone?: keyof typeof TONE;
}) {
  const t = TONE[tone];
  return (
    <Card className={`rounded-2xl border-border/50 shadow-sm ring-1 ${t.ring} hover:shadow-md transition-all`}>
      <CardContent className="p-4">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</span>
          <div className={`p-1.5 rounded-lg ${t.bg}`}>
            <Icon className={`w-3.5 h-3.5 ${t.icon}`} />
          </div>
        </div>
        <div className={`text-2xl font-semibold tabular-nums ${t.text}`}>{value}</div>
        {sub && <div className="text-[11px] text-muted-foreground mt-1">{sub}</div>}
      </CardContent>
    </Card>
  );
}

export default function Financeiro() {
  const navigate = useNavigate();
  const now = new Date();
  const [quickPeriod, setQuickPeriod] = useState<QuickPeriod>("mes");
  const [customStart, setCustomStart] = useState(format(startOfMonth(now), "yyyy-MM-dd"));
  const [customEnd, setCustomEnd] = useState(format(endOfMonth(now), "yyyy-MM-dd"));
  const [novoOpen, setNovoOpen] = useState(false);

  const { dateStart, dateEnd, label } = useMemo(() => {
    if (quickPeriod === "3m") {
      const s = startOfMonth(new Date(now.getFullYear(), now.getMonth() - 2, 1));
      const e = endOfMonth(now);
      return { dateStart: format(s, "yyyy-MM-dd"), dateEnd: format(e, "yyyy-MM-dd"), label: "Últimos 3 meses" };
    }
    if (quickPeriod === "6m") {
      const s = startOfMonth(new Date(now.getFullYear(), now.getMonth() - 5, 1));
      const e = endOfMonth(now);
      return { dateStart: format(s, "yyyy-MM-dd"), dateEnd: format(e, "yyyy-MM-dd"), label: "Últimos 6 meses" };
    }
    if (quickPeriod === "year") {
      return {
        dateStart: format(new Date(now.getFullYear(), 0, 1), "yyyy-MM-dd"),
        dateEnd: format(new Date(now.getFullYear(), 11, 31), "yyyy-MM-dd"),
        label: `Ano ${now.getFullYear()}`,
      };
    }
    if (quickPeriod === "custom") {
      return { dateStart: customStart, dateEnd: customEnd, label: "Personalizado" };
    }
    return {
      dateStart: format(startOfMonth(now), "yyyy-MM-dd"),
      dateEnd: format(endOfMonth(now), "yyyy-MM-dd"),
      label: format(now, "MMMM 'de' yyyy", { locale: ptBR }),
    };
  }, [quickPeriod, customStart, customEnd]);

  // Fonte única de dados
  const { unified, groups, kpi, isLoading } = useUnifiedTransacoes(dateStart, dateEnd);

  return (
    <ModulePage
      title="Painel Financeiro"
      description={`Visão executiva — ${label}`}
      icon={DollarSign}
    >
      {/* Cabeçalho: Período + Ajuda + Ações */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {([
            { v: "mes", label: "Mês Atual" },
            { v: "3m", label: "3 Meses" },
            { v: "6m", label: "6 Meses" },
            { v: "year", label: "Ano" },
            { v: "custom", label: "Personalizado" },
          ] as const).map((b) => (
            <Button
              key={b.v}
              size="sm"
              variant={quickPeriod === b.v ? "default" : "outline"}
              className="h-8 px-3 text-xs rounded-full"
              onClick={() => setQuickPeriod(b.v)}
            >
              {b.label}
            </Button>
          ))}
          {quickPeriod === "custom" && (
            <div className="flex items-center gap-1 ml-2">
              <Input type="date" value={customStart} onChange={(e) => setCustomStart(e.target.value)} className="h-8 text-xs w-[140px]" />
              <span className="text-xs text-muted-foreground">→</span>
              <Input type="date" value={customEnd} onChange={(e) => setCustomEnd(e.target.value)} className="h-8 text-xs w-[140px]" />
            </div>
          )}
          <span className="text-[11px] text-muted-foreground ml-2 hidden md:inline">
            {fmtDate(dateStart)} — {fmtDate(dateEnd)}
          </span>
        </div>
        <div className="flex gap-2">
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="ghost" size="sm" className="h-8 gap-1 text-xs">
                <HelpCircle className="w-3.5 h-3.5" /> Ajuda
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-[320px] text-xs leading-relaxed">
              <div className="font-semibold text-sm mb-2">Sobre o Painel</div>
              Este painel é apenas uma <b>visão executiva</b> dos dados exibidos em
              <Link to="/financeiro/transacoes" className="text-primary underline mx-1">Transações</Link>.
              Todos os indicadores usam a mesma base — se um valor diferir, é
              porque o filtro de período mudou. Ao trocar o período aqui, KPIs,
              gráficos, resumos e tabelas se atualizam em conjunto.
            </PopoverContent>
          </Popover>
          <Button variant="outline" size="sm" className="h-8 gap-1 text-xs" onClick={() => navigate("/financeiro/transacoes")}>
            <FileText className="w-3.5 h-3.5" /> Transações
          </Button>
          <Button size="sm" className="h-8 gap-1 text-xs" onClick={() => setNovoOpen(true)}>
            <Plus className="w-3.5 h-3.5" /> Novo Lançamento
          </Button>
        </div>
      </div>

      {/* Indicadores — ordem: Recebido, A Receber, Pendente, Inadimplência, Despesas, Lançamentos */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 mb-5">
        <KpiCard icon={Wallet} label="Recebido" value={BRL(kpi.totalRecebido)}
          sub={`${kpi.qtdRecebidos} lançamento(s)`} tone="emerald" />
        <KpiCard icon={TrendingUp} label="A Receber" value={BRL(kpi.totalRecebido + kpi.totalPendenteMes)}
          sub="Recebido + Pendente" tone="blue" />
        <KpiCard icon={Receipt} label="Pendente" value={BRL(kpi.totalPendenteMes)}
          sub={`${kpi.qtdPendentes} em aberto`} tone="orange" />
        <KpiCard icon={AlertTriangle} label="Inadimplência" value={BRL(kpi.totalPendenteHist)}
          sub="Vencidas acumuladas" tone="red" />
        <KpiCard icon={TrendingDown} label="Despesas" value={BRL(kpi.totalDespesasPagas)}
          sub={`${kpi.qtdDespesasPagas} paga(s)`} tone="red" />
        <KpiCard icon={Users} label="Lançamentos" value={String(kpi.qtdLancamentos)}
          sub={`${kpi.qtdClientesPagantes} cliente(s) pagante(s)`} tone="gray" />
      </div>

      {isLoading && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground mb-4">
          <Loader2 className="w-4 h-4 animate-spin" /> Carregando…
        </div>
      )}

      {/* Abas */}
      <Tabs defaultValue="lancamentos" className="w-full">
        <TabsList className="h-10 bg-muted/40 p-1 rounded-xl mb-3">
          <TabsTrigger value="lancamentos" className="text-xs h-8 px-4 rounded-lg data-[state=active]:bg-background data-[state=active]:shadow-sm font-medium">
            Lançamentos
          </TabsTrigger>
          <TabsTrigger value="despesas" className="text-xs h-8 px-4 rounded-lg data-[state=active]:bg-background data-[state=active]:shadow-sm font-medium">
            Despesas
          </TabsTrigger>
          <TabsTrigger value="resumo" className="text-xs h-8 px-4 rounded-lg data-[state=active]:bg-background data-[state=active]:shadow-sm font-medium">
            Resumo Mensal
          </TabsTrigger>
        </TabsList>

        <TabsContent value="lancamentos">
          <div className="grid lg:grid-cols-3 gap-4">
            <ResumoExecutivo kpi={kpi} className="lg:col-span-1" />
            <UltimosLancamentos txs={unified} dateStart={dateStart} dateEnd={dateEnd} className="lg:col-span-2" />
          </div>
        </TabsContent>

        <TabsContent value="despesas">
          <DespesasTab items={groups.despesasPagas.concat(groups.despesasPendentesMes)} />
        </TabsContent>

        <TabsContent value="resumo">
          <ResumoMensalTab unified={unified} />
        </TabsContent>
      </Tabs>

      <NovoLancamentoDialog open={novoOpen} onOpenChange={setNovoOpen} defaultTipo="receita" />
    </ModulePage>
  );
}

// ============ Resumo Executivo ============
function ResumoExecutivo({ kpi, className }: { kpi: ReturnType<typeof useUnifiedTransacoes>["kpi"]; className?: string }) {
  const rows: Array<[string, string, string?]> = [
    ["Receita Total", BRL(kpi.totalRecebido), "text-emerald-600 dark:text-emerald-400"],
    ["Despesa Total", BRL(kpi.totalDespesasPagas), "text-red-600 dark:text-red-400"],
    ["Saldo", BRL(kpi.saldo), kpi.saldo >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"],
    ["Inadimplência", BRL(kpi.totalPendenteHist), "text-red-600 dark:text-red-400"],
    ["Clientes Pagantes", String(kpi.qtdClientesPagantes)],
    ["Cobranças Pendentes", String(kpi.qtdPendentes)],
    ["Boletos no Período", String(kpi.qtdBoletos)],
    ["Recebimentos", String(kpi.qtdRecebidos)],
  ];
  return (
    <Card className={`rounded-2xl border-border/50 shadow-sm ${className || ""}`}>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-semibold">Resumo Executivo</CardTitle>
      </CardHeader>
      <CardContent className="pt-0">
        <div className="divide-y divide-border/60">
          {rows.map(([label, value, cls]) => (
            <div key={label} className="flex items-center justify-between py-2 text-sm">
              <span className="text-muted-foreground">{label}</span>
              <span className={`font-semibold tabular-nums ${cls || ""}`}>{value}</span>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

// ============ Últimos Lançamentos ============
function UltimosLancamentos({
  txs, dateStart, dateEnd, className,
}: { txs: UnifiedTx[]; dateStart: string; dateEnd: string; className?: string }) {
  const rows = useMemo(() => {
    const inPeriod = (t: UnifiedTx) => {
      const ref = t.data_pagamento || t.data_vencimento || t.data_lancamento || "";
      return ref >= dateStart && ref <= dateEnd;
    };
    const sortKey = (t: UnifiedTx) => (t.data_pagamento || t.data_vencimento || t.data_lancamento || "") as string;
    return [...txs].filter(inPeriod).sort((a, b) => sortKey(b).localeCompare(sortKey(a))).slice(0, 15);
  }, [txs, dateStart, dateEnd]);

  return (
    <Card className={`rounded-2xl border-border/50 shadow-sm ${className || ""}`}>
      <CardHeader className="pb-2 flex-row items-center justify-between space-y-0">
        <CardTitle className="text-sm font-semibold">Últimos Lançamentos</CardTitle>
        <Button asChild size="sm" variant="ghost" className="h-7 text-[11px] gap-1">
          <Link to="/financeiro/transacoes">Ver todos <ArrowRight className="w-3 h-3" /></Link>
        </Button>
      </CardHeader>
      <CardContent className="p-0">
        <div className="max-h-[420px] overflow-auto">
          <Table>
            <TableHeader className="sticky top-0 bg-background">
              <TableRow>
                <TableHead className="text-[10px] uppercase">Data</TableHead>
                <TableHead className="text-[10px] uppercase">Cliente / Descrição</TableHead>
                <TableHead className="text-[10px] uppercase">Categoria</TableHead>
                <TableHead className="text-[10px] uppercase">Origem</TableHead>
                <TableHead className="text-[10px] uppercase text-right">Valor</TableHead>
                <TableHead className="text-[10px] uppercase">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? (
                <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-8 text-sm">
                  Nenhum lançamento no período.
                </TableCell></TableRow>
              ) : rows.map((t) => (
                <TableRow key={t.id}>
                  <TableCell className="text-[11px] whitespace-nowrap tabular-nums">
                    {fmtDate(t.data_pagamento || t.data_vencimento || t.data_lancamento)}
                  </TableCell>
                  <TableCell className="max-w-[260px]">
                    <div className="text-xs font-medium truncate">{t.cliente_nome || "—"}</div>
                    {t.descricao && <div className="text-[10px] text-muted-foreground truncate">{t.descricao}</div>}
                  </TableCell>
                  <TableCell className="text-[11px]">{t.categoria}</TableCell>
                  <TableCell><Badge variant="outline" className="text-[10px] h-4">{t.source === "asaas" ? "Asaas" : "Interno"}</Badge></TableCell>
                  <TableCell className={`text-right text-xs font-semibold tabular-nums ${t.tipo === "receita" ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}`}>
                    {t.tipo === "despesa" ? "-" : ""}{BRL(t.valor)}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className={`text-[10px] h-4 ${STATUS_BADGE[t.status].cls}`}>
                      {STATUS_BADGE[t.status].label}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}

// ============ Despesas Tab ============
function DespesasTab({ items }: { items: UnifiedTx[] }) {
  const porCategoria = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of items) m.set(t.categoria || "Outros", (m.get(t.categoria || "Outros") || 0) + t.valor);
    return Array.from(m.entries()).map(([k, v]) => ({ categoria: k, total: v })).sort((a, b) => b.total - a.total);
  }, [items]);
  const total = porCategoria.reduce((s, c) => s + c.total, 0);
  return (
    <Card className="rounded-2xl border-border/50 shadow-sm">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-semibold">Despesas por Categoria</CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="text-[10px] uppercase">Categoria</TableHead>
              <TableHead className="text-[10px] uppercase text-right">Total</TableHead>
              <TableHead className="text-[10px] uppercase text-right w-[80px]">%</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {porCategoria.length === 0 ? (
              <TableRow><TableCell colSpan={3} className="text-center text-muted-foreground py-8 text-sm">Sem despesas.</TableCell></TableRow>
            ) : porCategoria.map((c) => (
              <TableRow key={c.categoria}>
                <TableCell className="text-xs">{c.categoria}</TableCell>
                <TableCell className="text-right text-xs font-medium tabular-nums text-red-600 dark:text-red-400">{BRL(c.total)}</TableCell>
                <TableCell className="text-right text-[11px] text-muted-foreground tabular-nums">{total > 0 ? ((c.total / total) * 100).toFixed(1) : "0"}%</TableCell>
              </TableRow>
            ))}
            {porCategoria.length > 0 && (
              <TableRow className="bg-muted/40">
                <TableCell className="text-xs font-semibold">Total</TableCell>
                <TableCell className="text-right text-xs font-semibold tabular-nums text-red-600 dark:text-red-400">{BRL(total)}</TableCell>
                <TableCell />
              </TableRow>
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

// ============ Resumo Mensal (6 meses) ============
function ResumoMensalTab({ unified }: { unified: UnifiedTx[] }) {
  const data = useMemo(() => {
    const buckets: Record<string, { mes: string; Recebido: number; AReceber: number; Despesas: number; Saldo: number }> = {};
    const hoje = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = subMonths(hoje, i);
      const key = format(d, "yyyy-MM");
      buckets[key] = { mes: format(d, "MMM/yy", { locale: ptBR }), Recebido: 0, AReceber: 0, Despesas: 0, Saldo: 0 };
    }
    for (const l of unified) {
      if (l.status === "cancelado") continue;
      const ref = l.data_pagamento || l.data_vencimento;
      if (!ref) continue;
      const key = ref.slice(0, 7);
      if (!buckets[key]) continue;
      if (l.tipo === "receita") {
        if (l.status === "recebido" || l.status === "pago") buckets[key].Recebido += l.valor;
        else buckets[key].AReceber += l.valor;
      } else if (l.status === "pago") {
        buckets[key].Despesas += l.valor;
      }
      buckets[key].Saldo = buckets[key].Recebido - buckets[key].Despesas;
    }
    return Object.values(buckets);
  }, [unified]);

  return (
    <Card className="rounded-2xl border-border/50 shadow-sm">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-semibold">Recebido vs A Receber vs Despesas — últimos 6 meses</CardTitle>
      </CardHeader>
      <CardContent>
        <ResponsiveContainer width="100%" height={320}>
          <BarChart data={data}>
            <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
            <XAxis dataKey="mes" fontSize={11} />
            <YAxis tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`} fontSize={11} />
            <Tooltip formatter={(v: number) => BRL(v)} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Bar dataKey="Recebido" fill="hsl(160, 60%, 45%)" radius={[6, 6, 0, 0]} />
            <Bar dataKey="AReceber" fill="hsl(210, 90%, 55%)" radius={[6, 6, 0, 0]} />
            <Bar dataKey="Despesas" fill="hsl(0, 72%, 55%)" radius={[6, 6, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}
