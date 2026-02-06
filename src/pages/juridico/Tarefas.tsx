import { useState, useMemo } from "react";
import { CheckSquare, Plus, Search, Pencil, Trash2, Loader2, AlertTriangle, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent } from "@/components/ui/card";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import TarefaFormDialog from "@/components/juridico/TarefaFormDialog";
import { useTarefas } from "@/hooks/useTarefas";
import { useProcessos } from "@/hooks/useProcessos";
import { useUserRole } from "@/hooks/useUserRole";
import { STATUS_TAREFA_LABELS, PRIORIDADE_LABELS } from "@/types/juridico";
import type { TarefaProcessual, StatusTarefa, PrioridadeTarefa } from "@/types/juridico";
import { differenceInDays, parseISO } from "date-fns";

const prioridadeColors: Record<string, string> = {
  baixa: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300",
  normal: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300",
  alta: "bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300",
  urgente: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300",
};

const statusColors: Record<string, string> = {
  pendente: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300",
  em_andamento: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300",
  concluida: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300",
  cancelada: "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400",
};

function getUrgencyLabel(prazo: string | null): { label: string; className: string } | null {
  if (!prazo) return null;
  const days = differenceInDays(parseISO(prazo), new Date());
  if (days < 0) return { label: "Atrasada", className: "bg-red-600 text-white" };
  if (days <= 3) return { label: "Urgente", className: "bg-red-500 text-white" };
  if (days <= 7) return { label: `${days}d restantes`, className: "bg-orange-500 text-white" };
  return null;
}

