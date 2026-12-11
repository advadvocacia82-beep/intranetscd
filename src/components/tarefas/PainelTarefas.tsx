import { useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  AlertTriangle, CalendarClock, CalendarDays, CalendarRange, CheckCircle2, ChevronDown, ChevronRight, Hourglass,
  MessageSquareWarning, Percent,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { TarefasDados } from "@/hooks/useTarefasDados";
import {
  type ColaboradorPainel, type TarefaPainel, type TipoPeriodo, agendaDaSemana, concluidasPorDia, diaDoPrazo, ehTarefaReal, fmtDia,
  indicadores, intervaloProximos3, linhasGestao, nomeCurto, nomeDoDia, paradas, periodoDe, pertenceA, segundaDaSemana,
  separarPorBloco, somarDias, tarefasDe,
} from "../../../supabase/functions/_shared/tarefas-painel-core";
import { TarefaCartao } from "./TarefaCartao";
import { AssistenteIaCard, ChatTarefasIa } from "./AssistenteIa";

const curto = (dia: string) => fmtDia(dia).slice(0, 5);
const PERIODOS: Array<{ v: TipoPeriodo; rotulo: string }> = [
  { v: "hoje", rotulo: "Hoje" }, { v: "semana", rotulo: "Esta semana" }, { v: "semana_passada", rotulo: "Semana passada" }, { v: "mes", rotulo: "Mês" },
];
const SEMAFORO: Record<string, { cor: string; texto: string }> = {
  verde: { cor: "bg-emerald-500", texto: "Em dia" },
  amarelo: { cor: "bg-amber-500", texto: "Atenção" },
  vermelho: { cor: "bg-destructive", texto: "Crítico" },
};

/** Painel da gestão: quem fez o quê, o que falta e o que não foi respondido. Só tarefas reais entram nos números. */
export function PainelTarefas({ dados }: { dados: TarefasDados }) {
  const { hoje, tarefas, colaboradores, meuColaborador, isAdmin } = dados;
  const [tipoPeriodo, setTipoPeriodo] = useState<TipoPeriodo>("semana");
  const [colabSel, setColabSel] = useState<string>("todos");
  const [detalhe, setDetalhe] = useState<ColaboradorPainel | null>(null);
  const [semanaAgenda, setSemanaAgenda] = useState<0 | 1>(0);
  const [fechados, setFechados] = useState<Set<string>>(new Set());

  const periodo = useMemo(() => periodoDe(tipoPeriodo, hoje), [tipoPeriodo, hoje]);
  // Colaborador comum: sempre e só ele mesmo.
  const alvo = isAdmin ? (colabSel !== "todos" ? colaboradores.find((c) => c.id === colabSel) ?? null : null) : meuColaborador;
  const pessoas = useMemo(() => (alvo ? [alvo] : isAdmin ? colaboradores : []), [alvo, isAdmin, colaboradores]);
  // Uma pessoa: a visão dela (o que ELA já concluiu conta como concluído). Equipe: cada tarefa uma vez.
  const doEscopo = useMemo(
    () => (alvo ? tarefasDe(tarefas, alvo) : tarefas.filter((t) => pessoas.some((c) => pertenceA(t, c)))),
    [tarefas, pessoas, alvo],
  );

  const ind = useMemo(() => indicadores(doEscopo, hoje, periodo), [doEscopo, hoje, periodo]);
  const linhas = useMemo(() => linhasGestao(tarefas, pessoas, hoje, periodo), [tarefas, pessoas, hoje, periodo]);
  const serie = useMemo(() => concluidasPorDia(doEscopo, hoje, 28).map((x) => ({ ...x, rotulo: curto(x.dia) })), [doEscopo, hoje]);
  const paradasLista = useMemo(() => paradas(doEscopo, hoje, 15), [doEscopo, hoje]);
  const segunda = somarDias(segundaDaSemana(hoje), 7 * semanaAgenda);
  const p3 = intervaloProximos3(hoje);
  const nomeResp = (t: TarefaPainel) => {
    const nomes = colaboradores.filter((c) => pertenceA(t, c)).map((c) => nomeCurto(c.nome));
    return nomes.length ? nomes.join(", ") : t.responsible || "—";
  };
  // Agenda agrupada por colaborador (cada pessoa com as tarefas dela na semana, em ordem de dia).
  const agenda = useMemo(() => pessoas.map((c) => {
    const dias = agendaDaSemana(tarefasDe(tarefas, c), segunda).filter((d) => d.tarefas.length > 0);
    return { colaborador: c, dias, total: dias.reduce((s, d) => s + d.tarefas.length, 0) };
  }).filter((g) => g.total > 0).sort((a, b) => b.total - a.total), [pessoas, tarefas, segunda]);

  if (!isAdmin && !meuColaborador) {
    return (
      <Card className="mt-3"><CardContent className="p-6 text-sm text-muted-foreground">
        Seu usuário ainda não está vinculado a um colaborador do ADVBox, por isso o painel não tem dados para mostrar.
        Peça a um administrador para conferir o vínculo em Configurações.
      </CardContent></Card>
    );
  }

  const cards = [
    { rotulo: "Atrasadas", sub: "prazo já passou", valor: ind.atrasadas, icone: AlertTriangle, cor: "text-destructive" },
    { rotulo: "Vencem hoje", sub: curto(hoje), valor: ind.hoje, icone: CalendarClock, cor: "text-amber-600 dark:text-amber-400" },
    { rotulo: "Amanhã", sub: curto(somarDias(hoje, 1)), valor: ind.amanha, icone: CalendarDays, cor: "text-primary" },
    { rotulo: "Próximos 3 dias", sub: `${curto(p3.de)} a ${curto(p3.ate)}`, valor: ind.proximos3, icone: CalendarRange, cor: "text-primary" },
    { rotulo: "Concluídas no período", sub: `${curto(periodo.de)} a ${curto(periodo.ate)}`, valor: ind.concluidasPeriodo, icone: CheckCircle2, cor: "text-emerald-600 dark:text-emerald-400" },
    { rotulo: "Comentários sem resposta", sub: "há mais de 24 h", valor: ind.comentariosSemResposta, icone: MessageSquareWarning, cor: "text-amber-600 dark:text-amber-400" },
    { rotulo: "Taxa de conclusão", sub: "só tarefas reais", valor: `${ind.taxaConclusao}%`, icone: Percent, cor: "text-primary" },
  ];
  const alternar = (id: string) => setFechados((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });

  return (
    <div className="space-y-4 mt-3">
      {/* Filtros */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex flex-wrap rounded-md border border-border p-0.5">
          {PERIODOS.map((p) => (
            <button key={p.v} type="button" onClick={() => setTipoPeriodo(p.v)}
              className={`rounded px-3 py-1.5 text-xs font-medium ${tipoPeriodo === p.v ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>
              {p.rotulo}
            </button>
          ))}
        </div>
        {isAdmin ? (
          <Select value={colabSel} onValueChange={setColabSel}>
            <SelectTrigger className="w-[240px] h-9" aria-label="Colaborador"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos os colaboradores</SelectItem>
              {colaboradores.map((c) => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}
            </SelectContent>
          </Select>
        ) : (
          <Badge variant="outline">{meuColaborador?.nome}</Badge>
        )}
        <span className="text-xs text-muted-foreground ml-auto">Período: {fmtDia(periodo.de)} a {fmtDia(periodo.ate)}</span>
      </div>

      <AssistenteIaCard
        escopo={alvo ? "colaborador" : "equipe"} colaboradorId={alvo?.id ?? null} nome={alvo?.nome ?? "Equipe"} isAdmin={isAdmin}
      />

      {/* Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-3">
        {cards.map((c) => (
          <Card key={c.rotulo}>
            <CardContent className="p-3">
              <c.icone className={`h-4 w-4 ${c.cor}`} />
              <div className="text-2xl font-semibold mt-1">{c.valor}</div>
              <div className="text-xs font-medium text-foreground">{c.rotulo}</div>
              <div className="text-[11px] text-muted-foreground">{c.sub}</div>
            </CardContent>
          </Card>
        ))}
      </div>
      <p className="text-[11px] text-muted-foreground -mt-2">
        Comentários e alertas de tarefa excluída do ADVBox não entram nestes números. Taxa de conclusão = concluídas no período ÷
        (concluídas no período + pendentes com prazo até o fim do período).
        {ind.perguntasSemRetorno > 0 ? ` Há também ${ind.perguntasSemRetorno} tarefa(s) com pergunta/pendência sem retorno há mais de 24 h.` : ""}
      </p>

      {/* Por colaborador — sem rolagem lateral */}
      {pessoas.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Por colaborador</CardTitle>
            <p className="text-xs text-muted-foreground">Clique em uma linha para ver as tarefas da pessoa.</p>
          </CardHeader>
          <CardContent className="p-0">
            <table className="w-full table-fixed text-sm">
              <thead>
                <tr className="border-b border-border text-[11px] uppercase tracking-wide text-muted-foreground">
                  <th className="px-3 py-2 text-left font-medium w-[30%]">Colaborador</th>
                  <th className="px-1 py-2 text-right font-medium">Pend.</th>
                  <th className="px-1 py-2 text-right font-medium">Atras.</th>
                  <th className="px-1 py-2 text-right font-medium">Hoje</th>
                  <th className="px-1 py-2 text-right font-medium">Amanhã</th>
                  <th className="px-1 py-2 text-right font-medium">Próx. 3 d</th>
                  <th className="px-1 py-2 text-right font-medium">Concl.</th>
                  <th className="px-3 py-2 text-right font-medium w-[14%]">Sinal</th>
                </tr>
              </thead>
              <tbody>
                {linhas.map((l) => (
                  <tr key={l.colaborador.id} className="border-b border-border/60 last:border-0 cursor-pointer hover:bg-muted/50" onClick={() => setDetalhe(l.colaborador)}>
                    <td className="px-3 py-2 font-medium break-words" title={l.colaborador.nome ?? ""}>{nomeCurto(l.colaborador.nome)}</td>
                    <td className="px-1 py-2 text-right tabular-nums">{l.pendentes}</td>
                    <td className={`px-1 py-2 text-right tabular-nums ${l.atrasadas ? "text-destructive font-semibold" : ""}`}>{l.atrasadas}</td>
                    <td className={`px-1 py-2 text-right tabular-nums ${l.hoje ? "font-semibold" : ""}`}>{l.hoje}</td>
                    <td className="px-1 py-2 text-right tabular-nums">{l.amanha}</td>
                    <td className="px-1 py-2 text-right tabular-nums">{l.proximos3}</td>
                    <td className="px-1 py-2 text-right tabular-nums text-emerald-700 dark:text-emerald-400">{l.concluidasPeriodo}</td>
                    <td className="px-3 py-2">
                      <span className="flex items-center justify-end gap-1.5 text-xs">
                        <span className="hidden sm:inline text-muted-foreground">{SEMAFORO[l.semaforo].texto}</span>
                        <span className={`h-3 w-3 rounded-full ${SEMAFORO[l.semaforo].cor}`} title={SEMAFORO[l.semaforo].texto} />
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="px-3 py-2 text-[11px] text-muted-foreground border-t border-border">
              Concl. = concluídas no período escolhido. Sinal: vermelho = 3 ou mais atrasadas ou atraso com mais de 7 dias; amarelo = alguma atrasada ou 5+ vencendo hoje.
            </p>
          </CardContent>
        </Card>
      )}

      <ChatTarefasIa isAdmin={isAdmin} />

      {/* Agenda da semana, por colaborador */}
      <Card>
        <CardHeader className="pb-2 flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
          <CardTitle className="text-base">Agenda da semana <span className="text-xs font-normal text-muted-foreground">· {curto(segunda)} a {curto(somarDias(segunda, 6))}</span></CardTitle>
          <div className="inline-flex rounded-md border border-border p-0.5">
            {([0, 1] as const).map((n) => (
              <button key={n} type="button" onClick={() => setSemanaAgenda(n)}
                className={`rounded px-3 py-1 text-xs font-medium ${semanaAgenda === n ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>
                {n === 0 ? "Esta semana" : "Próxima semana"}
              </button>
            ))}
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {agenda.length === 0 && <Vazio texto="Nenhuma tarefa com prazo nesta semana." />}
          {agenda.map((g, idx) => {
            const aberto = agenda.length <= 4 ? !fechados.has(g.colaborador.id) : fechados.has(g.colaborador.id) !== (idx < 3);
            return (
              <div key={g.colaborador.id} className="rounded-lg border border-border">
                <button type="button" onClick={() => alternar(g.colaborador.id)} className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-muted/50">
                  {aberto ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                  <span className="font-semibold">{nomeCurto(g.colaborador.nome)}</span>
                  <span className="text-xs text-muted-foreground">
                    {g.dias.map((d) => `${nomeDoDia(d.dia).slice(0, 3)} ${d.tarefas.length}`).join(" · ")}
                  </span>
                  <Badge variant="outline" className="ml-auto">{g.total}</Badge>
                </button>
                {aberto && (
                  <div className="space-y-3 border-t border-border p-3">
                    {g.dias.map((d) => (
                      <div key={d.dia}>
                        <div className={`mb-1.5 text-xs font-semibold capitalize ${d.dia < hoje ? "text-destructive" : d.dia === hoje ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground"}`}>
                          {nomeDoDia(d.dia)}, {curto(d.dia)}{d.dia === hoje ? " · hoje" : ""}
                        </div>
                        <div className="grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 gap-2">
                          {d.tarefas.map((t) => <TarefaCartao key={t.id} tarefa={t} hoje={hoje} />)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Concluídas por dia */}
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">Concluídas por dia (últimas 4 semanas)</CardTitle></CardHeader>
        <CardContent className="h-[220px]">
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

      {/* Paradas */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <Hourglass className="h-4 w-4 text-amber-600" /> Paradas há mais de 15 dias
            <Badge variant="outline">{paradasLista.length}</Badge>
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            Só tarefas reais, pendentes e sem nenhuma mudança (texto, prazo, responsável ou status) há mais de 15 dias.
          </p>
        </CardHeader>
        <CardContent>
          {paradasLista.length === 0 ? <Vazio texto="Nenhuma tarefa parada." /> : (
            <>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                {paradasLista.slice(0, 30).map(({ tarefa: t, diasParada }) => (
                  <div key={t.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-amber-700 dark:text-amber-400">Parada há {diasParada} dias</span>
                    </div>
                    <TarefaCartao tarefa={t} hoje={hoje} responsavel={nomeResp(t)} />
                  </div>
                ))}
              </div>
              {paradasLista.length > 30 && <p className="mt-2 text-xs text-muted-foreground">Mostrando as 30 mais antigas de {paradasLista.length}.</p>}
            </>
          )}
        </CardContent>
      </Card>

      {/* Detalhe da pessoa */}
      <Dialog open={!!detalhe} onOpenChange={(o) => !o && setDetalhe(null)}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{detalhe?.nome}</DialogTitle>
            <DialogDescription>Tarefas reais pendentes, na mesma ordem da tela “Minhas tarefas”.</DialogDescription>
          </DialogHeader>
          {detalhe && (() => {
            const b = separarPorBloco(tarefasDe(tarefas, detalhe).filter(ehTarefaReal), hoje);
            const grupos: Array<[string, TarefaPainel[]]> = [
              ["Atrasadas", b.atrasadas], ["Hoje", b.hoje], ["Amanhã", b.amanha], [`Próximos 3 dias (${curto(p3.de)} a ${curto(p3.ate)})`, b.proximos3],
              ["Restante da semana", b.semana], ["Depois", b.depois], ["Sem prazo", b.sem_prazo],
            ];
            if (grupos.every(([, l]) => !l.length)) return <Vazio texto="Nenhuma tarefa pendente." />;
            return (
              <div className="space-y-4">
                {grupos.filter(([, l]) => l.length).map(([titulo, lista]) => (
                  <div key={titulo}>
                    <div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-muted-foreground">{titulo} · {lista.length}</div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {lista.slice(0, 40).map((t) => <TarefaCartao key={t.id} tarefa={t} hoje={hoje} />)}
                    </div>
                    {lista.length > 40 && <p className="mt-1 text-xs text-muted-foreground">…e mais {lista.length - 40} (prazo mais distante: {fmtDia(diaDoPrazo(lista[lista.length - 1].date_deadline))}).</p>}
                  </div>
                ))}
              </div>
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
