import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Users, Settings, FileText, Database, Shield, Activity,
  ArrowRight, CheckCircle2, AlertTriangle, Clock, TrendingUp,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

interface StatsData {
  totalUsers: number;
  approvedUsers: number;
  pendingUsers: number;
}

interface RecentLog {
  id: string;
  action: string;
  details: string | null;
  created_at: string;
  admin_user_id: string;
}

interface AccessLog {
  id: string;
  event_type: string;
  status: string;
  user_email: string | null;
  created_at: string;
}

export default function AdminPainel() {
  const [stats, setStats] = useState<StatsData>({ totalUsers: 0, approvedUsers: 0, pendingUsers: 0 });
  const [recentLogs, setRecentLogs] = useState<RecentLog[]>([]);
  const [recentAccessLogs, setRecentAccessLogs] = useState<AccessLog[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      const [profilesRes, activityLogsRes, accessLogsRes] = await Promise.all([
        supabase.rpc("get_all_profiles"),
        supabase.from("activity_logs").select("*").order("created_at", { ascending: false }).limit(5),
        supabase.from("access_logs").select("*").order("created_at", { ascending: false }).limit(5),
      ]);

      if (profilesRes.data) {
        const profiles = profilesRes.data as any[];
        setStats({
          totalUsers: profiles.length,
          approvedUsers: profiles.filter((p) => p.approved).length,
          pendingUsers: profiles.filter((p) => !p.approved).length,
        });
      }
      if (activityLogsRes.data) setRecentLogs(activityLogsRes.data as RecentLog[]);
      if (accessLogsRes.data) setRecentAccessLogs(accessLogsRes.data as AccessLog[]);
      setLoading(false);
    };
    fetchData();
  }, []);

  const cards = [
    {
      title: "Gestão de Usuários",
      icon: Users,
      color: "text-primary",
      bg: "bg-primary/10",
      description: "Gerencie colaboradores, aprovações e perfis de acesso",
      link: "/admin/usuarios",
      linkLabel: "Gerenciar Usuários",
      stats: [
        { label: "Total", value: stats.totalUsers, color: "text-foreground" },
        { label: "Aprovados", value: stats.approvedUsers, color: "text-green-600" },
        { label: "Pendentes", value: stats.pendingUsers, color: "text-amber-500" },
      ],
    },
    {
      title: "Perfis e Permissões",
      icon: Shield,
      color: "text-violet-600",
      bg: "bg-violet-100/50 dark:bg-violet-900/20",
      description: "Defina papéis e controle de acesso por módulo",
      link: "/admin/seguranca/perfis",
      linkLabel: "Gerenciar Perfis",
      stats: [],
    },
    {
      title: "Logs de Auditoria",
      icon: Activity,
      color: "text-blue-600",
      bg: "bg-blue-100/50 dark:bg-blue-900/20",
      description: "Rastreie todas as ações críticas do sistema",
      link: "/admin/logs",
      linkLabel: "Ver Todos os Logs",
      stats: [],
    },
    {
      title: "Histórico de Uso",
      icon: TrendingUp,
      color: "text-violet-600",
      bg: "bg-violet-100/50 dark:bg-violet-900/20",
      description: "Analise o uso do sistema e engajamento dos usuários",
      link: "/admin/historico-uso",
      linkLabel: "Ver Histórico",
      stats: [],
    },
    {
      title: "Backup e Recuperação",
      icon: Database,
      color: "text-orange-600",
      bg: "bg-orange-100/50 dark:bg-orange-900/20",
      description: "Gerencie backups automáticos e recuperação de dados",
      link: "/admin/backup",
      linkLabel: "Gerenciar Backups",
      stats: [],
    },
    {
      title: "Configurações Globais",
      icon: Settings,
      color: "text-slate-600",
      bg: "bg-slate-100/50 dark:bg-slate-900/20",
      description: "Configurações gerais e parâmetros do sistema",
      link: "/configuracoes",
      linkLabel: "Acessar Configurações",
      stats: [],
    },
  ];

  return (
    <div className="space-y-6 max-w-[1400px]">
      <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>
        <div className="flex items-center gap-3">
          <Shield className="h-8 w-8 text-primary" />
          <div>
            <h1 className="text-2xl font-display font-bold text-foreground">Painel Administrativo</h1>
            <p className="text-sm text-muted-foreground">Gestão completa do sistema ScD Advocacia</p>
          </div>
        </div>
      </motion.div>

      {/* KPI row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          { label: "Usuários Ativos", value: stats.approvedUsers, icon: Users, color: "text-green-600", bg: "bg-green-100/50" },
          { label: "Pendentes de Aprovação", value: stats.pendingUsers, icon: Clock, color: "text-amber-600", bg: "bg-amber-100/50" },
          { label: "Total de Usuários", value: stats.totalUsers, icon: TrendingUp, color: "text-primary", bg: "bg-primary/10" },
        ].map((kpi) => (
          <Card key={kpi.label}>
            <CardContent className="pt-6">
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-lg ${kpi.bg} flex items-center justify-center shrink-0`}>
                  <kpi.icon className={`h-5 w-5 ${kpi.color}`} />
                </div>
                <div>
                  {loading ? (
                    <div className="h-7 w-12 bg-muted animate-pulse rounded" />
                  ) : (
                    <div className={`text-2xl font-bold ${kpi.color}`}>{kpi.value}</div>
                  )}
                  <p className="text-xs text-muted-foreground">{kpi.label}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Action cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {cards.map((card, i) => (
          <motion.div
            key={card.title}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.07 }}
          >
            <Card className="h-full flex flex-col hover:shadow-md transition-shadow">
              <CardHeader className="pb-3">
                <div className="flex items-center gap-3">
                  <div className={`w-9 h-9 rounded-lg ${card.bg} flex items-center justify-center shrink-0`}>
                    <card.icon className={`h-5 w-5 ${card.color}`} />
                  </div>
                  <CardTitle className="text-base">{card.title}</CardTitle>
                </div>
                <p className="text-sm text-muted-foreground mt-1">{card.description}</p>
              </CardHeader>
              <CardContent className="flex-1 flex flex-col justify-between gap-4">
                {card.stats.length > 0 && (
                  <div className="flex gap-4">
                    {card.stats.map((s) => (
                      <div key={s.label} className="text-center">
                        <div className={`text-xl font-bold ${s.color}`}>{s.value}</div>
                        <div className="text-xs text-muted-foreground">{s.label}</div>
                      </div>
                    ))}
                  </div>
                )}
                <Button asChild variant="outline" size="sm" className="w-fit">
                  <Link to={card.link}>
                    {card.linkLabel} <ArrowRight className="ml-1 h-3.5 w-3.5" />
                  </Link>
                </Button>
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </div>

      {/* Recent Activity & Access Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Recent Activity Logs */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <FileText className="h-4 w-4 text-primary" /> Atividades Recentes
            </CardTitle>
            <Button asChild variant="ghost" size="sm">
              <Link to="/admin/logs">Ver todos <ArrowRight className="ml-1 h-3 w-3" /></Link>
            </Button>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-12 bg-muted animate-pulse rounded" />
                ))}
              </div>
            ) : recentLogs.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-6">Nenhuma atividade registrada.</p>
            ) : (
              <div className="space-y-2">
                {recentLogs.map((log) => (
                  <div key={log.id} className="flex items-start gap-2 p-2 rounded-md hover:bg-muted/40 transition-colors">
                    <Activity className="h-4 w-4 text-primary mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-medium truncate">{log.details || log.action}</p>
                      <p className="text-[10px] text-muted-foreground">
                        {format(new Date(log.created_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Recent Access Logs */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Database className="h-4 w-4 text-blue-600" /> Logs de Acesso Recentes
            </CardTitle>
            <Button asChild variant="ghost" size="sm">
              <Link to="/admin/logs">Ver todos <ArrowRight className="ml-1 h-3 w-3" /></Link>
            </Button>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-12 bg-muted animate-pulse rounded" />
                ))}
              </div>
            ) : recentAccessLogs.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-6">Nenhum log de acesso.</p>
            ) : (
              <div className="space-y-2">
                {recentAccessLogs.map((log) => (
                  <div key={log.id} className="flex items-start gap-2 p-2 rounded-md hover:bg-muted/40 transition-colors">
                    {log.status === "success" ? (
                      <CheckCircle2 className="h-4 w-4 text-green-600 mt-0.5 shrink-0" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 text-amber-500 mt-0.5 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-medium truncate">{log.user_email || "Usuário desconhecido"} — {log.event_type}</p>
                      <p className="text-[10px] text-muted-foreground">
                        {format(new Date(log.created_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}
                      </p>
                    </div>
                    <Badge
                      variant="outline"
                      className={`ml-auto shrink-0 text-[10px] py-0 h-5 ${
                        log.status === "success"
                          ? "border-green-300 text-green-700"
                          : "border-amber-300 text-amber-700"
                      }`}
                    >
                      {log.status === "success" ? "OK" : "Falha"}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Backup / Maintenance */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Database className="h-4 w-4 text-orange-600" /> Backup e Manutenção
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
            <div className="flex-1">
              <p className="text-sm text-muted-foreground">
                Os dados do sistema são gerenciados automaticamente pelo banco de dados em nuvem com backups diários.
              </p>
              <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                <CheckCircle2 className="h-3 w-3 text-green-600" />
                Backup automático ativo — dados protegidos
              </p>
            </div>
            <div className="flex gap-2 shrink-0">
              <Button asChild variant="outline" size="sm">
                <Link to="/admin/logs">
                  <FileText className="mr-1.5 h-4 w-4" /> Ver Logs de Auditoria
                </Link>
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
