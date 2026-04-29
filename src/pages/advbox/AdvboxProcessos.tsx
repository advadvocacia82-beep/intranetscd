import { useState, useMemo } from "react";
import { Scale, Search, Eye, Briefcase, CheckCircle2, XCircle, ExternalLink, AlertTriangle } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAdvboxLawsuitsLocal, useAdvboxDashboardCache } from "@/hooks/useAdvboxLocal";
import { mapAdvboxLawsuit } from "@/lib/advboxLocalAdapter";
import { useNavigate } from "react-router-dom";
import ExportButtons from "@/components/advbox/ExportButtons";
import type { ExportColumn } from "@/lib/export-utils";
import { ProcessoStatusBadge } from "@/components/advbox/ProcessoStatusBadge";
import { KPICard } from "@/components/advbox/KPICard";
import { EmptyState } from "@/components/advbox/EmptyState";
import { TableSkeleton, KPISkeleton } from "@/components/advbox/AdvboxSkeletons";
import { usePersistedFilters } from "@/hooks/usePersistedFilters";

const exportColumns: ExportColumn[] = [
  { key: "process_number", label: "Nº Processo" },
  { key: "customers", label: "Cliente(s)", format: (v) => v?.map((c: any) => c.name).join(", ") || "—" },
  { key: "type", label: "Tipo" },
  { key: "stage", label: "Fase" },
  { key: "responsible", label: "Responsável" },
  { key: "group", label: "Grupo" },
  { key: "status_closure", label: "Status", format: (v) => v ? "Inativo" : "Ativo" },
];

const PAGE_SIZE = 50;

