import { useMemo, useState } from "react";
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
  ListChecks,
  Briefcase,
  PieChart,
  ChevronRight,
} from "lucide-react";
import { format, parseISO, startOfDay, endOfDay, endOfWeek, isSameDay } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useAuth } from "@/hooks/useAuth";
import { useQueryClient } from "@tanstack/react-query";
import { useAgendamentos, useGoogleCalendarStatus } from "@/hooks/useAgendamentos";
import { useDashboardPrincipal } from "@/hooks/useDashboardPrincipal";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";

const INDISPONIVEL = "Dados indisponíveis";

/* ─────────────── Card compacto de indicador ─────────────── */
function MetricCard({
  title,
  value,
  hint,
  icon: Icon,
  to,
  alert,
  loading,
  unavailable,
}: {
  title: string;
  value: number | null;
  hint?: string;
  icon: any;
  to?: string;
  alert?: boolean;
  loading?: boolean;
  unavailable?: boolean;
}) {
  const body = (
    <div className="h-full rounded-xl border bg-card px-3.5 py-3 transition-colors hover:border-primary/30">
      <div className="flex items-center justify-between gap-2">
        <p className="truncate text-[10px] font-medium uppercase tracking-wider text-muted-foreground">{title}</p>
        <Icon size={14} className={alert ? "shrink-0 text-destructive" : "shrink-0 text-primary/70"} />
      </div>
      {loading ? (
        <Skeleton className="mt-2 h-7 w-20" />
      ) : unavailable ? (
        <p className="mt-2 text-[13px] font-medium text-muted-foreground">{INDISPONIVEL}</p>
      ) : (
        <p className="mt-1 font-display text-[30px] font-bold leading-none tracking-tight">
          {value?.toLocaleString("pt-BR")}
        </p>
      )}
      {loading ? (
        <Skeleton className="mt-1.5 h-3 w-28" />
      ) : (
        <p className="mt-1 truncate text-[11px] text-muted-foreground">{unavailable ? "Fonte sem resposta" : hint}</p>
      )}
    </div>
  );
  return to ? (
    <Link to={to} className="block rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40">
      {body}
    </Link>
  ) : (
    body
  );
}

function Panel({
  title,
  icon: Icon,
  action,
  children,
}: {
  title: string;
  icon: any;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Card className="flex h-full flex-col rounded-xl">
      <CardHeader className="flex-row items-center justify-between gap-2 space-y-0 px-4 py-2.5">
        <CardTitle className="flex items-center gap-1.5 font-display text-[13px]">
          <Icon className="h-3.5 w-3.5 text-primary" /> {title}
        </CardTitle>
        {action}
      </CardHeader>
      <CardContent className="flex-1 px-4 pb-3 pt-0">{children}</CardContent>
    </Card>
  );
}

const Empty = ({ children }: { children: React.ReactNode }) => (
  <p className="py-4 text-center text-[11px] text-muted-foreground">{children}</p>
);

const VerLink = ({ to, children }: { to: string; children: React.ReactNode }) => (
  <Link to={to} className="flex shrink-0 items-center text-[11px] font-medium text-primary hover:underline">
    {children} <ChevronRight size={11} />
  </Link>
);

