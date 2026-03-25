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
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Search, Scale, RefreshCw, ChevronRight, Clock,
  CheckCircle2, Gavel, Calendar, FileText, Lightbulb,
  ArrowLeft, Download, AlertTriangle,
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
  const config: Record<StatusConsulta, { label: string; icon: React.ReactNode; className: string }> = {
    atualizado: { label: "Atualizado", icon: <CheckCircle2 className="h-3 w-3" />, className: "bg-green-500/10 text-green-600 border-green-500/20" },
    erro: { label: "Erro", icon: <AlertTriangle className="h-3 w-3" />, className: "bg-destructive/10 text-destructive border-destructive/20" },
    sem_dados: { label: "Sem dados", icon: <FileText className="h-3 w-3" />, className: "bg-muted text-muted-foreground border-muted" },
    nunca_consultado: { label: "Pendente", icon: <Clock className="h-3 w-3" />, className: "bg-yellow-500/10 text-yellow-600 border-yellow-500/20" },
    consultando: { label: "Consultando...", icon: <RefreshCw className="h-3 w-3 animate-spin" />, className: "bg-primary/10 text-primary border-primary/20" },
  };
  const c = config[status] || config.nunca_consultado;
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full border ${c.className}`}>
      {c.icon} {c.label}
    </span>
  );
}

function getMovimentacaoIcon(descricao: string) {
  if (/sentença|decisão|julgamento|acórdão/i.test(descricao)) return <Gavel className="h-4 w-4 text-primary" />;
  if (/audiência/i.test(descricao)) return <Calendar className="h-4 w-4 text-accent-foreground" />;
  return <FileText className="h-4 w-4 text-muted-foreground" />;
}

export default function Andamentos() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [tribunalFilter, setTribunalFilter] = useState("todos");
  const [selectedProcessoId, setSelectedProcessoId] = useState<string | null>(null);
  const [consultandoIds, setConsultandoIds] = useState<Set<string>>(new Set());

  // Fetch processos from local DB
  const { data: processos, isLoading, error: processosError } = useQuery({
    queryKey: ["processos-andamentos"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("processos")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled: !!user,
  });

  // Fetch andamentos for selected processo
  const { data: andamentos, isLoading: loadingAndamentos } = useQuery({
    queryKey: ["processo-andamentos", selectedProcessoId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("processo_andamentos")
        .select("*")
        .eq("processo_id", selectedProcessoId!)
        .order("data_movimentacao", { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled: !!selectedProcessoId,
  });

  // Mutation to consult tribunal
  const consultarMutation = useMutation({
    mutationFn: async (processo: { id: string; numero_processo: string | null }) => {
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
    const ativos = filteredProcessos.filter((p) => p.numero_processo);
    if (ativos.length === 0) {
      toast.info("Nenhum processo com número CNJ para consultar");
      return;
    }
    toast.info(`Consultando ${ativos.length} processos...`);
    for (const p of ativos) {
      await handleConsultar(p);
    }
    toast.success("Consulta de todos os processos concluída!");
  };

  // Build unique tribunal list for filter
  const tribunais = Array.from(new Set(
    (processos || [])
      .map((p) => {
        const cnj = p.numero_processo ? parseCNJ(p.numero_processo) : null;
        return cnj?.tribunal || p.tribunal || null;
      })
      .filter(Boolean) as string[]
  )).sort();

  const filteredProcessos = (processos || []).filter((p) => {
    // Search filter
    if (search) {
      const q = search.toLowerCase();
      const matches = (
        (p.numero_processo || "").toLowerCase().includes(q) ||
        (p.cliente_nome || "").toLowerCase().includes(q) ||
        (p.titulo || "").toLowerCase().includes(q) ||
        (p.tribunal || "").toLowerCase().includes(q)
      );
      if (!matches) return false;
    }
    // Tribunal filter
    if (tribunalFilter && tribunalFilter !== "todos") {
      const cnj = p.numero_processo ? parseCNJ(p.numero_processo) : null;
      const trib = cnj?.tribunal || p.tribunal || "";
      if (trib !== tribunalFilter) return false;
    }
    return true;
  });

  const selectedProcesso = processos?.find((p) => p.id === selectedProcessoId);

  // Export columns for list view
  const exportColumns: ExportColumn[] = [
    { key: "Número", label: "Número" },
    { key: "Tribunal", label: "Tribunal" },
    { key: "Cliente", label: "Cliente" },
    { key: "Título", label: "Título" },
    { key: "Status", label: "Status Consulta" },
    { key: "Última Consulta", label: "Última Consulta" },
  ];

  const exportData = filteredProcessos.map((p) => {
    const cnj = p.numero_processo ? parseCNJ(p.numero_processo) : null;
    return {
      "Número": p.numero_processo || "-",
      Tribunal: cnj ? `${cnj.tribunal} — ${getTribunalLabel(cnj.tribunal)}` : (p.tribunal || "-"),
      Cliente: p.cliente_nome || "-",
      "Título": p.titulo || "-",
      Status: p.status_consulta || "nunca_consultado",
      "Última Consulta": p.ultima_consulta_tribunal
        ? format(new Date(p.ultima_consulta_tribunal), "dd/MM/yyyy HH:mm")
        : "Nunca",
    };
  });

  // Export columns for andamentos detail
  const andamentosExportColumns: ExportColumn[] = [
    { key: "Data", label: "Data" },
    { key: "Descrição", label: "Descrição" },
    { key: "Tipo", label: "Tipo" },
    { key: "Complemento", label: "Complemento" },
    { key: "Explicação", label: "Explicação Simplificada" },
    { key: "Tribunal", label: "Tribunal" },
  ];

  const andamentosExportData = (andamentos || []).map((a) => ({
    Data: a.data_movimentacao
      ? format(new Date(a.data_movimentacao), "dd/MM/yyyy HH:mm")
      : "-",
    "Descrição": a.descricao || "-",
    Tipo: a.tipo || "-",
    Complemento: a.complemento || "-",
    "Explicação": traduzirAndamento(a.descricao || ""),
    Tribunal: a.tribunal || "-",
  }));

  // ===================== DETAIL VIEW =====================
  if (selectedProcessoId && selectedProcesso) {
    const cnj = selectedProcesso.numero_processo ? parseCNJ(selectedProcesso.numero_processo) : null;
    return (
      <ModulePage title="Andamentos Processuais" description="Movimentações do processo via DataJud/CNJ" icon={Scale}>
        <div className="space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <Button variant="ghost" onClick={() => setSelectedProcessoId(null)} className="gap-2">
              <ArrowLeft className="h-4 w-4" /> Voltar à lista
            </Button>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => handleConsultar(selectedProcesso)}
                disabled={consultandoIds.has(selectedProcesso.id) || !selectedProcesso.numero_processo}
              >
                <RefreshCw className={`h-4 w-4 mr-1 ${consultandoIds.has(selectedProcesso.id) ? "animate-spin" : ""}`} />
                Atualizar
              </Button>
              <ExportButtons
                data={andamentosExportData}
                columns={andamentosExportColumns}
                filename={`andamentos-${selectedProcesso.numero_processo || selectedProcesso.id}`}
                title={`Andamentos — ${selectedProcesso.numero_processo || selectedProcesso.titulo}`}
              />
            </div>
          </div>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-lg flex items-center gap-2">
                <Scale className="h-5 w-5 text-primary" />
                {selectedProcesso.titulo || "Processo"}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
                <div>
                  <span className="text-muted-foreground block text-xs mb-0.5">Número CNJ</span>
                  <span className="font-mono">{selectedProcesso.numero_processo || "Não informado"}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block text-xs mb-0.5">Tribunal</span>
                  {cnj ? `${cnj.tribunal} — ${getTribunalLabel(cnj.tribunal)}` : (selectedProcesso.tribunal || "—")}
                </div>
                <div>
                  <span className="text-muted-foreground block text-xs mb-0.5">Cliente</span>
                  {selectedProcesso.cliente_nome || "—"}
                </div>
                <div>
                  <span className="text-muted-foreground block text-xs mb-0.5">Status da Consulta</span>
                  <StatusBadge status={
                    consultandoIds.has(selectedProcesso.id) ? "consultando" :
                    (selectedProcesso.status_consulta as StatusConsulta || "nunca_consultado")
                  } />
                </div>
              </div>
              {selectedProcesso.ultima_consulta_tribunal && (
                <p className="text-xs text-muted-foreground">
                  Última consulta: {format(new Date(selectedProcesso.ultima_consulta_tribunal), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}
                </p>
              )}
            </CardContent>
          </Card>

          {/* Timeline */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">Linha do Tempo — {andamentos?.length || 0} movimentações</CardTitle>
              </div>
            </CardHeader>
            <CardContent>
              {loadingAndamentos && (
                <div className="space-y-3">
                  {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-20 w-full" />)}
                </div>
              )}

              {!loadingAndamentos && (!andamentos || andamentos.length === 0) && (
                <div className="text-center py-10 space-y-3">
                  <FileText className="h-10 w-10 text-muted-foreground mx-auto" />
                  <p className="text-muted-foreground text-sm">
                    Nenhuma movimentação encontrada.
                  </p>
                  <Button
                    size="sm"
                    onClick={() => handleConsultar(selectedProcesso)}
                    disabled={!selectedProcesso.numero_processo || consultandoIds.has(selectedProcesso.id)}
                  >
                    <RefreshCw className="h-4 w-4 mr-1" /> Consultar tribunal agora
                  </Button>
                </div>
              )}

              {!loadingAndamentos && andamentos && andamentos.length > 0 && (
                <div className="relative pl-6 border-l-2 border-muted space-y-3">
                  {andamentos.map((a, idx) => {
                    const isDecisao = /sentença|decisão|julgamento|acórdão/i.test(a.descricao);
                    const isAudiencia = /audiência/i.test(a.descricao);
                    const highlight = isDecisao || isAudiencia;

                    return (
                      <div key={a.id || idx} className="relative">
                        <div className={`absolute -left-[25px] top-2 h-3 w-3 rounded-full border-2 ${
                          isDecisao ? "bg-primary border-primary" :
                          isAudiencia ? "bg-accent border-accent" :
                          "bg-background border-muted-foreground/50"
                        }`} />
                        <Card className={highlight ? "border-primary/30 bg-primary/5" : ""}>
                          <CardContent className="py-3 space-y-1.5">
                            <div className="flex items-center gap-2 text-xs text-muted-foreground">
                              <Clock className="h-3 w-3" />
                              {a.data_movimentacao
                                ? format(new Date(a.data_movimentacao), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })
                                : "Data desconhecida"}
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

  // ===================== LIST VIEW =====================
  return (
    <ModulePage title="Andamentos Processuais" description="Consulta de movimentações em todos os tribunais do Brasil via DataJud/CNJ" icon={Scale}>
      <div className="space-y-4">
        {/* Filters bar */}
        <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
          <div className="flex flex-col sm:flex-row gap-2 flex-1">
            <div className="relative w-full sm:w-80">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar por número, cliente ou tribunal..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            {tribunais.length > 0 && (
              <Select value={tribunalFilter} onValueChange={setTribunalFilter}>
                <SelectTrigger className="w-full sm:w-44">
                  <SelectValue placeholder="Tribunal" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos os tribunais</SelectItem>
                  {tribunais.map((t) => (
                    <SelectItem key={t} value={t}>{t}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
          <div className="flex gap-2 flex-wrap">
            <Button variant="outline" size="sm" onClick={handleAtualizarTodos} disabled={consultandoIds.size > 0}>
              <RefreshCw className={`h-4 w-4 mr-1 ${consultandoIds.size > 0 ? "animate-spin" : ""}`} />
              Atualizar Todos
            </Button>
            <ExportButtons data={exportData} columns={exportColumns} filename="andamentos-processuais" title="Andamentos Processuais" />
          </div>
        </div>

        {/* Error state */}
        {processosError && (
          <Card>
            <CardContent className="py-8 text-center text-destructive">
              <AlertTriangle className="h-8 w-8 mx-auto mb-2" />
              <p>Erro ao carregar processos: {(processosError as Error).message}</p>
              <Button variant="outline" size="sm" className="mt-3" onClick={() => queryClient.invalidateQueries({ queryKey: ["processos-andamentos"] })}>
                Tentar novamente
              </Button>
            </CardContent>
          </Card>
        )}

        {/* Loading state */}
        {isLoading && (
          <div className="space-y-3">
            {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-14 w-full" />)}
          </div>
        )}

        {/* Empty state */}
        {!isLoading && !processosError && filteredProcessos.length === 0 && (
          <Card>
            <CardContent className="py-10 text-center">
              <Scale className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
              <p className="text-muted-foreground">
                {processos?.length === 0
                  ? "Nenhum processo cadastrado. Cadastre processos no módulo Jurídico > Processos."
                  : "Nenhum processo encontrado com os filtros aplicados."}
              </p>
            </CardContent>
          </Card>
        )}

        {/* Process list */}
        {!isLoading && !processosError && filteredProcessos.length > 0 && (
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Processo</TableHead>
                    <TableHead>Tribunal</TableHead>
                    <TableHead className="hidden md:table-cell">Cliente</TableHead>
                    <TableHead className="hidden lg:table-cell">Última Consulta</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredProcessos.map((p) => {
                    const cnj = p.numero_processo ? parseCNJ(p.numero_processo) : null;
                    const isConsultando = consultandoIds.has(p.id);
                    const status: StatusConsulta = isConsultando ? "consultando" : (p.status_consulta as StatusConsulta || "nunca_consultado");

                    return (
                      <TableRow key={p.id} className="cursor-pointer" onClick={() => setSelectedProcessoId(p.id)}>
                        <TableCell>
                          <span className="font-mono text-sm">{p.numero_processo || "Sem número CNJ"}</span>
                          <p className="text-xs text-muted-foreground mt-0.5 truncate max-w-[220px]">{p.titulo}</p>
                        </TableCell>
                        <TableCell>
                          {cnj ? (
                            <div>
                              <span className="text-sm font-medium">{cnj.tribunal}</span>
                              <p className="text-xs text-muted-foreground">{cnj.justica}</p>
                            </div>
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

        {/* Summary */}
        {!isLoading && processos && processos.length > 0 && (
          <p className="text-xs text-muted-foreground text-center">
            {filteredProcessos.length} de {processos.length} processos exibidos
            {consultandoIds.size > 0 && ` • ${consultandoIds.size} em consulta`}
          </p>
        )}
      </div>
    </ModulePage>
  );
}
