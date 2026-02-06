import { useState, useMemo } from "react";
import { Scale, Plus, Search, Pencil, Trash2, Eye, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import ProcessoFormDialog from "@/components/juridico/ProcessoFormDialog";
import { useProcessos } from "@/hooks/useProcessos";
import { useUserRole } from "@/hooks/useUserRole";
import { TIPO_PROCESSO_LABELS, FASE_LABELS, STATUS_PROCESSO_LABELS } from "@/types/juridico";
import type { Processo, StatusProcesso, TipoProcesso } from "@/types/juridico";

const statusColors: Record<string, string> = {
  em_andamento: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300",
  suspenso: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300",
  encerrado: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300",
  arquivado: "bg-gray-100 text-gray-600 dark:bg-gray-800/30 dark:text-gray-400",
};

export default function JuridicoProcessos() {
  const { data: processos = [], isLoading, createProcesso, updateProcesso, deleteProcesso } = useProcessos();
  const { isAdmin } = useUserRole();
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [filterTipo, setFilterTipo] = useState<string>("all");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Processo | null>(null);
  const [viewItem, setViewItem] = useState<Processo | null>(null);

  const filtered = useMemo(() => {
    return processos.filter((p) => {
      const matchSearch = !search || p.titulo.toLowerCase().includes(search.toLowerCase()) || p.numero_processo.toLowerCase().includes(search.toLowerCase()) || (p.cliente_nome || "").toLowerCase().includes(search.toLowerCase());
      const matchStatus = filterStatus === "all" || p.status === filterStatus;
      const matchTipo = filterTipo === "all" || p.tipo === filterTipo;
      return matchSearch && matchStatus && matchTipo;
    });
  }, [processos, search, filterStatus, filterTipo]);

  const handleCreate = (values: Partial<Processo>) => {
    createProcesso.mutate(values, { onSuccess: () => setFormOpen(false) });
  };

  const handleUpdate = (values: Partial<Processo>) => {
    if (!editing) return;
    updateProcesso.mutate({ ...values, id: editing.id }, { onSuccess: () => { setEditing(null); } });
  };

  return (
    <div className="space-y-6 max-w-[1400px]">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-3">
            <Scale className="w-7 h-7 text-primary" />
            Processos
          </h1>
          <p className="text-sm text-muted-foreground mt-1">Gestão e acompanhamento de processos jurídicos</p>
        </div>
        <Button onClick={() => setFormOpen(true)}>
          <Plus className="w-4 h-4 mr-2" /> Novo Processo
        </Button>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar por título, número ou cliente..." className="pl-9" />
        </div>
        <Select value={filterStatus} onValueChange={setFilterStatus}>
          <SelectTrigger className="w-[180px]"><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os Status</SelectItem>
            {Object.entries(STATUS_PROCESSO_LABELS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={filterTipo} onValueChange={setFilterTipo}>
          <SelectTrigger className="w-[180px]"><SelectValue placeholder="Tipo" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os Tipos</SelectItem>
            {Object.entries(TIPO_PROCESSO_LABELS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {/* Table */}
      {isLoading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
          <Scale size={48} className="mb-4 opacity-30" />
          <p className="text-lg font-medium">Nenhum processo encontrado</p>
          <p className="text-sm mt-1">Clique em "Novo Processo" para cadastrar.</p>
        </div>
      ) : (
        <div className="border rounded-xl overflow-hidden bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Número</TableHead>
                <TableHead>Título</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Fase</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Cliente</TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="font-mono text-xs">{p.numero_processo}</TableCell>
                  <TableCell className="font-medium max-w-[200px] truncate">{p.titulo}</TableCell>
                  <TableCell><Badge variant="outline">{TIPO_PROCESSO_LABELS[p.tipo]}</Badge></TableCell>
                  <TableCell className="text-sm">{FASE_LABELS[p.fase]}</TableCell>
                  <TableCell><span className={`px-2 py-1 rounded-full text-xs font-medium ${statusColors[p.status] || ""}`}>{STATUS_PROCESSO_LABELS[p.status]}</span></TableCell>
                  <TableCell className="text-sm">{p.cliente_nome || "—"}</TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setViewItem(p)}><Eye className="w-4 h-4" /></Button>
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setEditing(p)}><Pencil className="w-4 h-4" /></Button>
                      {isAdmin && (
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive"><Trash2 className="w-4 h-4" /></Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Excluir Processo</AlertDialogTitle>
                              <AlertDialogDescription>Esta ação é irreversível. Deseja excluir "{p.titulo}"?</AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancelar</AlertDialogCancel>
                              <AlertDialogAction onClick={() => deleteProcesso.mutate(p.id)} className="bg-destructive text-destructive-foreground">Excluir</AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {/* View Dialog */}
      {viewItem && (
        <ProcessoDetailDialog processo={viewItem} open={!!viewItem} onOpenChange={() => setViewItem(null)} />
      )}

      {/* Create Dialog */}
      <ProcessoFormDialog open={formOpen} onOpenChange={setFormOpen} onSubmit={handleCreate} isLoading={createProcesso.isPending} />

      {/* Edit Dialog */}
      {editing && (
        <ProcessoFormDialog open={!!editing} onOpenChange={() => setEditing(null)} onSubmit={handleUpdate} isLoading={updateProcesso.isPending} initialData={editing} />
      )}
    </div>
  );
}

// Simple detail dialog
function ProcessoDetailDialog({ processo: p, open, onOpenChange }: { processo: Processo; open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="max-w-2xl">
        <AlertDialogHeader>
          <AlertDialogTitle className="font-display text-lg">{p.titulo}</AlertDialogTitle>
        </AlertDialogHeader>
        <div className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
          <div><span className="text-muted-foreground">Número:</span> <span className="font-mono">{p.numero_processo}</span></div>
          <div><span className="text-muted-foreground">Tipo:</span> {TIPO_PROCESSO_LABELS[p.tipo]}</div>
          <div><span className="text-muted-foreground">Fase:</span> {FASE_LABELS[p.fase]}</div>
          <div><span className="text-muted-foreground">Status:</span> {STATUS_PROCESSO_LABELS[p.status]}</div>
          <div><span className="text-muted-foreground">Cliente:</span> {p.cliente_nome || "—"}</div>
          <div><span className="text-muted-foreground">Tribunal:</span> {p.tribunal || "—"}</div>
          <div><span className="text-muted-foreground">Vara:</span> {p.vara || "—"}</div>
          <div><span className="text-muted-foreground">Comarca:</span> {p.comarca || "—"}</div>
          <div><span className="text-muted-foreground">Valor da Causa:</span> {p.valor_causa ? `R$ ${Number(p.valor_causa).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}` : "—"}</div>
          <div><span className="text-muted-foreground">Distribuição:</span> {p.data_distribuicao ? new Date(p.data_distribuicao).toLocaleDateString("pt-BR") : "—"}</div>
          {p.descricao && <div className="col-span-2"><span className="text-muted-foreground">Descrição:</span><p className="mt-1">{p.descricao}</p></div>}
          {p.observacoes && <div className="col-span-2"><span className="text-muted-foreground">Observações:</span><p className="mt-1">{p.observacoes}</p></div>}
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel>Fechar</AlertDialogCancel>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