export default function AdvboxProcessos() {
  const navigate = useNavigate();
  // Filtros persistentes — chave única por tela
  const { filters, setFilters } = usePersistedFilters("advbox-processos", {
    search: "",
    statusFilter: "all" as "all" | "active" | "inactive",
    phase: "",
    page: 0,
  });

  const cache = useAdvboxDashboardCache();
  const backfillRunning = useMemo(() => {
    const progress: any[] = (cache.data as any)?.backfill_progress ?? [];
    if (!Array.isArray(progress) || progress.length === 0) return false;
    // Considera "em andamento" se há registros recentes (últimos 30 min) com status running/pending
    const recent = progress.filter((p) => {
      const t = p.last_run_at ? new Date(p.last_run_at).getTime() : 0;
      return Date.now() - t < 30 * 60_000;
    });
    return recent.length > 0;
  }, [cache.data]);

  const { data, isLoading, error, refetch } = useAdvboxLawsuitsLocal({
    search: filters.search || undefined,
    phase: filters.phase || undefined,
    page: filters.page,
    pageSize: PAGE_SIZE,
  });

  const allLawsuits = (data?.data ?? []).map(mapAdvboxLawsuit);
  const totalCount = data?.total ?? 0;

  const lawsuits = filters.statusFilter === "all"
    ? allLawsuits
    : allLawsuits.filter((l) =>
        filters.statusFilter === "active" ? !l.status_closure : !!l.status_closure
      );

  // KPIs do snapshot global (cache singleton)
  const totalGlobal = cache.data?.lawsuits_count ?? 0;
  const ativos = useMemo(() => lawsuits.filter((l) => !l.status_closure).length, [lawsuits]);
  const inativos = useMemo(() => lawsuits.filter((l) => !!l.status_closure).length, [lawsuits]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-3">
            <Scale className="w-7 h-7 text-primary" />
            Processos
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground border border-border rounded px-1.5 py-0.5 ml-2">via ADVBox</span>
          </h1>
          <p className="text-sm text-muted-foreground mt-1">Processos sincronizados localmente (paginação server-side · 50/pág.)</p>
        </div>
        <ExportButtons data={lawsuits} columns={exportColumns} filename="processos-advbox" title="Processos ADVBOX" />
      </div>

      {/* Banner de backfill em andamento */}
      {backfillRunning && (
        <div className="flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/20 p-4">
          <AlertTriangle className="w-5 h-5 text-amber-600 mt-0.5 shrink-0" />
          <div className="text-sm">
            <div className="font-semibold text-amber-900 dark:text-amber-200">Backfill de movimentações em andamento</div>
            <div className="text-amber-800/80 dark:text-amber-300/80 mt-0.5">
              Estamos completando o histórico de movimentações além do limite de 9.900 do ADVBox. Os dados podem ficar incompletos por alguns minutos.
            </div>
          </div>
        </div>
      )}

      {/* KPIs do topo */}
      {isLoading && !data ? (
        <KPISkeleton count={3} />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <KPICard label="Total Sincronizado" value={totalGlobal.toLocaleString("pt-BR")} icon={<Briefcase className="w-4 h-4 text-muted-foreground" />} />
          <KPICard label="Ativos (página)" value={ativos.toLocaleString("pt-BR")} icon={<CheckCircle2 className="w-4 h-4 text-emerald-500" />} />
          <KPICard label="Encerrados (página)" value={inativos.toLocaleString("pt-BR")} icon={<XCircle className="w-4 h-4 text-muted-foreground" />} />
        </div>
      )}

      {/* Filtros */}
      <Card>
        <CardContent className="p-4">
          <div className="flex flex-wrap gap-3 items-end">
            <Input
              className="flex-1 min-w-[220px]"
              placeholder="Buscar por nº, nome ou cliente..."
              value={filters.search}
              onChange={(e) => setFilters({ search: e.target.value, page: 0 })}
            />
            <Input
              className="w-52"
              placeholder="Fase"
              value={filters.phase}
              onChange={(e) => setFilters({ phase: e.target.value, page: 0 })}
            />
            <Select
              value={filters.statusFilter}
              onValueChange={(v) => setFilters({ statusFilter: v as any, page: 0 })}
            >
              <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                <SelectItem value="active">Ativo</SelectItem>
                <SelectItem value="inactive">Inativo</SelectItem>
              </SelectContent>
            </Select>
            <Button onClick={() => refetch()}><Search className="w-4 h-4 mr-2" />Atualizar</Button>
          </div>
        </CardContent>
      </Card>

      {/* Tabela */}
      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-4"><TableSkeleton rows={8} cols={8} /></div>
          ) : error ? (
            <EmptyState
              icon={XCircle}
              title="Erro ao carregar processos"
              subtitle={(error as Error).message}
              onRetry={() => refetch()}
            />
          ) : lawsuits.length === 0 ? (
            <EmptyState
              icon={Briefcase}
              title="Nenhum processo encontrado"
              subtitle="Ajuste os filtros ou rode uma sincronização em Integrações → ADVBox."
            />
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nº Processo</TableHead>
                    <TableHead>Cliente(s)</TableHead>
                    <TableHead>Tipo</TableHead>
                    <TableHead>Fase</TableHead>
                    <TableHead>Responsável</TableHead>
                    <TableHead>Grupo</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {lawsuits.map((l) => (
                    <TableRow key={l.id} className="cursor-pointer hover:bg-muted/50" onClick={() => navigate(`/juridico/processos/${l.id}`)}>
                      <TableCell className="font-mono text-xs">{l.process_number || "—"}</TableCell>
                      <TableCell className="text-sm">{l.customers?.map((c: any) => c.name).join(", ") || "—"}</TableCell>
                      <TableCell><ProcessoStatusBadge status={l.type} /></TableCell>
                      <TableCell className="text-xs">{l.stage || "—"}</TableCell>
                      <TableCell className="text-xs">{l.responsible || "—"}</TableCell>
                      <TableCell className="text-xs">{l.group || "—"}</TableCell>
                      <TableCell>
                        <ProcessoStatusBadge status={l.status_closure ? "Encerrado" : "Ativo / Em andamento"} />
                      </TableCell>
                      <TableCell className="text-right">
                        <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); navigate(`/juridico/processos/${l.id}`); }}>
                          <Eye className="w-4 h-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <div className="flex items-center justify-between px-4 py-3 border-t">
                <span className="text-xs text-muted-foreground tabular-nums">
                  Página {filters.page + 1} · {lawsuits.length} de {totalCount.toLocaleString("pt-BR")}
                </span>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={filters.page === 0}
                    onClick={() => setFilters({ page: Math.max(0, filters.page - 1) })}
                  >Anterior</Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={(filters.page + 1) * PAGE_SIZE >= totalCount}
                    onClick={() => setFilters({ page: filters.page + 1 })}
                  >Próximo</Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
