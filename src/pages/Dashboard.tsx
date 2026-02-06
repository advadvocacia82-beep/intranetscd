import { motion } from "framer-motion";
import { useAuth } from "@/hooks/useAuth";
import { Scale, DollarSign, Users, Clock, CheckSquare } from "lucide-react";
import KpiCard from "@/components/dashboard/KpiCard";
import RecentProcesses from "@/components/dashboard/RecentProcesses";
import DeadlinesWidget from "@/components/dashboard/DeadlinesWidget";
import QuickActions from "@/components/dashboard/QuickActions";
import FinancialChart from "@/components/dashboard/FinancialChart";
import ActivityFeed from "@/components/dashboard/ActivityFeed";
import { useProcessos } from "@/hooks/useProcessos";
import { useTarefas } from "@/hooks/useTarefas";
import { usePrazos } from "@/hooks/usePrazos";
import { differenceInDays, parseISO } from "date-fns";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "react-router-dom";

export default function Dashboard() {
  const { user } = useAuth();
  const firstName = user?.user_metadata?.full_name?.split(" ")[0] || "Usuário";
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";

  const { data: processos = [] } = useProcessos();
  const { data: tarefas = [] } = useTarefas();
  const { data: prazos = [] } = usePrazos();

  const processosAtivos = processos.filter((p) => p.status === "em_andamento").length;
  const prazosProximos = prazos.filter((p) => p.status === "pendente" && differenceInDays(parseISO(p.data_prazo), new Date()) <= 7).length;
  const tarefasUrgentes = tarefas.filter((t) => {
    if (t.status === "concluida" || t.status === "cancelada") return false;
    if (!t.prazo) return false;
    return differenceInDays(parseISO(t.prazo), new Date()) <= 3;
  });

  return (
    <div className="space-y-6 max-w-[1400px]">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
      >
        <h1 className="text-2xl font-display font-bold text-foreground">
          {greeting}, {firstName}
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Aqui está o resumo do seu escritório hoje
        </p>
      </motion.div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          title="Processos Ativos"
          value={String(processosAtivos)}
          subtitle={processosAtivos === 0 ? "Nenhum processo ativo" : `de ${processos.length} total`}
          icon={Scale}
          delay={0.05}
          variant="navy"
        />
        <KpiCard title="Receita Mensal" value="R$ 0" subtitle="Sem movimentações" icon={DollarSign} delay={0.1} variant="gold" />
        <KpiCard title="Clientes Ativos" value="0" subtitle="Nenhum cliente cadastrado" icon={Users} delay={0.15} />
        <KpiCard
          title="Prazos esta Semana"
          value={String(prazosProximos)}
          subtitle={prazosProximos === 0 ? "Nenhum prazo pendente" : "próximos 7 dias"}
          icon={Clock}
          delay={0.2}
        />
      </div>

      {/* Urgent Tasks Widget */}
      {tarefasUrgentes.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.25 }}
        >
          <Card className="border-red-200 dark:border-red-800 bg-red-50/50 dark:bg-red-950/20">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-display flex items-center gap-2">
                <CheckSquare className="w-4 h-4 text-red-500" />
                Tarefas Urgentes ({tarefasUrgentes.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {tarefasUrgentes.slice(0, 3).map((t) => (
                <Link key={t.id} to="/juridico/tarefas" className="flex items-center gap-3 p-2 rounded-lg hover:bg-red-100/50 dark:hover:bg-red-900/20 transition-colors">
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

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <RecentProcesses />
          <FinancialChart />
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
