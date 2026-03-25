import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAdvboxAllLawsuits } from "@/hooks/useAdvbox";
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
  ArrowLeft, AlertTriangle,
} from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import ExportButtons from "@/components/advbox/ExportButtons";
import { type ExportColumn } from "@/lib/export-utils";
import { traduzirAndamento } from "@/lib/traduzir-andamento";
import { parseCNJ, getTribunalLabel } from "@/lib/cnj-parser";
import { toast } from "sonner";

type StatusConsulta = "atualizado" | "erro" | "sem_dados" | "nunca_consultado" | "consultando";

// Local state for consultation status per lawsuit
type ConsultaState = {
  status: StatusConsulta;
  lastConsulta?: string;
  movimentacoes?: any[];
};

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
  const [search, setSearch] = useState("");
  const [tribunalFilter, setTribunalFilter] = useState("todos");
  const [selectedLawsuit, setSelectedLawsuit] = useState<any | null>(null);
  const [consultaStates, setConsultaStates] = useState<Record<string, ConsultaState>>({});
  const [detailMovimentacoes, setDetailMovimentacoes] = useState<any[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Fetch ALL lawsuits from ADVBOX
  const { data: advboxData, isLoading, error: advboxError, refetch } = useAdvboxAllLawsuits();
  const lawsuits: any[] = advboxData?.data || [];

  // Extract lawsuit_number (CNJ) from each lawsuit
  const lawsuitsWithCNJ = lawsuits.map((l: any) => {
    const numero = l.lawsuit_number || l.number || l.numero || "";
    const cnj = numero ? parseCNJ(numero) : null;
    const customerName = l.customer_name || l.customer?.name || l.client_name || "";
    return { ...l, _cnj: numero, _parsed: cnj, _customer: customerName };
  });

  // Build tribunal list for filter
  const tribunais = Array.from(new Set(
    lawsuitsWithCNJ.map((l) => l._parsed?.tribunal).filter(Boolean) as string[]
  )).sort();

  // Filter
  const filtered = lawsuitsWithCNJ.filter((l) => {
    if (search) {
      const q = search.toLowerCase();
      const matches =
        (l._cnj || "").toLowerCase().includes(q) ||
        (l._customer || "").toLowerCase().includes(q) ||
        (l.title || l.titulo || "").toLowerCase().includes(q) ||
        (l._parsed?.tribunal || "").toLowerCase().includes(q);
      if (!matches) return false;
    }
    if (tribunalFilter && tribunalFilter !== "todos") {
      if (l._parsed?.tribunal !== tribunalFilter) return false;
    }
    return true;
  });

  // Consult DataJud for a single lawsuit
  const consultarDataJud = async (lawsuit: any) => {
    const numero = lawsuit._cnj;
    if (!numero) {
      toast.error("Processo sem número CNJ");
      return;
    }

    const key = String(lawsuit.id);
    setConsultaStates((prev) => ({ ...prev, [key]: { status: "consultando" } }));

    try {
      const { data, error } = await supabase.functions.invoke("consulta-tribunal", {
        body: { numero_processo: numero },
      });
      if (error) throw error;

      if (data?.movimentacoes?.length > 0) {
        setConsultaStates((prev) => ({
          ...prev,
          [key]: {
            status: "atualizado",
            lastConsulta: new Date().toISOString(),
            movimentacoes: data.movimentacoes,
          },
        }));
        toast.success(`${data.movimentacoes.length} movimentações encontradas para ${numero}`);
      } else {
        setConsultaStates((prev) => ({
          ...prev,
          [key]: { status: "sem_dados", lastConsulta: new Date().toISOString(), movimentacoes: [] },
        }));
        toast.info("Nenhuma movimentação encontrada");
      }
      return data;
    } catch (err: any) {
      setConsultaStates((prev) => ({
        ...prev,
        [key]: { status: "erro", lastConsulta: new Date().toISOString() },
      }));
      toast.error(err.message || "Erro ao consultar tribunal");
    }
  };

  const handleAtualizarTodos = async () => {
    const comCNJ = filtered.filter((l) => l._cnj);
    if (comCNJ.length === 0) {
      toast.info("Nenhum processo com número CNJ para consultar");
      return;
    }
    toast.info(`Consultando ${comCNJ.length} processos no DataJud...`);
    for (const l of comCNJ) {
      await consultarDataJud(l);
    }
    toast.success("Consulta de todos os processos concluída!");
  };

  const handleVerDetalhes = async (lawsuit: any) => {
    setSelectedLawsuit(lawsuit);
    const key = String(lawsuit.id);
    const cached = consultaStates[key]?.movimentacoes;

    if (cached && cached.length > 0) {
      setDetailMovimentacoes(cached);
      return;
    }

    // Auto-consult if no cached data
    if (lawsuit._cnj) {
      setLoadingDetail(true);
      try {
        const result = await consultarDataJud(lawsuit);
        setDetailMovimentacoes(result?.movimentacoes || []);
      } catch {
        setDetailMovimentacoes([]);
      } finally {
        setLoadingDetail(false);
      }
    } else {
      setDetailMovimentacoes([]);
    }
  };

  // Export data
  const exportColumns: ExportColumn[] = [
    { key: "Número CNJ", label: "Número CNJ" },
    { key: "Tribunal", label: "Tribunal" },
    { key: "Justiça", label: "Justiça" },
    { key: "Cliente", label: "Cliente" },
    { key: "Título", label: "Título" },
    { key: "Status", label: "Status" },
  ];

  const exportData = filtered.map((l) => ({
    "Número CNJ": l._cnj || "-",
    Tribunal: l._parsed ? `${l._parsed.tribunal} — ${getTribunalLabel(l._parsed.tribunal)}` : "-",
    "Justiça": l._parsed?.justica || "-",
    Cliente: l._customer || "-",
    "Título": l.title || l.titulo || "-",
    Status: consultaStates[String(l.id)]?.status || "nunca_consultado",
  }));

  const detailExportColumns: ExportColumn[] = [
    { key: "Data", label: "Data" },
    { key: "Descrição", label: "Descrição" },
    { key: "Tipo", label: "Tipo" },
    { key: "Complemento", label: "Complemento" },
    { key: "Explicação", label: "Explicação" },
  ];

  const detailExportData = detailMovimentacoes.map((m: any) => ({
    Data: m.data_movimentacao ? format(new Date(m.data_movimentacao), "dd/MM/yyyy HH:mm") : "-",
    "Descrição": m.descricao || "-",
    Tipo: m.tipo || "-",
    Complemento: m.complemento || "-",
    "Explicação": traduzirAndamento(m.descricao || ""),
  }));

  // ===================== DETAIL VIEW =====================
  if (selectedLawsuit) {
    const cnj = selectedLawsuit._parsed;
    const key = String(selectedLawsuit.id);
    const state = consultaStates[key];

    return (
      <ModulePage title="Andamentos Processuais" description="Movimentações via DataJud/CNJ" icon={Scale}>
        <div className="space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <Button variant="ghost" onClick={() => { setSelectedLawsuit(null); setDetailMovimentacoes([]); }} className="gap-2">
              <ArrowLeft className="h-4 w-4" /> Voltar à lista
            </Button>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={async () => {
                  setLoadingDetail(true);
                  const result = await consultarDataJud(selectedLawsuit);
                  setDetailMovimentacoes(result?.movimentacoes || []);
                  setLoadingDetail(false);
                }}
                disabled={!selectedLawsuit._cnj || state?.status === "consultando"}
              >
                <RefreshCw className={`h-4 w-4 mr-1 ${state?.status === "consultando" ? "animate-spin" : ""}`} />
                Atualizar
              </Button>
              {detailMovimentacoes.length > 0 && (
                <ExportButtons
                  data={detailExportData}
                  columns={detailExportColumns}
                  filename={`andamentos-${selectedLawsuit._cnj || selectedLawsuit.id}`}
                  title={`Andamentos — ${selectedLawsuit._cnj || "Processo"}`}
                />
              )}
            </div>
          </div>

          {/* Process info card */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-lg flex items-center gap-2">
                <Scale className="h-5 w-5 text-primary" />
                {selectedLawsuit.title || selectedLawsuit.titulo || "Processo"}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
                <div>
                  <span className="text-muted-foreground block text-xs mb-0.5">Número CNJ</span>
                  <span className="font-mono">{selectedLawsuit._cnj || "Não informado"}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block text-xs mb-0.5">Tribunal</span>
                  {cnj ? `${cnj.tribunal} — ${getTribunalLabel(cnj.tribunal)}` : "—"}
                </div>
                <div>
                  <span className="text-muted-foreground block text-xs mb-0.5">Cliente</span>
                  {selectedLawsuit._customer || "—"}
                </div>
                <div>
                  <span className="text-muted-foreground block text-xs mb-0.5">Status</span>
                  <StatusBadge status={state?.status || "nunca_consultado"} />
                </div>
              </div>
              {state?.lastConsulta && (
                <p className="text-xs text-muted-foreground mt-2">
                  Última consulta: {format(new Date(state.lastConsulta), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}
                </p>
              )}
            </CardContent>
          </Card>

          {/* Timeline */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">
                Linha do Tempo — {detailMovimentacoes.length} movimentações
              </CardTitle>
            </CardHeader>
            <CardContent>
              {loadingDetail && (
                <div className="space-y-3">
                  {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-20 w-full" />)}
                </div>
              )}

              {!loadingDetail && detailMovimentacoes.length === 0 && (
                <div className="text-center py-10 space-y-3">
                  <FileText className="h-10 w-10 text-muted-foreground mx-auto" />
                  <p className="text-muted-foreground text-sm">
                    {!selectedLawsuit._cnj
                      ? "Este processo não possui número CNJ para consulta."
                      : "Nenhuma movimentação encontrada. Clique em Atualizar para consultar."}
                  </p>
                </div>
              )}

              {!loadingDetail && detailMovimentacoes.length > 0 && (
                <div className="relative pl-6 border-l-2 border-muted space-y-3">
                  {detailMovimentacoes.map((m: any, idx: number) => {
                    const isDecisao = /sentença|decisão|julgamento|acórdão/i.test(m.descricao || "");
                    const isAudiencia = /audiência/i.test(m.descricao || "");
                    const highlight = isDecisao || isAudiencia;

                    return (
                      <div key={idx} className="relative">
                        <div className={`absolute -left-[25px] top-2 h-3 w-3 rounded-full border-2 ${
                          isDecisao ? "bg-primary border-primary" :
                          isAudiencia ? "bg-accent border-accent" :
                          "bg-background border-muted-foreground/50"
                        }`} />
                        <Card className={highlight ? "border-primary/30 bg-primary/5" : ""}>
                          <CardContent className="py-3 space-y-1.5">
                            <div className="flex items-center gap-2 text-xs text-muted-foreground">
                              <Clock className="h-3 w-3" />
                              {m.data_movimentacao
                                ? format(new Date(m.data_movimentacao), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })
                                : "Data desconhecida"}
                            </div>
                            <div className="flex items-start gap-2">
                              {getMovimentacaoIcon(m.descricao || "")}
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium">{m.descricao || "Movimentação"}</p>
                                {m.complemento && (
                                  <p className="text-xs text-muted-foreground mt-0.5">{m.complemento}</p>
                                )}
                              </div>
                            </div>
                            <div className="flex items-start gap-2 bg-accent/10 rounded px-2 py-1.5 mt-1">
                              <Lightbulb className="h-3.5 w-3.5 text-accent-foreground shrink-0 mt-0.5" />
                              <p className="text-xs text-accent-foreground">
                                {traduzirAndamento(m.descricao || "")}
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
    <ModulePage title="Andamentos Processuais" description="Processos do ADVBOX com consulta de movimentações via DataJud/CNJ" icon={Scale}>
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
          <div className="flex flex-col sm:flex-row gap-2 flex-1">
            <div className="relative w-full sm:w-80">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar por número CNJ, cliente ou tribunal..."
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
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              <RefreshCw className="h-4 w-4 mr-1" /> Recarregar
            </Button>
            <Button variant="outline" size="sm" onClick={handleAtualizarTodos}>
              <Gavel className="h-4 w-4 mr-1" /> Consultar Tribunais
            </Button>
            <ExportButtons data={exportData} columns={exportColumns} filename="andamentos-processuais" title="Andamentos Processuais" />
          </div>
        </div>

        {/* Loading */}
        {isLoading && (
          <div className="space-y-3">
            {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-14 w-full" />)}
          </div>
        )}

        {/* Error */}
        {advboxError && (
          <Card>
            <CardContent className="py-8 text-center text-destructive">
              <AlertTriangle className="h-8 w-8 mx-auto mb-2" />
              <p>Erro ao carregar processos do ADVBOX: {(advboxError as Error).message}</p>
              <Button variant="outline" size="sm" className="mt-3" onClick={() => refetch()}>
                Tentar novamente
              </Button>
            </CardContent>
          </Card>
        )}

        {/* Empty */}
        {!isLoading && !advboxError && filtered.length === 0 && (
          <Card>
            <CardContent className="py-10 text-center">
              <Scale className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
              <p className="text-muted-foreground">
                {lawsuits.length === 0
                  ? "Nenhum processo encontrado no ADVBOX."
                  : "Nenhum processo encontrado com os filtros aplicados."}
              </p>
            </CardContent>
          </Card>
        )}

        {/* Table */}
        {!isLoading && !advboxError && filtered.length > 0 && (
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Número CNJ</TableHead>
                    <TableHead>Tribunal</TableHead>
                    <TableHead className="hidden md:table-cell">Cliente</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((l: any) => {
                    const key = String(l.id);
                    const state = consultaStates[key];
                    const status: StatusConsulta = state?.status || "nunca_consultado";

                    return (
                      <TableRow key={l.id} className="cursor-pointer" onClick={() => handleVerDetalhes(l)}>
                        <TableCell>
                          <span className="font-mono text-sm">{l._cnj || "Sem CNJ"}</span>
                          <p className="text-xs text-muted-foreground mt-0.5 truncate max-w-[220px]">
                            {l.title || l.titulo || ""}
                          </p>
                        </TableCell>
                        <TableCell>
                          {l._parsed ? (
                            <div>
                              <span className="text-sm font-medium">{l._parsed.tribunal}</span>
                              <p className="text-xs text-muted-foreground">{l._parsed.justica}</p>
                            </div>
                          ) : (
                            <span className="text-sm text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell className="hidden md:table-cell text-sm">{l._customer || "—"}</TableCell>
                        <TableCell>
                          <StatusBadge status={status} />
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex gap-1 justify-end" onClick={(e) => e.stopPropagation()}>
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => consultarDataJud(l)}
                              disabled={!l._cnj || state?.status === "consultando"}
                              title="Consultar tribunal"
                            >
                              <RefreshCw className={`h-4 w-4 ${state?.status === "consultando" ? "animate-spin" : ""}`} />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => handleVerDetalhes(l)}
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
        {!isLoading && lawsuits.length > 0 && (
          <p className="text-xs text-muted-foreground text-center">
            {filtered.length} de {lawsuits.length} processos
            {filtered.filter((l) => l._cnj).length > 0 && ` • ${filtered.filter((l) => l._cnj).length} com CNJ`}
          </p>
        )}
      </div>
    </ModulePage>
  );
}
