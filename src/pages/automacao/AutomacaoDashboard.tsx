/**
 * Painel da Automação de Fluxos.
 *
 * Todos os números vêm da função `flow_dashboard_resumo` (consulta real às tabelas flow_*).
 * Quando não há dados, a tela diz que não há — nunca preenche com número inventado.
 */

import { Link } from "react-router-dom";
import {
  AlertTriangle,
  Clock,
  FolderOpen,
  ListChecks,
  Plus,
  RefreshCw,
  ShieldCheck,
  Timer,
  Workflow,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { MotorStatusCard } from "@/components/automacao/MotorStatusCard";
import { useAutomacaoResumo } from "@/hooks/useAutomacaoResumo";
import { useFluxosLista } from "@/hooks/useAutomacaoFluxos";

const TIPO_EXCECAO: Record<string, string> = {
  sem_caminho: "Sem caminho definido",
  ia_incerta: "IA em dúvida",
  responsavel_ausente: "Sem responsável",
  erro_advbox: "Erro no ADVBOX",
  dados_faltando: "Dados faltando",
};

function Metrica({
  titulo,
  valor,
  detalhe,
  icone: Icone,
  carregando,
  alerta,
}: {
  titulo: string;
  valor: number | string | null;
  detalhe?: string;
  icone: typeof Workflow;
  carregando: boolean;
  alerta?: boolean;
}) {
  const destacar = alerta && typeof valor === "number" && valor > 0;
  return (
    <Card className="rounded-2xl">
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-2">
          <p className="text-xs font-medium text-muted-foreground">{titulo}</p>
          <Icone className={`h-4 w-4 ${destacar ? "text-destructive" : "text-muted-foreground"}`} />
        </div>
        {carregando ? (
          <Skeleton className="mt-2 h-8 w-16" />
        ) : (
          <p
            className={`mt-1 font-display text-3xl font-semibold tabular-nums ${
              destacar ? "text-destructive" : ""
            }`}
          >
            {valor ?? "—"}
          </p>
        )}
        {detalhe && <p className="mt-1 text-xs text-muted-foreground">{detalhe}</p>}
      </CardContent>
    </Card>
  );
}

export default function AutomacaoDashboard() {
  const { data, isLoading, error, refetch, isFetching } = useAutomacaoResumo();
  const { data: fluxos } = useFluxosLista();

  const semNada = !isLoading && !error && (fluxos?.length ?? 0) === 0;
  const porFluxo = data?.porFluxo ?? [];
  const excecoes = (data?.excecoesPorTipo ?? []).map((e) => ({
    ...e,
    rotulo: TIPO_EXCECAO[e.tipo] ?? e.tipo,
  }));
  const totalExcecoes = excecoes.reduce((s, e) => s + e.total, 0);

  return (
    <div className="space-y-5 p-4 md:p-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold">Automação de Fluxos</h1>
          <p className="text-sm text-muted-foreground">
            Monte os caminhos que cada tipo de processo deve seguir e deixe o sistema criar as
            tarefas no ADVBOX na ordem certa.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => refetch()} className="gap-1">
            <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
            Atualizar
          </Button>
          <Button asChild variant="outline" size="sm" className="gap-1">
            <Link to="/automacao/execucoes">
              <ListChecks className="h-4 w-4" />
              Execuções
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm" className="gap-1">
            <Link to="/automacao/auditoria">
              <ShieldCheck className="h-4 w-4" />
              Auditoria
            </Link>
          </Button>
          <Button asChild size="sm" className="gap-1">
            <Link to="/automacao/fluxos">
              <Plus className="h-4 w-4" />
              Ver fluxos
            </Link>
          </Button>
        </div>
      </header>

      {error && (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription>
            Não foi possível carregar os números agora. Clique em Atualizar para tentar de novo.
          </AlertDescription>
        </Alert>
      )}

      <MotorStatusCard />

      {semNada && (
        <Card className="rounded-2xl border-dashed">
          <CardContent className="flex flex-col items-start gap-3 p-6">
            <Workflow className="h-8 w-8 text-primary" />
            <div>
              <p className="font-medium">Nenhum fluxo criado ainda</p>
              <p className="text-sm text-muted-foreground">
                Comece por um tipo de processo que o escritório já faz sempre igual, como o BPC.
                Desenhe as etapas uma vez e o sistema repete em todos os processos novos.
              </p>
            </div>
            <Button asChild size="sm" className="gap-1">
              <Link to="/automacao/fluxos">
                <Plus className="h-4 w-4" />
                Criar meu primeiro fluxo
              </Link>
            </Button>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Metrica
          titulo="Fluxos ativos"
          valor={data?.fluxosAtivos ?? 0}
          icone={Workflow}
          carregando={isLoading}
        />
        <Metrica
          titulo="Processos em automação"
          valor={data?.processosEmAutomacao ?? 0}
          icone={FolderOpen}
          carregando={isLoading}
        />
        <Metrica
          titulo="Tarefas criadas hoje"
          valor={data?.tarefasHoje ?? 0}
          detalhe={`${data?.tarefasSemana ?? 0} nos últimos 7 dias · ${data?.tarefasUltimaHora ?? 0} na última hora`}
          icone={ListChecks}
          carregando={isLoading}
        />
        <Metrica
          titulo="Aguardando conclusão"
          valor={data?.aguardando ?? 0}
          icone={Clock}
          carregando={isLoading}
        />
        <Metrica
          titulo="Passou do prazo interno"
          valor={data?.atrasadasInterno ?? 0}
          detalhe="Tarefas ainda abertas com prazo interno vencido."
          icone={Timer}
          carregando={isLoading}
          alerta
        />
        <Metrica
          titulo="Passou do prazo final"
          valor={data?.atrasadasFinal ?? 0}
          detalhe="Precisam de atenção imediata."
          icone={AlertTriangle}
          carregando={isLoading}
          alerta
        />
        <Metrica
          titulo="Processos sem fluxo"
          valor={data?.processosSemFluxo ?? 0}
          detalhe="Processos do ADVBOX que nenhum fluxo acompanha."
          icone={FolderOpen}
          carregando={isLoading}
        />
        <Metrica
          titulo="Erros de integração (24h)"
          valor={data?.errosIntegracao24h ?? 0}
          detalhe={
            data?.sync.ultimaExecucao
              ? `Última verificação: ${new Date(data.sync.ultimaExecucao).toLocaleString("pt-BR")}`
              : "A verificação automática entra no ar quando o motor for ligado."
          }
          icone={AlertTriangle}
          carregando={isLoading}
          alerta
        />
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <Card className="rounded-2xl">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Processos em automação por fluxo</CardTitle>
          </CardHeader>
          <CardContent className="h-[260px]">
            {isLoading ? (
              <Skeleton className="h-full w-full" />
            ) : porFluxo.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Nenhum processo está sendo acompanhado por um fluxo neste momento.
              </p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={porFluxo} margin={{ left: -20, right: 8, top: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.3} />
                  <XAxis dataKey="fluxo" tick={{ fontSize: 11 }} interval={0} height={50} angle={-15} textAnchor="end" />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      background: "hsl(var(--popover))",
                      border: "1px solid hsl(var(--border))",
                      borderRadius: 12,
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="total" name="Processos" fill="hsl(var(--primary))" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-2xl">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Pendências abertas por motivo</CardTitle>
          </CardHeader>
          <CardContent className="h-[260px]">
            {isLoading ? (
              <Skeleton className="h-full w-full" />
            ) : totalExcecoes === 0 ? (
              <p className="text-sm text-muted-foreground">
                Nenhuma pendência aberta. Quando o sistema ficar em dúvida, ela aparece aqui e em
                Pendências.
              </p>
            ) : (
              <div className="flex h-full items-center gap-4">
                <ResponsiveContainer width="55%" height="100%">
                  <PieChart>
                    <Pie
                      data={excecoes}
                      dataKey="total"
                      nameKey="rotulo"
                      innerRadius={45}
                      outerRadius={80}
                      paddingAngle={2}
                    >
                      {excecoes.map((_, i) => (
                        <Cell
                          key={i}
                          fill="hsl(var(--primary))"
                          fillOpacity={1 - i * (0.6 / Math.max(excecoes.length, 1))}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        background: "hsl(var(--popover))",
                        border: "1px solid hsl(var(--border))",
                        borderRadius: 12,
                        fontSize: 12,
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <ul className="flex-1 space-y-1 text-sm">
                  {excecoes.map((e) => (
                    <li key={e.tipo} className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground">{e.rotulo}</span>
                      <span className="font-medium tabular-nums">{e.total}</span>
                    </li>
                  ))}
                  <li className="pt-1">
                    <Button asChild size="sm" variant="outline" className="w-full">
                      <Link to="/automacao/excecoes">Resolver pendências</Link>
                    </Button>
                  </li>
                </ul>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="rounded-2xl">
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Como funciona</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-muted-foreground">
          <p>
            <strong className="text-foreground">1.</strong> Você desenha o fluxo do tipo de processo
            e diz quem faz cada tarefa e em quantos dias.
          </p>
          <p>
            <strong className="text-foreground">2.</strong> Ao publicar, o fluxo passa a valer para
            os processos novos. Os que já estão em andamento continuam como estavam.
          </p>
          <p>
            <strong className="text-foreground">3.</strong> Quando um colaborador conclui a tarefa no
            ADVBOX, o sistema lê o que ele escreveu e segue pelo caminho correspondente.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
