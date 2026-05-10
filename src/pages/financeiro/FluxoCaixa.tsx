import { useState, useMemo, useEffect } from "react";
import ModulePage from "@/components/layout/ModulePage";
import PageGuide from "@/components/help/PageGuide";
import { HELP_CONTENT } from "@/components/help/helpContent";
import {
  DollarSign, Loader2, TrendingUp, TrendingDown, Wallet, AlertCircle,
  Banknote, Receipt, Send, ArrowDownCircle, Users, Calendar as CalIcon,
  Download, Plus, Zap, RefreshCw, FileText, Sparkles, ChevronRight,
} from "lucide-react";
import { parseISO, format, isAfter, isBefore, addDays, isSameDay } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { motion } from "framer-motion";
import { useAdvboxAllTransactions } from "@/hooks/useAdvbox";
import { supabase } from "@/integrations/supabase/client";
import FinancePeriodFilter, { type PeriodType, getPeriodRange } from "@/components/financeiro/FinancePeriodFilter";
import FinancialLineChart from "@/components/dashboard/FinancialLineChart";
import KpiCard from "@/components/dashboard/KpiCard";
import { useNavigate } from "react-router-dom";
import { exportToCSV, exportToPDF, type ExportColumn } from "@/lib/export-utils";

const fmt = (v: number) => `R$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`;

const CATEGORIA_JURIDICA = [
  { v: "all", l: "Todas as categorias" },
  { v: "honorarios", l: "Honorários" },
  { v: "rpv", l: "RPV" },
  { v: "precatorio", l: "Precatório" },
  { v: "custas", l: "Custas" },
  { v: "trabalhista", l: "Trabalhista" },
  { v: "previdenciario", l: "Previdenciário" },
  { v: "bancario", l: "Bancário" },
  { v: "civel", l: "Cível" },
];

function matchCategoria(t: any, cat: string) {
  if (cat === "all") return true;
  const hay = `${t.category || ""} ${t.description || ""} ${t.name || ""}`.toLowerCase();
  return hay.includes(cat);
}

