import { useEffect, useMemo, useState } from "react";
import ModulePage from "@/components/layout/ModulePage";
import { DollarSign, TrendingUp, TrendingDown, AlertTriangle, CreditCard, Loader2, Clock, Send, MessageSquare, RefreshCw, CheckCircle2, Wallet, Building2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAdvboxAllTransactions } from "@/hooks/useAdvbox";
import { useFinLancamentos, useAdvboxSyncStatus } from "@/hooks/useFinanceiroLocal";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import { Link } from "react-router-dom";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import FinancePeriodFilter, { type PeriodType, getPeriodRange } from "@/components/financeiro/FinancePeriodFilter";
import FinancialLineChart from "@/components/dashboard/FinancialLineChart";

const STATUS_COLORS = {
  Paga: "hsl(160, 60%, 40%)",
  Pendente: "hsl(45, 80%, 50%)",
  Atrasada: "hsl(25, 90%, 50%)",
  Cancelada: "hsl(0, 0%, 60%)",
};

export default function Financeiro() {
  const { data: localLanc = [], isLoading: localLoading } = useFinLancamentos();
  const { data: syncStatus } = useAdvboxSyncStatus();
  const hasLocalData = localLanc.length > 0;
  const { data: allTransData, isLoading: liveLoading } = useAdvboxAllTransactions();
  const isLoading = hasLocalData ? localLoading : liveLoading;
  const transactions = useMemo(() => {
    if (hasLocalData) {
      return localLanc.map((l) => ({
        id: l.id,
        name: l.cliente_nome,
        description: l.descricao,
        category: l.categoria,
        amount: l.valor,
        date_due: l.data_vencimento,
        date_payment: l.data_pagamento,
        entry_type: l.tipo === "receita" ? "income" : "expense",
        status: l.status === "cancelado" ? "canceled" : l.status === "pago" ? "paid" : "pending",
      }));
    }
    return allTransData?.data || [];
  }, [hasLocalData, localLanc, allTransData]);

  const [period, setPeriod] = useState<PeriodType>("mes_atual");
  const [customRange, setCustomRange] = useState<{ from?: Date; to?: Date }>({});
  const [collectionDialog, setCollectionDialog] = useState<{ open: boolean; client?: any }>({ open: false });
  const [collectionMsg, setCollectionMsg] = useState("");
  const [sendingCollection, setSendingCollection] = useState(false);
  const [sendingAll, setSendingAll] = useState(false);

  // Saldo da conta Asaas (chamada ao /v3/finance/balance via edge function)
  const [asaasBalance, setAsaasBalance] = useState<number | null>(null);
  const [asaasBalanceLoading, setAsaasBalanceLoading] = useState(false);
  const [asaasBalanceError, setAsaasBalanceError] = useState<string | null>(null);

  useEffect(() => {
    let cancel = false;
    (async () => {
      setAsaasBalanceLoading(true);
      setAsaasBalanceError(null);
      try {
        const { data, error } = await supabase.functions.invoke("asaas-get-balance");
        if (cancel) return;
        if (error) throw error;
        if (data?.balance == null) {
          setAsaasBalanceError(data?.error || "Indisponível");
          setAsaasBalance(null);
        } else {
          setAsaasBalance(Number(data.balance));
        }
      } catch (e: any) {
        if (!cancel) {
          console.warn("[Financeiro] saldo Asaas indisponível", e);
          setAsaasBalanceError(e?.message || "Indisponível");
        }
      } finally {
        if (!cancel) setAsaasBalanceLoading(false);
      }
    })();
    return () => { cancel = true; };
  }, []);

  const today = new Date();
  const todayStr = format(today, "yyyy-MM-dd");

  const periodRange = useMemo(() => getPeriodRange(period, customRange), [period, customRange]);

  const filtered = useMemo(() => {
    return transactions.filter((t: any) => {
      const d = t.date_due || t.date_payment;
      if (!d) return false;
      const date = parseISO(d);
      return date >= periodRange.start && date <= periodRange.end;
    });
  }, [transactions, periodRange]);

  // KPIs
  const stats = useMemo(() => {
    const paid = filtered.filter((t: any) => !!t.date_payment);
    const receitasRealizadas = paid.filter((t: any) => t.entry_type === "income").reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0);
    const despesasRealizadas = paid.filter((t: any) => t.entry_type !== "income").reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0);
    const saldo = receitasRealizadas - despesasRealizadas;

    const receitasPrevistas = filtered.filter((t: any) => t.entry_type === "income").reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0);
    const despesasPrevistas = filtered.filter((t: any) => t.entry_type !== "income").reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0);

    const emAtraso = filtered.filter((t: any) => !t.date_payment && t.date_due && t.date_due < todayStr);
    const totalEmAtraso = emAtraso.reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0);

    return { receitasRealizadas, despesasRealizadas, saldo, receitasPrevistas, despesasPrevistas, emAtraso, totalEmAtraso, totalTransacoes: allTransData?.totalCount || transactions.length };
  }, [filtered, todayStr, allTransData, transactions]);

  // Area chart data
  const chartData = useMemo(() => {
    if (!filtered.length) return [];
    const map: Record<string, { Receitas: number; Despesas: number; Saldo: number }> = {};
    filtered.filter((t: any) => !!t.date_payment).forEach((t: any) => {
      const month = t.date_payment.substring(0, 7);
      if (!map[month]) map[month] = { Receitas: 0, Despesas: 0, Saldo: 0 };
      const amt = Number(t.amount) || 0;
      if (t.entry_type === "income") map[month].Receitas += amt;
      else map[month].Despesas += amt;
    });
    return Object.entries(map).sort((a, b) => a[0].localeCompare(b[0])).map(([m, v]) => ({
      mes: m.split("-").reverse().join("/"),
      Receitas: v.Receitas,
      Despesas: v.Despesas,
      Saldo: v.Receitas - v.Despesas,
    }));
  }, [filtered]);

  // Status pie chart — 4 categories
  const statusData = useMemo(() => {
    let pagas = 0, pendentes = 0, atrasadas = 0, canceladas = 0;
    filtered.forEach((t: any) => {
      if (t.status === "canceled" || t.status === "cancelled") { canceladas++; return; }
      if (t.date_payment) { pagas++; return; }
      if (t.date_due && t.date_due < todayStr) { atrasadas++; return; }
      pendentes++;
    });
    return [
      { name: "Paga", value: pagas },
      { name: "Pendente", value: pendentes },
      { name: "Atrasada", value: atrasadas },
      { name: "Cancelada", value: canceladas },
    ].filter(d => d.value > 0);
  }, [filtered, todayStr]);

  const fmt = (v: number) => `R$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`;

  const daysOverdue = (dateStr: string) => {
    const diff = Math.floor((today.getTime() - parseISO(dateStr).getTime()) / 86400000);
    return diff > 0 ? diff : 0;
  };

  // Collection message builder
  const buildCollectionMessage = (client: any) => {
    const amt = fmt(Number(client.amount) || 0);
    const due = client.date_due ? format(parseISO(client.date_due), "dd/MM/yyyy") : "";
    return `Olá, ${client.name || "Cliente"}.\n\nIdentificamos um valor em aberto no valor de ${amt}${due ? `, com vencimento em ${due}` : ""}.\n\nPedimos, por gentileza, que verifique e realize o pagamento.\n\nQualquer dúvida, estamos à disposição.`;
  };

  const openCollectionDialog = (client: any) => {
    setCollectionMsg(buildCollectionMessage(client));
    setCollectionDialog({ open: true, client });
  };

  const sendCollection = async () => {
    const client = collectionDialog.client;
    if (!client) return;
    setSendingCollection(true);
    try {
      const projectId = import.meta.env.VITE_SUPABASE_PROJECT_ID;
      const session = (await supabase.auth.getSession()).data.session;
      const res = await fetch(`https://${projectId}.supabase.co/functions/v1/send-collection-message`, {
        method: "POST",
        headers: { Authorization: `Bearer ${session?.access_token}`, "Content-Type": "application/json", apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY },
        body: JSON.stringify({
          phone: client.phone || client.telefone || "",
          clientName: client.name || "",
          amount: client.amount,
          dueDate: client.date_due ? format(parseISO(client.date_due), "dd/MM/yyyy") : "",
          message: collectionMsg,
          sentBy: session?.user?.email,
          sentType: "manual",
          transactionId: client.id,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success("Cobrança enviada com sucesso!");
      } else {
        toast.error("Falha ao enviar: " + (data.error || "Erro desconhecido"));
      }
    } catch (e: any) {
      toast.error("Erro: " + e.message);
    } finally {
      setSendingCollection(false);
      setCollectionDialog({ open: false });
    }
  };

  const sendAllCollections = async () => {
    const overdue = stats.emAtraso.filter((t: any) => t.phone || t.telefone);
    if (!overdue.length) { toast.error("Nenhum cliente com telefone para cobrar."); return; }
    setSendingAll(true);
    let ok = 0, fail = 0;
    const projectId = import.meta.env.VITE_SUPABASE_PROJECT_ID;
    const session = (await supabase.auth.getSession()).data.session;
    for (const client of overdue) {
      try {
        const res = await fetch(`https://${projectId}.supabase.co/functions/v1/send-collection-message`, {
          method: "POST",
          headers: { Authorization: `Bearer ${session?.access_token}`, "Content-Type": "application/json", apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY },
          body: JSON.stringify({
            phone: client.phone || client.telefone || "",
            clientName: client.name || "",
            amount: client.amount,
            dueDate: client.date_due ? format(parseISO(client.date_due), "dd/MM/yyyy") : "",
            sentBy: session?.user?.email,
            sentType: "automatic",
            transactionId: client.id,
          }),
        });
        if (res.ok) ok++; else fail++;
      } catch { fail++; }
    }
    setSendingAll(false);
    toast.success(`Cobranças enviadas: ${ok} sucesso, ${fail} falha(s)`);
  };

  return (
    <ModulePage title="Financeiro" description={`${hasLocalData ? "Base local sincronizada" : "Direto do ADVBOX"} • ${stats.totalTransacoes.toLocaleString()} transações`} icon={DollarSign}>
      {isLoading && (
        <div className="flex items-center gap-2 mb-4 text-sm text-muted-foreground">
          <Loader2 className="w-4 h-4 animate-spin" /> Carregando dados financeiros...
        </div>
      )}

      {/* Sync Status Banner */}
      <Card className="mb-4 rounded-2xl border-primary/20 bg-primary/5">
        <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-sm">
            {syncStatus?.status === "completed" ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            ) : syncStatus?.status === "running" ? (
              <Loader2 className="w-5 h-5 text-primary animate-spin" />
            ) : (
              <RefreshCw className="w-5 h-5 text-muted-foreground" />
            )}
            <div>
              <div className="font-medium">
                {syncStatus?.status === "completed" && "Sincronização ADVBox concluída"}
                {syncStatus?.status === "running" && "Sincronização em andamento..."}
                {syncStatus?.status === "error" && "Erro na última sincronização"}
                {!syncStatus && "Nenhuma sincronização realizada ainda"}
              </div>
              <div className="text-xs text-muted-foreground">
                {syncStatus?.last_run_at && `Última execução: ${format(parseISO(syncStatus.last_run_at), "dd/MM/yyyy HH:mm", { locale: ptBR })} · `}
                {hasLocalData ? `${localLanc.length} lançamentos na base local` : "Usando dados ao vivo da API"}
              </div>
            </div>
          </div>
          <Link to="/financeiro/sync-advbox">
            <Button size="sm" variant="outline" className="gap-2">
              <RefreshCw className="w-3 h-3" /> Gerenciar Sincronização
            </Button>
          </Link>
        </CardContent>
      </Card>


      <FinancePeriodFilter period={period} onPeriodChange={setPeriod} customRange={customRange} onCustomRangeChange={setCustomRange} />

      {/* Cards de Saldos (Asaas + ADVBox) — Visão Geral */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
        <Card className="rounded-2xl shadow-sm border-emerald-200 dark:border-emerald-900/40 bg-gradient-to-br from-emerald-50/50 to-transparent dark:from-emerald-900/10">
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-emerald-100 dark:bg-emerald-900/30">
                <Wallet className="text-emerald-600" size={20} />
              </div>
              <div className="flex-1">
                <p className="text-sm text-muted-foreground">Saldo Asaas</p>
                {asaasBalanceLoading ? (
                  <p className="text-xl font-bold flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" /> Carregando...
                  </p>
                ) : asaasBalance != null ? (
                  <p className="text-xl font-bold text-emerald-700 dark:text-emerald-400">{fmt(asaasBalance)}</p>
                ) : (
                  <p className="text-sm font-medium text-muted-foreground" title={asaasBalanceError ?? ""}>
                    Indisponível
                  </p>
                )}
                <p className="text-xs text-muted-foreground mt-1">Saldo bancário em conta Asaas</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl shadow-sm border-blue-200 dark:border-blue-900/40 bg-gradient-to-br from-blue-50/50 to-transparent dark:from-blue-900/10">
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-blue-100 dark:bg-blue-900/30">
                <Building2 className="text-blue-600" size={20} />
              </div>
              <div className="flex-1">
                <p className="text-sm text-muted-foreground">Saldo ADVBox (período)</p>
                <p className={`text-xl font-bold ${stats.saldo >= 0 ? "text-blue-700 dark:text-blue-400" : "text-destructive"}`}>
                  {fmt(stats.saldo)}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  Realizado · {filtered.filter((t: any) => !!t.date_payment).length} transações
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Evolução Financeira — gráfico com seletor próprio (1 mês / 6 meses / 1 ano) */}
      <div className="mb-6">
        <FinancialLineChart transactions={transactions} isLoading={isLoading} />
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <Card className="rounded-2xl shadow-sm">
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-blue-100 dark:bg-blue-900/30"><CreditCard className="text-primary" size={20} /></div>
              <div>
                <p className="text-sm text-muted-foreground">Saldo Realizado</p>
                <p className={`text-xl font-bold ${stats.saldo >= 0 ? "text-green-600" : "text-destructive"}`}>{fmt(stats.saldo)}</p>
                <p className="text-xs text-muted-foreground mt-1">Pagamentos efetivados</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl shadow-sm">
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-green-100 dark:bg-green-900/30"><TrendingUp className="text-green-600" size={20} /></div>
              <div>
                <p className="text-sm text-muted-foreground">Receita</p>
                <p className="text-xl font-bold text-green-600">{fmt(stats.receitasRealizadas)}</p>
                <p className="text-xs text-muted-foreground mt-1">Previsto: {fmt(stats.receitasPrevistas)}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl shadow-sm">
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-red-100 dark:bg-red-900/30"><TrendingDown className="text-destructive" size={20} /></div>
              <div>
                <p className="text-sm text-muted-foreground">Despesa</p>
                <p className="text-xl font-bold text-destructive">{fmt(stats.despesasRealizadas)}</p>
                <p className="text-xs text-muted-foreground mt-1">Previsto: {fmt(stats.despesasPrevistas)}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className={cn("rounded-2xl shadow-sm", stats.totalEmAtraso > 0 && "border-yellow-300 dark:border-yellow-700")}>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-yellow-100 dark:bg-yellow-900/30"><AlertTriangle className="text-yellow-600" size={20} /></div>
              <div>
                <p className="text-sm text-muted-foreground">Em Atraso</p>
                <p className="text-xl font-bold text-yellow-600">{fmt(stats.totalEmAtraso)}</p>
                <p className="text-xs text-muted-foreground mt-1">{stats.emAtraso.length} título{stats.emAtraso.length !== 1 ? "s" : ""}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        <Card className="lg:col-span-2 rounded-2xl shadow-sm">
          <CardHeader><CardTitle>Receitas vs Despesas</CardTitle></CardHeader>
          <CardContent>
            {chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height={320}>
                <AreaChart data={chartData}>
                  <defs>
                    <linearGradient id="gradReceitas" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="hsl(160, 60%, 40%)" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="hsl(160, 60%, 40%)" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="gradDespesas" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="hsl(0, 72%, 51%)" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="hsl(0, 72%, 51%)" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="gradSaldo" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="hsl(215, 80%, 42%)" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="hsl(215, 80%, 42%)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="mes" fontSize={12} />
                  <YAxis fontSize={12} />
                  <Tooltip formatter={(v: number) => fmt(v)} contentStyle={{ borderRadius: 12, border: "1px solid hsl(var(--border))" }} />
                  <Legend />
                  <Area type="monotone" dataKey="Receitas" stroke="hsl(160, 60%, 40%)" fill="url(#gradReceitas)" strokeWidth={2} />
                  <Area type="monotone" dataKey="Despesas" stroke="hsl(0, 72%, 51%)" fill="url(#gradDespesas)" strokeWidth={2} />
                  <Area type="monotone" dataKey="Saldo" stroke="hsl(215, 80%, 42%)" fill="url(#gradSaldo)" strokeWidth={2} strokeDasharray="5 5" />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <p className="text-muted-foreground text-center py-12">Sem dados financeiros no período</p>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-2xl shadow-sm">
          <CardHeader><CardTitle>Status das Transações</CardTitle></CardHeader>
          <CardContent>
            {statusData.length > 0 ? (
              <ResponsiveContainer width="100%" height={320}>
                <PieChart>
                  <Pie data={statusData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={100} label>
                    {statusData.map((entry) => (
                      <Cell key={entry.name} fill={STATUS_COLORS[entry.name as keyof typeof STATUS_COLORS] || "hsl(0,0%,70%)"} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <p className="text-muted-foreground text-center py-12">Sem dados</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Overdue */}
      {stats.emAtraso.length > 0 && (
        <Card className="mb-6 border-yellow-200 dark:border-yellow-800 rounded-2xl shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-yellow-600" />
              Pagamentos em Atraso ({stats.emAtraso.length})
            </CardTitle>
            <Button size="sm" variant="outline" className="gap-1" onClick={sendAllCollections} disabled={sendingAll}>
              {sendingAll ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />}
              Cobrar Todos
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Cliente</TableHead>
                  <TableHead>Descrição</TableHead>
                  <TableHead>Vencimento</TableHead>
                  <TableHead>Dias</TableHead>
                  <TableHead className="text-right">Valor</TableHead>
                  <TableHead className="text-right">Ação</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {stats.emAtraso.slice(0, 20).map((t: any) => (
                  <TableRow key={t.id}>
                    <TableCell className="font-medium text-sm">{t.name || "—"}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{t.description || t.category || "—"}</TableCell>
                    <TableCell>
                      <Badge variant="destructive" className="text-xs">
                        {t.date_due ? format(parseISO(t.date_due), "dd/MM/yyyy") : "—"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm font-mono text-orange-500">{t.date_due ? daysOverdue(t.date_due) + "d" : "—"}</TableCell>
                    <TableCell className="text-right font-mono text-yellow-600">{fmt(Number(t.amount) || 0)}</TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" variant="ghost" className="gap-1 text-xs" onClick={() => openCollectionDialog(t)}>
                        <MessageSquare className="w-3 h-3" /> Cobrar
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {stats.emAtraso.length > 20 && (
              <p className="text-xs text-center text-muted-foreground py-2">Mostrando 20 de {stats.emAtraso.length}</p>
            )}
          </CardContent>
        </Card>
      )}

      {/* Quick Links */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Link to="/financeiro/pagar"><Card className="hover:shadow-md transition-shadow cursor-pointer rounded-2xl"><CardContent className="pt-6 text-center"><DollarSign className="mx-auto mb-2 text-destructive" size={28} /><p className="font-medium">Contas a Pagar</p></CardContent></Card></Link>
        <Link to="/financeiro/receber"><Card className="hover:shadow-md transition-shadow cursor-pointer rounded-2xl"><CardContent className="pt-6 text-center"><DollarSign className="mx-auto mb-2 text-green-600" size={28} /><p className="font-medium">Contas a Receber</p></CardContent></Card></Link>
        <Link to="/advbox/transacoes"><Card className="hover:shadow-md transition-shadow cursor-pointer rounded-2xl"><CardContent className="pt-6 text-center"><CreditCard className="mx-auto mb-2 text-primary" size={28} /><p className="font-medium">Transações ADVBOX</p></CardContent></Card></Link>
      </div>

      {/* Collection Dialog */}
      <Dialog open={collectionDialog.open} onOpenChange={(o) => setCollectionDialog({ open: o })}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Send className="w-4 h-4" /> Enviar Cobrança</DialogTitle>
            <DialogDescription>Mensagem será enviada via WhatsApp para o cliente.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <p className="text-sm font-medium mb-1">Cliente</p>
              <p className="text-sm text-muted-foreground">{collectionDialog.client?.name || "—"}</p>
            </div>
            <div>
              <p className="text-sm font-medium mb-1">Telefone</p>
              <Input value={collectionDialog.client?.phone || collectionDialog.client?.telefone || ""} readOnly className="text-sm" />
            </div>
            <div>
              <p className="text-sm font-medium mb-1">Mensagem</p>
              <Textarea rows={6} value={collectionMsg} onChange={(e) => setCollectionMsg(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCollectionDialog({ open: false })}>Cancelar</Button>
            <Button onClick={sendCollection} disabled={sendingCollection} className="gap-1">
              {sendingCollection ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />}
              Enviar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ModulePage>
  );
}
