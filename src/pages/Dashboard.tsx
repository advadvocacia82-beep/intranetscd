import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import {
  Scale,
  Users,
  Clock,
  CheckSquare,
  FileText,
  Gavel,
  RefreshCw,
  AlertTriangle,
  Calendar,
  CalendarClock,
  Activity,
  Briefcase,
  TrendingUp,
  ChevronRight,
  Info,
} from "lucide-react";
import { format, parseISO, startOfDay, endOfDay, endOfWeek, isSameDay } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useAuth } from "@/hooks/useAuth";
import { useQueryClient } from "@tanstack/react-query";
import { useAgendamentos, useGoogleCalendarStatus } from "@/hooks/useAgendamentos";
import { useDashboardPrincipal } from "@/hooks/useDashboardPrincipal";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import QuickActions from "@/components/dashboard/QuickActions";

const PERIODOS = [
  { label: "Hoje", dias: 1 },
  { label: "7 dias", dias: 7 },
  { label: "30 dias", dias: 30 },
];

const INDISPONIVEL = "Dados indisponíveis";

/* ─────────────── Card de indicador ─────────────── */
function MetricCard({
  title,
  value,
  hint,
  icon: Icon,
  to,
  tone = "neutral",
  loading,
  unavailable,
  delay = 0,
  info,
}: {
  title: string;
  value: number | null;
  hint?: string;
  icon: any;
  to?: string;
  tone?: "neutral" | "primary" | "alert";
  loading?: boolean;
  unavailable?: boolean;
  delay?: number;
  info?: string;
}) {
  const body = (
    <div className="h-full rounded-2xl border bg-card p-5 transition-all duration-200 hover:border-primary/30 hover:shadow-md">
      <div className="flex items-start justify-between gap-3">
        <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{title}</p>
        <span
          className={`shrink-0 rounded-xl p-2 ${
            tone === "alert"
              ? "bg-destructive/10 text-destructive"
              : tone === "primary"
                ? "bg-primary/10 text-primary"
                : "bg-muted text-muted-foreground"
          }`}
        >
          <Icon size={16} />
        </span>
      </div>

      {loading ? (
        <Skeleton className="mt-4 h-9 w-24" />
      ) : unavailable ? (
        <p className="mt-4 text-sm font-medium text-muted-foreground">{INDISPONIVEL}</p>
      ) : (
        <p className="mt-3 font-display text-[32px] font-bold leading-none tracking-tight text-foreground">
          {value?.toLocaleString("pt-BR")}
        </p>
      )}

      <div className="mt-2 flex items-center gap-1.5">
        {loading ? (
          <Skeleton className="h-3 w-32" />
        ) : (
          <p className="text-xs text-muted-foreground">{unavailable ? "Integração sem resposta" : hint}</p>
        )}
        {info && !loading && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Info size={12} className="shrink-0 text-muted-foreground/60" />
            </TooltipTrigger>
            <TooltipContent className="max-w-[260px] text-xs">{info}</TooltipContent>
          </Tooltip>
        )}
      </div>
    </div>
  );

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay }}
      className="h-full"
    >
      {to ? (
        <Link to={to} className="block h-full focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded-2xl">
          {body}
        </Link>
      ) : (
        body
      )}
    </motion.div>
  );
}

function SectionCard({
  title,
  icon: Icon,
  action,
  children,
  className = "",
}: {
  title: string;
  icon: any;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Card className={`h-full rounded-2xl ${className}`}>
      <CardHeader className="flex-row items-center justify-between gap-2 pb-3">
        <CardTitle className="flex items-center gap-2 font-display text-sm">
          <Icon className="h-4 w-4 text-primary" /> {title}
        </CardTitle>
        {action}
      </CardHeader>
      <CardContent className="pt-0">{children}</CardContent>
    </Card>
  );
}

const Empty = ({ children }: { children: React.ReactNode }) => (
  <p className="py-8 text-center text-sm text-muted-foreground">{children}</p>
);

