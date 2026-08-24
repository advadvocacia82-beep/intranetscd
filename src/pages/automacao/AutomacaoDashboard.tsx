import { Link } from "react-router-dom";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FolderOpen,
  ListChecks,
  Plus,
  RefreshCw,
  Workflow,
} from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { MotorStatusCard } from "@/components/automacao/MotorStatusCard";
import { useAutomacaoDashboard } from "@/hooks/useAutomacaoDashboard";
import { useFluxosLista } from "@/hooks/useAutomacaoFluxos";

function Metrica({
  titulo,
  valor,
  detalhe,
  icone: Icone,
  carregando,
  alerta,
}: {
  titulo: string;
  valor: string | number | null;
  detalhe?: string;
  icone: typeof Workflow;
  carregando: boolean;
  alerta?: boolean;
}) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-2">
          <p className="text-xs font-medium text-muted-foreground">{titulo}</p>
          <Icone className={`h-4 w-4 ${alerta ? "text-destructive" : "text-muted-foreground"}`} />
        </div>
        {carregando ? (
          <Skeleton className="mt-2 h-8 w-16" />
        ) : (
          <p
            className={`mt-1 font-display text-3xl font-semibold tabular-nums ${
              alerta && Number(valor) > 0 ? "text-destructive" : ""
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
  const { data, isLoading, error, refetch } = useAutomacaoDashboard();
  const { data: fluxos } = useFluxosLista();

  const semNada = !isLoading && !error && (fluxos?.length ?? 0) === 0;

  return (
    <div className="space-y-6 p-4 md:p-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold">Automação de Fluxos</h1>
          <p className="text-sm text-muted-foreground">
            Monte os caminhos que cada tipo de processo deve seguir e deixe o sistema criar as
            tarefas no ADVBOX na ordem certa.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => refetch()} className="gap-1">
            <RefreshCw className="h-4 w-4" />
            Atualizar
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
        <Card className="border-dashed">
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
          valor={data?.tarefasCriadasHoje ?? 0}
          icone={ListChecks}
          carregando={isLoading}
        />
        <Metrica
          titulo="Aguardando conclusão"
          valor={data?.tarefasAguardandoConclusao ?? 0}
          icone={Clock}
          carregando={isLoading}
        />
        <Metrica
          titulo="Tarefas atrasadas"
          valor={data?.tarefasAtrasadas ?? 0}
          icone={AlertTriangle}
          carregando={isLoading}
          alerta
        />
        <Metrica
          titulo="Processos sem fluxo"
          valor={data?.processosSemFluxo}
          detalhe={
            data?.processosSemFluxo == null
              ? "Ainda sem processos sincronizados do ADVBOX."
              : "Processos do ADVBOX que nenhum fluxo está acompanhando."
          }
          icone={FolderOpen}
          carregando={isLoading}
        />
        <Metrica
          titulo="Pendências abertas"
          valor={data?.excecoesAbertas ?? 0}
          detalhe="Casos que precisam de decisão humana."
          icone={AlertTriangle}
          carregando={isLoading}
          alerta
        />
        <Card>
          <CardContent className="p-4">
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-medium text-muted-foreground">Última verificação ADVBOX</p>
              <CheckCircle2 className="h-4 w-4 text-muted-foreground" />
            </div>
            {isLoading ? (
              <Skeleton className="mt-2 h-6 w-24" />
            ) : (
              <p className="mt-1 text-sm font-medium">
                {data?.ultimaSincronizacao
                  ? new Date(data.ultimaSincronizacao).toLocaleString("pt-BR")
                  : "Ainda não executou"}
              </p>
            )}
            <p className="mt-1 text-xs text-muted-foreground">
              A verificação automática entra no ar quando o motor for ligado.
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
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
