/**
 * Exceções da Automação — a fila de "o motor precisa de você".
 *
 * Cada card explica em português o que aconteceu, mostra o processo, a etapa e o que a pessoa
 * escreveu ao concluir a tarefa, e oferece as ações de resolução em um clique. Depois de resolver,
 * o motor volta a andar sozinho a partir dali.
 */

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  CheckCircle2,
  ChevronRight,
  Clock,
  EyeOff,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
  UserCog,
  XCircle,
} from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { useAdvboxApoio } from "@/hooks/useAdvboxApoio";
import {
  ACOES_ROTULO,
  SEVERIDADE_ORDEM,
  infoExcecao,
  type AcaoResolucao,
} from "@/lib/automacao/excecoes";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";

const TODOS = "__todos__";

interface ExcecaoRow {
  id: string;
  run_id: string | null;
  run_task_id: string | null;
  tipo: string;
  severidade: string;
  mensagem: string;
  payload: Record<string, any> | null;
  status: string;
  resolvido_em: string | null;
  created_at: string;
}

interface RunInfo {
  id: string;
  flow_id: string;
  version_id: string;
  processo_numero: string | null;
  cliente_nome: string | null;
  current_step_key: string | null;
  status: string;
  advbox_lawsuit_id: number;
}

interface TarefaInfo {
  id: string;
  step_key: string;
  texto_conclusao_bruto: string | null;
  outcome_key: string | null;
  outcome_confianca: number | null;
  outcome_origem: string | null;
  outcome_justificativa: string | null;
  advbox_post_id: number | null;
  responsavel_advbox_user_id: number | null;
  concluido_em: string | null;
}

interface OutcomeInfo {
  step_id: string;
  step_key: string;
  outcome_key: string;
  rotulo: string;
  proximo_step_key: string | null;
}

interface Dados {
  excecoes: ExcecaoRow[];
  runs: Record<string, RunInfo>;
  tarefas: Record<string, TarefaInfo>;
  fluxos: Record<string, string>;
  /** step_key da versão → resultados possíveis */
  outcomes: Record<string, OutcomeInfo[]>;
  stepRotulos: Record<string, string>;
}

async function carregar(status: string): Promise<Dados> {
  let q = supabase
    .from("flow_exceptions")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(300);
  if (status !== TODOS) q = q.eq("status", status as any);

  const { data: excecoes, error } = await q;
  if (error) throw error;
  const lista = (excecoes ?? []) as unknown as ExcecaoRow[];

  const runIds = [...new Set(lista.map((e) => e.run_id).filter(Boolean))] as string[];
  const taskIds = [...new Set(lista.map((e) => e.run_task_id).filter(Boolean))] as string[];

  const [runsRes, tasksRes] = await Promise.all([
    runIds.length
      ? supabase
          .from("flow_runs")
          .select(
            "id, flow_id, version_id, processo_numero, cliente_nome, current_step_key, status, advbox_lawsuit_id",
          )
          .in("id", runIds)
      : Promise.resolve({ data: [] as any[] }),
    taskIds.length
      ? supabase
          .from("flow_run_tasks")
          .select(
            "id, step_key, texto_conclusao_bruto, outcome_key, outcome_confianca, outcome_origem, outcome_justificativa, advbox_post_id, responsavel_advbox_user_id, concluido_em",
          )
          .in("id", taskIds)
      : Promise.resolve({ data: [] as any[] }),
  ]);

  const runs: Record<string, RunInfo> = {};
  ((runsRes.data ?? []) as any[]).forEach((r) => (runs[r.id] = r as RunInfo));
  const tarefas: Record<string, TarefaInfo> = {};
  ((tasksRes.data ?? []) as any[]).forEach((t) => (tarefas[t.id] = t as TarefaInfo));

  const flowIds = [...new Set(Object.values(runs).map((r) => r.flow_id))];
  const versionIds = [...new Set(Object.values(runs).map((r) => r.version_id))];

  const [flowsRes, stepsRes] = await Promise.all([
    flowIds.length
      ? supabase.from("flow_definitions").select("id, nome").in("id", flowIds)
      : Promise.resolve({ data: [] as any[] }),
    versionIds.length
      ? supabase.from("flow_steps").select("id, step_key, config, version_id").in("version_id", versionIds)
      : Promise.resolve({ data: [] as any[] }),
  ]);

  const fluxos: Record<string, string> = {};
  ((flowsRes.data ?? []) as any[]).forEach((f) => (fluxos[f.id] = f.nome));

  const steps = (stepsRes.data ?? []) as any[];
  const stepRotulos: Record<string, string> = {};
  steps.forEach((s) => (stepRotulos[s.step_key] = s.config?.titulo ?? s.step_key));

  const outcomes: Record<string, OutcomeInfo[]> = {};
  if (steps.length) {
    const { data: outs } = await supabase
      .from("flow_step_outcomes")
      .select("step_id, outcome_key, rotulo, proximo_step_key, ordem")
      .in(
        "step_id",
        steps.map((s) => s.id),
      )
      .order("ordem");
    const porId: Record<string, any> = {};
    steps.forEach((s) => (porId[s.id] = s));
    ((outs ?? []) as any[]).forEach((o) => {
      const s = porId[o.step_id];
      if (!s) return;
      const key = s.step_key as string;
      if (!outcomes[key]) outcomes[key] = [];
      outcomes[key].push({ ...o, step_key: key } as OutcomeInfo);
    });
  }

  return { excecoes: lista, runs, tarefas, fluxos, outcomes, stepRotulos };
}

