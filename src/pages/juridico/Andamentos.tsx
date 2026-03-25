import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import ModulePage from "@/components/layout/ModulePage";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table, TableHeader, TableBody, TableRow, TableHead, TableCell,
} from "@/components/ui/table";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  Search, Scale, RefreshCw, ChevronRight, Clock, AlertCircle,
  CheckCircle2, MinusCircle, Gavel, Calendar, FileText, Lightbulb,
  ArrowLeft,
} from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import ExportButtons from "@/components/advbox/ExportButtons";
import { type ExportColumn } from "@/lib/export-utils";
import { traduzirAndamento } from "@/lib/traduzir-andamento";
import { parseCNJ, getTribunalLabel } from "@/lib/cnj-parser";
import { toast } from "sonner";

type StatusConsulta = "atualizado" | "erro" | "sem_dados" | "nunca_consultado" | "consultando";

function StatusBadge({ status }: { status: StatusConsulta }) {
  const config: Record<StatusConsulta, { label: string; variant: "default" | "destructive" | "secondary" | "outline" }> = {
    atualizado: { label: "Atualizado", variant: "default" },
    erro: { label: "Erro", variant: "destructive" },
    sem_dados: { label: "Sem dados", variant: "secondary" },
    nunca_consultado: { label: "Nunca consultado", variant: "outline" },
    consultando: { label: "Consultando...", variant: "secondary" },
  };
  const c = config[status] || config.nunca_consultado;
  return <Badge variant={c.variant}>{c.label}</Badge>;
}

function getMovimentacaoIcon(descricao: string) {
  const lower = descricao.toLowerCase();
  if (/sentença|decisão|julgamento/i.test(lower)) return <Gavel className="h-4 w-4 text-primary" />;
  if (/audiência/i.test(lower)) return <Calendar className="h-4 w-4 text-accent-foreground" />;
  return <FileText className="h-4 w-4 text-muted-foreground" />;
}