export default function JuridicoTarefas() {
  const { data: tarefas = [], isLoading, createTarefa, updateTarefa, deleteTarefa } = useTarefas();
  const { data: processos = [] } = useProcessos();
  const { isAdmin } = useUserRole();
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [filterPrioridade, setFilterPrioridade] = useState<string>("all");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<TarefaProcessual | null>(null);

  const filtered = useMemo(() => {
    return tarefas.filter((t) => {
      const matchSearch = !search || t.titulo.toLowerCase().includes(search.toLowerCase());
      const matchStatus = filterStatus === "all" || t.status === filterStatus;
      const matchPri = filterPrioridade === "all" || t.prioridade === filterPrioridade;
      return matchSearch && matchStatus && matchPri;
    });
  }, [tarefas, search, filterStatus, filterPrioridade]);

  // KPIs
  const pendentes = tarefas.filter((t) => t.status === "pendente").length;
  const urgentes = tarefas.filter((t) => {
    if (!t.prazo || t.status === "concluida" || t.status === "cancelada") return false;
    return differenceInDays(parseISO(t.prazo), new Date()) <= 3;
  }).length;
  const concluidas = tarefas.filter((t) => t.status === "concluida").length;

  const handleCreate = (values: Partial<TarefaProcessual>) => {
    createTarefa.mutate(values, { onSuccess: () => setFormOpen(false) });
  };

  const handleUpdate = (values: Partial<TarefaProcessual>) => {
    if (!editing) return;
    updateTarefa.mutate({ ...values, id: editing.id }, { onSuccess: () => setEditing(null) });
  };

  const toggleStatus = (tarefa: TarefaProcessual) => {
    const newStatus: StatusTarefa = tarefa.status === "concluida" ? "pendente" : "concluida";
    updateTarefa.mutate({
      id: tarefa.id,
      status: newStatus,
      data_conclusao: newStatus === "concluida" ? new Date().toISOString() : null,
    });
  };

  return (
    <div className="space-y-6 max-w-[1400px]">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-3">
            <CheckSquare className="w-7 h-7 text-primary" />
            Tarefas Processuais
          </h1>
          <p className="text-sm text-muted-foreground mt-1">Gestão inteligente de tarefas e atribuições</p>
        </div>
        <Button onClick={() => setFormOpen(true)}>
          <Plus className="w-4 h-4 mr-2" /> Nova Tarefa
        </Button>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card><CardContent className="p-4 flex items-center gap-3">
          <div className="p-2 rounded-lg bg-yellow-100 dark:bg-yellow-900/30"><Clock className="w-5 h-5 text-yellow-600" /></div>
          <div><p className="text-2xl font-bold font-display">{pendentes}</p><p className="text-xs text-muted-foreground">Pendentes</p></div>
        </CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-3">
          <div className="p-2 rounded-lg bg-red-100 dark:bg-red-900/30"><AlertTriangle className="w-5 h-5 text-red-600" /></div>
          <div><p className="text-2xl font-bold font-display">{urgentes}</p><p className="text-xs text-muted-foreground">Urgentes / Atrasadas</p></div>
        </CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-3">
          <div className="p-2 rounded-lg bg-green-100 dark:bg-green-900/30"><CheckSquare className="w-5 h-5 text-green-600" /></div>
          <div><p className="text-2xl font-bold font-display">{concluidas}</p><p className="text-xs text-muted-foreground">Concluídas</p></div>
        </CardContent></Card>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar tarefas..." className="pl-9" />
        </div>
        <Select value={filterStatus} onValueChange={setFilterStatus}>
          <SelectTrigger className="w-[170px]"><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos</SelectItem>
            {Object.entries(STATUS_TAREFA_LABELS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={filterPrioridade} onValueChange={setFilterPrioridade}>
          <SelectTrigger className="w-[170px]"><SelectValue placeholder="Prioridade" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas</SelectItem>
            {Object.entries(PRIORIDADE_LABELS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {/* Tasks list */}
      {isLoading ? (
        <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
          <CheckSquare size={48} className="mb-4 opacity-30" />
          <p className="text-lg font-medium">Nenhuma tarefa encontrada</p>
          <p className="text-sm mt-1">Clique em "Nova Tarefa" para criar.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((t) => {
            const urgency = getUrgencyLabel(t.prazo);
            return (
              <Card key={t.id} className={`transition-all ${t.status === "concluida" ? "opacity-60" : ""}`}>
                <CardContent className="p-4 flex items-center gap-4">
                  <button onClick={() => toggleStatus(t)} className={`w-5 h-5 rounded border-2 flex items-center justify-center shrink-0 transition-colors ${t.status === "concluida" ? "bg-green-500 border-green-500 text-white" : "border-border hover:border-primary"}`}>
                    {t.status === "concluida" && <CheckSquare className="w-3 h-3" />}
                  </button>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`font-medium text-sm ${t.status === "concluida" ? "line-through" : ""}`}>{t.titulo}</span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${prioridadeColors[t.prioridade]}`}>{PRIORIDADE_LABELS[t.prioridade]}</span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${statusColors[t.status]}`}>{STATUS_TAREFA_LABELS[t.status]}</span>
                      {urgency && <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${urgency.className}`}>{urgency.label}</span>}
                    </div>
                    <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                      {t.processo && <span>📁 {t.processo.numero_processo}</span>}
                      {t.prazo && <span>📅 {new Date(t.prazo).toLocaleDateString("pt-BR")}</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setEditing(t)}><Pencil className="w-4 h-4" /></Button>
                    {isAdmin && (
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive"><Trash2 className="w-4 h-4" /></Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Excluir Tarefa</AlertDialogTitle>
                            <AlertDialogDescription>Deseja excluir "{t.titulo}"?</AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancelar</AlertDialogCancel>
                            <AlertDialogAction onClick={() => deleteTarefa.mutate(t.id)} className="bg-destructive text-destructive-foreground">Excluir</AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <TarefaFormDialog open={formOpen} onOpenChange={setFormOpen} onSubmit={handleCreate} isLoading={createTarefa.isPending} processos={processos} />
      {editing && <TarefaFormDialog open={!!editing} onOpenChange={() => setEditing(null)} onSubmit={handleUpdate} isLoading={updateTarefa.isPending} initialData={editing} processos={processos} />}
    </div>
  );
}