function corSeveridade(sev: string) {
  if (sev === "alta" || sev === "critica") return "border-destructive/40 bg-destructive/5";
  if (sev === "baixa") return "border-border bg-muted/30";
  return "border-amber-500/40 bg-amber-500/5";
}

function badgeSeveridade(sev: string) {
  if (sev === "alta" || sev === "critica")
    return <Badge variant="destructive">Precisa de atenção</Badge>;
  if (sev === "baixa") return <Badge variant="secondary">Informativo</Badge>;
  return (
    <Badge className="border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400">
      Aguardando decisão
    </Badge>
  );
}

function quando(iso: string) {
  const d = new Date(iso);
  return d.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

export default function ExcecoesAutomacao() {
  const qc = useQueryClient();
  const { apoio } = useAdvboxApoio();

  const [status, setStatus] = useState("aberta");
  const [tipo, setTipo] = useState(TODOS);
  const [busca, setBusca] = useState("");
  const [alvo, setAlvo] = useState<{ exc: ExcecaoRow; acao: AcaoResolucao } | null>(null);
  const [outcomeEscolhido, setOutcomeEscolhido] = useState("");
  const [responsavel, setResponsavel] = useState("");
  const [justificativa, setJustificativa] = useState("");

  const { data, isLoading, refetch, isRefetching } = useQuery({
    queryKey: ["flow_excecoes", status],
    queryFn: () => carregar(status),
    refetchOnWindowFocus: false,
    staleTime: 1000 * 60,
  });

  const resolver = useMutation({
    mutationFn: async (input: {
      exception_id: string;
      acao: AcaoResolucao;
      outcome_key?: string;
      advbox_user_id?: number;
      justificativa?: string;
    }) => {
      const { data: res, error } = await supabase.functions.invoke("flow-resolve-exception", {
        body: input,
      });
      if (error) throw error;
      if (res && (res as any).ok === false) throw new Error((res as any).error ?? "Falha ao resolver");
      return res;
    },
    onSuccess: (_r, input) => {
      toast.success(
        input.acao === "ignorar"
          ? "Exceção arquivada."
          : "Resolvido. O motor continua o fluxo no próximo ciclo.",
      );
      setAlvo(null);
      qc.invalidateQueries({ queryKey: ["flow_excecoes"] });
      qc.invalidateQueries({ queryKey: ["automacao_dashboard"] });
    },
    onError: (e: any) => toast.error(e?.message ?? "Não foi possível resolver esta exceção."),
  });

  const tipos = useMemo(() => {
    const set = new Set((data?.excecoes ?? []).map((e) => e.tipo));
    return [...set].sort();
  }, [data]);

  const lista = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return (data?.excecoes ?? [])
      .filter((e) => tipo === TODOS || e.tipo === tipo)
      .filter((e) => {
        if (!termo) return true;
        const run = e.run_id ? data?.runs[e.run_id] : null;
        return [
          infoExcecao(e.tipo).rotulo,
          e.mensagem,
          run?.processo_numero,
          run?.cliente_nome,
          run?.flow_id ? data?.fluxos[run.flow_id] : null,
        ]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(termo));
      })
      .sort((a, b) => {
        const s = (SEVERIDADE_ORDEM[a.severidade] ?? 1) - (SEVERIDADE_ORDEM[b.severidade] ?? 1);
        return s !== 0 ? s : b.created_at.localeCompare(a.created_at);
      });
  }, [data, tipo, busca]);

  const abertas = lista.filter((e) => e.status === "aberta");
  const altas = abertas.filter((e) => e.severidade === "alta" || e.severidade === "critica").length;
  const decisao = abertas.filter((e) => infoExcecao(e.tipo).acoes.includes("escolher_resultado")).length;

  function abrir(exc: ExcecaoRow, acao: AcaoResolucao) {
    const tarefa = exc.run_task_id ? data?.tarefas[exc.run_task_id] : null;
    setOutcomeEscolhido(tarefa?.outcome_key ?? "");
    setResponsavel("");
    setJustificativa("");
    if (acao === "repetir" || acao === "ignorar") {
      resolver.mutate({ exception_id: exc.id, acao });
      return;
    }
    setAlvo({ exc, acao });
  }

  const alvoTarefa = alvo?.exc.run_task_id ? data?.tarefas[alvo.exc.run_task_id] : null;
  const alvoStepKey = alvoTarefa?.step_key ?? alvo?.exc.payload?.step_key ?? null;
  const alvoOutcomes = alvoStepKey ? data?.outcomes[alvoStepKey] ?? [] : [];

  return (
    <div className="space-y-5 p-4 md:p-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">Exceções da Automação</h1>
            {abertas.length > 0 && <Badge variant="destructive">{abertas.length}</Badge>}
          </div>
          <p className="text-sm text-muted-foreground">
            Tudo que o motor não conseguiu decidir sozinho. Resolva aqui e ele continua o fluxo.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link to="/automacao">
              Painel da automação
              <ChevronRight className="ml-1 h-4 w-4" />
            </Link>
          </Button>
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isRefetching}>
            <RefreshCw className={`mr-1 h-4 w-4 ${isRefetching ? "animate-spin" : ""}`} />
            Atualizar
          </Button>
        </div>
      </header>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="rounded-2xl">
          <CardContent className="flex items-center gap-3 p-4">
            <AlertTriangle className="h-5 w-5 text-destructive" />
            <div>
              <p className="text-2xl font-semibold">{altas}</p>
              <p className="text-xs text-muted-foreground">Precisam de atenção</p>
            </div>
          </CardContent>
        </Card>
        <Card className="rounded-2xl">
          <CardContent className="flex items-center gap-3 p-4">
            <Sparkles className="h-5 w-5 text-amber-500" />
            <div>
              <p className="text-2xl font-semibold">{decisao}</p>
              <p className="text-xs text-muted-foreground">Esperando você escolher o resultado</p>
            </div>
          </CardContent>
        </Card>
        <Card className="rounded-2xl">
          <CardContent className="flex items-center gap-3 p-4">
            <Clock className="h-5 w-5 text-muted-foreground" />
            <div>
              <p className="text-2xl font-semibold">{abertas.length}</p>
              <p className="text-xs text-muted-foreground">Abertas no total</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            className="pl-8"
            placeholder="Buscar por processo, cliente, fluxo…"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
        </div>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-[170px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="aberta">Abertas</SelectItem>
            <SelectItem value="resolvida">Resolvidas</SelectItem>
            <SelectItem value="ignorada">Arquivadas</SelectItem>
            <SelectItem value={TODOS}>Todas</SelectItem>
          </SelectContent>
        </Select>
        <Select value={tipo} onValueChange={setTipo}>
          <SelectTrigger className="w-[230px]">
            <SelectValue placeholder="Tipo" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={TODOS}>Todos os tipos</SelectItem>
            {tipos.map((t) => (
              <SelectItem key={t} value={t}>
                {infoExcecao(t).rotulo}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-32 w-full rounded-2xl" />
          ))}
        </div>
      ) : lista.length === 0 ? (
        <Card className="rounded-2xl border-dashed">
          <CardContent className="flex flex-col items-center gap-2 py-12 text-center">
            <CheckCircle2 className="h-8 w-8 text-emerald-500" />
            <p className="font-medium">Nada pendente por aqui</p>
            <p className="max-w-sm text-sm text-muted-foreground">
              Quando o motor encontrar algo que não sabe decidir, a ocorrência aparece nesta fila com
              a explicação e os botões de resolução.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {lista.map((exc) => {
            const info = infoExcecao(exc.tipo);
            const run = exc.run_id ? data?.runs[exc.run_id] : null;
            const tarefa = exc.run_task_id ? data?.tarefas[exc.run_task_id] : null;
            const stepKey = tarefa?.step_key ?? exc.payload?.step_key ?? run?.current_step_key ?? null;
            const outs = stepKey ? data?.outcomes[stepKey] ?? [] : [];
            const sugestao =
              tarefa?.outcome_key && tarefa.outcome_origem === "ia" ? tarefa : null;
            const encerrada = exc.status !== "aberta";

            return (
              <Card key={exc.id} className={`rounded-2xl border ${corSeveridade(exc.severidade)}`}>
                <CardContent className="space-y-3 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">{info.rotulo}</span>
                        {badgeSeveridade(exc.severidade)}
                        {encerrada && (
                          <Badge variant="outline">
                            {exc.status === "resolvida" ? "Resolvida" : "Arquivada"}
                          </Badge>
                        )}
                      </div>
                      <p className="text-sm text-muted-foreground">{info.explicacao}</p>
                    </div>
                    <span className="text-xs text-muted-foreground">{quando(exc.created_at)}</span>
                  </div>

                  <div className="grid gap-1 text-sm sm:grid-cols-2">
                    <p>
                      <span className="text-muted-foreground">Processo: </span>
                      {run?.processo_numero ?? "—"}
                      {run?.cliente_nome ? ` · ${run.cliente_nome}` : ""}
                    </p>
                    <p>
                      <span className="text-muted-foreground">Fluxo: </span>
                      {run?.flow_id ? data?.fluxos[run.flow_id] ?? "—" : "—"}
                      {stepKey ? ` · etapa "${data?.stepRotulos[stepKey] ?? stepKey}"` : ""}
                    </p>
                  </div>

                  <p className="rounded-lg bg-background/60 p-2 text-sm">{exc.mensagem}</p>

                  {tarefa?.texto_conclusao_bruto && (
                    <div className="rounded-lg border bg-background/60 p-2">
                      <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        O que foi escrito na conclusão
                      </p>
                      <p className="whitespace-pre-wrap text-sm">{tarefa.texto_conclusao_bruto}</p>
                    </div>
                  )}

                  {sugestao && (
                    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-primary/30 bg-primary/5 p-2 text-sm">
                      <Bot className="h-4 w-4 text-primary" />
                      <span>
                        A IA sugeriu{" "}
                        <strong>
                          {outs.find((o) => o.outcome_key === sugestao.outcome_key)?.rotulo ??
                            sugestao.outcome_key}
                        </strong>{" "}
                        com {Math.round(Number(sugestao.outcome_confianca ?? 0) * 100)}% de confiança
                      </span>
                      {sugestao.outcome_justificativa && (
                        <span className="text-muted-foreground">— {sugestao.outcome_justificativa}</span>
                      )}
                    </div>
                  )}

                  {!encerrada && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {info.acoes.map((acao) => (
                        <Button
                          key={acao}
                          size="sm"
                          variant={acao === "escolher_resultado" ? "default" : "outline"}
                          disabled={resolver.isPending}
                          onClick={() => abrir(exc, acao)}
                        >
                          {acao === "escolher_resultado" && <Sparkles className="mr-1 h-3.5 w-3.5" />}
                          {acao === "repetir" && <RefreshCw className="mr-1 h-3.5 w-3.5" />}
                          {acao === "trocar_responsavel" && <UserCog className="mr-1 h-3.5 w-3.5" />}
                          {acao === "pular_etapa" && <ArrowRight className="mr-1 h-3.5 w-3.5" />}
                          {acao === "encerrar" && <XCircle className="mr-1 h-3.5 w-3.5" />}
                          {acao === "ignorar" && <EyeOff className="mr-1 h-3.5 w-3.5" />}
                          {ACOES_ROTULO[acao]}
                        </Button>
                      ))}
                    </div>
                  )}

                  {encerrada && exc.payload?.resolucao && (
                    <p className="text-xs text-muted-foreground">
                      Resolvida com “{ACOES_ROTULO[exc.payload.resolucao.acao as AcaoResolucao] ??
                        exc.payload.resolucao.acao}”
                      {exc.payload.resolucao.justificativa
                        ? ` — ${exc.payload.resolucao.justificativa}`
                        : ""}
                    </p>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={!!alvo} onOpenChange={(o) => !o && setAlvo(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{alvo ? ACOES_ROTULO[alvo.acao] : ""}</DialogTitle>
            <DialogDescription>
              {alvo?.acao === "escolher_resultado" &&
                "Escolha qual desfecho realmente aconteceu. O motor segue o caminho correspondente."}
              {alvo?.acao === "trocar_responsavel" &&
                "Escolha quem passa a receber as tarefas desta etapa daqui para frente."}
              {alvo?.acao === "pular_etapa" &&
                "A etapa será marcada como ignorada e o fluxo avança. Explique o motivo."}
              {alvo?.acao === "encerrar" &&
                "A execução deste fluxo para definitivamente neste processo. Explique o motivo."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            {alvo?.acao === "escolher_resultado" && (
              <div className="space-y-2">
                {alvoOutcomes.length === 0 ? (
                  <p className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
                    Esta etapa não tem resultados cadastrados. Cadastre-os no construtor do fluxo.
                  </p>
                ) : (
                  alvoOutcomes.map((o) => (
                    <button
                      key={o.outcome_key}
                      type="button"
                      onClick={() => setOutcomeEscolhido(o.outcome_key)}
                      className={`flex w-full items-center justify-between rounded-lg border p-3 text-left text-sm transition ${
                        outcomeEscolhido === o.outcome_key
                          ? "border-primary bg-primary/5"
                          : "hover:bg-muted/50"
                      }`}
                    >
                      <span className="font-medium">{o.rotulo}</span>
                      <span className="text-xs text-muted-foreground">
                        {o.proximo_step_key
                          ? `→ ${data?.stepRotulos[o.proximo_step_key] ?? o.proximo_step_key}`
                          : "encerra o fluxo"}
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}

            {alvo?.acao === "trocar_responsavel" && (
              <div className="space-y-1">
                <Label className="text-xs">Colaborador do ADVBOX</Label>
                <Select value={responsavel} onValueChange={setResponsavel}>
                  <SelectTrigger>
                    <SelectValue
                      placeholder={
                        apoio.colaboradores.length ? "Escolha o colaborador" : "Lista indisponível"
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {apoio.colaboradores.map((c) => (
                      <SelectItem key={c.id} value={String(c.id)}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-1">
              <Label className="text-xs">
                Justificativa
                {alvo && (alvo.acao === "pular_etapa" || alvo.acao === "encerrar") ? " (obrigatória)" : " (opcional)"}
              </Label>
              <Textarea
                rows={3}
                value={justificativa}
                onChange={(e) => setJustificativa(e.target.value)}
                placeholder="Fica registrada no histórico da execução."
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setAlvo(null)}>
              Cancelar
            </Button>
            <Button
              disabled={
                resolver.isPending ||
                (alvo?.acao === "escolher_resultado" && !outcomeEscolhido) ||
                (alvo?.acao === "trocar_responsavel" && !responsavel) ||
                (!!alvo &&
                  (alvo.acao === "pular_etapa" || alvo.acao === "encerrar") &&
                  justificativa.trim().length < 5)
              }
              onClick={() =>
                alvo &&
                resolver.mutate({
                  exception_id: alvo.exc.id,
                  acao: alvo.acao,
                  outcome_key: outcomeEscolhido || undefined,
                  advbox_user_id: responsavel ? Number(responsavel) : undefined,
                  justificativa: justificativa.trim() || undefined,
                })
              }
            >
              {resolver.isPending && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}
              Confirmar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