export default function Andamentos() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [selectedProcessoId, setSelectedProcessoId] = useState<string | null>(null);
  const [consultandoIds, setConsultandoIds] = useState<Set<string>>(new Set());

  // Fetch processos from local DB
  const { data: processos, isLoading } = useQuery({
    queryKey: ["processos-andamentos"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("processos" as any)
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []) as any[];
    },
    enabled: !!user,
  });

  // Fetch andamentos for selected processo
  const { data: andamentos, isLoading: loadingAndamentos } = useQuery({
    queryKey: ["processo-andamentos", selectedProcessoId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("processo_andamentos" as any)
        .select("*")
        .eq("processo_id", selectedProcessoId!)
        .order("data_movimentacao", { ascending: false });
      if (error) throw error;
      return (data || []) as any[];
    },
    enabled: !!selectedProcessoId,
  });

  // Mutation to consult tribunal
  const consultarMutation = useMutation({
    mutationFn: async (processo: any) => {
      const { data, error } = await supabase.functions.invoke("consulta-tribunal", {
        body: { numero_processo: processo.numero_processo, processo_id: processo.id },
      });
      if (error) throw error;
      return data;
    },
    onSuccess: (data, processo) => {
      queryClient.invalidateQueries({ queryKey: ["processos-andamentos"] });
      queryClient.invalidateQueries({ queryKey: ["processo-andamentos", processo.id] });
      if (data?.movimentacoes?.length > 0) {
        toast.success(`${data.movimentacoes.length} movimentações encontradas`);
      } else {
        toast.info("Nenhuma movimentação encontrada no tribunal");
      }
    },
    onError: (err: any) => {
      toast.error(err.message || "Erro ao consultar tribunal");
    },
  });

  const handleConsultar = async (processo: any) => {
    if (!processo.numero_processo) {
      toast.error("Processo sem número CNJ cadastrado");
      return;
    }
    setConsultandoIds((prev) => new Set(prev).add(processo.id));
    try {
      await consultarMutation.mutateAsync(processo);
    } finally {
      setConsultandoIds((prev) => {
        const next = new Set(prev);
        next.delete(processo.id);
        return next;
      });
    }
  };

  const handleAtualizarTodos = async () => {
    const ativos = filteredProcessos.filter((p) => p.status === "em_andamento" && p.numero_processo);
    if (ativos.length === 0) {
      toast.info("Nenhum processo ativo com número CNJ para consultar");
      return;
    }
    toast.info(`Consultando ${ativos.length} processos...`);
    for (const p of ativos) {
      await handleConsultar(p);
    }
    toast.success("Consulta concluída");
  };

  const filteredProcessos = (processos || []).filter((p: any) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      (p.numero_processo || "").toLowerCase().includes(q) ||
      (p.cliente_nome || "").toLowerCase().includes(q) ||
      (p.titulo || "").toLowerCase().includes(q) ||
      (p.tribunal || "").toLowerCase().includes(q)
    );
  });

  const selectedProcesso = processos?.find((p: any) => p.id === selectedProcessoId);

  const exportColumns: ExportColumn[] = [
    { key: "Número", label: "Número" },
    { key: "Tribunal", label: "Tribunal" },
    { key: "Cliente", label: "Cliente" },
    { key: "Título", label: "Título" },
    { key: "Status", label: "Status Consulta" },
    { key: "Última Consulta", label: "Última Consulta" },
  ];

  const exportData = filteredProcessos.map((p: any) => {
    const cnj = p.numero_processo ? parseCNJ(p.numero_processo) : null;
    return {
      "Número": p.numero_processo || "-",
      Tribunal: cnj ? cnj.tribunal : (p.tribunal || "-"),
      Cliente: p.cliente_nome || "-",
      "Título": p.titulo || "-",
      Status: p.status_consulta || "nunca_consultado",
      "Última Consulta": p.ultima_consulta_tribunal
        ? format(new Date(p.ultima_consulta_tribunal), "dd/MM/yyyy HH:mm")
        : "Nunca",
    };
  });

  // Detail view
  if (selectedProcessoId && selectedProcesso) {
    const cnj = selectedProcesso.numero_processo ? parseCNJ(selectedProcesso.numero_processo) : null;
    return (
      <ModulePage title="Andamentos Processuais" description="Movimentações do processo via DataJud/CNJ" icon={Scale}>
        <div className="space-y-4">
          <Button variant="ghost" onClick={() => setSelectedProcessoId(null)} className="gap-2">
            <ArrowLeft className="h-4 w-4" /> Voltar à lista
          </Button>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <Scale className="h-5 w-5" />
                {selectedProcesso.titulo || "Processo"}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                <div>
                  <span className="text-muted-foreground">Número:</span>{" "}
                  <span className="font-mono">{selectedProcesso.numero_processo || "-"}</span>
                </div>
                <div>
                  <span className="text-muted-foreground">Tribunal:</span>{" "}
                  {cnj ? `${cnj.tribunal} — ${getTribunalLabel(cnj.tribunal)}` : (selectedProcesso.tribunal || "-")}
                </div>
                <div>
                  <span className="text-muted-foreground">Cliente:</span>{" "}
                  {selectedProcesso.cliente_nome || "-"}
                </div>
              </div>
              <div className="flex items-center gap-2 pt-2">
                <StatusBadge status={(selectedProcesso.status_consulta || "nunca_consultado") as StatusConsulta} />
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleConsultar(selectedProcesso)}
                  disabled={consultandoIds.has(selectedProcesso.id)}
                >
                  <RefreshCw className={`h-4 w-4 mr-1 ${consultandoIds.has(selectedProcesso.id) ? "animate-spin" : ""}`} />
                  Atualizar
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Timeline */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Linha do Tempo</CardTitle>
            </CardHeader>
            <CardContent>
              {loadingAndamentos && (
                <div className="space-y-3">
                  {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-20 w-full" />)}
                </div>
              )}

              {!loadingAndamentos && (!andamentos || andamentos.length === 0) && (
                <p className="text-muted-foreground text-sm text-center py-8">
                  Nenhuma movimentação encontrada. Clique em "Atualizar" para consultar o tribunal.
                </p>
              )}

              {!loadingAndamentos && andamentos && andamentos.length > 0 && (
                <div className="relative pl-6 border-l-2 border-muted space-y-4">
                  {andamentos.map((a: any, idx: number) => {
                    const isDecisao = /sentença|decisão|julgamento|acórdão/i.test(a.descricao);
                    const isAudiencia = /audiência/i.test(a.descricao);
                    const highlight = isDecisao || isAudiencia;

                    return (
                      <div key={a.id || idx} className="relative">
                        <div className={`absolute -left-[25px] top-1 h-3 w-3 rounded-full border-2 ${
                          isDecisao ? "bg-primary border-primary" :
                          isAudiencia ? "bg-accent border-accent" :
                          "bg-background border-muted-foreground"
                        }`} />
                        <Card className={highlight ? "border-primary/30 bg-primary/5" : ""}>
                          <CardContent className="py-3 space-y-1.5">
                            <div className="flex items-center gap-2 text-xs text-muted-foreground">
                              <Clock className="h-3 w-3" />
                              {a.data_movimentacao
                                ? format(new Date(a.data_movimentacao), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })
                                : "Data desconhecida"}
                              {a.tribunal && <Badge variant="outline" className="text-xs">{a.tribunal}</Badge>}
                            </div>
                            <div className="flex items-start gap-2">
                              {getMovimentacaoIcon(a.descricao)}
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium">{a.descricao}</p>
                                {a.complemento && (
                                  <p className="text-xs text-muted-foreground mt-0.5">{a.complemento}</p>
                                )}
                              </div>
                            </div>
                            <div className="flex items-start gap-2 bg-accent/10 rounded px-2 py-1.5 mt-1">
                              <Lightbulb className="h-3.5 w-3.5 text-accent-foreground shrink-0 mt-0.5" />
                              <p className="text-xs text-accent-foreground">
                                {traduzirAndamento(a.descricao)}
                              </p>
                            </div>
                          </CardContent>
                        </Card>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </ModulePage>
    );
  }

  // List view
  return (
    <ModulePage title="Andamentos Processuais" description="Consulta de movimentações em todos os tribunais do Brasil via DataJud/CNJ" icon={Scale}>
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
          <div className="relative w-full sm:w-96">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Buscar por número, cliente ou tribunal..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={handleAtualizarTodos} disabled={consultarMutation.isPending}>
              <RefreshCw className={`h-4 w-4 mr-1 ${consultarMutation.isPending ? "animate-spin" : ""}`} />
              Atualizar Todos
            </Button>
            <ExportButtons data={exportData} columns={exportColumns} filename="andamentos" title="Andamentos Processuais" />
          </div>
        </div>

        {isLoading && (
          <div className="space-y-3">
            {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-14 w-full" />)}
          </div>
        )}

        {!isLoading && filteredProcessos.length === 0 && (
          <Card>
            <CardContent className="py-8 text-center text-muted-foreground">
              {processos?.length === 0
                ? "Nenhum processo cadastrado. Cadastre processos no módulo Jurídico > Processos."
                : "Nenhum processo encontrado com o filtro aplicado."}
            </CardContent>
          </Card>
        )}

        {!isLoading && filteredProcessos.length > 0 && (
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Número</TableHead>
                    <TableHead>Tribunal</TableHead>
                    <TableHead className="hidden md:table-cell">Cliente</TableHead>
                    <TableHead className="hidden lg:table-cell">Última Consulta</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredProcessos.map((p: any) => {
                    const cnj = p.numero_processo ? parseCNJ(p.numero_processo) : null;
                    const isConsultando = consultandoIds.has(p.id);
                    const status: StatusConsulta = isConsultando ? "consultando" : (p.status_consulta || "nunca_consultado");

                    return (
                      <TableRow key={p.id} className="cursor-pointer hover:bg-muted/50" onClick={() => setSelectedProcessoId(p.id)}>
                        <TableCell>
                          <span className="font-mono text-sm">{p.numero_processo || "—"}</span>
                          <p className="text-xs text-muted-foreground mt-0.5 truncate max-w-[200px]">{p.titulo}</p>
                        </TableCell>
                        <TableCell>
                          {cnj ? (
                            <span className="text-sm">{cnj.tribunal}</span>
                          ) : (
                            <span className="text-sm text-muted-foreground">{p.tribunal || "—"}</span>
                          )}
                        </TableCell>
                        <TableCell className="hidden md:table-cell text-sm">{p.cliente_nome || "—"}</TableCell>
                        <TableCell className="hidden lg:table-cell text-sm text-muted-foreground">
                          {p.ultima_consulta_tribunal
                            ? format(new Date(p.ultima_consulta_tribunal), "dd/MM/yyyy HH:mm")
                            : "Nunca"}
                        </TableCell>
                        <TableCell>
                          <StatusBadge status={status} />
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex gap-1 justify-end" onClick={(e) => e.stopPropagation()}>
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => handleConsultar(p)}
                              disabled={isConsultando || !p.numero_processo}
                              title="Consultar tribunal"
                            >
                              <RefreshCw className={`h-4 w-4 ${isConsultando ? "animate-spin" : ""}`} />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => setSelectedProcessoId(p.id)}
                              title="Ver andamentos"
                            >
                              <ChevronRight className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}
      </div>
    </ModulePage>
  );
}
