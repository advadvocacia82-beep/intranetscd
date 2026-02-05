import { motion } from "framer-motion";
import { useAuth } from "@/hooks/useAuth";
import {
  Scale,
  DollarSign,
  Users,
  FolderOpen,
  Brain,
  Clock,
} from "lucide-react";
import KpiCard from "@/components/dashboard/KpiCard";
import RecentProcesses from "@/components/dashboard/RecentProcesses";
import DeadlinesWidget from "@/components/dashboard/DeadlinesWidget";
import QuickActions from "@/components/dashboard/QuickActions";
import FinancialChart from "@/components/dashboard/FinancialChart";
import ActivityFeed from "@/components/dashboard/ActivityFeed";

export default function Dashboard() {
  const { user } = useAuth();
  const firstName = user?.user_metadata?.full_name?.split(" ")[0] || "Usuário";
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";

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
          value="47"
          subtitle="12 em fase de recurso"
          icon={Scale}
          trend={{ value: "+3 este mês", positive: true }}
          delay={0.05}
          variant="navy"
        />
        <KpiCard
          title="Receita Mensal"
          value="R$ 48.200"
          subtitle="Meta: R$ 55.000"
          icon={DollarSign}
          trend={{ value: "+12% vs mês anterior", positive: true }}
          delay={0.1}
          variant="gold"
        />
        <KpiCard
          title="Clientes Ativos"
          value="38"
          subtitle="5 novos este mês"
          icon={Users}
          trend={{ value: "+15% vs trimestre anterior", positive: true }}
          delay={0.15}
        />
        <KpiCard
          title="Prazos esta Semana"
          value="6"
          subtitle="2 urgentes"
          icon={Clock}
          trend={{ value: "2 vencendo em 48h", positive: false }}
          delay={0.2}
        />
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column - 2 cols */}
        <div className="lg:col-span-2 space-y-6">
          <RecentProcesses />
          <FinancialChart />
        </div>

        {/* Right Column */}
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
