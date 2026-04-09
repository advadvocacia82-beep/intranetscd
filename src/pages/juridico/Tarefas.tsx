import { useState, useMemo } from "react";
import { CheckSquare, Plus, Search, Pencil, Trash2, Loader2, AlertTriangle, Clock, Globe, Database, MapPin, MessageSquare, User, Calendar, Send, Filter } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import TarefaFormDialog from "@/components/juridico/TarefaFormDialog";
import { useTarefas } from "@/hooks/useTarefas";
import { useProcessos } from "@/hooks/useProcessos";
import { useUserRole } from "@/hooks/useUserRole";
import { useAdvboxAllHistory } from "@/hooks/useAdvbox";
import { useColaboradoresAdvbox } from "@/hooks/useColaboradoresAdvbox";
import { STATUS_TAREFA_LABELS, PRIORIDADE_LABELS } from "@/types/juridico";
import type { TarefaProcessual, StatusTarefa } from "@/types/juridico";
import { differenceInDays, parseISO, format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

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

async function sendWhatsAppNotification(phone: string, message: string) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error("Não autenticado");
  
  const projectId = import.meta.env.VITE_SUPABASE_PROJECT_ID;
  const res = await fetch(`https://${projectId}.supabase.co/functions/v1/zapi-send-message`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      "Content-Type": "application/json",
      apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
    },
    body: JSON.stringify({
      phone,
      content: message,
      messageType: "text",
    }),
  });
  if (!res.ok) throw new Error("Falha ao enviar mensagem");
  return res.json();
}

