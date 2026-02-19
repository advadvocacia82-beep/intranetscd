import { useState } from "react";
import { Scale, Search, Loader2, Eye } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAdvboxLawsuits } from "@/hooks/useAdvbox";
import { useNavigate } from "react-router-dom";
import ExportButtons from "@/components/advbox/ExportButtons";
import type { ExportColumn } from "@/lib/export-utils";

const exportColumns: ExportColumn[] = [
  { key: "process_number", label: "Nº Processo" },
  { key: "customers", label: "Cliente(s)", format: (v) => v?.map((c: any) => c.name).join(", ") || "—" },
  { key: "type", label: "Tipo" },
  { key: "stage", label: "Fase" },
  { key: "responsible", label: "Responsável" },
  { key: "group", label: "Grupo" },
  { key: "status_closure", label: "Status", format: (v) => v ? "Inativo" : "Ativo" },
];

export default function AdvboxProcessos() {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [processNumber, setProcessNumber] = useState("");
  const [responsible, setResponsible] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [offset, setOffset] = useState(0);

  const params: Record<string, string> = { offset: String(offset) };
  if (search.trim()) params.name = search.trim();
  if (processNumber.trim()) params.process_number = processNumber.trim();
  if (responsible.trim()) params.responsible = responsible.trim();

  const { data, isLoading, error } = useAdvboxLawsuits(params);
  const allLawsuits = data?.data || [];
  const totalCount = data?.totalCount || 0;

  const lawsuits = statusFilter === "all"
    ? allLawsuits
    : allLawsuits.filter((l: any) =>
        statusFilter === "active" ? !l.status_closure : !!l.status_closure
      );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-3">
            <Scale className="w-7 h-7 text-primary" />
            Processos ADVBOX
          </h1>
          <p className="text-sm text-muted-foreground mt-1">Consulte os processos judiciais do ADVBOX</p>
        </div>
        <ExportButtons data={lawsuits} columns={exportColumns} filename="processos-advbox" title="Processos ADVBOX" />
      </div>

      <Card>
        <CardContent className="p-4">
          <div className="flex flex-wrap gap-3 items-end">
            <Input className="flex-1 min-w-[180px]" placeholder="Nome do cliente..." value={search} onChange={(e) => setSearch(e.target.value)} />
            <Input className="w-52" placeholder="Nº do processo" value={processNumber} onChange={(e) => setProcessNumber(e.target.value)} />
            <Input className="w-40" placeholder="Responsável" value={responsible} onChange={(e) => setResponsible(e.target.value)} />
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                <SelectItem value="active">Ativo</SelectItem>
                <SelectItem value="inactive">Inativo</SelectItem>
              </SelectContent>
            </Select>
            <Button onClick={() => setOffset(0)}><Search className="w-4 h-4 mr-2" />Buscar</Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex items-center justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>
          ) : error ? (
            <div className="text-center py-12 text-destructive text-sm">{(error as Error).message}</div>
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
                  {lawsuits.length === 0 ? (
                    <TableRow><TableCell colSpan={8} className="text-center text-muted-foreground py-8">Nenhum processo encontrado</TableCell></TableRow>
                  ) : lawsuits.map((l: any) => (
                    <TableRow key={l.id} className="cursor-pointer hover:bg-muted/50" onClick={() => navigate(`/advbox/processos/${l.id}`)}>
                      <TableCell className="font-mono text-xs">{l.process_number || "—"}</TableCell>
                      <TableCell className="text-sm">{l.customers?.map((c: any) => c.name).join(", ") || "—"}</TableCell>
                      <TableCell><Badge variant="outline" className="text-[10px]">{l.type || "—"}</Badge></TableCell>
                      <TableCell className="text-xs">{l.stage || "—"}</TableCell>
                      <TableCell className="text-xs">{l.responsible || "—"}</TableCell>
                      <TableCell className="text-xs">{l.group || "—"}</TableCell>
                      <TableCell>
                        <Badge variant={l.status_closure ? "secondary" : "default"} className="text-[10px]">
                          {l.status_closure ? "Inativo" : "Ativo"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); navigate(`/advbox/processos/${l.id}`); }}>
                          <Eye className="w-4 h-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <div className="flex items-center justify-between px-4 py-3 border-t">
                <span className="text-xs text-muted-foreground">{totalCount} processo(s)</span>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - 50))}>Anterior</Button>
                  <Button size="sm" variant="outline" disabled={offset + 50 >= totalCount} onClick={() => setOffset(offset + 50)}>Próximo</Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
