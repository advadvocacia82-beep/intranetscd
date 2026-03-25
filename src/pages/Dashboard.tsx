import { useMemo } from "react";
import { motion } from "framer-motion";
import { useAuth } from "@/hooks/useAuth";
import { Scale, DollarSign, Users, Clock, CheckSquare, TrendingUp, Briefcase, RefreshCw } from "lucide-react";
import KpiCard from "@/components/dashboard/KpiCard";
import RecentProcesses from "@/components/dashboard/RecentProcesses";
import DeadlinesWidget from "@/components/dashboard/DeadlinesWidget";
import QuickActions from "@/components/dashboard/QuickActions";
import FinancialChart from "@/components/dashboard/FinancialChart";
import FinancialLineChart from "@/components/dashboard/FinancialLineChart";
import ActivityFeed from "@/components/dashboard/ActivityFeed";
import { useAdvboxAllLawsuits, useAdvboxAllTransactions, useAdvboxCustomers } from "@/hooks/useAdvbox";
import { usePrazos } from "@/hooks/usePrazos";
import { useTarefas } from "@/hooks/useTarefas";
import { differenceInDays, parseISO } from "date-fns";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useQueryClient } from "@tanstack/react-query";

export default function Dashboard() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const firstName = user?.user_metadata?.full_name?.split(" ")[0] || "Usuário";
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";

  // Single source of truth: all ADVBOX data fetched once
  const { data: advboxAllLawsuitsData, isLoading: lawsuitsLoading } = useAdvboxAllLawsuits();
  const { data: advboxAllTransData, isLoading: transLoading } = useAdvboxAllTransactions();
  const { data: advboxCustomersData } = useAdvboxCustomers();

  // Local data for deadlines/tasks
  const { data: tarefas = [] } = useTarefas();
  const { data: prazos = [] } = usePrazos();

  // Centralized data arrays — used by KPIs AND passed to children
  const allLawsuits = advboxAllLawsuitsData?.data || [];
  const allTransactions = advboxAllTransData?.data || [];
  const allCustomers = advboxCustomersData?.data || [];

  const isLoading = lawsuitsLoading || transLoading;

  console.log("Dashboard Centralizado - Processos:", allLawsuits.length, "Transações:", allTransactions.length, "Clientes:", allCustomers.length);

  // KPIs computed from centralized data
  const processosAtivos = allLawsuits.filter((l: any) => !l.status_closure).length;
  const processosInativos = allLawsuits.filter((l: any) => !!l.status_closure).length;
  const totalProcessos = advboxAllLawsuitsData?.totalCount || allLawsuits.length;
  const totalClientes = advboxCustomersData?.totalCount || allCustomers.length;

  // Financial KPIs from same centralized transactions
  const financialStats = useMemo(() => {
    const paid = allTransactions.filter((t: any) => !!t.date_payment);
    const receitas = paid.filter((t: any) => t.entry_type === "income").reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0);
    const despesas = paid.filter((t: any) => t.entry_type !== "income").reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0);
    const pendentes = allTransactions.filter((t: any) => !t.date_payment).reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0);
    return { receitas, despesas, pendentes };
  }, [allTransactions]);

  // Process distribution by responsible
  const byResponsible = useMemo(() => {
    const map: Record<string, number> = {};
    allLawsuits.forEach((l: any) => {
      const r = l.responsible || "Sem responsável";
      map[r] = (map[r] || 0) + 1;
    });
    return Object.entries(map).sort((a, b) => b[1] - a[1]).slice(0, 5);
  }, [allLawsuits]);

  // Process distribution by type
  const byType = useMemo(() => {
    const map: Record<string, number> = {};
    allLawsuits.forEach((l: any) => {
      const t = l.type || "Não definido";
      map[t] = (map[t] || 0) + 1;
    });
    return Object.entries(map).sort((a, b) => b[1] - a[1]).slice(0, 5);
  }, [allLawsuits]);

  // Local deadlines
  const prazosProximos = prazos.filter(
    (p) => p.status === "pendente" && differenceInDays(parseISO(p.data_prazo), new Date()) <= 7
  ).length;

  const tarefasUrgentes = tarefas.filter((t) => {
    if (t.status === "concluida" || t.status === "cancelada") return false;
    if (!t.prazo) return false;
    return differenceInDays(parseISO(t.prazo), new Date()) <= 3;
  });

  const handleRefresh = () => {
    queryClient.invalidateQueries({ queryKey: ["advbox"] });
  };

  return (
    <div className="space-y-6 max-w-[1400px]">
      {/* Header */}
      <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }} className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-display font-bold text-foreground">
            {greeting}, {firstName}
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Aqui está o resumo do seu escritório hoje
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={handleRefresh} className="gap-2">
          <RefreshCw size={14} /> Atualizar Dados
        </Button>
      </motion.div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {isLoading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <Card key={i} className="bg-card border-border">
              <CardContent className="p-5 flex items-center gap-4">
                <Skeleton className="h-10 w-10 rounded-xl" />
                <div className="space-y-2">
                  <Skeleton className="h-3 w-24" />
                  <Skeleton className="h-7 w-16" />
                </div>
              </CardContent>
            </Card>
          ))
        ) : (
          <>
            <KpiCard title="Processos Ativos" value={String(processosAtivos)} subtitle={`${processosInativos} inativos • ${totalProcessos} total`} icon={Scale} delay={0.05} variant="navy" />
            <KpiCard title="Receita Total" value={`R$ ${financialStats.receitas.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`} subtitle={`R$ ${financialStats.pendentes.toLocaleString("pt-BR", { minimumFractionDigits: 2 })} pendente`} icon={DollarSign} delay={0.1} variant="gold" />
            <KpiCard title="Clientes Cadastrados" value={String(totalClientes)} subtitle="Total no ADVBOX" icon={Users} delay={0.15} />
            <KpiCard title="Prazos esta Semana" value={String(prazosProximos)} subtitle={prazosProximos === 0 ? "Nenhum prazo pendente" : "próximos 7 dias"} icon={Clock} delay={0.2} />
          </>
        )}
      </div>

      {/* Process Distribution Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.25 }}>
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-display flex items-center gap-2">
                <Briefcase className="w-4 h-4 text-primary" />
                Processos por Responsável
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {byResponsible.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">Sem dados</p>
              ) : byResponsible.map(([name, count]) => (
                <div key={name} className="flex items-center justify-between">
                  <span className="text-sm truncate max-w-[70%]">{name}</span>
                  <Badge variant="secondary" className="text-xs">{count}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.3 }}>
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-display flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-accent" />
                Distribuição por Área Jurídica
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {byType.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">Sem dados</p>
              ) : byType.map(([type, count]) => (
                <div key={type} className="flex items-center justify-between">
                  <span className="text-sm truncate max-w-[70%]">{type}</span>
                  <Badge variant="outline" className="text-xs">{count}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        </motion.div>
      </div>

      {/* Urgent Tasks Widget */}
      {tarefasUrgentes.length > 0 && (
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.35 }}>
          <Card className="border-destructive/30 bg-destructive/5">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-display flex items-center gap-2">
                <CheckSquare className="w-4 h-4 text-destructive" />
                Tarefas Urgentes ({tarefasUrgentes.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {tarefasUrgentes.slice(0, 3).map((t) => (
                <Link key={t.id} to="/juridico/tarefas" className="flex items-center gap-3 p-2 rounded-lg hover:bg-destructive/10 transition-colors">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium">{t.titulo}</p>
                    <p className="text-xs text-muted-foreground">
                      {t.prazo && `Prazo: ${new Date(t.prazo).toLocaleDateString("pt-BR")}`}
                      {t.processo && ` • ${t.processo.numero_processo}`}
                    </p>
                  </div>
                </Link>
              ))}
              {tarefasUrgentes.length > 3 && (
                <Link to="/juridico/tarefas" className="text-xs text-accent font-medium hover:underline block text-center pt-1">
                  Ver todas as {tarefasUrgentes.length} tarefas urgentes →
                </Link>
              )}
            </CardContent>
          </Card>
        </motion.div>
      )}

      {/* Financial Line Chart — same data as KPIs */}
      <FinancialLineChart transactions={allTransactions} isLoading={transLoading} />

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <RecentProcesses lawsuits={allLawsuits} isLoading={lawsuitsLoading} />
          <FinancialChart transactions={allTransactions} isLoading={transLoading} />
        </div>
        <div className="space-y-6">
          <QuickActions />
          <DeadlinesWidget />
        </div>
      </div>

      {/* Activity Feed */}
      <ActivityFeed />
    </div>
  );
}
