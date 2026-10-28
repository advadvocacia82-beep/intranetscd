import { useState } from "react";
import SentencasVinculadas from "@/components/sentencas/SentencasVinculadas";
import { Users, Search, Eye, Phone, Mail, MapPin, XCircle } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { useAdvboxClientsLocal, useAdvboxDashboardCache } from "@/hooks/useAdvboxLocal";
import { mapAdvboxClient } from "@/lib/advboxLocalAdapter";
import ExportButtons from "@/components/advbox/ExportButtons";
import type { ExportColumn } from "@/lib/export-utils";
import { KPICard } from "@/components/advbox/KPICard";
import { EmptyState } from "@/components/advbox/EmptyState";
import { TableSkeleton, KPISkeleton } from "@/components/advbox/AdvboxSkeletons";
import { usePersistedFilters } from "@/hooks/usePersistedFilters";

const exportColumns: ExportColumn[] = [
  { key: "name", label: "Nome" },
  { key: "identification", label: "CPF/CNPJ" },
  { key: "email", label: "E-mail" },
  { key: "cellphone", label: "Telefone", format: (v, r) => v || r.phone || "—" },
  { key: "city", label: "Cidade" },
  { key: "state", label: "UF" },
];

const PAGE_SIZE = 50;

export default function AdvboxClientes() {
  const cache = useAdvboxDashboardCache();
  const { filters, setFilters } = usePersistedFilters("advbox-clientes", {
    search: "",
    page: 0,
  });
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const { data, isLoading, error, refetch } = useAdvboxClientsLocal({
    search: filters.search || undefined,
    page: filters.page,
    pageSize: PAGE_SIZE,
  });

  const customers = (data?.data ?? []).map(mapAdvboxClient);
  const totalCount = data?.total ?? 0;
  const totalGlobal = cache.data?.clients_count ?? 0;

  const detail = customers.find((c) => c.id === selectedId);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-3">
            <Users className="w-7 h-7 text-primary" />
            Clientes
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground border border-border rounded px-1.5 py-0.5 ml-2">via ADVBox</span>
          </h1>
          <p className="text-sm text-muted-foreground mt-1">Contatos sincronizados localmente · 50/pág.</p>
        </div>
        <ExportButtons data={customers} columns={exportColumns} filename="clientes-advbox" title="Clientes ADVBOX" />
      </div>

      {isLoading && !data ? (
        <KPISkeleton count={2} />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <KPICard label="Total Sincronizado" value={totalGlobal.toLocaleString("pt-BR")} icon={<Users className="w-4 h-4 text-muted-foreground" />} />
          <KPICard label="Resultados (filtro)" value={totalCount.toLocaleString("pt-BR")} icon={<Search className="w-4 h-4 text-muted-foreground" />} />
        </div>
      )}

      <Card>
        <CardContent className="p-4">
          <div className="flex flex-wrap gap-3 items-end">
            <Input
              className="flex-1 min-w-[260px]"
              placeholder="Buscar por nome, CPF/CNPJ ou e-mail..."
              value={filters.search}
              onChange={(e) => setFilters({ search: e.target.value, page: 0 })}
            />
            <Button onClick={() => refetch()}><Search className="w-4 h-4 mr-2" />Atualizar</Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-4"><TableSkeleton rows={8} cols={7} /></div>
          ) : error ? (
            <EmptyState icon={XCircle} title="Erro ao carregar clientes" subtitle={(error as Error).message} onRetry={() => refetch()} />
          ) : customers.length === 0 ? (
            <EmptyState icon={Users} title="Nenhum cliente encontrado" subtitle="Ajuste o filtro ou rode uma sincronização em Integrações → ADVBox." />
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nome</TableHead>
                    <TableHead>CPF/CNPJ</TableHead>
                    <TableHead>E-mail</TableHead>
                    <TableHead>Telefone</TableHead>
                    <TableHead>Cidade</TableHead>
                    <TableHead>UF</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {customers.map((c) => (
                    <TableRow key={c.id} className="cursor-pointer hover:bg-muted/50" onClick={() => setSelectedId(c.id)}>
                      <TableCell className="font-medium">{c.name}</TableCell>
                      <TableCell className="text-xs font-mono">{c.identification || "—"}</TableCell>
                      <TableCell className="text-xs">{c.email || "—"}</TableCell>
                      <TableCell className="text-xs">{c.cellphone || c.phone || "—"}</TableCell>
                      <TableCell className="text-xs">{c.city || "—"}</TableCell>
                      <TableCell><Badge variant="outline" className="text-[10px]">{c.state || "—"}</Badge></TableCell>
                      <TableCell className="text-right">
                        <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); setSelectedId(c.id); }}><Eye className="w-4 h-4" /></Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <div className="flex items-center justify-between px-4 py-3 border-t">
                <span className="text-xs text-muted-foreground tabular-nums">
                  Página {filters.page + 1} · {customers.length} de {totalCount.toLocaleString("pt-BR")}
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

      <Dialog open={!!selectedId} onOpenChange={(o) => !o && setSelectedId(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Detalhes do Cliente</DialogTitle></DialogHeader>
          {detail ? (
            <div className="space-y-4">
              <h3 className="font-semibold text-lg">{detail.name}</h3>
              <SentencasVinculadas cliente={detail.id} />
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="flex items-center gap-2 text-muted-foreground"><Mail className="w-4 h-4" />{detail.email || "—"}</div>
                <div className="flex items-center gap-2 text-muted-foreground"><Phone className="w-4 h-4" />{detail.cellphone || detail.phone || "—"}</div>
                <div className="flex items-center gap-2 text-muted-foreground col-span-2">
                  <MapPin className="w-4 h-4" />
                  {[detail.street, detail.region, detail.city, detail.state].filter(Boolean).join(", ") || "—"}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div><span className="text-muted-foreground">CPF/CNPJ:</span> {detail.identification || "—"}</div>
                <div><span className="text-muted-foreground">Nascimento:</span> {detail.birthdate || "—"}</div>
                <div><span className="text-muted-foreground">Gênero:</span> {detail.gender || "—"}</div>
                <div><span className="text-muted-foreground">Estado Civil:</span> {detail.civil_status || "—"}</div>
                <div><span className="text-muted-foreground">Profissão:</span> {detail.occupation || "—"}</div>
                <div><span className="text-muted-foreground">Origem:</span> {detail.origin || "—"}</div>
              </div>
              {detail.notes && (
                <div className="text-sm"><span className="text-muted-foreground">Observações:</span><p className="mt-1">{detail.notes}</p></div>
              )}
              {Array.isArray(detail.lawsuits) && detail.lawsuits.length > 0 && (
                <div>
                  <span className="text-sm text-muted-foreground">Processos vinculados:</span>
                  <div className="mt-1 space-y-1">
                    {detail.lawsuits.map((l: any) => (
                      <Badge key={l.lawsuit_id} variant="secondary" className="mr-1 text-xs">{l.process_number || `ID ${l.lawsuit_id}`}</Badge>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
