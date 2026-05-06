import { useMemo } from "react";
import { motion } from "framer-motion";
import { useAuth } from "@/hooks/useAuth";
import {
  Scale,
  Users,
  Clock,
  CheckSquare,
  TrendingUp,
  Briefcase,
  RefreshCw,
  AlertTriangle,
  FileText,
  Calendar,
  Activity,
  Gavel,
  CalendarClock,
} from "lucide-react";
import KpiCard from "@/components/dashboard/KpiCard";
import RecentProcesses from "@/components/dashboard/RecentProcesses";
import DeadlinesWidget from "@/components/dashboard/DeadlinesWidget";
import QuickActions from "@/components/dashboard/QuickActions";
import ActivityFeed from "@/components/dashboard/ActivityFeed";
import { useAdvboxAllLawsuits, useAdvboxCustomers } from "@/hooks/useAdvbox";
import { useAgendamentos } from "@/hooks/useAgendamentos";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  differenceInDays,
  parseISO,
  startOfMonth,
  endOfMonth,
  startOfDay,
  endOfDay,
  endOfWeek,
  startOfWeek,
  format,
  isToday,
} from "date-fns";
import { ptBR } from "date-fns/locale";
import { parseLawsuit } from "@/lib/prazo-utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";

export default function Dashboard() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const firstName = user?.user_metadata?.full_name?.split(" ")[0] || "Usuário";
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";

  const now = new Date();
  const monthStart = startOfMonth(now);
  const monthEnd = endOfMonth(now);
  const dayStart = startOfDay(now);
  const dayEnd = endOfDay(now);
  const weekStart = startOfWeek(now, { weekStartsOn: 1 });
  const weekEnd = endOfWeek(now, { weekStartsOn: 1 });

  const { data: advboxAllLawsuitsData, isLoading: lawsuitsLoading } = useAdvboxAllLawsuits();
  const { data: advboxCustomersData } = useAdvboxCustomers();
  const { data: agendaEvents = [] } = useAgendamentos(weekStart.toISOString(), weekEnd.toISOString());

  const { data: cachedTasks = [] } = useQuery({
    queryKey: ["advbox_tarefas_cache_dashboard"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("advbox_tarefas_cache")
        .select("*")
        .order("created_at_advbox", { ascending: false })
        .limit(200);
      if (error) throw error;
      return data || [];
    },
    enabled: !!user,
    staleTime: 60_000,
  });

  const { data: publicacoes = [] } = useQuery({
    queryKey: ["dashboard_publicacoes_dje"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("publicacoes_dje")
        .select("id, data_disponibilizacao, data_publicacao, created_at, numero_processo, tribunal")
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return data || [];
    },
    enabled: !!user,
    staleTime: 60_000,
  });

  const allLawsuits = advboxAllLawsuitsData?.data || [];
  const allCustomers = advboxCustomersData?.data || [];

  const processosAtivos = allLawsuits.filter((l: any) => !l.status_closure).length;
  const processosArquivados = allLawsuits.filter((l: any) => !!l.status_closure).length;
  const totalProcessos = advboxAllLawsuitsData?.totalCount || allLawsuits.length;
  const totalClientes = advboxCustomersData?.totalCount || allCustomers.length;

  const novosProcessosMes = useMemo(
    () =>
      allLawsuits.filter((l: any) => {
        const d = l.created_at || l.created_at_advbox;
        if (!d) return false;
        const date = parseISO(d);
        return date >= monthStart && date <= monthEnd;
      }).length,
    [allLawsuits, monthStart, monthEnd]
  );

  const novosClientesMes = useMemo(
    () =>
      allCustomers.filter((c: any) => {
        const d = c.created_at || c.created_at_advbox;
        if (!d) return false;
        const date = parseISO(d);
        return date >= monthStart && date <= monthEnd;
      }).length,
    [allCustomers, monthStart, monthEnd]
  );

  const prazosStats = useMemo(() => {
    const active = allLawsuits.filter((l: any) => !l.status_closure);
    let pendentes = 0,
      atrasados = 0,
      aCumprir = 0,
      hoje = 0,
      urgentes = 0;
    active.forEach((l: any) => {
      const parsed = parseLawsuit(l);
      if (parsed.statusPrazo === "pendente") pendentes++;
      else if (parsed.statusPrazo === "atrasado") atrasados++;
      else if (parsed.statusPrazo === "a_cumprir") aCumprir++;
      if (parsed.process_date) {
        const d = parseISO(parsed.process_date);
        if (isToday(d)) hoje++;
        const diff = differenceInDays(d, now);
        if (diff >= 0 && diff <= 3) urgentes++;
      }
    });
    return { pendentes, atrasados, aCumprir, hoje, urgentes };
  }, [allLawsuits]);

  const tarefasStats = useMemo(() => {
    const pendentes = cachedTasks.filter((t: any) => !t.date_completed).length;
    const concluidas = cachedTasks.filter((t: any) => !!t.date_completed).length;
    const atrasadas = cachedTasks.filter((t: any) => {
      if (t.date_completed) return false;
      if (!t.date_deadline) return false;
      return differenceInDays(parseISO(t.date_deadline), now) < 0;
    }).length;
    const total = cachedTasks.length;
    const produtividade = total > 0 ? Math.round((concluidas / total) * 100) : 0;
    return { pendentes, concluidas, atrasadas, produtividade };
  }, [cachedTasks]);

  const tarefasUrgentes = useMemo(() => {
    return cachedTasks.filter((t: any) => {
      if (t.date_completed) return false;
      if (!t.date_deadline) return false;
      const diff = differenceInDays(parseISO(t.date_deadline), now);
      return diff >= -1 && diff <= 3;
    });
  }, [cachedTasks]);

  const publicacoesStats = useMemo(() => {
    const total = publicacoes.length;
    const novasHoje = publicacoes.filter((p: any) => {
      const d = p.created_at;
      return d && isToday(parseISO(d));
    }).length;
    const semana = publicacoes.filter((p: any) => {
      const d = p.created_at;
      if (!d) return false;
      const dt = parseISO(d);
      return dt >= weekStart && dt <= weekEnd;
    }).length;
    return { total, novasHoje, semana };
  }, [publicacoes]);

  const audienciasStats = useMemo(() => {
    const list = (agendaEvents || []).filter((e: any) => {
      const tipo = (e.tipo_atendimento || "").toLowerCase();
      const obs = (e.observacoes || "").toLowerCase();
      return tipo.includes("audi") || obs.includes("audi");
    });
    const dia = list.filter((e: any) => {
      const d = parseISO(e.data_hora);
      return d >= dayStart && d <= dayEnd;
    }).length;
    const semana = list.length;
    const online = list.filter((e: any) => {
      const l = (e.local || "").toLowerCase();
      return l.includes("online") || l.includes("virtual") || l.includes("vídeo") || l.includes("video") || l.includes("teams") || l.includes("meet") || l.includes("zoom");
    }).length;
    const presenciais = semana - online;
    return { dia, semana, online, presenciais };
  }, [agendaEvents]);

  const agendaHoje = useMemo(() => {
    return (agendaEvents || [])
      .filter((e: any) => {
        const d = parseISO(e.data_hora);
        return d >= dayStart && d <= dayEnd;
      })
      .sort((a: any, b: any) => parseISO(a.data_hora).getTime() - parseISO(b.data_hora).getTime());
  }, [agendaEvents]);

  const byResponsible = useMemo(() => {
    const map: Record<string, number> = {};
    allLawsuits.forEach((l: any) => {
      const r = l.responsible || "Sem responsável";
      map[r] = (map[r] || 0) + 1;
    });
    const arr = Object.entries(map).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const max = arr[0]?.[1] || 1;
    return arr.map(([name, count]) => ({ name, count, pct: Math.round((count / max) * 100) }));
  }, [allLawsuits]);

  const byArea = useMemo(() => {
    const map: Record<string, number> = {};
    allLawsuits.forEach((l: any) => {
      const t = l.type || "Não definido";
      map[t] = (map[t] || 0) + 1;
    });
    const arr = Object.entries(map).sort((a, b) => b[1] - a[1]).slice(0, 8);
    const totalActive = allLawsuits.length || 1;
    return arr.map(([name, count]) => ({
      name,
      count,
      pct: Math.round((count / totalActive) * 100),
    }));
  }, [allLawsuits]);

  const prazosUrgentesList = useMemo(() => {
    const items: any[] = [];
    allLawsuits.forEach((l: any) => {
      if (l.status_closure) return;
      const parsed = parseLawsuit(l);
      if (!parsed.process_date) return;
      const d = parseISO(parsed.process_date);
      const diff = differenceInDays(d, now);
      if (diff >= -2 && diff <= 5) {
        items.push({ ...l, _diff: diff, _date: d, _parsed: parsed });
      }
    });
    return items.sort((a, b) => a._diff - b._diff).slice(0, 6);
  }, [allLawsuits]);

  const handleRefresh = () => {
    queryClient.invalidateQueries({ queryKey: ["advbox"] });
    queryClient.invalidateQueries({ queryKey: ["advbox_tarefas_cache_dashboard"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard_publicacoes_dje"] });
    queryClient.invalidateQueries({ queryKey: ["agendamentos"] });
  };

  const isLoading = lawsuitsLoading;

  return (
    <div className="space-y-4 max-w-[1400px]">
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="flex items-center justify-between flex-wrap gap-3"
      >
        <div>
          <h1 className="text-xl font-display font-bold text-foreground">
            {greeting}, {firstName}
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Painel operacional do escritório • {format(now, "EEEE, dd 'de' MMMM", { locale: ptBR })}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={handleRefresh} className="gap-2 h-8">
          <RefreshCw size={12} /> Atualizar
        </Button>
      </motion.div>

      {/* KPI principal — 6 cards operacionais */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        {isLoading ? (
          Array.from({ length: 6 }).map((_, i) => (
            <Card key={i}>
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
            <KpiCard
              title="Processos Ativos"
              value={String(processosAtivos)}
              subtitle={`+${novosProcessosMes} no mês • ${processosArquivados} arquivados`}
              icon={Scale}
              delay={0.05}
              variant="navy"
            />
            <KpiCard
              title="Clientes Ativos"
              value={String(totalClientes)}
              subtitle={`+${novosClientesMes} novos no mês`}
              icon={Users}
              delay={0.1}
            />
            <KpiCard
              title="Prazos do Dia"
              value={String(prazosStats.hoje)}
              subtitle={`${prazosStats.urgentes} urgentes • ${prazosStats.atrasados} atrasados`}
              icon={Clock}
              delay={0.15}
              variant={prazosStats.atrasados > 0 ? "gold" : undefined}
            />
            <KpiCard
              title="Tarefas da Equipe"
              value={String(tarefasStats.pendentes)}
              subtitle={`${tarefasStats.concluidas} concluídas • ${tarefasStats.atrasadas} atrasadas`}
              icon={CheckSquare}
              delay={0.2}
            />
            <KpiCard
              title="Publicações DJE"
              value={String(publicacoesStats.total)}
              subtitle={`${publicacoesStats.novasHoje} hoje • ${publicacoesStats.semana} na semana`}
              icon={FileText}
              delay={0.25}
            />
            <KpiCard
              title="Audiências"
              value={String(audienciasStats.dia)}
              subtitle={`${audienciasStats.semana} na semana • ${audienciasStats.online} online`}
              icon={Gavel}
              delay={0.3}
              variant="navy"
            />
          </>
        )}
      </div>

      {/* Produtividade + Ranking + Áreas — 3 colunas compactas */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.2 }}
        >
          <Card className="h-full">
            <CardHeader className="pb-2">
              <CardTitle className="text-xs font-display flex items-center gap-2">
                <Activity className="w-3.5 h-3.5 text-accent" /> Produtividade da Equipe
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-2xl font-bold font-display">{tarefasStats.produtividade}%</span>
                <Badge variant="secondary" className="text-[10px]">concluído</Badge>
              </div>
              <Progress value={tarefasStats.produtividade} className="h-1.5" />
              <div className="grid grid-cols-3 gap-2 text-center">
                <div>
                  <p className="text-[10px] text-muted-foreground">Pendentes</p>
                  <p className="text-sm font-semibold">{tarefasStats.pendentes}</p>
                </div>
                <div>
                  <p className="text-[10px] text-muted-foreground">Concluídas</p>
                  <p className="text-sm font-semibold text-emerald-600">{tarefasStats.concluidas}</p>
                </div>
                <div>
                  <p className="text-[10px] text-muted-foreground">Atrasadas</p>
                  <p className="text-sm font-semibold text-destructive">{tarefasStats.atrasadas}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.25 }}
        >
          <Card className="h-full">
            <CardHeader className="pb-2">
              <CardTitle className="text-xs font-display flex items-center gap-2">
                <Briefcase className="w-3.5 h-3.5 text-primary" /> Top 5 Responsáveis
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {byResponsible.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-4">Sem dados</p>
              ) : (
                byResponsible.map((r, i) => (
                  <div key={r.name} className="space-y-1">
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded-full bg-primary/10 text-primary flex items-center justify-center text-[10px] font-semibold shrink-0">
                        {r.name
                          .split(" ")
                          .map((n) => n[0])
                          .slice(0, 2)
                          .join("")
                          .toUpperCase() || "?"}
                      </div>
                      <p className="text-xs font-medium truncate flex-1">{r.name}</p>
                      <Badge variant={i === 0 ? "default" : "secondary"} className="text-[10px] shrink-0 h-4 px-1.5">
                        {r.count}
                      </Badge>
                    </div>
                    <Progress value={r.pct} className="h-1" />
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.3 }}
        >
          <Card className="h-full">
            <CardHeader className="pb-2">
              <CardTitle className="text-xs font-display flex items-center gap-2">
                <TrendingUp className="w-3.5 h-3.5 text-accent" /> Distribuição por Área
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-1.5">
              {byArea.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-4">Sem dados</p>
              ) : (
                byArea.slice(0, 6).map((a) => (
                  <div key={a.name} className="space-y-0.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="truncate max-w-[65%]">{a.name}</span>
                      <span className="text-muted-foreground text-[10px]">
                        {a.count} • {a.pct}%
                      </span>
                    </div>
                    <Progress value={a.pct} className="h-1" />
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </motion.div>
      </div>

      {/* Agenda + Prazos Urgentes */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.35 }}
        >
          <Card className="h-full">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-display flex items-center gap-2">
                <Calendar className="w-4 h-4 text-primary" /> Agenda do Dia
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {agendaHoje.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-6">
                  Nenhum compromisso hoje.
                </p>
              ) : (
                agendaHoje.slice(0, 6).map((e: any) => (
                  <div
                    key={e.id}
                    className="flex items-center gap-3 p-2 rounded-lg hover:bg-muted/50 transition-colors"
                  >
                    <div className="text-xs font-mono text-primary font-semibold shrink-0 w-12">
                      {format(parseISO(e.data_hora), "HH:mm")}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">
                        {e.cliente_nome || e.tipo_atendimento || "Compromisso"}
                      </p>
                      <p className="text-xs text-muted-foreground truncate">
                        {e.tipo_atendimento || e.local || e.origem}
                      </p>
                    </div>
                    {e.origem && (
                      <Badge variant="outline" className="text-[10px] shrink-0">
                        {e.origem}
                      </Badge>
                    )}
                  </div>
                ))
              )}
              <Link
                to="/utilidades/agenda"
                className="text-xs text-accent font-medium hover:underline block text-center pt-1"
              >
                Ver agenda completa →
              </Link>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.4 }}
        >
          <Card className="h-full">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-display flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-destructive" /> Prazos Urgentes
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-1.5">
              {prazosUrgentesList.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-6">
                  Nenhum prazo urgente.
                </p>
              ) : (
                prazosUrgentesList.map((l: any) => {
                  const diff = l._diff;
                  const parsed = l._parsed;
                  const isAtrasado = diff < 0;
                  const isHoje = diff === 0;
                  const badgeClass = isAtrasado
                    ? "bg-destructive/10 text-destructive border-destructive/30"
                    : isHoje
                    ? "bg-amber-500/10 text-amber-600 border-amber-500/30"
                    : "bg-primary/10 text-primary border-primary/30";
                  const label = isAtrasado
                    ? `${Math.abs(diff)}d atraso`
                    : isHoje
                    ? "Hoje"
                    : `Em ${diff}d`;
                  return (
                    <Link
                      key={l.id}
                      to="/juridico/prazos"
                      className="flex items-start gap-2 p-2 rounded-lg hover:bg-muted/50 transition-colors border border-transparent hover:border-border"
                    >
                      <Badge variant="outline" className={`text-[10px] shrink-0 w-16 justify-center ${badgeClass}`}>
                        {label}
                      </Badge>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate leading-tight">
                          {parsed.customers || l.folder || "Cliente não informado"}
                        </p>
                        <p className="text-[11px] text-muted-foreground truncate">
                          {parsed.process_number || l.lawsuit_number || `#${l.id}`}
                          {parsed.step && ` • ${parsed.step}`}
                        </p>
                        <p className="text-[10px] text-muted-foreground truncate">
                          {parsed.responsible || "Sem responsável"} • {format(l._date, "dd/MM/yyyy")}
                        </p>
                      </div>
                    </Link>
                  );
                })
              )}
              <Link
                to="/juridico/prazos"
                className="text-xs text-accent font-medium hover:underline block text-center pt-1"
              >
                Ver todos os prazos →
              </Link>
            </CardContent>
          </Card>
        </motion.div>
      </div>

      {tarefasUrgentes.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.45 }}
        >
          <Card className="border-destructive/30 bg-destructive/5">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-display flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-destructive" />
                Tarefas Urgentes ({tarefasUrgentes.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {tarefasUrgentes.slice(0, 3).map((t: any) => (
                <Link
                  key={t.id}
                  to="/juridico/tarefas"
                  className="flex items-center gap-3 p-2 rounded-lg hover:bg-destructive/10 transition-colors"
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{t.task || "Tarefa"}</p>
                    <p className="text-xs text-muted-foreground">
                      {t.date_deadline &&
                        `Prazo: ${format(parseISO(t.date_deadline), "dd/MM/yyyy")}`}
                      {t.customers_display && ` • ${t.customers_display}`}
                    </p>
                  </div>
                  {t.responsible && (
                    <Badge variant="secondary" className="text-[10px] shrink-0">
                      {t.responsible}
                    </Badge>
                  )}
                </Link>
              ))}
              {tarefasUrgentes.length > 3 && (
                <Link
                  to="/juridico/tarefas"
                  className="text-xs text-accent font-medium hover:underline block text-center pt-1"
                >
                  Ver todas as {tarefasUrgentes.length} tarefas urgentes →
                </Link>
              )}
            </CardContent>
          </Card>
        </motion.div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <RecentProcesses lawsuits={allLawsuits} isLoading={lawsuitsLoading} />
        </div>
        <div className="space-y-6">
          <QuickActions />
          <DeadlinesWidget />
        </div>
      </div>

      <ActivityFeed tasks={cachedTasks.slice(0, 6)} />
    </div>
  );
}