/* ─────────────── Página ─────────────── */
export default function Dashboard() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [verTodasAreas, setVerTodasAreas] = useState(false);

  const firstName = user?.user_metadata?.full_name?.split(" ")[0] || "Usuário";
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";

  const now = new Date();
  const dayStart = startOfDay(now);
  const dayEnd = endOfDay(now);
  const weekEnd = endOfWeek(now, { weekStartsOn: 1 });

  const { data, isLoading, isError, isFetching, dataUpdatedAt } = useDashboardPrincipal(30);
  const { data: calendarStatus } = useGoogleCalendarStatus();
  const {
    data: eventos = [],
    isLoading: eventosLoading,
    isError: eventosError,
  } = useAgendamentos(dayStart.toISOString(), weekEnd.toISOString());

  const agendaOff = eventosError || calendarStatus?.connected === false;

  /** Compromissos de hoje ainda por vir (passados do dia não interessam ao painel). */
  const agendaHoje = useMemo(
    () =>
      (eventos || [])
        .filter((e: any) => {
          const d = parseISO(e.data_hora);
          return d >= dayStart && d <= dayEnd;
        })
        .sort((a: any, b: any) => parseISO(a.data_hora).getTime() - parseISO(b.data_hora).getTime()),
    [eventos, dayStart.getTime(), dayEnd.getTime()],
  );
  const agendaProximos = useMemo(
    () => agendaHoje.filter((e: any) => parseISO(e.data_hora) >= now),
    [agendaHoje],
  );
  const agendaLista = (agendaProximos.length ? agendaProximos : agendaHoje).slice(0, 5);

  /** Audiências: eventos FUTUROS (cancelados já são excluídos no hook) com menção a audiência. */
  const audiencias = useMemo(() => {
    const list = (eventos || []).filter((e: any) => {
      const txt = `${e.tipo_atendimento || ""} ${e.observacoes || ""} ${e.cliente_nome || ""}`.toLowerCase();
      return /audi[êe]nc/.test(txt) && parseISO(e.data_hora) >= now;
    });
    const online = list.filter((e: any) =>
      /(online|virtual|v[ií]deo ?confer|teams|meet\.google|zoom)/.test(
        `${e.local || ""} ${e.observacoes || ""}`.toLowerCase(),
      ),
    ).length;
    return {
      total: list.length,
      hoje: list.filter((e: any) => isSameDay(parseISO(e.data_hora), now)).length,
      online,
    };
  }, [eventos]);

  /** Conclusão de tarefas do ADVBOX não é sincronizada hoje → nunca exibir 0% de produtividade. */
  const temDadosConclusao = (data?.tarefas.concluidas_total ?? 0) > 0;

  const tarefasAbertas = data ? data.tarefas.pendentes + data.tarefas.atrasadas : 0;

  const areas = useMemo(() => {
    if (!data) return [];
    const total = data.processos.ativos || 1;
    return data.areas.map((a) => ({ ...a, pct: Math.round((a.qtd / total) * 1000) / 10 }));
  }, [data]);

  const carga = data?.top_responsaveis_pendentes ?? [];
  const maxCarga = carga[0]?.qtd || 1;

  const prazosLista = useMemo(() => {
    if (!data) return [];
    const hoje = data.hoje;
    const dias = (p: string) =>
      Math.round((new Date(`${p}T12:00:00`).getTime() - new Date(`${hoje}T12:00:00`).getTime()) / 86400000);
    return [...data.prazos_urgentes]
      .map((p) => ({ ...p, dias: dias(p.prazo) }))
      .sort((a, b) => {
        const rank = (d: number) => (d < 0 ? 0 : d === 0 ? 1 : d === 1 ? 2 : 3);
        return rank(a.dias) - rank(b.dias) || Math.abs(a.dias) - Math.abs(b.dias);
      })
      .slice(0, 5);
  }, [data]);

  const atencao = useMemo(() => {
    if (!data) return [];
    const items: { label: string; qtd: number | null; to: string }[] = [];
    if (data.prazos.atrasados) items.push({ label: "Prazos atrasados", qtd: data.prazos.atrasados, to: "/juridico/prazos" });
    if (data.tarefas.atrasadas) items.push({ label: "Tarefas atrasadas", qtd: data.tarefas.atrasadas, to: "/juridico/tarefas" });
    if (audiencias.hoje) items.push({ label: "Audiências hoje", qtd: audiencias.hoje, to: "/utilidades/agenda" });
    if (data.atencao.sem_responsavel)
      items.push({ label: "Processos sem responsável", qtd: data.atencao.sem_responsavel, to: "/juridico/processos" });
    if (!temDadosConclusao)
      items.push({ label: "Conclusão de tarefas não sincronizada do ADVBOX", qtd: null, to: "/juridico/tarefas" });
    return items;
  }, [data, audiencias.hoje, temDadosConclusao]);

  const handleRefresh = () => {
    queryClient.invalidateQueries({ queryKey: ["dashboard-principal"] });
    queryClient.invalidateQueries({ queryKey: ["agendamentos"] });
  };

  return (
    <div className="mx-auto max-w-[1400px] space-y-3">
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="font-display text-lg font-bold leading-tight">
            {greeting}, {firstName}
          </h1>
          <p className="text-[11px] text-muted-foreground">
            {format(now, "EEEE, dd 'de' MMMM 'de' yyyy", { locale: ptBR })}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-muted-foreground">
            {isFetching ? "Atualizando…" : dataUpdatedAt ? `Atualizado às ${format(new Date(dataUpdatedAt), "HH:mm")}` : "—"}
          </span>
          <Button variant="outline" size="sm" onClick={handleRefresh} disabled={isFetching} className="h-8 gap-1.5 text-xs">
            <RefreshCw size={13} className={isFetching ? "animate-spin" : ""} /> Atualizar
          </Button>
        </div>
      </div>

      {isError && (
        <div className="flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/5 px-3 py-2 text-[12px]">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-destructive" />
          Indicadores não carregados. Nenhum número é exibido para não informar valor incorreto — clique em Atualizar.
        </div>
      )}

      {/* 6 indicadores — 2 linhas de 3 */}
      <div data-tour="dashboard-cards" className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <MetricCard
          title="Processos ativos"
          value={data?.processos.ativos ?? null}
          hint={data ? `+${data.processos.novos_mes} no mês • ${data.processos.arquivados.toLocaleString("pt-BR")} arquivados` : ""}
          icon={Scale}
          to="/juridico/processos"
          loading={isLoading}
          unavailable={isError}
        />
        <MetricCard
          title="Clientes ativos"
          value={data?.clientes.ativos ?? null}
          hint={data ? `+${data.clientes.novos_mes} no mês • ${data.clientes.cadastrados.toLocaleString("pt-BR")} cadastrados` : ""}
          icon={Users}
          to="/juridico/clientes"
          loading={isLoading}
          unavailable={isError}
        />
        <MetricCard
          title="Prazos do dia"
          value={data?.prazos.hoje ?? null}
          hint={data ? `${data.prazos.atrasados} atrasados • ${data.prazos.urgentes} até 3 dias` : ""}
          icon={Clock}
          to="/juridico/prazos"
          alert={!!data && data.prazos.atrasados > 0}
          loading={isLoading}
          unavailable={isError}
        />
        <MetricCard
          title="Tarefas em aberto"
          value={data ? tarefasAbertas : null}
          hint={data ? `${data.tarefas.pendentes} pendentes • ${data.tarefas.atrasadas} atrasadas` : ""}
          icon={CheckSquare}
          to="/juridico/tarefas"
          alert={!!data && data.tarefas.atrasadas > 0}
          loading={isLoading}
          unavailable={isError}
        />
        <MetricCard
          title="Publicações cadastradas"
          value={data?.publicacoes.total ?? null}
          hint={data ? `${data.publicacoes.semana} nos últimos 7 dias` : ""}
          icon={FileText}
          to="/publicacoes-dje"
          loading={isLoading}
          unavailable={isError}
        />
        <MetricCard
          title="Próximas audiências"
          value={audiencias.total}
          hint={`${audiencias.hoje} hoje${audiencias.online ? ` • ${audiencias.online} online` : ""}`}
          icon={Gavel}
          to="/utilidades/agenda"
          loading={eventosLoading}
          unavailable={agendaOff}
        />
      </div>

      {/* Linha 3 — três painéis de mesma altura */}
      <div className="grid grid-cols-1 items-stretch gap-2.5 lg:grid-cols-3">
        <Panel title="Situação das tarefas" icon={ListChecks} action={<VerLink to="/juridico/tarefas">Ver</VerLink>}>
          {isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-6 w-full" />
              <Skeleton className="h-2 w-full" />
            </div>
          ) : isError || !data ? (
            <Empty>{INDISPONIVEL}</Empty>
          ) : (
            <div className="space-y-2.5">
              <div className="flex items-end justify-between">
                <div>
                  <p className="font-display text-[28px] font-bold leading-none">{tarefasAbertas}</p>
                  <p className="text-[11px] text-muted-foreground">total em aberto</p>
                </div>
                {!temDadosConclusao && (
                  <div className="text-right">
                    <p className="text-[11px] font-medium text-muted-foreground">Produtividade indisponível</p>
                    <p className="text-[10px] text-muted-foreground">Conclusões não sincronizadas</p>
                  </div>
                )}
              </div>
              <div className="flex h-2 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="bg-primary"
                  style={{ width: `${tarefasAbertas ? (data.tarefas.pendentes / tarefasAbertas) * 100 : 0}%` }}
                />
                <div
                  className="bg-destructive"
                  style={{ width: `${tarefasAbertas ? (data.tarefas.atrasadas / tarefasAbertas) * 100 : 0}%` }}
                />
              </div>
              <div className="flex justify-between text-[11px]">
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-primary" /> Pendentes{" "}
                  <strong className="font-semibold">{data.tarefas.pendentes}</strong>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-destructive" /> Atrasadas{" "}
                  <strong className="font-semibold text-destructive">{data.tarefas.atrasadas}</strong>
                </span>
              </div>
            </div>
          )}
        </Panel>

        <Panel title="Carga de trabalho da equipe" icon={Briefcase} action={<VerLink to="/juridico/tarefas">Ver</VerLink>}>
          {isLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-4 w-full" />
              ))}
            </div>
          ) : carga.length === 0 ? (
            <Empty>{INDISPONIVEL}</Empty>
          ) : (
            <div className="space-y-1.5">
              {carga.slice(0, 5).map((r) => (
                <div key={r.nome} className="space-y-0.5">
                  <div className="flex items-baseline justify-between gap-2 text-[11px]">
                    <span className="truncate">{r.nome}</span>
                    <strong className="shrink-0 font-semibold">{r.qtd}</strong>
                  </div>
                  <Progress value={Math.round((r.qtd / maxCarga) * 100)} className="h-1.5" />
                </div>
              ))}
              <p className="pt-0.5 text-[10px] text-muted-foreground">Tarefas pendentes por responsável.</p>
            </div>
          )}
        </Panel>

        <Panel
          title="Distribuição por área"
          icon={PieChart}
          action={
            areas.length > 5 ? (
              <button onClick={() => setVerTodasAreas((v) => !v)} className="text-[11px] font-medium text-primary hover:underline">
                {verTodasAreas ? "Ver menos" : "Ver todas"}
              </button>
            ) : null
          }
        >
          {isLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-4 w-full" />
              ))}
            </div>
          ) : areas.length === 0 ? (
            <Empty>{INDISPONIVEL}</Empty>
          ) : (
            <div className={`space-y-1.5 ${verTodasAreas ? "max-h-[150px] overflow-y-auto pr-1" : ""}`}>
              {(verTodasAreas ? areas : areas.slice(0, 5)).map((a) => (
                <div key={a.nome} className="space-y-0.5">
                  <div className="flex items-baseline justify-between gap-2 text-[11px]">
                    <span className="truncate">{a.nome}</span>
                    <span className="shrink-0 text-muted-foreground">
                      {a.qtd} • {a.pct}%
                    </span>
                  </div>
                  <Progress value={a.pct} className="h-1.5" />
                </div>
              ))}
              <p className="pt-0.5 text-[10px] text-muted-foreground">
                Sobre {data?.processos.ativos.toLocaleString("pt-BR")} processos ativos.
              </p>
            </div>
          )}
        </Panel>
      </div>

      {/* Linha 4 — agenda + prazos, 50/50 */}
      <div className="grid grid-cols-1 items-stretch gap-2.5 lg:grid-cols-2">
        <Panel title="Agenda de hoje" icon={Calendar} action={<VerLink to="/utilidades/agenda">Ver agenda completa</VerLink>}>
          {eventosLoading ? (
            <div className="space-y-1.5">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-7 w-full" />
              ))}
            </div>
          ) : agendaOff ? (
            <Empty>{INDISPONIVEL} — agenda não conectada.</Empty>
          ) : agendaLista.length === 0 ? (
            <Empty>Nenhum compromisso para hoje.</Empty>
          ) : (
            <div className="space-y-0.5">
              {agendaLista.map((e: any) => (
                <div key={e.id} className="flex items-center gap-2.5 rounded-lg px-1 py-1.5 hover:bg-muted/40">
                  <span className="w-10 shrink-0 font-mono text-[12px] font-semibold text-primary">
                    {format(parseISO(e.data_hora), "HH:mm")}
                  </span>
                  <p className="min-w-0 flex-1 truncate text-[12px]">
                    {e.tipo_atendimento || "Compromisso"}
                    {e.cliente_nome ? ` — ${e.cliente_nome}` : ""}
                  </p>
                </div>
              ))}
              {agendaHoje.length > agendaLista.length && (
                <p className="pt-1 text-[10px] text-muted-foreground">
                  +{agendaHoje.length - agendaLista.length} outros compromissos hoje.
                </p>
              )}
            </div>
          )}
        </Panel>

        <Panel title="Prazos urgentes" icon={CalendarClock} action={<VerLink to="/juridico/prazos">Ver todos os prazos</VerLink>}>
          {isLoading ? (
            <div className="space-y-1.5">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-8 w-full" />
              ))}
            </div>
          ) : isError ? (
            <Empty>{INDISPONIVEL}</Empty>
          ) : prazosLista.length === 0 ? (
            <Empty>Nenhum prazo urgente.</Empty>
          ) : (
            <div className="space-y-0.5">
              {prazosLista.map((p) => {
                const cfg =
                  p.dias < 0
                    ? { dot: "bg-destructive", cls: "text-destructive", label: `${Math.abs(p.dias)}d atraso` }
                    : p.dias === 0
                      ? { dot: "bg-orange-500", cls: "text-orange-600", label: "Hoje" }
                      : p.dias === 1
                        ? { dot: "bg-amber-400", cls: "text-amber-600", label: "Amanhã" }
                        : { dot: "bg-primary/40", cls: "text-muted-foreground", label: `Em ${p.dias}d` };
                return (
                  <Link
                    key={p.advbox_id}
                    to={`/juridico/processos/${p.advbox_id}`}
                    className="flex items-center gap-2 rounded-lg px-1 py-1.5 hover:bg-muted/40"
                  >
                    <span className={`h-2 w-2 shrink-0 rounded-full ${cfg.dot}`} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12px] font-medium">{p.customer_name || "Cliente não informado"}</p>
                      <p className="truncate text-[10px] text-muted-foreground">
                        {p.number || `#${p.advbox_id}`}
                        {p.responsible_name ? ` • ${p.responsible_name}` : ""}
                      </p>
                    </div>
                    <span className={`shrink-0 text-[10px] font-semibold ${cfg.cls}`}>{cfg.label}</span>
                  </Link>
                );
              })}
            </div>
          )}
        </Panel>
      </div>

      {/* Atenção necessária — faixa compacta */}
      {!isLoading && !isError && atencao.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {atencao.map((a) => (
            <Link
              key={a.label}
              to={a.to}
              className="flex items-center gap-2 rounded-lg border bg-card px-3 py-1.5 text-[11px] hover:border-destructive/30"
            >
              <AlertTriangle size={12} className="text-amber-500" />
              <span>{a.label}</span>
              {a.qtd !== null && <strong className="font-semibold text-destructive">{a.qtd}</strong>}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
