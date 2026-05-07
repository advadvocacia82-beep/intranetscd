import { useEffect, useMemo, useState } from "react";
import {
  DollarSign, Search, XCircle, TrendingUp, TrendingDown, Wallet,
  RefreshCw, Filter, FileText, Download, Eye, BarChart3, Sparkles,
  AlertCircle, Clock, CheckCircle2, Receipt, Plus,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { exportToCSV, exportToPDF, type ExportColumn } from "@/lib/export-utils";
import { EmptyState } from "@/components/advbox/EmptyState";
import { TableSkeleton } from "@/components/advbox/AdvboxSkeletons";
import { usePersistedFilters } from "@/hooks/usePersistedFilters";
import { motion } from "framer-motion";
import { format, parseISO, subDays, startOfDay, startOfMonth, endOfMonth, startOfYear, endOfYear, subMonths } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "@/hooks/use-toast";

const fmt = (v: number) => `R$ ${(v || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`;

const PAGE_SIZE = 50;
const AGG_BATCH_SIZE = 1000;

async function fetchAllAdvboxTransactions(filters: {
  quick: string;
  dateStart: string;
  dateEnd: string;
}) {
  const rows: any[] = [];
  let page = 0;
  let hasMore = true;

  while (hasMore) {
    let q = supabase
      .from("fin_lancamentos")
      .select("tipo,status,valor,data_pagamento,data_vencimento,cliente_nome,categoria,centro_custo_id", { count: "exact" })
      .eq("origem", "advbox");

    if (filters.quick === "receitas") q = q.eq("tipo", "receita");
    else if (filters.quick === "despesas") q = q.eq("tipo", "despesa");
    else if (["pago", "pendente", "atrasado", "cancelado"].includes(filters.quick)) q = q.eq("status", filters.quick);

    if (filters.dateStart) q = q.gte("data_vencimento", filters.dateStart);
    if (filters.dateEnd) q = q.lte("data_vencimento", filters.dateEnd);

    const from = page * AGG_BATCH_SIZE;
    const to = from + AGG_BATCH_SIZE - 1;
    const { data, error, count } = await q.range(from, to);
    if (error) throw error;

    const batch = data ?? [];
    rows.push(...batch);
    hasMore = batch.length === AGG_BATCH_SIZE && rows.length < (count ?? rows.length);
    page += 1;
  }

  return rows;
}

const STATUS_BADGE: Record<string, { v: any; label: string; cls: string }> = {
  pago: { v: "default", label: "Pago", cls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30" },
  pendente: { v: "outline", label: "Pendente", cls: "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30" },
  atrasado: { v: "destructive", label: "Em atraso", cls: "bg-red-500/15 text-red-700 dark:text-red-400 border-red-500/30" },
  cancelado: { v: "outline", label: "Cancelado", cls: "bg-muted text-muted-foreground border-border" },
};

const QUICK_FILTERS = [
  { v: "todas", l: "Todas" },
  { v: "receitas", l: "Receitas" },
  { v: "despesas", l: "Despesas" },
  { v: "pago", l: "Pagas" },
  { v: "pendente", l: "Pendentes" },
  { v: "atrasado", l: "Em atraso" },
  { v: "cancelado", l: "Canceladas" },
];

const CAT_JURIDICA = ["honorarios", "rpv", "precatorio", "custas", "trabalhista", "previdenciario", "bancario", "civel", "criminal", "administrativo"];

const SORT_OPTIONS = [
  { v: "venc_desc", l: "Vencimento (mais recente)" },
  { v: "venc_asc", l: "Vencimento (mais antigo)" },
  { v: "valor_desc", l: "Maior valor" },
  { v: "valor_asc", l: "Menor valor" },
  { v: "pgto_desc", l: "Pagamento (mais recente)" },
];

export default function AdvboxTransacoes() {
  const navigate = useNavigate();
  const { filters, setFilters } = usePersistedFilters("advbox-transacoes-v3", {
    quick: "todas",
    busca: "",
    categoria: "all",
    centroCusto: "",
    formaPagamento: "all",
    catJuridica: "all",
    dateStart: "",
    dateEnd: "",
    valorMin: "",
    valorMax: "",
    sort: "venc_desc",
    executivo: false,
    page: 0,
  });

  useEffect(() => {
    const normalizedPage = Number.isFinite(Number(filters.page)) && Number(filters.page) >= 0 ? Math.floor(Number(filters.page)) : 0;
    const normalizedQuick = QUICK_FILTERS.some((item) => item.v === filters.quick) ? filters.quick : "todas";
    const normalizedCategoria = typeof filters.categoria === "string" && filters.categoria ? filters.categoria : "all";
    const normalizedFormaPagamento = typeof filters.formaPagamento === "string" && filters.formaPagamento ? filters.formaPagamento : "all";
    const normalizedCatJuridica = filters.catJuridica === "all" || CAT_JURIDICA.includes(filters.catJuridica) ? filters.catJuridica : "all";

    if (
      normalizedPage !== filters.page ||
      normalizedQuick !== filters.quick ||
      normalizedCategoria !== filters.categoria ||
      normalizedFormaPagamento !== filters.formaPagamento ||
      normalizedCatJuridica !== filters.catJuridica
    ) {
      setFilters({
        page: normalizedPage,
        quick: normalizedQuick,
        categoria: normalizedCategoria,
        formaPagamento: normalizedFormaPagamento,
        catJuridica: normalizedCatJuridica,
      });
    }
  }, [filters.page, filters.quick, filters.categoria, filters.formaPagamento, filters.catJuridica, setFilters]);

  const [detalheOpen, setDetalheOpen] = useState<any>(null);
  const [logsOpen, setLogsOpen] = useState(false);

  // Busca com filtros server-side mais relevantes
  const query = useQuery({
    queryKey: ["fin_transacoes_v2", filters],
    queryFn: async () => {
      let q = supabase.from("fin_lancamentos").select("*", { count: "exact" }).eq("origem", "advbox");

      if (filters.quick === "receitas") q = q.eq("tipo", "receita");
      else if (filters.quick === "despesas") q = q.eq("tipo", "despesa");
      else if (["pago", "pendente", "atrasado", "cancelado"].includes(filters.quick)) q = q.eq("status", filters.quick);

      if (filters.busca.trim()) {
        const b = filters.busca.trim();
        q = q.or(`descricao.ilike.%${b}%,cliente_nome.ilike.%${b}%,categoria.ilike.%${b}%,processo_id.ilike.%${b}%`);
      }
      if (filters.categoria !== "all" && filters.categoria) q = q.ilike("categoria", `%${filters.categoria}%`);
      if (filters.catJuridica !== "all") q = q.ilike("categoria", `%${filters.catJuridica}%`);
      if (filters.formaPagamento !== "all") q = q.eq("forma_pagamento", filters.formaPagamento);
      if (filters.dateStart) q = q.gte("data_vencimento", filters.dateStart);
      if (filters.dateEnd) q = q.lte("data_vencimento", filters.dateEnd);
      if (filters.valorMin) q = q.gte("valor", Number(filters.valorMin));
      if (filters.valorMax) q = q.lte("valor", Number(filters.valorMax));

      const sortMap: any = {
        venc_desc: ["data_vencimento", false],
        venc_asc: ["data_vencimento", true],
        valor_desc: ["valor", false],
        valor_asc: ["valor", true],
        pgto_desc: ["data_pagamento", false],
      };
      const [col, asc] = sortMap[filters.sort] || sortMap.venc_desc;
      q = q.order(col, { ascending: asc, nullsFirst: false });
      q = q.range(filters.page * PAGE_SIZE, filters.page * PAGE_SIZE + PAGE_SIZE - 1);

      const { data, error, count } = await q;
      if (error) throw error;
      return { data: data ?? [], total: count ?? 0 };
    },
    staleTime: 1000 * 60 * 5,
    refetchInterval: 1000 * 60, // auto-refresh a cada 1min (alinhado ao cron)
    refetchOnWindowFocus: false,
  });

  // Agregados (página inteira de filtragem)
  const aggQuery = useQuery({
    queryKey: ["fin_transacoes_agg", filters.quick, filters.dateStart, filters.dateEnd],
    queryFn: async () => {
      let q = supabase.from("fin_lancamentos").select("tipo,status,valor,data_pagamento,data_vencimento,cliente_nome,categoria,centro_custo_id").eq("origem", "advbox").limit(5000);
      if (filters.dateStart) q = q.gte("data_vencimento", filters.dateStart);
      if (filters.dateEnd) q = q.lte("data_vencimento", filters.dateEnd);
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 1000 * 60 * 5,
    refetchOnWindowFocus: false,
  });

  const transactions: any[] = query.data?.data ?? [];
  const totalCount = query.data?.total ?? 0;
  const allFiltered = aggQuery.data ?? [];
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  useEffect(() => {
    if (filters.page > 0 && totalCount > 0 && filters.page >= totalPages) {
      setFilters({ page: totalPages - 1 });
    }
  }, [filters.page, totalCount, totalPages, setFilters]);

  const stats = useMemo(() => {
    const today = startOfDay(new Date());
    let receitas = 0, despesas = 0, pendentes = 0, atrasadas = 0, pagas = 0;
    let maior = { v: 0, t: null as any }, ultima: any = null;
    allFiltered.forEach(t => {
      const v = Number(t.valor || 0);
      if (t.tipo === "receita") receitas += v; else despesas += v;
      if (t.status === "pendente") pendentes++;
      if (t.status === "pago") pagas++;
      if (t.status === "atrasado" || (t.status === "pendente" && t.data_vencimento && parseISO(t.data_vencimento) < today)) atrasadas++;
      if (v > maior.v) maior = { v, t };
      if (!ultima || (t.data_pagamento || t.data_vencimento || "") > (ultima.data_pagamento || ultima.data_vencimento || "")) ultima = t;
    });
    return { receitas, despesas, saldo: receitas - despesas, total: allFiltered.length, pendentes, atrasadas, pagas, ticketMedio: allFiltered.length ? (receitas + despesas) / allFiltered.length : 0, maior, ultima };
  }, [allFiltered]);

  // Comparativo período anterior
  const compQuery = useQuery({
    queryKey: ["fin_trans_comp", filters.dateStart, filters.dateEnd],
    queryFn: async () => {
      const end = filters.dateEnd ? parseISO(filters.dateEnd) : new Date();
      const start = filters.dateStart ? parseISO(filters.dateStart) : subDays(end, 30);
      const diff = end.getTime() - start.getTime();
      const prevEnd = new Date(start.getTime() - 1);
      const prevStart = new Date(prevEnd.getTime() - diff);
      const { data } = await supabase.from("fin_lancamentos").select("tipo,valor").eq("origem", "advbox")
        .gte("data_vencimento", format(prevStart, "yyyy-MM-dd"))
        .lte("data_vencimento", format(prevEnd, "yyyy-MM-dd"))
        .limit(5000);
      let r = 0, d = 0;
      (data || []).forEach((t: any) => { if (t.tipo === "receita") r += Number(t.valor || 0); else d += Number(t.valor || 0); });
      return { rec: r, desp: d };
    },
    staleTime: 1000 * 60 * 10,
  });

  const compRec = compQuery.data?.rec || 0;
  const compDesp = compQuery.data?.desp || 0;
  const pctRec = compRec > 0 ? ((stats.receitas - compRec) / compRec) * 100 : 0;
  const pctDesp = compDesp > 0 ? ((stats.despesas - compDesp) / compDesp) * 100 : 0;

  // Distribuição por categoria
  const porCategoria = useMemo(() => {
    const map: Record<string, number> = {};
    allFiltered.forEach(t => {
      const k = t.categoria || "Sem categoria";
      map[k] = (map[k] || 0) + Number(t.valor || 0);
    });
    return Object.entries(map).sort((a, b) => b[1] - a[1]).slice(0, 8);
  }, [allFiltered]);

  // Top clientes
  const topClientes = useMemo(() => {
    const map: Record<string, number> = {};
    allFiltered.filter(t => t.tipo === "receita").forEach(t => {
      const k = t.cliente_nome || "—";
      map[k] = (map[k] || 0) + Number(t.valor || 0);
    });
    return Object.entries(map).sort((a, b) => b[1] - a[1]).slice(0, 5);
  }, [allFiltered]);

  // Categorias únicas (para o select)
  const cats = useMemo(() => {
    const s = new Set<string>();
    allFiltered.forEach(t => t.categoria && s.add(t.categoria));
    return Array.from(s).sort().slice(0, 50);
  }, [allFiltered]);

  // Sync trigger (chama edge function existente) — sincronização completa (60 meses) com auto-resume
  const [syncing, setSyncing] = useState(false);
  const handleSync = async () => {
    setSyncing(true);
    toast({ title: "Sincronização iniciada", description: "Buscando todas as transações do ADVBox..." });
    try {
      const { data, error } = await supabase.functions.invoke("sync-advbox-financial", {
        body: { months: 120, future_months: 36, force_restart: true, cron: true },
      });
      if (error) throw error;
      toast({
        title: "Sincronização concluída",
        description: `Processadas: ${data?.totals?.processed ?? 0} · Criadas: ${data?.totals?.created ?? 0} · Atualizadas: ${data?.totals?.updated ?? 0}`,
      });
    } catch (e: any) {
      toast({ title: "Erro na sincronização", description: e?.message || "Falha ao sincronizar com ADVBox", variant: "destructive" });
    } finally {
      setSyncing(false);
      query.refetch(); aggQuery.refetch();
    }
  };

  // Filtros rápidos de período (datas)
  const setPeriodo = (p: "hoje" | "7d" | "mes" | "mes_ant" | "ano" | "tudo") => {
    const today = new Date();
    let start = "", end = "";
    if (p === "hoje") { start = end = format(today, "yyyy-MM-dd"); }
    else if (p === "7d") { start = format(subDays(today, 6), "yyyy-MM-dd"); end = format(today, "yyyy-MM-dd"); }
    else if (p === "mes") { start = format(startOfMonth(today), "yyyy-MM-dd"); end = format(endOfMonth(today), "yyyy-MM-dd"); }
    else if (p === "mes_ant") { const m = subMonths(today, 1); start = format(startOfMonth(m), "yyyy-MM-dd"); end = format(endOfMonth(m), "yyyy-MM-dd"); }
    else if (p === "ano") { start = format(startOfYear(today), "yyyy-MM-dd"); end = format(endOfYear(today), "yyyy-MM-dd"); }
    setFilters({ dateStart: start, dateEnd: end, page: 0 });
  };
  const periodoAtivo = (() => {
    const t = format(new Date(), "yyyy-MM-dd");
    if (!filters.dateStart && !filters.dateEnd) return "tudo";
    if (filters.dateStart === t && filters.dateEnd === t) return "hoje";
    const m = new Date();
    if (filters.dateStart === format(startOfMonth(m), "yyyy-MM-dd") && filters.dateEnd === format(endOfMonth(m), "yyyy-MM-dd")) return "mes";
    const ma = subMonths(m, 1);
    if (filters.dateStart === format(startOfMonth(ma), "yyyy-MM-dd") && filters.dateEnd === format(endOfMonth(ma), "yyyy-MM-dd")) return "mes_ant";
    if (filters.dateStart === format(startOfYear(m), "yyyy-MM-dd") && filters.dateEnd === format(endOfYear(m), "yyyy-MM-dd")) return "ano";
    return "custom";
  })();

  const exportCols: ExportColumn[] = [
    { key: "tipo", label: "Tipo", format: (v) => v === "receita" ? "Receita" : "Despesa" },
    { key: "descricao", label: "Descrição" },
    { key: "categoria", label: "Categoria" },
    { key: "cliente_nome", label: "Cliente" },
    { key: "processo_id", label: "Processo" },
    { key: "data_vencimento", label: "Vencimento" },
    { key: "data_pagamento", label: "Pagamento" },
    { key: "forma_pagamento", label: "Forma" },
    { key: "status", label: "Status" },
    { key: "valor", label: "Valor", format: (v) => fmt(Number(v)) },
  ];

  const exportar = (kind: "all" | "receitas" | "despesas", fmtType: "csv" | "pdf") => {
    let data = allFiltered as any[];
    if (kind === "receitas") data = data.filter(t => t.tipo === "receita");
    if (kind === "despesas") data = data.filter(t => t.tipo === "despesa");
    const filename = `transacoes-${kind}`;
    const title = `Transações ${kind === "all" ? "Financeiras" : kind === "receitas" ? "(Receitas)" : "(Despesas)"}`;
    if (fmtType === "csv") exportToCSV(data, exportCols, filename);
    else exportToPDF(data, exportCols, title);
  };

  const limparFiltros = () => setFilters({
    quick: "todas", busca: "", categoria: "all", centroCusto: "", formaPagamento: "all",
    catJuridica: "all", dateStart: "", dateEnd: "", valorMin: "", valorMax: "", sort: "venc_desc", page: 0,
  });

  const renderStatus = (s: string) => {
    const m = STATUS_BADGE[s] || { label: s || "—", cls: "bg-muted text-muted-foreground" };
    return <span className={`inline-flex items-center px-2 py-0.5 text-[11px] rounded-full border ${m.cls}`}>{m.label}</span>;
  };

  return (
    <div className="space-y-6 p-1">
      {/* Header */}
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold flex items-center gap-3">
            <DollarSign className="w-7 h-7 text-primary" />
            Transações Financeiras
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground border border-border rounded px-1.5 py-0.5">via ADVBox</span>
          </h1>
          <p className="text-sm text-muted-foreground mt-1">Centro financeiro completo com dados reais sincronizados do ADVBox</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-2 text-xs px-3 py-1.5 rounded-lg bg-muted/50 border">
            <span className="text-muted-foreground">Modo Executivo</span>
            <Switch checked={!!filters.executivo} onCheckedChange={(c) => setFilters({ executivo: c })} />
          </div>
          <Button size="sm" variant="default" onClick={handleSync} disabled={syncing}>
            <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${syncing ? "animate-spin" : ""}`} />
            {syncing ? "Sincronizando..." : "Sincronizar agora"}
          </Button>
          <span className="text-[10px] text-muted-foreground hidden md:inline">Auto a cada 1min</span>
          <Button size="sm" variant="outline" onClick={() => setLogsOpen(true)}><FileText className="w-3.5 h-3.5 mr-1.5" />Logs</Button>
        </div>
      </div>

      {/* Cards principais */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { l: "Receitas totais", v: fmt(stats.receitas), pct: pctRec, i: TrendingUp, c: "text-emerald-600", bg: "bg-emerald-500/10" },
          { l: "Despesas totais", v: fmt(stats.despesas), pct: pctDesp, i: TrendingDown, c: "text-destructive", bg: "bg-red-500/10", inv: true },
          { l: "Saldo líquido", v: fmt(stats.saldo), i: Wallet, c: stats.saldo >= 0 ? "text-primary" : "text-destructive", bg: "bg-primary/10" },
          { l: "Total transações", v: stats.total.toLocaleString("pt-BR"), i: Receipt, c: "text-foreground", bg: "bg-muted" },
          { l: "Pendentes", v: stats.pendentes.toLocaleString("pt-BR"), i: Clock, c: "text-amber-600", bg: "bg-amber-500/10" },
          { l: "Em atraso", v: stats.atrasadas.toLocaleString("pt-BR"), i: AlertCircle, c: "text-destructive", bg: "bg-red-500/10" },
        ].map((card, i) => (
          <motion.div key={card.l} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}
            className="rounded-2xl border bg-card p-4 hover:shadow-md transition-shadow">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{card.l}</p>
                <p className={`text-lg font-bold font-display mt-1 truncate ${card.c}`}>{card.v}</p>
                {card.pct !== undefined && (
                  <p className={`text-[10px] mt-1 ${(card.inv ? -card.pct : card.pct) >= 0 ? "text-emerald-600" : "text-destructive"}`}>
                    {card.pct >= 0 ? "+" : ""}{card.pct.toFixed(1)}% vs período ant.
                  </p>
                )}
              </div>
              <div className={`p-2 rounded-lg ${card.bg}`}><card.i className={`w-4 h-4 ${card.c}`} /></div>
            </div>
          </motion.div>
        ))}
      </div>

      {/* Modo Executivo */}
      {filters.executivo && (
        <Card className="rounded-2xl shadow-sm border-primary/30">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2"><Sparkles className="w-4 h-4 text-primary" />Modo Executivo</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <p className="text-xs text-muted-foreground uppercase tracking-wider mb-2">Top Clientes (receita)</p>
              {topClientes.length === 0 ? <p className="text-xs text-muted-foreground">Sem dados</p> : topClientes.map(([n, v]) => (
                <div key={n} className="flex justify-between text-xs py-1 border-b last:border-0">
                  <span className="truncate max-w-[180px]">{n}</span>
                  <span className="font-mono font-semibold text-emerald-600">{fmt(v)}</span>
                </div>
              ))}
            </div>
            <div>
              <p className="text-xs text-muted-foreground uppercase tracking-wider mb-2">Maiores Categorias</p>
              {porCategoria.slice(0, 5).map(([n, v]) => (
                <div key={n} className="flex justify-between text-xs py-1 border-b last:border-0">
                  <span className="truncate max-w-[180px]">{n}</span>
                  <span className="font-mono font-semibold">{fmt(v)}</span>
                </div>
              ))}
            </div>
            <div className="space-y-2">
              <div><p className="text-[10px] uppercase text-muted-foreground">Ticket Médio</p><p className="text-lg font-bold font-display">{fmt(stats.ticketMedio)}</p></div>
              <div><p className="text-[10px] uppercase text-muted-foreground">Maior Transação</p><p className="text-base font-semibold">{fmt(stats.maior.v)}</p></div>
              <div><p className="text-[10px] uppercase text-muted-foreground">Crescimento Receitas</p><p className={`text-base font-semibold ${pctRec >= 0 ? "text-emerald-600" : "text-destructive"}`}>{pctRec >= 0 ? "+" : ""}{pctRec.toFixed(1)}%</p></div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Filtros rápidos de período */}
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-xs text-muted-foreground mr-1">Período:</span>
        {[
          { v: "hoje", l: "Hoje" },
          { v: "7d", l: "Últimos 7 dias" },
          { v: "mes", l: "Este mês" },
          { v: "mes_ant", l: "Mês anterior" },
          { v: "ano", l: "Este ano" },
          { v: "tudo", l: "Tudo" },
        ].map(p => (
          <Button key={p.v} size="sm" variant={periodoAtivo === p.v ? "default" : "outline"}
            className="h-8 text-xs" onClick={() => p.v === "tudo" ? setFilters({ dateStart: "", dateEnd: "", page: 0 }) : setPeriodo(p.v as any)}>
            {p.l}
          </Button>
        ))}
        {periodoAtivo === "custom" && (
          <span className="text-[11px] text-muted-foreground">
            {filters.dateStart} → {filters.dateEnd}
          </span>
        )}
      </div>

      {/* Quick filters + ações rápidas */}
      <div className="flex items-center gap-2 flex-wrap">
        <Tabs value={filters.quick} onValueChange={(v) => setFilters({ quick: v, page: 0 })}>
          <TabsList className="h-9">
            {QUICK_FILTERS.map(f => <TabsTrigger key={f.v} value={f.v} className="text-xs">{f.l}</TabsTrigger>)}
          </TabsList>
        </Tabs>
        <div className="ml-auto flex flex-wrap gap-2">
          <Button size="sm" onClick={() => navigate("/financeiro/lancamentos")}><Plus className="w-3.5 h-3.5 mr-1.5" />Novo lançamento</Button>
        </div>
      </div>

      {/* Linha de busca + filtros */}
      <Card className="rounded-2xl shadow-sm">
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-wrap gap-2 items-center">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input className="pl-9" placeholder="Buscar por cliente, descrição, processo, categoria..."
                value={filters.busca} onChange={(e) => setFilters({ busca: e.target.value, page: 0 })} />
            </div>
            <Select value={filters.sort} onValueChange={(v) => setFilters({ sort: v })}>
              <SelectTrigger className="w-[200px] h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                {SORT_OPTIONS.map(o => <SelectItem key={o.v} value={o.v}>{o.l}</SelectItem>)}
              </SelectContent>
            </Select>
            <Sheet>
              <SheetTrigger asChild>
                <Button variant="outline" size="sm"><Filter className="w-3.5 h-3.5 mr-1.5" />Filtros avançados</Button>
              </SheetTrigger>
              <SheetContent className="w-[400px] overflow-y-auto">
                <SheetHeader><SheetTitle>Filtros avançados</SheetTitle></SheetHeader>
                <div className="space-y-4 mt-6">
                  <div>
                    <label className="text-xs font-medium">Categoria</label>
                    <Select value={filters.categoria} onValueChange={(v) => setFilters({ categoria: v, page: 0 })}>
                      <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Todas</SelectItem>
                        {cats.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <label className="text-xs font-medium">Categoria jurídica</label>
                    <Select value={filters.catJuridica} onValueChange={(v) => setFilters({ catJuridica: v, page: 0 })}>
                      <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Todas</SelectItem>
                        {CAT_JURIDICA.map(c => <SelectItem key={c} value={c}>{c.charAt(0).toUpperCase() + c.slice(1)}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <label className="text-xs font-medium">Forma de pagamento</label>
                    <Select value={filters.formaPagamento} onValueChange={(v) => setFilters({ formaPagamento: v, page: 0 })}>
                      <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Todas</SelectItem>
                        <SelectItem value="pix">PIX</SelectItem>
                        <SelectItem value="ted">TED</SelectItem>
                        <SelectItem value="boleto">Boleto</SelectItem>
                        <SelectItem value="cartao">Cartão</SelectItem>
                        <SelectItem value="dinheiro">Dinheiro</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div><label className="text-xs">Data inicial</label><Input type="date" value={filters.dateStart} onChange={(e) => setFilters({ dateStart: e.target.value, page: 0 })} /></div>
                    <div><label className="text-xs">Data final</label><Input type="date" value={filters.dateEnd} onChange={(e) => setFilters({ dateEnd: e.target.value, page: 0 })} /></div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div><label className="text-xs">Valor mínimo</label><Input type="number" value={filters.valorMin} onChange={(e) => setFilters({ valorMin: e.target.value, page: 0 })} /></div>
                    <div><label className="text-xs">Valor máximo</label><Input type="number" value={filters.valorMax} onChange={(e) => setFilters({ valorMax: e.target.value, page: 0 })} /></div>
                  </div>
                  <Button variant="outline" className="w-full" onClick={limparFiltros}>Limpar filtros</Button>
                </div>
              </SheetContent>
            </Sheet>
            <Dialog>
              <DialogTrigger asChild><Button size="sm" variant="outline"><Download className="w-3.5 h-3.5 mr-1.5" />Exportar</Button></DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Exportar transações filtradas</DialogTitle></DialogHeader>
                <div className="space-y-2 mt-2">
                  <p className="text-xs text-muted-foreground">{stats.total.toLocaleString("pt-BR")} transações no escopo atual</p>
                  <div className="grid grid-cols-2 gap-2">
                    <Button variant="outline" onClick={() => exportar("all", "pdf")}>Tudo (PDF)</Button>
                    <Button variant="outline" onClick={() => exportar("all", "csv")}>Tudo (CSV)</Button>
                    <Button variant="outline" onClick={() => exportar("receitas", "pdf")}>Receitas (PDF)</Button>
                    <Button variant="outline" onClick={() => exportar("receitas", "csv")}>Receitas (CSV)</Button>
                    <Button variant="outline" onClick={() => exportar("despesas", "pdf")}>Despesas (PDF)</Button>
                    <Button variant="outline" onClick={() => exportar("despesas", "csv")}>Despesas (CSV)</Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
            <Button size="sm" variant="ghost" onClick={limparFiltros}>Limpar</Button>
          </div>
        </CardContent>
      </Card>

      {/* Layout grid: tabela + resumo lateral */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        <div className="lg:col-span-3 space-y-4">
          {/* Distribuição por categoria */}
          <Card className="rounded-2xl shadow-sm">
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2"><BarChart3 className="w-4 h-4 text-primary" />Distribuição por categoria</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {porCategoria.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-3">Sem dados no escopo atual.</p>
              ) : porCategoria.map(([k, v]) => {
                const max = porCategoria[0][1];
                return (
                  <div key={k}>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="font-medium truncate max-w-[260px]">{k}</span>
                      <span className="text-muted-foreground font-mono">{fmt(v)}</span>
                    </div>
                    <div className="h-2 rounded-full bg-muted overflow-hidden">
                      <motion.div initial={{ width: 0 }} animate={{ width: `${(v / max) * 100}%` }} transition={{ duration: 0.5 }}
                        className="h-full bg-gradient-to-r from-primary to-primary/60 rounded-full" />
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          {/* Tabela */}
          <Card className="rounded-2xl shadow-sm">
            <CardContent className="p-0">
              {query.isLoading ? (
                <div className="p-4"><TableSkeleton rows={8} cols={9} /></div>
              ) : query.error ? (
                <EmptyState icon={XCircle} title="Erro ao carregar" subtitle={(query.error as Error).message} onRetry={() => query.refetch()} />
              ) : transactions.length === 0 ? (
                <EmptyState icon={DollarSign} title="Nenhuma transação encontrada" subtitle="Ajuste os filtros ou sincronize com ADVBox." />
              ) : (
                <>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-[80px]">Tipo</TableHead>
                        <TableHead>Descrição</TableHead>
                        <TableHead>Categoria</TableHead>
                        <TableHead>Cliente</TableHead>
                        <TableHead>Processo</TableHead>
                        <TableHead className="w-[100px]">Vencimento</TableHead>
                        <TableHead className="w-[100px]">Pagamento</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Valor</TableHead>
                        <TableHead className="w-[60px]"></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {transactions.map((t) => (
                        <TableRow key={t.id} className="cursor-pointer" onClick={() => setDetalheOpen(t)}>
                          <TableCell>
                            <span className={`inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full ${t.tipo === "receita" ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" : "bg-red-500/15 text-red-700 dark:text-red-400"}`}>
                              {t.tipo === "receita" ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                              {t.tipo === "receita" ? "Receita" : "Despesa"}
                            </span>
                          </TableCell>
                          <TableCell className="text-sm max-w-[260px] truncate">{t.descricao || "—"}</TableCell>
                          <TableCell className="text-xs"><Badge variant="outline" className="text-[10px]">{t.categoria || "—"}</Badge></TableCell>
                          <TableCell className="text-xs truncate max-w-[160px]">{t.cliente_nome || "—"}</TableCell>
                          <TableCell className="text-xs font-mono">{t.processo_id || "—"}</TableCell>
                          <TableCell className="text-xs tabular-nums">{t.data_vencimento ? format(parseISO(t.data_vencimento), "dd/MM/yy") : "—"}</TableCell>
                          <TableCell className="text-xs tabular-nums">{t.data_pagamento ? format(parseISO(t.data_pagamento), "dd/MM/yy") : "—"}</TableCell>
                          <TableCell>{renderStatus(t.status)}</TableCell>
                          <TableCell className={`text-right font-mono text-sm tabular-nums ${t.tipo === "receita" ? "text-emerald-600" : "text-destructive"}`}>
                            {t.tipo === "receita" ? "+" : "-"}{fmt(Number(t.valor))}
                          </TableCell>
                          <TableCell><Button size="icon" variant="ghost" className="h-7 w-7"><Eye className="w-3.5 h-3.5" /></Button></TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                  <div className="flex items-center justify-between px-4 py-3 border-t">
                    <span className="text-xs text-muted-foreground tabular-nums">
                      Página {Math.min(filters.page + 1, totalPages)} de {totalPages} · {totalCount.toLocaleString("pt-BR")} resultados
                    </span>
                    <div className="flex gap-2">
                      <Button size="sm" variant="outline" disabled={filters.page === 0} onClick={() => setFilters({ page: Math.max(0, filters.page - 1) })}>Anterior</Button>
                      <Button size="sm" variant="outline" disabled={filters.page + 1 >= totalPages} onClick={() => setFilters({ page: filters.page + 1 })}>Próximo</Button>
                    </div>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Painel resumo lateral */}
        <Card className="rounded-2xl shadow-sm h-fit lg:sticky lg:top-4">
          <CardHeader className="pb-3"><CardTitle className="text-base flex items-center gap-2"><Sparkles className="w-4 h-4 text-primary" />Resumo do filtro</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex justify-between"><span className="text-muted-foreground">Transações</span><span className="font-semibold">{stats.total.toLocaleString("pt-BR")}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Receita</span><span className="font-semibold text-emerald-600">{fmt(stats.receitas)}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Despesa</span><span className="font-semibold text-destructive">{fmt(stats.despesas)}</span></div>
            <div className="flex justify-between border-t pt-2"><span className="text-muted-foreground">Saldo</span><span className={`font-bold ${stats.saldo >= 0 ? "text-primary" : "text-destructive"}`}>{fmt(stats.saldo)}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Pagas</span><span className="flex items-center gap-1"><CheckCircle2 className="w-3 h-3 text-emerald-600" />{stats.pagas}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Pendentes</span><span className="flex items-center gap-1"><Clock className="w-3 h-3 text-amber-600" />{stats.pendentes}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Em atraso</span><span className="flex items-center gap-1"><AlertCircle className="w-3 h-3 text-destructive" />{stats.atrasadas}</span></div>
            <div className="border-t pt-2 space-y-1">
              <p className="text-[10px] uppercase text-muted-foreground">Ticket médio</p>
              <p className="font-semibold">{fmt(stats.ticketMedio)}</p>
            </div>
            <div className="space-y-1">
              <p className="text-[10px] uppercase text-muted-foreground">Maior transação</p>
              <p className="font-semibold text-sm">{fmt(stats.maior.v)}</p>
              <p className="text-xs text-muted-foreground truncate">{stats.maior.t?.cliente_nome || stats.maior.t?.descricao || ""}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Detalhes drawer */}
      <Sheet open={!!detalheOpen} onOpenChange={(o) => !o && setDetalheOpen(null)}>
        <SheetContent className="w-[440px] overflow-y-auto">
          <SheetHeader><SheetTitle>Detalhes da transação</SheetTitle></SheetHeader>
          {detalheOpen && (
            <div className="mt-6 space-y-3 text-sm">
              {[
                ["Tipo", detalheOpen.tipo === "receita" ? "Receita" : "Despesa"],
                ["Descrição", detalheOpen.descricao],
                ["Categoria", detalheOpen.categoria],
                ["Cliente", detalheOpen.cliente_nome],
                ["Processo", detalheOpen.processo_id],
                ["Vencimento", detalheOpen.data_vencimento],
                ["Pagamento", detalheOpen.data_pagamento],
                ["Status", detalheOpen.status],
                ["Forma pagamento", detalheOpen.forma_pagamento],
                ["Valor", fmt(Number(detalheOpen.valor))],
                ["Origem", detalheOpen.origem],
                ["ADVBox ID", detalheOpen.advbox_transaction_id],
                ["Observações", detalheOpen.observacoes],
              ].map(([l, v]) => (
                <div key={String(l)} className="flex justify-between gap-3 border-b pb-2">
                  <span className="text-muted-foreground">{l}</span>
                  <span className="font-medium text-right">{v || "—"}</span>
                </div>
              ))}
            </div>
          )}
        </SheetContent>
      </Sheet>

      {/* Logs sync */}
      <Dialog open={logsOpen} onOpenChange={setLogsOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Logs de sincronização ADVBox</DialogTitle></DialogHeader>
          <div className="text-sm space-y-2 mt-2">
            <div className="flex justify-between"><span className="text-muted-foreground">Total importado</span><span className="font-semibold">{aggQuery.data?.length.toLocaleString("pt-BR") || 0}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Última sincronização</span><span className="font-medium text-xs">{stats.ultima?.updated_at ? format(parseISO(stats.ultima.updated_at), "dd/MM/yy HH:mm", { locale: ptBR }) : "—"}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Status</span><span className="text-emerald-600 font-semibold">OK</span></div>
            <Button className="w-full mt-3" onClick={handleSync}><RefreshCw className="w-3.5 h-3.5 mr-1.5" />Sincronizar agora</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