export default function FluxoCaixa() {
  const navigate = useNavigate();
  const { data: allData, isLoading, refetch } = useAdvboxAllTransactions();
  const transactions = allData?.data || [];

  const [period, setPeriod] = useState<PeriodType>("mes_atual");
  const [customRange, setCustomRange] = useState<{ from?: Date; to?: Date }>({});
  const [categoria, setCategoria] = useState<string>("all");
  const [search, setSearch] = useState("");

  // ==== Asaas data (real) ====
  const [asaasBalance, setAsaasBalance] = useState<number | null>(null);
  const [asaasCharges, setAsaasCharges] = useState<any[]>([]);
  const [asaasTransfers, setAsaasTransfers] = useState<any[]>([]);
  const [collectionsToday, setCollectionsToday] = useState(0);

  useEffect(() => {
    (async () => {
      try {
        const { data } = await supabase.functions.invoke("asaas-get-balance");
        if (data?.balance != null) setAsaasBalance(Number(data.balance));
      } catch {}
      const today = new Date(); today.setHours(0, 0, 0, 0);
      const [{ data: charges }, { data: transfers }, { data: msgs }] = await Promise.all([
        supabase.from("asaas_charges").select("status, billing_type, value, due_date, payment_date, customer_name").limit(1000),
        supabase.from("asaas_transfers").select("transfer_type, status, value, created_at, recipient_name").order("created_at", { ascending: false }).limit(200),
        supabase.from("asaas_collection_messages").select("sent_at").eq("status", "sent").gte("sent_at", today.toISOString()),
      ]);
      setAsaasCharges(charges || []);
      setAsaasTransfers(transfers || []);
      setCollectionsToday((msgs || []).length);
    })();
  }, []);

  const range = useMemo(() => getPeriodRange(period, customRange), [period, customRange]);

  const filtered = useMemo(() => {
    return transactions.filter((t: any) => {
      const d = t.date_payment || t.date_due;
      if (!d) return false;
      const date = parseISO(d);
      const inRange = (isAfter(date, range.start) || date.getTime() === range.start.getTime()) &&
                      (isBefore(date, range.end) || date.getTime() === range.end.getTime());
      if (!inRange) return false;
      if (!matchCategoria(t, categoria)) return false;
      if (search) {
        const hay = `${t.name || ""} ${t.description || ""} ${t.category || ""}`.toLowerCase();
        if (!hay.includes(search.toLowerCase())) return false;
      }
      return true;
    });
  }, [transactions, range, categoria, search]);

  const stats = useMemo(() => {
    const paid = filtered.filter((t: any) => !!t.date_payment);
    const receitas = paid.filter((t: any) => t.entry_type === "income").reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0);
    const despesas = paid.filter((t: any) => t.entry_type !== "income").reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0);
    return { receitas, despesas, lucro: receitas - despesas };
  }, [filtered]);

  // Em atraso (Asaas overdue + advbox vencidos)
  const emAtraso = useMemo(() => {
    const today = new Date();
    const overdueAsaas = asaasCharges
      .filter(c => c.status === "OVERDUE" || (c.status === "PENDING" && c.due_date && parseISO(c.due_date) < today))
      .reduce((s, c) => s + Number(c.value || 0), 0);
    const overdueAdv = transactions
      .filter((t: any) => !t.date_payment && t.date_due && parseISO(t.date_due) < today && t.entry_type === "income")
      .reduce((s: number, t: any) => s + Number(t.amount || 0), 0);
    return overdueAsaas + overdueAdv;
  }, [asaasCharges, transactions]);

  // Mini indicadores jurídicos
  const miniStats = useMemo(() => {
    const cat = (k: string) => filtered.filter((t: any) => {
      const hay = `${t.category || ""} ${t.description || ""}`.toLowerCase();
      return hay.includes(k) && !!t.date_payment && t.entry_type === "income";
    }).reduce((s: number, t: any) => s + Number(t.amount || 0), 0);

    const custasPagas = filtered.filter((t: any) => {
      const hay = `${t.category || ""} ${t.description || ""}`.toLowerCase();
      return hay.includes("cust") && !!t.date_payment && t.entry_type !== "income";
    }).reduce((s: number, t: any) => s + Number(t.amount || 0), 0);

    const today = new Date(); today.setHours(0, 0, 0, 0);
    const pixHoje = asaasCharges
      .filter(c => c.billing_type === "PIX" && c.payment_date && isSameDay(parseISO(c.payment_date), new Date()))
      .reduce((s, c) => s + Number(c.value || 0), 0);
    const tedEnviados = asaasTransfers.filter(t => t.transfer_type === "TED" && t.status === "DONE").length;

    const inadimplentes = new Set(asaasCharges.filter(c => c.status === "OVERDUE").map(c => c.customer_name)).size;
    const proxVenc = asaasCharges.filter(c => {
      if (c.status !== "PENDING" || !c.due_date) return false;
      const d = parseISO(c.due_date);
      return d >= new Date() && d <= addDays(new Date(), 7);
    }).length;

    return {
      honorarios: cat("honor"),
      rpv: cat("rpv"),
      precatorios: cat("precat"),
      custasPagas,
      pixHoje,
      tedEnviados,
      inadimplentes,
      proxVenc,
      cobrancasEnviadas: collectionsToday,
    };
  }, [filtered, asaasCharges, asaasTransfers, collectionsToday]);

  // Previsão 30 dias
  const previsao = useMemo(() => {
    const hoje = new Date();
    const limite = addDays(hoje, 30);
    const entradas = [
      ...transactions.filter((t: any) => !t.date_payment && t.date_due && t.entry_type === "income" && parseISO(t.date_due) >= hoje && parseISO(t.date_due) <= limite),
    ].reduce((s: number, t: any) => s + Number(t.amount || 0), 0)
    + asaasCharges.filter(c => c.status === "PENDING" && c.due_date && parseISO(c.due_date) >= hoje && parseISO(c.due_date) <= limite)
        .reduce((s, c) => s + Number(c.value || 0), 0);
    const saidas = transactions.filter((t: any) => !t.date_payment && t.date_due && t.entry_type !== "income" && parseISO(t.date_due) >= hoje && parseISO(t.date_due) <= limite)
      .reduce((s: number, t: any) => s + Number(t.amount || 0), 0);
    return { entradas, saidas, saldo: entradas - saidas };
  }, [transactions, asaasCharges]);

  // Calendário próximos eventos (15 itens)
  const calendario = useMemo(() => {
    const eventos: { data: Date; tipo: string; desc: string; valor: number; cor: string }[] = [];
    asaasCharges.filter(c => c.status === "PENDING" && c.due_date).forEach(c => {
      eventos.push({ data: parseISO(c.due_date), tipo: "Cobrança", desc: c.customer_name || "—", valor: Number(c.value || 0), cor: "bg-blue-500" });
    });
    transactions.filter((t: any) => !t.date_payment && t.date_due).forEach((t: any) => {
      eventos.push({
        data: parseISO(t.date_due),
        tipo: t.entry_type === "income" ? "Receita prevista" : "Despesa prevista",
        desc: t.name || t.description || "—",
        valor: Number(t.amount || 0),
        cor: t.entry_type === "income" ? "bg-emerald-500" : "bg-red-500",
      });
    });
    return eventos.sort((a, b) => a.data.getTime() - b.data.getTime()).slice(0, 12);
  }, [asaasCharges, transactions]);

  // Entradas / Saídas recentes
  const entradasRecentes = useMemo(() =>
    filtered.filter((t: any) => !!t.date_payment && t.entry_type === "income")
      .sort((a: any, b: any) => (b.date_payment || "").localeCompare(a.date_payment || ""))
      .slice(0, 8), [filtered]);

  const saidasRecentes = useMemo(() =>
    filtered.filter((t: any) => !!t.date_payment && t.entry_type !== "income")
      .sort((a: any, b: any) => (b.date_payment || "").localeCompare(a.date_payment || ""))
      .slice(0, 8), [filtered]);

  // Categorias (barras horizontais)
  const categoriasBars = useMemo(() => {
    const buckets: Record<string, number> = {
      Honorários: 0, RPVs: 0, "PIX recebido": 0, "TED enviado": 0, Custas: 0, "Despesas op.": 0,
    };
    filtered.filter((t: any) => !!t.date_payment).forEach((t: any) => {
      const hay = `${t.category || ""} ${t.description || ""}`.toLowerCase();
      const v = Number(t.amount || 0);
      if (hay.includes("honor")) buckets["Honorários"] += v;
      else if (hay.includes("rpv")) buckets["RPVs"] += v;
      else if (hay.includes("cust")) buckets["Custas"] += v;
      else if (t.entry_type !== "income") buckets["Despesas op."] += v;
    });
    asaasCharges.filter(c => c.payment_date && c.billing_type === "PIX").forEach(c => buckets["PIX recebido"] += Number(c.value || 0));
    asaasTransfers.filter(t => t.status === "DONE" && t.transfer_type === "TED").forEach(t => buckets["TED enviado"] += Number(t.value || 0));
    const max = Math.max(1, ...Object.values(buckets));
    return Object.entries(buckets).map(([k, v]) => ({ label: k, valor: v, pct: (v / max) * 100 }));
  }, [filtered, asaasCharges, asaasTransfers]);

  // Insights automáticos
  const insights = useMemo(() => {
    const arr: { tone: "good" | "warn" | "info"; msg: string }[] = [];
    if (stats.receitas > 0) {
      const margem = stats.lucro / Math.max(1, stats.receitas);
      if (margem > 0.3) arr.push({ tone: "good", msg: `Margem líquida saudável: ${(margem * 100).toFixed(1)}%` });
      else if (margem < 0) arr.push({ tone: "warn", msg: "Despesas superam receitas no período." });
    }
    if (miniStats.inadimplentes > 0) arr.push({ tone: "warn", msg: `${miniStats.inadimplentes} cliente(s) inadimplente(s) no Asaas` });
    if (miniStats.rpv > 0) arr.push({ tone: "info", msg: `RPVs recebidas somam ${fmt(miniStats.rpv)}` });
    if (miniStats.honorarios > 0) arr.push({ tone: "info", msg: `Honorários recebidos: ${fmt(miniStats.honorarios)}` });
    if (miniStats.proxVenc > 0) arr.push({ tone: "info", msg: `${miniStats.proxVenc} cobrança(s) vencendo nos próximos 7 dias` });
    if (!arr.length) arr.push({ tone: "info", msg: "Sem alertas relevantes no período selecionado." });
    return arr;
  }, [stats, miniStats]);

  const exportar = (formato: "csv" | "pdf") => {
    const cols: ExportColumn[] = [
      { key: "data", label: "Data" },
      { key: "cliente", label: "Cliente" },
      { key: "descricao", label: "Descrição" },
      { key: "categoria", label: "Categoria" },
      { key: "tipo", label: "Tipo" },
      { key: "valor", label: "Valor" },
    ];
    const rows = filtered.filter((t: any) => !!t.date_payment).map((t: any) => ({
      data: t.date_payment ? format(parseISO(t.date_payment), "dd/MM/yyyy") : "",
      cliente: t.name || "",
      descricao: t.description || "",
      categoria: t.category || "",
      tipo: t.entry_type === "income" ? "Receita" : "Despesa",
      valor: Number(t.amount || 0),
    }));
    if (formato === "csv") exportToCSV(rows, cols, "fluxo-caixa");
    else exportToPDF(rows, cols, "Fluxo de Caixa");
  };

  return (
    <ModulePage title="Fluxo de Caixa" description="Dashboard financeiro jurídico — dados reais Asaas + ADVBOX" icon={DollarSign}>
      <PageGuide id="/financeiro/fluxo-caixa" entry={HELP_CONTENT["/financeiro/fluxo-caixa"]} />
      {isLoading && (
        <div className="flex items-center gap-2 mb-4 text-sm text-muted-foreground">
          <Loader2 className="w-4 h-4 animate-spin" /> Sincronizando...
        </div>
      )}

      {/* Filtros topo */}
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <FinancePeriodFilter period={period} onPeriodChange={setPeriod} customRange={customRange} onCustomRangeChange={setCustomRange} />
      </div>
      <div className="flex flex-wrap items-center gap-2 mb-6">
        <Select value={categoria} onValueChange={setCategoria}>
          <SelectTrigger className="w-[200px] h-9"><SelectValue /></SelectTrigger>
          <SelectContent>
            {CATEGORIA_JURIDICA.map(c => <SelectItem key={c.v} value={c.v}>{c.l}</SelectItem>)}
          </SelectContent>
        </Select>
        <Input placeholder="Buscar cliente, descrição..." value={search} onChange={e => setSearch(e.target.value)} className="max-w-[260px] h-9" />
        <div className="ml-auto flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => refetch()}><RefreshCw className="w-3.5 h-3.5 mr-1.5" />Atualizar</Button>
          <Button size="sm" variant="outline" onClick={() => exportar("csv")}><Download className="w-3.5 h-3.5 mr-1.5" />CSV</Button>
          <Button size="sm" variant="outline" onClick={() => exportar("pdf")}><FileText className="w-3.5 h-3.5 mr-1.5" />PDF</Button>
        </div>
      </div>

      {/* Cards principais */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 mb-6">
        <KpiCard title="Saldo Asaas" value={asaasBalance != null ? fmt(asaasBalance) : "—"} subtitle="Tempo real" icon={Wallet} variant="navy" delay={0} />
        <KpiCard title="Entradas do Mês" value={fmt(stats.receitas)} subtitle="Pagamentos recebidos" icon={TrendingUp} delay={0.05} />
        <KpiCard title="Saídas do Mês" value={fmt(stats.despesas)} subtitle="Pagamentos efetuados" icon={TrendingDown} delay={0.1} />
        <KpiCard title="Lucro Líquido" value={fmt(stats.lucro)} subtitle={stats.lucro >= 0 ? "Resultado positivo" : "Atenção"} icon={Banknote} variant={stats.lucro >= 0 ? "gold" : "default"} delay={0.15} />
        <KpiCard title="Em Atraso" value={fmt(emAtraso)} subtitle="A receber vencido" icon={AlertCircle} delay={0.2} />
      </div>

      {/* Mini indicadores */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-9 gap-3 mb-6">
        {[
          { l: "Honorários", v: fmt(miniStats.honorarios), i: Receipt },
          { l: "RPVs", v: fmt(miniStats.rpv), i: Banknote },
          { l: "Precatórios", v: fmt(miniStats.precatorios), i: FileText },
          { l: "Custas pagas", v: fmt(miniStats.custasPagas), i: ArrowDownCircle },
          { l: "PIX hoje", v: fmt(miniStats.pixHoje), i: Zap },
          { l: "TED enviados", v: String(miniStats.tedEnviados), i: Send },
          { l: "Inadimplentes", v: String(miniStats.inadimplentes), i: Users },
          { l: "Próx. venc.", v: String(miniStats.proxVenc), i: CalIcon },
          { l: "Cobranças hoje", v: String(miniStats.cobrancasEnviadas), i: Sparkles },
        ].map((m, i) => (
          <motion.div key={m.l}
            initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}
            className="rounded-xl border bg-card p-3 hover:shadow-sm transition">
            <div className="flex items-center gap-2 text-muted-foreground text-[11px] uppercase tracking-wider">
              <m.i className="w-3.5 h-3.5" /> {m.l}
            </div>
            <div className="mt-1.5 text-base font-semibold font-display truncate">{m.v}</div>
          </motion.div>
        ))}
      </div>

      {/* Ações rápidas */}
      <div className="flex flex-wrap gap-2 mb-6">
        <Button size="sm" onClick={() => navigate("/financeiro/lancamentos")}><Plus className="w-3.5 h-3.5 mr-1.5" />Novo lançamento</Button>
        <Button size="sm" variant="outline" onClick={() => navigate("/financeiro/cobrancas-asaas")}><Receipt className="w-3.5 h-3.5 mr-1.5" />Nova cobrança</Button>
        <Button size="sm" variant="outline" onClick={() => navigate("/financeiro/cobrancas-asaas")}><Zap className="w-3.5 h-3.5 mr-1.5" />Fazer PIX</Button>
        <Button size="sm" variant="outline" onClick={() => navigate("/financeiro/cobrancas-asaas")}><Send className="w-3.5 h-3.5 mr-1.5" />Fazer TED</Button>
        <Button size="sm" variant="outline" onClick={() => navigate("/financeiro/cobrancas-asaas")}><Users className="w-3.5 h-3.5 mr-1.5" />Cobrar inadimplentes</Button>
      </div>

      {/* Gráfico principal + Previsão */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-6">
        <div className="lg:col-span-2">
          <FinancialLineChart transactions={filtered} isLoading={isLoading} />
        </div>
        <Card className="rounded-2xl shadow-sm">
          <CardHeader className="pb-3"><CardTitle className="text-base flex items-center gap-2"><Sparkles className="w-4 h-4 text-primary" />Previsão 30 dias</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div>
              <p className="text-xs text-muted-foreground uppercase tracking-wider">Entradas previstas</p>
              <p className="text-xl font-bold font-display text-emerald-600">{fmt(previsao.entradas)}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground uppercase tracking-wider">Saídas previstas</p>
              <p className="text-xl font-bold font-display text-destructive">{fmt(previsao.saidas)}</p>
            </div>
            <div className="pt-3 border-t">
              <p className="text-xs text-muted-foreground uppercase tracking-wider">Saldo previsto</p>
              <p className={`text-2xl font-bold font-display ${previsao.saldo >= 0 ? "text-primary" : "text-destructive"}`}>{fmt(previsao.saldo)}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Categorias + Insights */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-6">
        <Card className="rounded-2xl shadow-sm lg:col-span-2">
          <CardHeader className="pb-3"><CardTitle className="text-base">Distribuição por categoria</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {categoriasBars.map(b => (
              <div key={b.label}>
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-medium">{b.label}</span>
                  <span className="text-muted-foreground">{fmt(b.valor)}</span>
                </div>
                <div className="h-2 rounded-full bg-muted overflow-hidden">
                  <motion.div initial={{ width: 0 }} animate={{ width: `${b.pct}%` }} transition={{ duration: 0.6 }}
                    className="h-full bg-gradient-to-r from-primary to-primary/60 rounded-full" />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
        <Card className="rounded-2xl shadow-sm">
          <CardHeader className="pb-3"><CardTitle className="text-base flex items-center gap-2"><Sparkles className="w-4 h-4 text-accent" />Insights financeiros</CardTitle></CardHeader>
          <CardContent className="space-y-2.5">
            {insights.map((it, i) => (
              <div key={i} className={`flex items-start gap-2 text-sm p-2.5 rounded-lg ${
                it.tone === "good" ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                : it.tone === "warn" ? "bg-destructive/10 text-destructive"
                : "bg-muted/50 text-foreground"
              }`}>
                <ChevronRight className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{it.msg}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Calendário financeiro */}
      <Card className="rounded-2xl shadow-sm mb-6">
        <CardHeader className="pb-3"><CardTitle className="text-base flex items-center gap-2"><CalIcon className="w-4 h-4 text-primary" />Calendário financeiro</CardTitle></CardHeader>
        <CardContent>
          {calendario.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">Nenhum evento financeiro futuro.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
              {calendario.map((e, i) => (
                <div key={i} className="flex items-center gap-3 p-2.5 rounded-lg border hover:bg-muted/50 transition">
                  <div className={`w-1.5 h-10 rounded-full ${e.cor}`} />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-muted-foreground">{format(e.data, "dd MMM", { locale: ptBR })} • {e.tipo}</p>
                    <p className="text-sm font-medium truncate">{e.desc}</p>
                  </div>
                  <span className="text-sm font-mono font-semibold">{fmt(e.valor)}</span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Entradas e Saídas recentes */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
        <Card className="rounded-2xl shadow-sm">
          <CardHeader className="pb-3"><CardTitle className="text-base flex items-center gap-2"><TrendingUp className="w-4 h-4 text-emerald-600" />Entradas recentes</CardTitle></CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Cliente</TableHead><TableHead>Origem</TableHead>
                  <TableHead>Data</TableHead><TableHead className="text-right">Valor</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {entradasRecentes.length === 0 ? (
                  <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground py-6 text-sm">Sem entradas no período</TableCell></TableRow>
                ) : entradasRecentes.map((t: any) => (
                  <TableRow key={t.id}>
                    <TableCell className="text-sm font-medium truncate max-w-[160px]">{t.name || "—"}</TableCell>
                    <TableCell className="text-xs"><Badge variant="outline">{t.category || t.credit_bank || "ADVBOX"}</Badge></TableCell>
                    <TableCell className="text-xs">{t.date_payment ? format(parseISO(t.date_payment), "dd/MM/yy") : "—"}</TableCell>
                    <TableCell className="text-right font-mono text-sm text-emerald-600">+{fmt(Number(t.amount) || 0)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card className="rounded-2xl shadow-sm">
          <CardHeader className="pb-3"><CardTitle className="text-base flex items-center gap-2"><TrendingDown className="w-4 h-4 text-destructive" />Saídas recentes</CardTitle></CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Fornecedor</TableHead><TableHead>Categoria</TableHead>
                  <TableHead>Data</TableHead><TableHead className="text-right">Valor</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {saidasRecentes.length === 0 ? (
                  <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground py-6 text-sm">Sem saídas no período</TableCell></TableRow>
                ) : saidasRecentes.map((t: any) => (
                  <TableRow key={t.id}>
                    <TableCell className="text-sm font-medium truncate max-w-[160px]">{t.name || t.responsible || "—"}</TableCell>
                    <TableCell className="text-xs"><Badge variant="outline">{t.category || "—"}</Badge></TableCell>
                    <TableCell className="text-xs">{t.date_payment ? format(parseISO(t.date_payment), "dd/MM/yy") : "—"}</TableCell>
                    <TableCell className="text-right font-mono text-sm text-destructive">-{fmt(Number(t.amount) || 0)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      {/* Detalhamento completo */}
      <Tabs defaultValue="detalhes">
        <TabsList className="mb-4">
          <TabsTrigger value="detalhes">Movimentações ({filtered.filter((t: any) => !!t.date_payment).length})</TabsTrigger>
        </TabsList>
        <TabsContent value="detalhes">
          <Card className="rounded-2xl shadow-sm">
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Data</TableHead><TableHead>Cliente / Fornecedor</TableHead>
                    <TableHead>Descrição</TableHead><TableHead>Categoria</TableHead>
                    <TableHead>Banco</TableHead><TableHead>Tipo</TableHead>
                    <TableHead className="text-right">Valor</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.filter((t: any) => !!t.date_payment).slice(0, 100).map((t: any) => (
                    <TableRow key={t.id}>
                      <TableCell className="text-sm">{t.date_payment ? format(parseISO(t.date_payment), "dd/MM/yyyy") : "—"}</TableCell>
                      <TableCell className="font-medium text-sm">{t.name || t.responsible || "—"}</TableCell>
                      <TableCell className="text-sm text-muted-foreground truncate max-w-[200px]">{t.description || "—"}</TableCell>
                      <TableCell className="text-sm"><Badge variant="outline">{t.category || "—"}</Badge></TableCell>
                      <TableCell className="text-sm">{t.debit_bank || t.credit_bank || "—"}</TableCell>
                      <TableCell>
                        <Badge variant={t.entry_type === "income" ? "default" : "destructive"} className="text-xs">
                          {t.entry_type === "income" ? "Receita" : "Despesa"}
                        </Badge>
                      </TableCell>
                      <TableCell className={`text-right font-mono ${t.entry_type === "income" ? "text-emerald-600" : "text-destructive"}`}>
                        {t.entry_type === "income" ? "+" : "-"}{fmt(Number(t.amount) || 0)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </ModulePage>
  );
}