export default function JuridicoTarefas() {
  const { data: tarefas = [], isLoading, createTarefa, updateTarefa, deleteTarefa } = useTarefas();
  const { data: processos = [] } = useProcessos();
  const { isAdmin } = useUserRole();
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [filterPrioridade, setFilterPrioridade] = useState<string>("all");
  const [advboxStatusFilter, setAdvboxStatusFilter] = useState<string>("all");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<TarefaProcessual | null>(null);
  const [activeTab, setActiveTab] = useState("advbox");
  const [selectedAdvboxTask, setSelectedAdvboxTask] = useState<any>(null);
  const [sendingNotification, setSendingNotification] = useState(false);

  // Colaboradores for WhatsApp notification
  const { data: colaboradores = [] } = useColaboradoresAdvbox();

  // ADVBOX history — use status filter
  const statusParam = advboxStatusFilter === "pending" ? "pending" : advboxStatusFilter === "completed" ? "completed" : undefined;
  const { data: allHistory = [], isLoading: advboxLoading } = useAdvboxAllHistory(statusParam);

  const advboxTarefas = useMemo(() => {
    return (allHistory as any[])
      .filter((h: any) => h.task)
      .sort((a: any, b: any) => (b.start || b.created_at || "").localeCompare(a.start || a.created_at || ""))
      .filter((h: any) => {
        if (!search) return true;
        const text = search.toLowerCase();
        return (h.task || "").toLowerCase().includes(text) ||
               (h.process_number || "").toLowerCase().includes(text) ||
               (h.responsible || "").toLowerCase().includes(text) ||
               (h.author || "").toLowerCase().includes(text) ||
               (h.customers_display || "").toLowerCase().includes(text) ||
               (h.comments || "").toLowerCase().includes(text);
      });
  }, [allHistory, search]);

  const filtered = useMemo(() => {
    return tarefas.filter((t) => {
      const matchSearch = !search || t.titulo.toLowerCase().includes(search.toLowerCase());
      const matchStatus = filterStatus === "all" || t.status === filterStatus;
      const matchPri = filterPrioridade === "all" || t.prioridade === filterPrioridade;
      return matchSearch && matchStatus && matchPri;
    });
  }, [tarefas, search, filterStatus, filterPrioridade]);

  // KPIs
  const advboxWithDeadline = advboxTarefas.filter((t: any) => t.date_deadline).length;
  const advboxOverdue = advboxTarefas.filter((t: any) => {
    if (!t.date_deadline) return false;
    return differenceInDays(parseISO(t.date_deadline), new Date()) < 0;
  }).length;
  const pendentes = tarefas.filter((t) => t.status === "pendente").length;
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

  // Send WhatsApp notification to the responsible collaborator
  const handleNotifyResponsible = async (task: any) => {
    if (!task.responsible) {
      toast.error("Tarefa sem responsável definido");
      return;
    }

    // Find collaborator by name match
    const collab = colaboradores.find(
      (c) => c.nome && task.responsible && c.nome.toLowerCase().includes(task.responsible.toLowerCase())
    );

    if (!collab?.whatsapp) {
      toast.error(`Colaborador "${task.responsible}" não encontrado ou sem WhatsApp cadastrado. Cadastre o WhatsApp na aba Colaboradores.`);
      return;
    }

    setSendingNotification(true);
    try {
      const message = `📋 *Nova Tarefa Atribuída*\n\n` +
        `*Tarefa:* ${task.task || "Sem título"}\n` +
        `*Processo:* ${task.process_number || "N/A"}\n` +
        `*Cliente:* ${task.customers_display || "N/A"}\n` +
        (task.date_deadline ? `*Prazo:* ${format(parseISO(task.date_deadline), "dd/MM/yyyy")}\n` : "") +
        (task.comments ? `\n*Observações:*\n${task.comments}\n` : "") +
        (task.local ? `*Local:* ${task.local}\n` : "") +
        `\n_Enviado pelo sistema intranet_`;

      await sendWhatsAppNotification(collab.whatsapp, message);
      toast.success(`Notificação enviada para ${collab.nome} (${collab.whatsapp})`);
    } catch (err: any) {
      toast.error(err.message || "Erro ao enviar notificação");
    } finally {
      setSendingNotification(false);
    }
  };

  return (
    <div className="space-y-6 max-w-[1400px]">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-3">
            <CheckSquare className="w-7 h-7 text-primary" />
            Tarefas
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Todas as tarefas e seus prazos — dados reais da ADVBOX
          </p>
        </div>
        <Button onClick={() => setFormOpen(true)}>
          <Plus className="w-4 h-4 mr-2" /> Nova Tarefa
        </Button>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <Card><CardContent className="p-4 flex items-center gap-3">
          <div className="p-2 rounded-lg bg-primary/10"><Globe className="w-5 h-5 text-primary" /></div>
          <div><p className="text-2xl font-bold font-display">{advboxTarefas.length}</p><p className="text-xs text-muted-foreground">Tarefas ADVBOX</p></div>
        </CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-3">
          <div className="p-2 rounded-lg bg-orange-100 dark:bg-orange-900/30"><Calendar className="w-5 h-5 text-orange-600" /></div>
          <div><p className="text-2xl font-bold font-display">{advboxWithDeadline}</p><p className="text-xs text-muted-foreground">Com Prazo</p></div>
        </CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-3">
          <div className="p-2 rounded-lg bg-red-100 dark:bg-red-900/30"><AlertTriangle className="w-5 h-5 text-red-600" /></div>
          <div><p className="text-2xl font-bold font-display">{advboxOverdue}</p><p className="text-xs text-muted-foreground">Atrasadas</p></div>
        </CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-3">
          <div className="p-2 rounded-lg bg-green-100 dark:bg-green-900/30"><CheckSquare className="w-5 h-5 text-green-600" /></div>
          <div><p className="text-2xl font-bold font-display">{concluidas}</p><p className="text-xs text-muted-foreground">Concluídas Locais</p></div>
        </CardContent></Card>
      </div>

      {/* Search */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar por tarefa, processo, responsável, cliente..." className="pl-9" />
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="advbox" className="flex items-center gap-1"><Globe className="w-4 h-4" /> ADVBOX ({advboxTarefas.length})</TabsTrigger>
          <TabsTrigger value="local" className="flex items-center gap-1"><Database className="w-4 h-4" /> Locais ({tarefas.length})</TabsTrigger>
        </TabsList>

        {/* ADVBOX Tab */}
        <TabsContent value="advbox">
          {/* ADVBOX status filter */}
          <div className="flex items-center gap-3 mb-4 mt-2">
            <Filter className="w-4 h-4 text-muted-foreground" />
            <Select value={advboxStatusFilter} onValueChange={setAdvboxStatusFilter}>
              <SelectTrigger className="w-[200px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas as tarefas</SelectItem>
                <SelectItem value="pending">Pendentes</SelectItem>
                <SelectItem value="completed">Concluídas</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {advboxLoading ? (
            <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>
          ) : advboxTarefas.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
              <CheckSquare size={48} className="mb-4 opacity-30" />
              <p className="text-lg font-medium">Nenhuma tarefa encontrada no ADVBOX</p>
            </div>
          ) : (
            <Card className="overflow-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="min-w-[200px]">Tarefa</TableHead>
                    <TableHead>Processo</TableHead>
                    <TableHead>Responsável</TableHead>
                    <TableHead>Autor</TableHead>
                    <TableHead>Cliente</TableHead>
                    <TableHead>Início</TableHead>
                    <TableHead>Prazo</TableHead>
                    <TableHead>Local</TableHead>
                    <TableHead>Observações</TableHead>
                    <TableHead className="w-[80px]">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {advboxTarefas.map((h: any, idx: number) => {
                    const hasDeadline = !!h.date_deadline;
                    const days = hasDeadline ? differenceInDays(parseISO(h.date_deadline), new Date()) : null;
                    const isOverdue = days !== null && days < 0;
                    const isUrgent = days !== null && days >= 0 && days <= 3;
                    return (
                      <TableRow
                        key={`${h._lawsuit_id}-${h.id || idx}`}
                        className={`cursor-pointer hover:bg-muted/50 ${isOverdue ? "bg-destructive/5" : isUrgent ? "bg-yellow-50 dark:bg-yellow-900/10" : ""}`}
                        onClick={() => setSelectedAdvboxTask(h)}
                      >
                        <TableCell className="text-sm font-medium max-w-[250px]">
                          <span className="line-clamp-2">{h.task || "—"}</span>
                        </TableCell>
                        <TableCell className="font-mono text-xs">{h.process_number || "—"}</TableCell>
                        <TableCell className="text-xs">{h.responsible || "—"}</TableCell>
                        <TableCell className="text-xs">{h.author || "—"}</TableCell>
                        <TableCell className="text-xs">{h.customers_display || "—"}</TableCell>
                        <TableCell className="text-xs whitespace-nowrap">
                          {h.start ? format(parseISO(h.start), "dd/MM/yyyy") : "—"}
                        </TableCell>
                        <TableCell className="text-xs whitespace-nowrap">
                          {hasDeadline ? (
                            <div className="flex flex-col">
                              <span className={isOverdue ? "text-destructive font-bold" : isUrgent ? "text-orange-600 font-semibold" : ""}>
                                {format(parseISO(h.date_deadline), "dd/MM/yyyy")}
                              </span>
                              <span className={`text-[10px] ${isOverdue ? "text-destructive" : isUrgent ? "text-orange-500" : "text-muted-foreground"}`}>
                                {isOverdue ? `${Math.abs(days!)}d atrasado` : days === 0 ? "Vence hoje!" : `${days}d restantes`}
                              </span>
                            </div>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell className="text-xs max-w-[120px] truncate">{h.local || "—"}</TableCell>
                        <TableCell className="text-xs max-w-[180px] truncate">{h.comments || "—"}</TableCell>
                        <TableCell>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-green-600 hover:text-green-700"
                            title="Notificar responsável via WhatsApp"
                            disabled={sendingNotification}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleNotifyResponsible(h);
                            }}
                          >
                            <Send className="w-4 h-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </Card>
          )}
        </TabsContent>

        {/* Local Tab */}
        <TabsContent value="local">
          <div className="flex flex-col sm:flex-row gap-3 mt-4 mb-4">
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
        </TabsContent>
      </Tabs>

      {/* ADVBOX Task Detail Dialog */}
      <AdvboxTaskDetailDialog
        task={selectedAdvboxTask}
        onClose={() => setSelectedAdvboxTask(null)}
        onNotify={handleNotifyResponsible}
        sendingNotification={sendingNotification}
      />

      <TarefaFormDialog open={formOpen} onOpenChange={setFormOpen} onSubmit={handleCreate} isLoading={createTarefa.isPending} processos={processos} />
      {editing && <TarefaFormDialog open={!!editing} onOpenChange={() => setEditing(null)} onSubmit={handleUpdate} isLoading={updateTarefa.isPending} initialData={editing} processos={processos} />}
    </div>
  );
}

function AdvboxTaskDetailDialog({ task, onClose, onNotify, sendingNotification }: { task: any; onClose: () => void; onNotify: (task: any) => void; sendingNotification: boolean }) {
  if (!task) return null;

  const hasDeadline = !!task.date_deadline;
  const days = hasDeadline ? differenceInDays(parseISO(task.date_deadline), new Date()) : null;
  const isOverdue = days !== null && days < 0;

  return (
    <Dialog open={!!task} onOpenChange={() => onClose()}>
      <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-lg">Detalhes da Tarefa</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <p className="text-xs text-muted-foreground mb-1">Tarefa</p>
            <p className="font-medium">{task.task || "—"}</p>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-xs text-muted-foreground mb-1 flex items-center gap-1"><User className="w-3 h-3" /> Responsável</p>
              <p className="text-sm">{task.responsible || "—"}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground mb-1 flex items-center gap-1"><User className="w-3 h-3" /> Autor</p>
              <p className="text-sm">{task.author || "—"}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-xs text-muted-foreground mb-1 flex items-center gap-1"><Calendar className="w-3 h-3" /> Início</p>
              <p className="text-sm">{task.start ? format(parseISO(task.start), "dd/MM/yyyy HH:mm") : "—"}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground mb-1 flex items-center gap-1"><Clock className="w-3 h-3" /> Prazo</p>
              <p className={`text-sm font-medium ${isOverdue ? "text-destructive" : ""}`}>
                {hasDeadline ? format(parseISO(task.date_deadline), "dd/MM/yyyy HH:mm") : "Sem prazo"}
                {days !== null && (
                  <span className={`ml-2 text-xs ${isOverdue ? "text-destructive" : days <= 3 ? "text-orange-600" : "text-muted-foreground"}`}>
                    ({isOverdue ? `${Math.abs(days)}d atrasado` : days === 0 ? "Vence hoje" : `${days}d restantes`})
                  </span>
                )}
              </p>
            </div>
          </div>

          <div>
            <p className="text-xs text-muted-foreground mb-1">Processo</p>
            <p className="text-sm font-mono">{task.process_number || "—"}</p>
          </div>

          <div>
            <p className="text-xs text-muted-foreground mb-1">Cliente</p>
            <p className="text-sm">{task.customers_display || "—"}</p>
          </div>

          {task.local && (
            <div>
              <p className="text-xs text-muted-foreground mb-1 flex items-center gap-1"><MapPin className="w-3 h-3" /> Local</p>
              <p className="text-sm">{task.local}</p>
            </div>
          )}

          {task.comments && (
            <div>
              <p className="text-xs text-muted-foreground mb-1 flex items-center gap-1"><MessageSquare className="w-3 h-3" /> Observações</p>
              <p className="text-sm whitespace-pre-wrap bg-muted/50 rounded-lg p-3">{task.comments}</p>
            </div>
          )}

          {task.created_at && (
            <div>
              <p className="text-xs text-muted-foreground mb-1">Criado em</p>
              <p className="text-sm">{format(parseISO(task.created_at), "dd/MM/yyyy HH:mm")}</p>
            </div>
          )}

          {/* Notify button */}
          {task.responsible && (
            <Button
              className="w-full"
              variant="outline"
              disabled={sendingNotification}
              onClick={() => onNotify(task)}
            >
              {sendingNotification ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Send className="w-4 h-4 mr-2" />
              )}
              Notificar {task.responsible} via WhatsApp
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}