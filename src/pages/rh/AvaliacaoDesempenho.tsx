import { useState } from "react";
import { Link } from "react-router-dom";
import { ClipboardCheck, Plus, Eye, Calendar, Users, Clock } from "lucide-react";
import ModulePage from "@/components/layout/ModulePage";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCiclos, useAvaliacoes } from "@/hooks/useAvaliacaoDesempenho";
import { useAuth } from "@/hooks/useAuth";
import { useUserRole } from "@/hooks/useUserRole";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

const statusColors: Record<string, string> = {
  rascunho: "bg-muted text-muted-foreground",
  ativo: "bg-primary/15 text-primary",
  concluido: "bg-green-500/15 text-green-700 dark:text-green-400",
  pendente: "bg-yellow-500/15 text-yellow-700 dark:text-yellow-400",
  em_andamento: "bg-blue-500/15 text-blue-700 dark:text-blue-400",
  enviada: "bg-green-500/15 text-green-700 dark:text-green-400",
};

const statusLabels: Record<string, string> = {
  rascunho: "Rascunho",
  ativo: "Ativo",
  concluido: "Concluído",
  pendente: "Pendente",
  em_andamento: "Em Andamento",
  enviada: "Enviada",
};

export default function AvaliacaoDesempenho() {
  const { user } = useAuth();
  const { isAdmin } = useUserRole();
  const { data: ciclos = [], isLoading: loadingCiclos } = useCiclos();
  const { data: avaliacoes = [], isLoading: loadingAvaliacoes } = useAvaliacoes();
  const [filterStatus, setFilterStatus] = useState("todos");

  const minhasAvaliacoes = avaliacoes.filter(
    (a) => a.avaliado_id === user?.id || a.avaliador_id === user?.id
  );
  const pendentes = minhasAvaliacoes.filter((a) => a.status === "pendente");
  const ciclosAtivos = ciclos.filter((c) => c.status === "ativo");

  const filteredCiclos = filterStatus === "todos"
    ? ciclos
    : ciclos.filter((c) => c.status === filterStatus);

  return (
    <ModulePage
      title="Avaliação de Desempenho"
      icon={ClipboardCheck}
      description="Gerencie ciclos de avaliação, feedback 360° e planos de desenvolvimento individual."
    >
      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <Card>
          <CardContent className="flex items-center gap-4 p-6">
            <div className="p-3 rounded-lg bg-yellow-500/15">
              <Clock className="h-6 w-6 text-yellow-600 dark:text-yellow-400" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Minhas Avaliações Pendentes</p>
              <p className="text-2xl font-bold">{pendentes.length}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-4 p-6">
            <div className="p-3 rounded-lg bg-primary/15">
              <Calendar className="h-6 w-6 text-primary" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Ciclos Ativos</p>
              <p className="text-2xl font-bold">{ciclosAtivos.length}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-4 p-6">
            <div className="p-3 rounded-lg bg-green-500/15">
              <Users className="h-6 w-6 text-green-600 dark:text-green-400" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Total de Avaliações</p>
              <p className="text-2xl font-bold">{minhasAvaliacoes.length}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="ciclos" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <TabsList>
            <TabsTrigger value="ciclos">Ciclos de Avaliação</TabsTrigger>
            <TabsTrigger value="minhas">Minhas Avaliações</TabsTrigger>
          </TabsList>
          <div className="flex items-center gap-2">
            <Select value={filterStatus} onValueChange={setFilterStatus}>
              <SelectTrigger className="w-[160px]">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos</SelectItem>
                <SelectItem value="rascunho">Rascunho</SelectItem>
                <SelectItem value="ativo">Ativo</SelectItem>
                <SelectItem value="concluido">Concluído</SelectItem>
              </SelectContent>
            </Select>
            {isAdmin && (
              <Button asChild>
                <Link to="/rh/avaliacao-desempenho/criar-ciclo">
                  <Plus className="h-4 w-4 mr-2" /> Novo Ciclo
                </Link>
              </Button>
            )}
          </div>
        </div>

        <TabsContent value="ciclos">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Ciclos de Avaliação</CardTitle>
            </CardHeader>
            <CardContent>
              {loadingCiclos ? (
                <p className="text-center text-muted-foreground py-8">Carregando...</p>
              ) : filteredCiclos.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">
                  Nenhum ciclo de avaliação encontrado.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Ciclo</TableHead>
                      <TableHead>Período</TableHead>
                      <TableHead>Modelo</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredCiclos.map((ciclo) => (
                      <TableRow key={ciclo.id}>
                        <TableCell className="font-medium">{ciclo.nome}</TableCell>
                        <TableCell>
                          {format(new Date(ciclo.periodo_inicio), "dd/MM/yyyy")} –{" "}
                          {format(new Date(ciclo.periodo_fim), "dd/MM/yyyy")}
                        </TableCell>
                        <TableCell className="capitalize">
                          {ciclo.modelo.replace(/_/g, " ")}
                        </TableCell>
                        <TableCell>
                          <Badge className={statusColors[ciclo.status] || ""} variant="secondary">
                            {statusLabels[ciclo.status] || ciclo.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button variant="ghost" size="sm" asChild>
                            <Link to={`/rh/avaliacao-desempenho/ciclo/${ciclo.id}`}>
                              <Eye className="h-4 w-4 mr-1" /> Ver
                            </Link>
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

        <TabsContent value="minhas">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Minhas Avaliações</CardTitle>
            </CardHeader>
            <CardContent>
              {loadingAvaliacoes ? (
                <p className="text-center text-muted-foreground py-8">Carregando...</p>
              ) : minhasAvaliacoes.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">
                  Nenhuma avaliação atribuída a você.
                </p>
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
                    {minhasAvaliacoes.map((av) => (
                      <TableRow key={av.id}>
                        <TableCell className="capitalize">
                          {av.tipo.replace(/_/g, " ")}
                        </TableCell>
                        <TableCell>
                          <Badge className={statusColors[av.status] || ""} variant="secondary">
                            {statusLabels[av.status] || av.status}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {av.pontuacao_geral ? av.pontuacao_geral.toFixed(1) : "—"}
                        </TableCell>
                        <TableCell>
                          {format(new Date(av.created_at), "dd/MM/yyyy")}
                        </TableCell>
                        <TableCell className="text-right">
                          {av.status === "pendente" || av.status === "em_andamento" ? (
                            <Button size="sm" asChild>
                              <Link to={`/rh/avaliacao-desempenho/responder/${av.id}`}>
                                Responder
                              </Link>
                            </Button>
                          ) : (
                            <Button variant="ghost" size="sm" asChild>
                              <Link to={`/rh/avaliacao-desempenho/responder/${av.id}`}>
                                <Eye className="h-4 w-4 mr-1" /> Ver
                              </Link>
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </ModulePage>
  );
}
