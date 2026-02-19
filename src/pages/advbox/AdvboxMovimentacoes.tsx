import { useState } from "react";
import { Activity, Loader2, Search, ChevronDown, ChevronRight } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { useAdvboxLastMovements } from "@/hooks/useAdvbox";
import ExportButtons from "@/components/advbox/ExportButtons";
import type { ExportColumn } from "@/lib/export-utils";

const exportColumns: ExportColumn[] = [
  { key: "date", label: "Data" },
  { key: "title", label: "Título", format: (v, r) => v || r.description || r.text || "Movimentação" },
  { key: "process_number", label: "Nº Processo" },
  { key: "header", label: "Tribunal" },
  { key: "protocol", label: "Protocolo" },
  { key: "customers", label: "Cliente(s)", format: (v) => Array.isArray(v) ? v.map((c: any) => c.name || c).join(", ") : v || "—" },
  { key: "content", label: "Conteúdo" },
];

export default function AdvboxMovimentacoes() {
  const [searchProcess, setSearchProcess] = useState("");
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const { data, isLoading, error } = useAdvboxLastMovements();
  const movements: any[] = data?.data || data || [];

  const filtered = movements.filter((m: any) => {
    if (!searchProcess.trim()) return true;
    return (m.process_number || "").toLowerCase().includes(searchProcess.toLowerCase());
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-3">
            <Activity className="w-7 h-7 text-primary" />
            Últimas Movimentações ADVBOX
          </h1>
          <p className="text-sm text-muted-foreground mt-1">Movimentações processuais recentes do escritório</p>
        </div>
        <ExportButtons data={filtered} columns={exportColumns} filename="movimentacoes-advbox" title="Movimentações ADVBOX" />
      </div>

      <Card>
        <CardContent className="p-4">
          <div className="flex flex-wrap gap-3 items-end">
            <Input className="w-60" placeholder="Filtrar por nº do processo..." value={searchProcess} onChange={(e) => setSearchProcess(e.target.value)} />
            <Badge variant="secondary">{filtered.length} movimentação(ões)</Badge>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>
          ) : error ? (
            <div className="text-center py-12 text-destructive text-sm">{(error as Error).message}</div>
          ) : filtered.length === 0 ? (
            <p className="text-center text-muted-foreground py-8 text-sm">Nenhuma movimentação encontrada</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-8"></TableHead>
                  <TableHead>Data</TableHead>
                  <TableHead>Título</TableHead>
                  <TableHead>Nº Processo</TableHead>
                  <TableHead>Tribunal</TableHead>
                  <TableHead>Cliente(s)</TableHead>
                  <TableHead>Protocolo</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((m: any, i: number) => {
                  const id = m.id || i;
                  const isExpanded = expandedId === id;
                  const customers = Array.isArray(m.customers) ? m.customers.map((c: any) => c.name || c).join(", ") : "";
                  return (
                    <>
                      <TableRow key={id} className="cursor-pointer hover:bg-muted/50" onClick={() => setExpandedId(isExpanded ? null : id)}>
                        <TableCell className="px-2">
                          {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                        </TableCell>
                        <TableCell className="text-xs whitespace-nowrap">{m.date || m.created_at || "—"}</TableCell>
                        <TableCell className="text-sm font-medium">{m.title || m.description || m.text || "Movimentação"}</TableCell>
                        <TableCell className="font-mono text-xs">{m.process_number || "—"}</TableCell>
                        <TableCell className="text-xs">{m.header || m.court || "—"}</TableCell>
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
          )}
        </CardContent>
      </Card>
    </div>
  );
}