/* ─────────────── Página ─────────────── */
export default function Dashboard() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [periodo, setPeriodo] = useState(30);
  const [verTodasAreas, setVerTodasAreas] = useState(false);
  const [ultimaAtualizacao, setUltimaAtualizacao] = useState<Date | null>(null);

  const firstName = user?.user_metadata?.full_name?.split(" ")[0] || "Usuário";
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";

  const now = new Date();
  const dayStart = startOfDay(now);
  const dayEnd = endOfDay(now);
  const weekEnd = endOfWeek(now, { weekStartsOn: 1 });

  const { data, isLoading, isError, isFetching, dataUpdatedAt } = useDashboardPrincipal(periodo);

  const { data: calendarStatus } = useGoogleCalendarStatus();
  const {
    data: eventos = [],
    isLoading: eventosLoading,
    isError: eventosError,
  } = useAgendamentos(dayStart.toISOString(), weekEnd.toISOString());

  const agendaHoje = useMemo(
    () =>
      (eventos || [])
        .filter((e: any) => {
          const d = parseISO(e.data_hora);
          return d >= dayStart && d <= dayEnd;
        })
        .sort((a: any, b: any) => parseISO(a.data_hora).getTime() - parseISO(b.data_hora).getTime()),
    [eventos, dayStart.getTime()],
  );

  /** Audiências = compromissos FUTUROS da agenda cujo tipo/observação menciona audiência. */
  const audiencias = useMemo(() => {
    const list = (eventos || []).filter((e: any) => {
      const txt = `${e.tipo_atendimento || ""} ${e.observacoes || ""} ${e.cliente_nome || ""}`.toLowerCase();
      const d = parseISO(e.data_hora);
      return txt.includes("audi") && d >= now;
    });
    const online = list.filter((e: any) =>
      /online|virtual|v[ií]deo|teams|meet|zoom/.test(`${e.local || ""} ${e.observacoes || ""}`.toLowerCase()),
    ).length;
    const hoje = list.filter((e: any) => isSameDay(parseISO(e.data_hora), now)).length;
    return { total: list.length, hoje, semana: list.length, online, list };
  }, [eventos]);

  const produtividade = useMemo(() => {
    if (!data) return null;
    const { concluidas_periodo, pendentes, atrasadas } = data.tarefas;
    const base = concluidas_periodo + pendentes + atrasadas;
    return {
      concluidas: concluidas_periodo,
      pendentes,
      atrasadas,
      pct: base > 0 ? Math.round((concluidas_periodo / base) * 100) : null,
    };
  }, [data]);

  const areas = useMemo(() => {
    if (!data) return [];
    const total = data.processos.ativos || 1;
    return data.areas.map((a) => ({ ...a, pct: Math.round((a.qtd / total) * 1000) / 10 }));
  }, [data]);

  const topResponsaveis = data?.top_responsaveis_concluidas ?? [];
  const maxResp = topResponsaveis[0]?.qtd || 1;

  const atencao = useMemo(() => {
    if (!data) return [];
    const items: { label: string; qtd: number; to: string }[] = [];
    if (data.prazos.atrasados) items.push({ label: "Prazos atrasados", qtd: data.prazos.atrasados, to: "/juridico/prazos" });
    if (data.tarefas.atrasadas) items.push({ label: "Tarefas atrasadas", qtd: data.tarefas.atrasadas, to: "/juridico/tarefas" });
    if (data.publicacoes.novas) items.push({ label: "Publicações não analisadas", qtd: data.publicacoes.novas, to: "/publicacoes-dje" });
    if (audiencias.hoje) items.push({ label: "Audiências hoje", qtd: audiencias.hoje, to: "/utilidades/agenda" });
    if (data.atencao.sem_responsavel) items.push({ label: "Processos sem responsável", qtd: data.atencao.sem_responsavel, to: "/juridico/processos" });
    if (data.atencao.sem_numero) items.push({ label: "Processos sem número (dados inconsistentes)", qtd: data.atencao.sem_numero, to: "/juridico/processos" });
    const sync = data.fontes.tarefas_atualizado_em ? new Date(data.fontes.tarefas_atualizado_em) : null;
    if (!sync || Date.now() - sync.getTime() > 48 * 3600 * 1000) {
      items.push({ label: "Tarefas do ADVBOX sem sincronizar há mais de 48h", qtd: 0, to: "/juridico/tarefas" });
    }
    return items;
  }, [data, audiencias.hoje]);

  const handleRefresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["dashboard-principal"] }),
      queryClient.invalidateQueries({ queryKey: ["agendamentos"] }),
      queryClient.invalidateQueries({ queryKey: ["google-calendar-status"] }),
    ]);
    setUltimaAtualizacao(new Date());
  };

  const atualizadoEm = ultimaAtualizacao || (dataUpdatedAt ? new Date(dataUpdatedAt) : null);

  return (
    <div className="mx-auto max-w-[1400px] space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground">
            {greeting}, {firstName}
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Painel operacional • {format(now, "EEEE, dd 'de' MMMM 'de' yyyy", { locale: ptBR })}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs text-muted-foreground">
            {isFetching
              ? "Atualizando…"
              : atualizadoEm
                ? `Última atualização: ${format(atualizadoEm, "HH:mm")}`
                : "—"}
          </span>
          <Button variant="outline" size="sm" onClick={handleRefresh} disabled={isFetching} className="h-9 gap-2">
            <RefreshCw size={14} className={isFetching ? "animate-spin" : ""} /> Atualizar
          </Button>
        </div>
      </div>

      {isError && (
        <Card className="rounded-2xl border-destructive/30 bg-destructive/5">
          <CardContent className="flex items-center gap-3 p-4 text-sm">
            <AlertTriangle className="h-4 w-4 shrink-0 text-destructive" />
            <span>
              Não foi possível carregar os indicadores do banco de dados. Nenhum número é exibido para evitar
              informação incorreta — clique em <strong>Atualizar</strong> para tentar novamente.
            </span>
          </CardContent>
        </Card>
      )}

      {/* Indicadores principais */}
      <div data-tour="dashboard-cards" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <MetricCard
          title="Processos ativos"
          value={data?.processos.ativos ?? null}
          hint={
            data
              ? `+${data.processos.novos_mes} novos neste mês • ${data.processos.arquivados.toLocaleString("pt-BR")} arquivados`
              : ""
          }
          icon={Scale}
          to="/juridico/processos"
          tone="primary"
          loading={isLoading}
          unavailable={isError}
          delay={0.02}
          info="Processos do ADVBOX sem data de encerramento/arquivamento."
        />
        <MetricCard
          title="Clientes ativos"
          value={data?.clientes.ativos ?? null}
          hint={data ? `+${data.clientes.novos_mes} novos neste mês • ${data.clientes.cadastrados.toLocaleString("pt-BR")} cadastrados` : ""}
          icon={Users}
          to="/juridico/clientes"
          loading={isLoading}
          unavailable={isError}
          delay={0.04}
          info="Clientes distintos que possuem ao menos um processo ativo (sem duplicidade)."
        />
        <MetricCard
          title="Prazos do dia"
          value={data?.prazos.hoje ?? null}
          hint={data ? `${data.prazos.hoje} hoje • ${data.prazos.urgentes} urgentes • ${data.prazos.atrasados} atrasados` : ""}
          icon={Clock}
          to="/juridico/prazos"
          tone={data && data.prazos.atrasados > 0 ? "alert" : "neutral"}
          loading={isLoading}
          unavailable={isError}
          delay={0.06}
          info="Prazos com vencimento HOJE no fuso America/São_Paulo. Urgentes = vencem nos próximos 3 dias."
        />
        <MetricCard
          title="Tarefas da equipe"
          value={data ? data.tarefas.pendentes + data.tarefas.atrasadas : null}
          hint={
            data
              ? `${data.tarefas.pendentes} pendentes • ${data.tarefas.concluidas_hoje} concluídas hoje • ${data.tarefas.atrasadas} atrasadas`
              : ""
          }
          icon={CheckSquare}
          to="/juridico/tarefas"
          tone={data && data.tarefas.atrasadas > 0 ? "alert" : "neutral"}
          loading={isLoading}
          unavailable={isError}
          delay={0.08}
          info="Pendentes + atrasadas. Tarefas antigas já concluídas não entram no total."
        />
        <MetricCard
          title="Publicações DJE"
          value={data?.publicacoes.novas ?? null}
          hint={data ? `${data.publicacoes.hoje} hoje • ${data.publicacoes.semana} nesta semana` : ""}
          icon={FileText}
          to="/publicacoes-dje"
          tone={data && data.publicacoes.novas > 0 ? "primary" : "neutral"}
          loading={isLoading}
          unavailable={isError}
          delay={0.1}
          info="Publicações ainda não analisadas (sem leitura registrada), não o total histórico."
        />
        <MetricCard
          title="Próximas audiências"
          value={audiencias.total}
          hint={`${audiencias.hoje} hoje • ${audiencias.semana} nesta semana • ${audiencias.online} online`}
          icon={Gavel}
          to="/utilidades/agenda"
          loading={eventosLoading}
          unavailable={eventosError || calendarStatus?.connected === false}
          delay={0.12}
          info="Compromissos futuros da agenda cujo tipo/descrição indica audiência. Depende da agenda Google conectada."
        />
      </div>

      {/* Produtividade / Top 5 / Áreas */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <SectionCard
          title="Produtividade da equipe"
          icon={Activity}
          action={
            <div className="flex rounded-lg border p-0.5">
              {PERIODOS.map((p) => (
                <button
                  key={p.dias}
                  onClick={() => setPeriodo(p.dias)}
                  className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                    periodo === p.dias ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          }
        >
          {isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-9 w-24" />
              <Skeleton className="h-2 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : !produtividade ? (
            <Empty>{INDISPONIVEL}</Empty>
          ) : (
            <div className="space-y-4">
              <div className="flex items-end justify-between">
                <span className="font-display text-[32px] font-bold leading-none">
                  {produtividade.pct === null ? "—" : `${produtividade.pct}%`}
                </span>
                <Badge variant="secondary" className="text-[10px]">
                  concluído • {PERIODOS.find((p) => p.dias === periodo)?.label}
                </Badge>
              </div>
              <Progress value={produtividade.pct ?? 0} className="h-2" />
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-muted/40 p-2">
                  <p className="text-[10px] text-muted-foreground">Concluídas</p>
                  <p className="text-base font-semibold text-emerald-600">{produtividade.concluidas}</p>
                </div>
                <div className="rounded-xl bg-muted/40 p-2">
                  <p className="text-[10px] text-muted-foreground">Pendentes</p>
                  <p className="text-base font-semibold">{produtividade.pendentes}</p>
                </div>
                <div className="rounded-xl bg-muted/40 p-2">
                  <p className="text-[10px] text-muted-foreground">Atrasadas</p>
                  <p className="text-base font-semibold text-destructive">{produtividade.atrasadas}</p>
                </div>
              </div>
              {produtividade.pct === null && (
                <p className="text-[11px] text-muted-foreground">
                  Sem tarefas no período — percentual não calculado.
                </p>
              )}
            </div>
          )}
        </SectionCard>

        <SectionCard
          title={`Top 5 responsáveis — ${PERIODOS.find((p) => p.dias === periodo)?.label}`}
          icon={Briefcase}
        >
          {isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-6 w-full" />
              ))}
            </div>
          ) : topResponsaveis.length === 0 ? (
            <Empty>
              Nenhuma tarefa concluída registrada no período.
              <br />
              <span className="text-xs">A conclusão de tarefas vem da sincronização do ADVBOX.</span>
            </Empty>
          ) : (
            <div className="space-y-3">
              {topResponsaveis.map((r, i) => (
                <div key={r.nome} className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[10px] font-semibold text-primary">
                      {i + 1}
                    </span>
                    <p className="flex-1 truncate text-sm">{r.nome}</p>
                    <span className="shrink-0 text-xs font-semibold">{r.qtd} concluídas</span>
                  </div>
                  <Progress value={Math.round((r.qtd / maxResp) * 100)} className="h-1.5" />
                </div>
              ))}
            </div>
          )}
        </SectionCard>

        <SectionCard
          title="Distribuição por área"
          icon={TrendingUp}
          action={
            areas.length > 5 ? (
              <button
                onClick={() => setVerTodasAreas((v) => !v)}
                className="text-[11px] font-medium text-primary hover:underline"
              >
                {verTodasAreas ? "Ver menos" : "Ver todas"}
              </button>
            ) : null
          }
        >
          {isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-6 w-full" />
              ))}
            </div>
          ) : areas.length === 0 ? (
            <Empty>{INDISPONIVEL}</Empty>
          ) : (
            <div className={`space-y-2.5 ${verTodasAreas ? "max-h-[320px] overflow-y-auto pr-1" : ""}`}>
              {(verTodasAreas ? areas : areas.slice(0, 5)).map((a) => (
                <div key={a.nome} className="space-y-1">
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="truncate">{a.nome}</span>
                    <span className="shrink-0 text-muted-foreground">
                      {a.qtd} • {a.pct}%
                    </span>
                  </div>
                  <Progress value={a.pct} className="h-1.5" />
                </div>
              ))}
              <p className="pt-1 text-[10px] text-muted-foreground">
                Percentual sobre {data?.processos.ativos.toLocaleString("pt-BR")} processos ativos.
              </p>
            </div>
          )}
        </SectionCard>
      </div>

      {/* Agenda de hoje + Prazos urgentes */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <SectionCard
          title="Agenda de hoje"
          icon={Calendar}
          action={
            <Link to="/utilidades/agenda" className="flex items-center text-[11px] font-medium text-primary hover:underline">
              Ver agenda <ChevronRight size={12} />
            </Link>
          }
        >
          {eventosLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : eventosError || calendarStatus?.connected === false ? (
            <Empty>{INDISPONIVEL} — agenda não conectada.</Empty>
          ) : agendaHoje.length === 0 ? (
            <Empty>Nenhum compromisso agendado para hoje.</Empty>
          ) : (
            <div className="space-y-1.5">
              {agendaHoje.map((e: any) => (
                <div key={e.id} className="flex items-center gap-3 rounded-xl p-2.5 transition-colors hover:bg-muted/50">
                  <span className="w-14 shrink-0 font-mono text-sm font-semibold text-primary">
                    {format(parseISO(e.data_hora), "HH:mm")}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {e.tipo_atendimento || "Compromisso"}
                      {e.cliente_nome ? ` — ${e.cliente_nome}` : ""}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {e.local || e.observacoes || e.origem || "—"}
                    </p>
                  </div>
                  {e.origem && (
                    <Badge variant="outline" className="shrink-0 text-[10px]">
                      {e.origem}
                    </Badge>
                  )}
                </div>
              ))}
            </div>
          )}
        </SectionCard>

        <SectionCard
          title="Prazos urgentes"
          icon={CalendarClock}
          action={
            <Link to="/juridico/prazos" className="flex items-center text-[11px] font-medium text-primary hover:underline">
              Ver prazos <ChevronRight size={12} />
            </Link>
          }
        >
          {isLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-14 w-full" />
              ))}
            </div>
          ) : isError ? (
            <Empty>{INDISPONIVEL}</Empty>
          ) : (data?.prazos_urgentes.length ?? 0) === 0 ? (
            <Empty>Nenhum prazo urgente nos próximos dias.</Empty>
          ) : (
            <div className="space-y-1.5">
              {data!.prazos_urgentes.map((p) => {
                const hoje = data!.hoje;
                const dias = Math.round(
                  (new Date(`${p.prazo}T12:00:00`).getTime() - new Date(`${hoje}T12:00:00`).getTime()) / 86400000,
                );
                const cfg =
                  dias < 0
                    ? { dot: "bg-destructive", label: `${Math.abs(dias)}d atraso`, cls: "text-destructive" }
                    : dias === 0
                      ? { dot: "bg-orange-500", label: "Hoje", cls: "text-orange-600" }
                      : dias === 1
                        ? { dot: "bg-amber-400", label: "Amanhã", cls: "text-amber-600" }
                        : { dot: "bg-muted-foreground/40", label: `Em ${dias}d`, cls: "text-muted-foreground" };
                return (
                  <Link
                    key={p.advbox_id}
                    to={`/juridico/processos/${p.advbox_id}`}
                    className="flex items-start gap-3 rounded-xl p-2.5 transition-colors hover:bg-muted/50"
                  >
                    <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${cfg.dot}`} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{p.customer_name || "Cliente não informado"}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {p.number || `#${p.advbox_id}`}
                        {p.phase ? ` • ${p.phase}` : ""}
                      </p>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {p.responsible_name || "Sem responsável"} • {format(parseISO(p.prazo), "dd/MM/yyyy")}
                      </p>
                    </div>
                    <span className={`shrink-0 text-[11px] font-semibold ${cfg.cls}`}>{cfg.label}</span>
                  </Link>
                );
              })}
            </div>
          )}
        </SectionCard>
      </div>

      {/* Atenção necessária + Ações rápidas */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <SectionCard title="Atenção necessária" icon={AlertTriangle} className={atencao.length ? "border-destructive/25" : ""}>
            {isLoading ? (
              <div className="space-y-2">
                {Array.from({ length: 3 }).map((_, i) => (
                  <Skeleton key={i} className="h-10 w-full" />
                ))}
              </div>
            ) : isError ? (
              <Empty>{INDISPONIVEL}</Empty>
            ) : atencao.length === 0 ? (
              <Empty>Nada pendente de intervenção. Tudo em ordem.</Empty>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {atencao.map((a) => (
                  <Link
                    key={a.label}
                    to={a.to}
                    className="flex items-center justify-between gap-3 rounded-xl border bg-card p-3 transition-colors hover:border-destructive/30 hover:bg-destructive/5"
                  >
                    <span className="text-sm">{a.label}</span>
                    {a.qtd > 0 && (
                      <span className="shrink-0 font-display text-lg font-bold text-destructive">{a.qtd}</span>
                    )}
                  </Link>
                ))}
              </div>
            )}
          </SectionCard>
        </div>
        <QuickActions />
      </div>

      <p className="pb-2 text-center text-[10px] text-muted-foreground">
        Números calculados no banco de dados a partir do cache oficial do ADVBOX
        {data?.fontes.processos_atualizado_em
          ? ` (processos sincronizados em ${format(new Date(data.fontes.processos_atualizado_em), "dd/MM 'às' HH:mm")})`
          : ""}
        .
      </p>
    </div>
  );
}
