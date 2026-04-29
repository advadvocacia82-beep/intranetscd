import { useState } from "react";
import { Activity, Search, ChevronDown, ChevronRight, History, XCircle } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { useAdvboxMovementsLocal, useAdvboxDashboardCache } from "@/hooks/useAdvboxLocal";
import { mapAdvboxMovement } from "@/lib/advboxLocalAdapter";
import ExportButtons from "@/components/advbox/ExportButtons";
import type { ExportColumn } from "@/lib/export-utils";
import { formatRelativeTime } from "@/lib/dateUtils";
import { KPICard } from "@/components/advbox/KPICard";
import { KPISkeleton, TableSkeleton } from "@/components/advbox/AdvboxSkeletons";
import { EmptyState } from "@/components/advbox/EmptyState";
import { usePersistedFilters } from "@/hooks/usePersistedFilters";

const exportColumns: ExportColumn[] = [
  { key: "date", label: "Data" },
  { key: "title", label: "Título", format: (v, r) => v || r.description || r.text || "Movimentação" },
  { key: "process_number", label: "Nº Processo" },
  { key: "header", label: "Tribunal" },
  { key: "protocol", label: "Protocolo" },
  { key: "customers", label: "Cliente(s)", format: (v) => Array.isArray(v) ? v.map((c: any) => c.name || c).join(", ") : v || "—" },
  { key: "content", label: "Conteúdo" },
];

const PAGE_SIZE = 50;

export default function AdvboxMovimentacoes() {
  const cache = useAdvboxDashboardCache();
  const { filters, setFilters } = usePersistedFilters("advbox-movimentacoes", {
    search: "",
    page: 0,
    dateStart: "",
    dateEnd: "",
  });
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const { data, isLoading, error, refetch } = useAdvboxMovementsLocal({
    page: filters.page,
    pageSize: PAGE_SIZE,
    dateStart: filters.dateStart || undefined,
    dateEnd: filters.dateEnd || undefined,
  });

  const allRows = (data?.data ?? []).map(mapAdvboxMovement);
  // Filtro de busca client-side (em cima da página) — mantém UX rápida
  const movements = filters.search.trim()
    ? allRows.filter((m) => (m.process_number || "").toLowerCase().includes(filters.search.toLowerCase()))
    : allRows;

  const totalCount = data?.total ?? 0;
  const totalGlobal = cache.data?.movements_count ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-3">
            <Activity className="w-7 h-7 text-primary" />
            Últimas Movimentações
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground border border-border rounded px-1.5 py-0.5 ml-2">via ADVBox</span>
          </h1>
          <p className="text-sm text-muted-foreground mt-1">Movimentações processuais sincronizadas localmente · 50/pág.</p>
        </div>
        <ExportButtons data={movements} columns={exportColumns} filename="movimentacoes-advbox" title="Movimentações ADVBOX" />
      </div>

      {isLoading && !data ? (
        <KPISkeleton count={2} />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <KPICard label="Total Sincronizado" value={totalGlobal.toLocaleString("pt-BR")} icon={<History className="w-4 h-4 text-muted-foreground" />} />
          <KPICard label="No Período" value={totalCount.toLocaleString("pt-BR")} icon={<Search className="w-4 h-4 text-muted-foreground" />} />
        </div>
      )}

      <Card>
        <CardContent className="p-4">
          <div className="flex flex-wrap gap-3 items-end">
            <Input
              className="w-64"
              placeholder="Filtrar por nº do processo..."
              value={filters.search}
              onChange={(e) => setFilters({ search: e.target.value })}
            />
            <Input className="w-40" type="date" value={filters.dateStart} onChange={(e) => setFilters({ dateStart: e.target.value, page: 0 })} />
            <Input className="w-40" type="date" value={filters.dateEnd} onChange={(e) => setFilters({ dateEnd: e.target.value, page: 0 })} />
            <Badge variant="secondary" className="ml-auto">{movements.length} resultado(s) na página</Badge>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-4"><TableSkeleton rows={10} cols={7} /></div>
          ) : error ? (
            <EmptyState icon={XCircle} title="Erro ao carregar movimentações" subtitle={(error as Error).message} onRetry={() => refetch()} />
          ) : movements.length === 0 ? (
            <EmptyState icon={Activity} title="Nenhuma movimentação encontrada" subtitle="Ajuste o filtro ou rode uma sincronização em Integrações → ADVBox." />
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-8"></TableHead>
                    <TableHead>Quando</TableHead>
                    <TableHead>Título</TableHead>
                    <TableHead>Nº Processo</TableHead>
                    <TableHead>Tribunal</TableHead>
                    <TableHead>Cliente(s)</TableHead>
                    <TableHead>Protocolo</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {movements.map((m) => {
                    const id = String(m.id);
                    const isExpanded = expandedId === id;
                    const customers = Array.isArray(m.customers) ? m.customers.map((c: any) => c.name || c).join(", ") : (typeof m.customers === "string" ? m.customers : "");
                    return (
                      <>
                        <TableRow key={id} className="cursor-pointer hover:bg-muted/50" onClick={() => setExpandedId(isExpanded ? null : id)}>
                          <TableCell className="px-2">
                            {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                          </TableCell>
                          <TableCell className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">{formatRelativeTime(m.date)}</TableCell>
                          <TableCell className="text-sm font-medium">{m.title || m.description || m.text || "Movimentação"}</TableCell>
                          <TableCell className="font-mono text-xs">{m.process_number || "—"}</TableCell>
                          <TableCell className="text-xs">{m.header || "—"}</TableCell>
                          <TableCell className="text-xs">{customers || "—"}</TableCell>
                          <TableCell className="text-xs">{m.protocol || "—"}</TableCell>
                        </TableRow>
                        {isExpanded && (
                          <TableRow key={`${id}-detail`}>
                            <TableCell colSpan={7} className="bg-muted/30 p-4">
                              <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-sm">
                                {m.type && <div><span className="text-muted-foreground">Tipo:</span> {m.type}</div>}
                                {m.stage && <div><span className="text-muted-foreground">Fase:</span> {m.stage}</div>}
                                {m.responsible && <div><span className="text-muted-foreground">Responsável:</span> {m.responsible}</div>}
                                {m.group && <div><span className="text-muted-foreground">Grupo:</span> {m.group}</div>}
                                {m.lawsuit_id && <div><span className="text-muted-foreground">ID Processo:</span> {m.lawsuit_id}</div>}
                                {m.date && <div><span className="text-muted-foreground">Data exata:</span> {new Date(m.date).toLocaleString("pt-BR")}</div>}
                              </div>
                              {m.content && (
                                <div className="mt-3 text-sm">
                                  <span className="text-muted-foreground">Conteúdo:</span>
                                  <p className="mt-1 whitespace-pre-wrap">{m.content}</p>
                                </div>
                              )}
                            </TableCell>
                          </TableRow>
                        )}
                      </>
                    );
                  })}
                </TableBody>
              </Table>
              <div className="flex items-center justify-between px-4 py-3 border-t">
                <span className="text-xs text-muted-foreground tabular-nums">
                  Página {filters.page + 1} · {movements.length} de {totalCount.toLocaleString("pt-BR")}
                </span>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" disabled={filters.page === 0} onClick={() => setFilters({ page: Math.max(0, filters.page - 1) })}>Anterior</Button>
                  <Button size="sm" variant="outline" disabled={(filters.page + 1) * PAGE_SIZE >= totalCount} onClick={() => setFilters({ page: filters.page + 1 })}>Próximo</Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
