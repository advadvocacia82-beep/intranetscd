import { useParams, Link } from "react-router-dom";
import { ArrowLeft, ClipboardCheck, Edit, CheckCircle, Plus } from "lucide-react";
import ModulePage from "@/components/layout/ModulePage";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Progress } from "@/components/ui/progress";
import { useCicloById, useAvaliacoes, useParticipantes, useUpdateCiclo } from "@/hooks/useAvaliacaoDesempenho";
import { useUserRole } from "@/hooks/useUserRole";
import { format } from "date-fns";

const statusLabels: Record<string, string> = {
  rascunho: "Rascunho",
  ativo: "Ativo",
  concluido: "Concluído",
  pendente: "Pendente",
  em_andamento: "Em Andamento",
  enviada: "Enviada",
};

const statusColors: Record<string, string> = {
  rascunho: "bg-muted text-muted-foreground",
  ativo: "bg-primary/15 text-primary",
  concluido: "bg-green-500/15 text-green-700 dark:text-green-400",
  pendente: "bg-yellow-500/15 text-yellow-700 dark:text-yellow-400",
  em_andamento: "bg-blue-500/15 text-blue-700 dark:text-blue-400",
  enviada: "bg-green-500/15 text-green-700 dark:text-green-400",
};

export default function CicloDetalhes() {
  const { id } = useParams<{ id: string }>();
  const { isAdmin } = useUserRole();
  const { data: ciclo, isLoading } = useCicloById(id || "");
  const { data: avaliacoes = [] } = useAvaliacoes(id);
  const { data: participantes = [] } = useParticipantes(id || "");
  const updateCiclo = useUpdateCiclo();

  if (isLoading) {
    return (
      <ModulePage title="Carregando..." icon={ClipboardCheck} description="">
        <p className="text-center text-muted-foreground py-12">Carregando dados do ciclo...</p>
      </ModulePage>
    );
  }

  if (!ciclo) {
    return (
      <ModulePage title="Ciclo não encontrado" icon={ClipboardCheck} description="">
        <p className="text-center text-muted-foreground py-12">O ciclo solicitado não foi encontrado.</p>
        <div className="text-center">
          <Button variant="outline" asChild>
            <Link to="/rh/avaliacao-desempenho"><ArrowLeft className="h-4 w-4 mr-2" />Voltar</Link>
          </Button>
        </div>
      </ModulePage>
    );
  }

  const concluidas = avaliacoes.filter((a) => a.status === "enviada" || a.status === "concluido").length;
  const progresso = avaliacoes.length > 0 ? Math.round((concluidas / avaliacoes.length) * 100) : 0;

  const handleFinalizarCiclo = () => {
    updateCiclo.mutate({ id: ciclo.id, status: "concluido" });
  };

  return (
    <ModulePage
      title={ciclo.nome}
      icon={ClipboardCheck}
      description={`Período: ${format(new Date(ciclo.periodo_inicio), "dd/MM/yyyy")} – ${format(new Date(ciclo.periodo_fim), "dd/MM/yyyy")}`}
    >
      <div className="flex items-center gap-2 mb-6">
        <Button variant="outline" size="sm" asChild>
          <Link to="/rh/avaliacao-desempenho"><ArrowLeft className="h-4 w-4 mr-2" />Voltar</Link>
        </Button>
        <Badge className={statusColors[ciclo.status] || ""} variant="secondary">
          {statusLabels[ciclo.status] || ciclo.status}
        </Badge>
        {isAdmin && ciclo.status === "ativo" && (
          <Button variant="outline" size="sm" onClick={handleFinalizarCiclo}>
            <CheckCircle className="h-4 w-4 mr-2" /> Finalizar Ciclo
          </Button>
        )}
      </div>

      <Tabs defaultValue="visao-geral" className="space-y-4">
        <TabsList>
          <TabsTrigger value="visao-geral">Visão Geral</TabsTrigger>
          <TabsTrigger value="avaliacoes">Avaliações ({avaliacoes.length})</TabsTrigger>
          <TabsTrigger value="relatorios">Relatórios</TabsTrigger>
        </TabsList>

        <TabsContent value="visao-geral">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card>
              <CardHeader><CardTitle className="text-base">Detalhes do Ciclo</CardTitle></CardHeader>
              <CardContent className="space-y-3 text-sm">
                {ciclo.descricao && <p className="text-muted-foreground">{ciclo.descricao}</p>}
                <div className="grid grid-cols-2 gap-2">
                  <span className="text-muted-foreground">Modelo:</span>
                  <span className="capitalize">{ciclo.modelo.replace(/_/g, " ")}</span>
                  {ciclo.prazo_autoavaliacao && (
                    <>
                      <span className="text-muted-foreground">Prazo Autoavaliação:</span>
                      <span>{format(new Date(ciclo.prazo_autoavaliacao), "dd/MM/yyyy")}</span>
                    </>
                  )}
                  {ciclo.prazo_gestor && (
                    <>
                      <span className="text-muted-foreground">Prazo Gestor:</span>
                      <span>{format(new Date(ciclo.prazo_gestor), "dd/MM/yyyy")}</span>
                    </>
                  )}
                  {ciclo.prazo_feedback360 && (
                    <>
                      <span className="text-muted-foreground">Prazo Feedback 360°:</span>
                      <span>{format(new Date(ciclo.prazo_feedback360), "dd/MM/yyyy")}</span>
                    </>
                  )}
                </div>
                {ciclo.instrucoes && (
                  <div>
                    <p className="text-muted-foreground mb-1">Instruções:</p>
                    <p className="bg-muted/50 p-3 rounded-md text-xs">{ciclo.instrucoes}</p>
                  </div>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle className="text-base">Participantes</CardTitle></CardHeader>
              <CardContent>
                <p className="text-2xl font-bold mb-2">{participantes.length}</p>
                <p className="text-sm text-muted-foreground">participantes neste ciclo</p>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="avaliacoes">
          <Card>
            <CardContent className="pt-6">
              {avaliacoes.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">Nenhuma avaliação neste ciclo.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Tipo</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Pontuação</TableHead>
                      <TableHead>Data</TableHead>
                      <TableHead className="text-right">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {avaliacoes.map((av) => (
                      <TableRow key={av.id}>
                        <TableCell className="capitalize">{av.tipo.replace(/_/g, " ")}</TableCell>
                        <TableCell>
                          <Badge className={statusColors[av.status] || ""} variant="secondary">
                            {statusLabels[av.status] || av.status}
                          </Badge>
                        </TableCell>
                        <TableCell>{av.pontuacao_geral?.toFixed(1) || "—"}</TableCell>
                        <TableCell>{format(new Date(av.updated_at), "dd/MM/yyyy")}</TableCell>
                        <TableCell className="text-right">
                          <Button variant="ghost" size="sm" asChild>
                            <Link to={`/rh/avaliacao-desempenho/responder/${av.id}`}>Ver</Link>
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="relatorios">
          <Card>
            <CardHeader><CardTitle className="text-base">Progresso do Ciclo</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div>
                <div className="flex justify-between text-sm mb-2">
                  <span>Avaliações Concluídas</span>
                  <span className="font-medium">{concluidas}/{avaliacoes.length} ({progresso}%)</span>
                </div>
                <Progress value={progresso} className="h-3" />
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-4">
                <div className="text-center p-4 bg-muted/50 rounded-lg">
                  <p className="text-2xl font-bold">{avaliacoes.filter((a) => a.status === "pendente").length}</p>
                  <p className="text-xs text-muted-foreground">Pendentes</p>
                </div>
                <div className="text-center p-4 bg-muted/50 rounded-lg">
                  <p className="text-2xl font-bold">{avaliacoes.filter((a) => a.status === "em_andamento").length}</p>
                  <p className="text-xs text-muted-foreground">Em Andamento</p>
                </div>
                <div className="text-center p-4 bg-muted/50 rounded-lg">
                  <p className="text-2xl font-bold">{concluidas}</p>
                  <p className="text-xs text-muted-foreground">Concluídas</p>
                </div>
                <div className="text-center p-4 bg-muted/50 rounded-lg">
                  <p className="text-2xl font-bold">
                    {avaliacoes.length > 0
                      ? (avaliacoes.reduce((s, a) => s + (a.pontuacao_geral || 0), 0) / avaliacoes.filter((a) => a.pontuacao_geral).length || 0).toFixed(1)
                      : "—"}
                  </p>
                  <p className="text-xs text-muted-foreground">Média Geral</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </ModulePage>
  );
}
