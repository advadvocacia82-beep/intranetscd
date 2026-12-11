import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import {
  AlertTriangle, Bot, CalendarClock, CalendarDays, CheckCircle2, Clock3, Hourglass, Loader2, Percent, RefreshCw, Sparkles,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "sonner";
import {
  type ColaboradorPainel, type TarefaPainel, type TipoPeriodo, agendaProximaSemana, calcularKpis, concluidasPorDia,
  diaDoPrazo, diaFortaleza, diasDeAtraso, estaConcluida, fmtDia, nomeDoDia, paradas, periodoDe, pertenceA,
  porColaborador, situacao,
} from "../../../supabase/functions/_shared/tarefas-painel-core";

interface Props {
  /** Linhas do cache de tarefas do ADVBox (select *). */
  tarefas: TarefaPainel[];
  /** Colaboradores válidos (ativos na intranet e no ADVBox). */
  colaboradores: ColaboradorPainel[];
  isAdmin: boolean;
  /** Colaborador do usuário logado (colaborador comum só vê os próprios dados). */
  meuColaborador: ColaboradorPainel | null;
}

const curto = (dia: string) => fmtDia(dia).slice(0, 5);

export function PainelTarefas({ tarefas, colaboradores, isAdmin, meuColaborador }: Props) {
  const hoje = diaFortaleza();
  const [tipoPeriodo, setTipoPeriodo] = useState<TipoPeriodo>("semana");
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");
  const [colabSel, setColabSel] = useState<string>(isAdmin ? "todos" : meuColaborador?.id ?? "");
  const [detalhe, setDetalhe] = useState<ColaboradorPainel | null>(null);

  const periodo = useMemo(() => periodoDe(tipoPeriodo, hoje, de, ate), [tipoPeriodo, hoje, de, ate]);

  // Colaborador comum: sempre e só ele mesmo.
  const alvoId = isAdmin ? colabSel : meuColaborador?.id ?? "";
  const alvo = alvoId && alvoId !== "todos" ? colaboradores.find((c) => c.id === alvoId) ?? null : null;
  const pessoas = useMemo(
    () => (alvo ? [alvo] : isAdmin ? colaboradores : []),
    [alvo, isAdmin, colaboradores],
  );
  const doEscopo = useMemo(
    () => tarefas.filter((t) => pessoas.some((c) => pertenceA(t, c))),
    [tarefas, pessoas],
  );

  const kpis = useMemo(() => calcularKpis(doEscopo, hoje, periodo), [doEscopo, hoje, periodo]);
  const linhas = useMemo(() => porColaborador(doEscopo, pessoas, hoje, periodo), [doEscopo, pessoas, hoje, periodo]);
  const serie = useMemo(() => concluidasPorDia(doEscopo, hoje, 28).map((x) => ({ ...x, rotulo: curto(x.dia) })), [doEscopo, hoje]);
  const agenda = useMemo(() => agendaProximaSemana(doEscopo, hoje), [doEscopo, hoje]);
  const paradasLista = useMemo(() => paradas(doEscopo, hoje, 15), [doEscopo, hoje]);
  const barras = useMemo(
    () => linhas.filter((l) => l.pendentes > 0).slice(0, 20).map((l) => ({
      nome: String(l.colaborador.nome || "").split(" ").slice(0, 2).join(" "),
      emDia: l.pendentes - l.atrasadas,
      atrasadas: l.atrasadas,
    })),
    [linhas],
  );
  const nomeResp = (t: TarefaPainel) => {
    const nomes = colaboradores.filter((c) => pertenceA(t, c)).map((c) => c.nome);
    return nomes.length ? nomes.join(", ") : t.responsible || "—";
  };

  if (!isAdmin && !meuColaborador) {
    return (
      <Card className="mt-3"><CardContent className="p-6 text-sm text-muted-foreground">
        Seu usuário ainda não está vinculado a um colaborador do ADVBox, por isso o painel não tem dados para mostrar.
        Peça a um administrador para conferir o vínculo em Configurações.
      </CardContent></Card>
    );
  }

  const cards = [
    { rotulo: "Atrasadas", valor: kpis.atrasadas, icone: AlertTriangle, cor: "text-destructive" },
    { rotulo: "Vencem hoje", valor: kpis.venceHoje, icone: CalendarClock, cor: "text-amber-600 dark:text-amber-400" },
    { rotulo: "Próximos 7 dias", valor: kpis.proximos7, icone: CalendarDays, cor: "text-primary" },
    { rotulo: "Concluídas no período", valor: kpis.concluidasPeriodo, icone: CheckCircle2, cor: "text-emerald-600 dark:text-emerald-400" },
    { rotulo: "Sem prazo", valor: kpis.semPrazo, icone: Clock3, cor: "text-muted-foreground" },
    { rotulo: "Taxa de conclusão", valor: `${kpis.taxaConclusao}%`, icone: Percent, cor: "text-primary" },
  ];

  return (
    <div className="space-y-4 mt-3">
      {/* Filtros */}
      <Card>
        <CardContent className="p-3 flex flex-wrap items-center gap-2">
          <Select value={tipoPeriodo} onValueChange={(v) => setTipoPeriodo(v as TipoPeriodo)}>
            <SelectTrigger className="w-[190px] h-9"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="semana">Esta semana</SelectItem>
              <SelectItem value="proxima">Próxima semana</SelectItem>
              <SelectItem value="mes">Este mês</SelectItem>
              <SelectItem value="personalizado">Personalizado</SelectItem>
            </SelectContent>
          </Select>
          {tipoPeriodo === "personalizado" && (
            <>
              <Input type="date" className="w-[150px] h-9" value={de} onChange={(e) => setDe(e.target.value)} aria-label="De" />
              <Input type="date" className="w-[150px] h-9" value={ate} onChange={(e) => setAte(e.target.value)} aria-label="Até" />
            </>
          )}
          {isAdmin ? (
            <Select value={colabSel} onValueChange={setColabSel}>
              <SelectTrigger className="w-[240px] h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos os colaboradores</SelectItem>
                {colaboradores.map((c) => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}
              </SelectContent>
            </Select>
          ) : (
            <Badge variant="outline">{meuColaborador?.nome}</Badge>
          )}
          <span className="text-xs text-muted-foreground ml-auto">
            Período: {fmtDia(periodo.de)} a {fmtDia(periodo.ate)}
          </span>
        </CardContent>
      </Card>

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        {cards.map((c) => (
          <Card key={c.rotulo}>
            <CardContent className="p-4">
              <c.icone className={`h-4 w-4 ${c.cor}`} />
              <div className="text-2xl font-semibold mt-1">{c.valor}</div>
              <div className="text-xs text-muted-foreground">{c.rotulo}</div>
            </CardContent>
          </Card>
        ))}
      </div>
      <p className="text-[11px] text-muted-foreground -mt-2">
        Taxa de conclusão = concluídas no período ÷ (concluídas no período + pendentes com prazo até o fim do período).
        A conclusão é registrada quando a sincronização completa com o ADVBox percebe a tarefa fechada.
      </p>

      {/* Análise da IA */}
      <AnaliseIaCard
        escopo={alvo ? "colaborador" : "equipe"}
        colaboradorId={alvo?.id ?? null}
        nome={alvo?.nome ?? "Equipe"}
        isAdmin={isAdmin}
      />

      {/* Por colaborador */}
      {pessoas.length > 0 && (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Por colaborador</CardTitle></CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nome</TableHead>
                  <TableHead className="text-right">Pendentes</TableHead>
                  <TableHead className="text-right">Atrasadas</TableHead>
                  <TableHead className="text-right">Vencem hoje</TableHead>
                  <TableHead className="text-right">Próxima semana</TableHead>
                  <TableHead className="text-right">Concluídas no período</TableHead>
                  <TableHead className="text-right">% em dia</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {linhas.map((l) => (
                  <TableRow key={l.colaborador.id} className="cursor-pointer" onClick={() => setDetalhe(l.colaborador)}>
                    <TableCell className="font-medium">{l.colaborador.nome}</TableCell>
                    <TableCell className="text-right">{l.pendentes}</TableCell>
                    <TableCell className={`text-right ${l.atrasadas ? "text-destructive font-semibold" : ""}`}>{l.atrasadas}</TableCell>
                    <TableCell className="text-right">{l.venceHoje}</TableCell>
                    <TableCell className="text-right">{l.proximaSemana}</TableCell>
                    <TableCell className="text-right">{l.concluidasPeriodo}</TableCell>
                    <TableCell className="text-right">
                      <Badge variant={l.emDia >= 90 ? "secondary" : l.emDia >= 70 ? "outline" : "destructive"}>{l.emDia}%</Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* Gráficos */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Pendentes x atrasadas</CardTitle></CardHeader>
          <CardContent className="h-[300px]">
            {barras.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={barras} margin={{ left: -20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="nome" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} interval={0} angle={-30} textAnchor="end" height={60} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} />
                  <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="emDia" name="Em dia" stackId="a" fill="hsl(var(--chart-1))" />
                  <Bar dataKey="atrasadas" name="Atrasadas" stackId="a" fill="hsl(var(--chart-2))" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : <Vazio texto="Nenhuma tarefa pendente." />}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Concluídas por dia (últimas 4 semanas)</CardTitle></CardHeader>
          <CardContent className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={serie} margin={{ left: -20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="rotulo" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} interval={3} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} />
                <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", fontSize: 12 }} />
                <Line type="monotone" dataKey="concluidas" name="Concluídas" stroke="hsl(var(--chart-3))" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Agenda da próxima semana */}
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">Agenda da próxima semana</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-5 gap-3">
          {agenda.map((d) => (
            <div key={d.dia} className="rounded-lg border bg-muted/30 p-2 min-h-[120px]">
              <div className="text-xs font-semibold capitalize mb-2">
                {nomeDoDia(d.dia)} {curto(d.dia)} <span className="text-muted-foreground font-normal">· {d.tarefas.length}</span>
              </div>
              <div className="space-y-1.5 max-h-[260px] overflow-y-auto">
                {d.tarefas.length === 0 && <p className="text-[11px] text-muted-foreground">Sem tarefas.</p>}
                {d.tarefas.map((t) => (
                  <div key={t.id} className="rounded-md bg-card border p-1.5 text-[11px] leading-snug">
                    <div className="font-medium truncate">{t.task || "Tarefa"}</div>
                    {t.customers_display && <div className="text-muted-foreground truncate">{String(t.customers_display).split(",")[0]}</div>}
                    {t.process_number && <div className="text-muted-foreground truncate font-mono">{t.process_number}</div>}
                    <div className="text-muted-foreground truncate">👤 {nomeResp(t)}</div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Paradas */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <Hourglass className="h-4 w-4 text-amber-600" /> Paradas há muito tempo
            <Badge variant="outline">{paradasLista.length}</Badge>
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            Pendentes sem nenhuma mudança (texto, prazo, responsável ou status) há mais de 15 dias.
          </p>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          {paradasLista.length === 0 ? <Vazio texto="Nenhuma tarefa parada." /> : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tarefa</TableHead><TableHead>Cliente</TableHead><TableHead>Processo</TableHead>
                  <TableHead>Responsável</TableHead><TableHead>Prazo</TableHead><TableHead className="text-right">Parada há</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paradasLista.slice(0, 50).map(({ tarefa: t, diasParada }) => (
                  <TableRow key={t.id}>
                    <TableCell className="max-w-[220px] truncate">{t.task}</TableCell>
                    <TableCell className="max-w-[200px] truncate">{String(t.customers_display || "—").split(",")[0]}</TableCell>
                    <TableCell className="font-mono text-xs">{t.process_number || "—"}</TableCell>
                    <TableCell className="max-w-[180px] truncate">{nomeResp(t)}</TableCell>
                    <TableCell>{fmtDia(diaDoPrazo(t.date_deadline))}</TableCell>
                    <TableCell className="text-right">{diasParada} dias</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Lista da pessoa */}
      <Dialog open={!!detalhe} onOpenChange={(o) => !o && setDetalhe(null)}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Tarefas pendentes – {detalhe?.nome}</DialogTitle></DialogHeader>
          {detalhe && (() => {
            const lista = tarefas
              .filter((t) => pertenceA(t, detalhe) && !estaConcluida(t))
              .sort((a, b) => (diaDoPrazo(a.date_deadline) ?? "9999").localeCompare(diaDoPrazo(b.date_deadline) ?? "9999"));
            if (!lista.length) return <Vazio texto="Nenhuma tarefa pendente." />;
            return (
              <Table>
                <TableHeader>
                  <TableRow><TableHead>Tarefa</TableHead><TableHead>Cliente</TableHead><TableHead>Prazo</TableHead><TableHead>Situação</TableHead></TableRow>
                </TableHeader>
                <TableBody>
                  {lista.map((t) => {
                    const s = situacao(t, hoje);
                    return (
                      <TableRow key={t.id}>
                        <TableCell className="max-w-[260px]"><div className="truncate">{t.task}</div>
                          {t.process_number && <div className="text-[11px] text-muted-foreground font-mono">{t.process_number}</div>}</TableCell>
                        <TableCell className="max-w-[200px] truncate">{String(t.customers_display || "—").split(",")[0]}</TableCell>
                        <TableCell>{fmtDia(diaDoPrazo(t.date_deadline))}</TableCell>
                        <TableCell>
                          {s === "atrasada" ? <Badge variant="destructive">{diasDeAtraso(t, hoje)}d atrasada</Badge>
                            : s === "hoje" ? <Badge>Hoje</Badge>
                            : s === "sem_prazo" ? <Badge variant="outline">Sem prazo</Badge>
                            : <Badge variant="secondary">No prazo</Badge>}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            );
          })()}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Vazio({ texto }: { texto: string }) {
  return <div className="p-6 text-center text-sm text-muted-foreground">{texto}</div>;
}

/** Card da análise da IA: lê a do dia (se existir) e gera sob demanda (uma por dia, economiza créditos). */
function AnaliseIaCard({
  escopo, colaboradorId, nome, isAdmin,
}: { escopo: "colaborador" | "equipe"; colaboradorId: string | null; nome: string; isAdmin: boolean }) {
  const qc = useQueryClient();
  const hoje = diaFortaleza();
  const [gerando, setGerando] = useState(false);
  const chave = ["analise-ia-tarefas", escopo, colaboradorId, hoje];

  const { data: analise, isLoading } = useQuery({
    queryKey: chave,
    refetchOnMount: "always",
    queryFn: async () => {
      let q = (supabase.from("analises_ia" as any) as any).select("conteudo, criado_em").eq("escopo", escopo).eq("data", hoje);
      q = colaboradorId ? q.eq("colaborador_id", colaboradorId) : q.is("colaborador_id", null);
      const { data } = await q.maybeSingle();
      return (data?.conteudo ?? null) as any;
    },
  });

  const gerar = async (forcar = false) => {
    setGerando(true);
    try {
      const { data, error } = await supabase.functions.invoke("analisar-tarefas", {
        body: { escopo, colaborador_id: colaboradorId, forcar },
      });
      const msg = (data as any)?.error;
      if (error || msg) {
        let texto = msg as string | undefined;
        if (!texto && (error as any)?.context?.json) texto = (await (error as any).context.json().catch(() => null))?.error;
        throw new Error(texto || (error as any)?.message || "Falha na análise");
      }
      qc.setQueryData(chave, (data as any).conteudo);
    } catch (e: any) {
      toast.error(e?.message || String(e));
    } finally {
      setGerando(false);
    }
  };

  return (
    <Card className="border-primary/30">
      <CardHeader className="pb-2 flex flex-row items-center justify-between gap-2 space-y-0">
        <CardTitle className="text-base flex items-center gap-2">
          <Bot className="h-4 w-4 text-primary" /> Análise da IA <span className="text-xs font-normal text-muted-foreground">· {nome}</span>
        </CardTitle>
        {analise ? (
          isAdmin && (
            <Button size="sm" variant="ghost" className="h-7 text-xs" disabled={gerando} onClick={() => gerar(true)}>
              {gerando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}<span className="ml-1">Refazer</span>
            </Button>
          )
        ) : (
          <Button size="sm" className="h-8" disabled={gerando || isLoading} onClick={() => gerar(false)}>
            {gerando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            <span className="ml-1">Gerar análise de hoje</span>
          </Button>
        )}
      </CardHeader>
      <CardContent className="text-sm space-y-3">
        {!analise && !gerando && (
          <p className="text-muted-foreground text-xs">A análise é gerada uma vez por dia e fica guardada para economizar créditos.</p>
        )}
        {gerando && !analise && <p className="text-muted-foreground text-xs flex items-center gap-2"><Loader2 className="h-3.5 w-3.5 animate-spin" />Analisando…</p>}
        {analise && (
          <>
            {analise.resumo && <p className="whitespace-pre-line">{analise.resumo}</p>}
            {Array.isArray(analise.prioridades) && analise.prioridades.length > 0 && (
              <Bloco titulo="Prioridades">
                {analise.prioridades.map((p: any, i: number) => (
                  <li key={i}><b>{p.tarefa}</b>{p.motivo ? ` — ${p.motivo}` : ""}</li>
                ))}
              </Bloco>
            )}
            <Lista titulo="Alertas" itens={analise.alertas} destaque />
            <Lista titulo="Sobrecarregados" itens={analise.sobrecarregados} />
            <Lista titulo="Mais atrasos" itens={analise.mais_atrasos} destaque />
            <Lista titulo="Tarefas paradas" itens={analise.paradas} />
            <Lista titulo="Sugestões de redistribuição" itens={analise.sugestoes} />
          </>
        )}
      </CardContent>
    </Card>
  );
}

function Bloco({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-1">{titulo}</div>
      <ul className="list-disc pl-5 space-y-0.5">{children}</ul>
    </div>
  );
}

function Lista({ titulo, itens, destaque }: { titulo: string; itens?: string[]; destaque?: boolean }) {
  if (!Array.isArray(itens) || !itens.length) return null;
  return (
    <Bloco titulo={titulo}>
      {itens.map((x, i) => <li key={i} className={destaque ? "text-destructive" : ""}>{x}</li>)}
    </Bloco>
  );
}
