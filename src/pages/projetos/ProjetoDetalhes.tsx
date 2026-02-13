import { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowLeft, FolderKanban, Plus, LayoutGrid, BarChart3, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { Checkbox } from "@/components/ui/checkbox";
import { useProjetos, useProjetoTarefas, useTarefaChecklist } from "@/hooks/useProjetos";
import { format, differenceInDays, addDays } from "date-fns";
import { ptBR } from "date-fns/locale";

const KANBAN_COLS = [
  { key: "a_fazer", label: "A Fazer", color: "bg-muted" },
  { key: "em_andamento", label: "Em Andamento", color: "bg-primary/10" },
  { key: "revisao", label: "Revisão", color: "bg-yellow-500/10" },
  { key: "concluido", label: "Concluído", color: "bg-green-500/10" },
];

const PRIORIDADE_COLORS: Record<string, string> = {
  alta: "bg-destructive/10 text-destructive",
  media: "bg-yellow-500/10 text-yellow-600",
  baixa: "bg-muted text-muted-foreground",
};

export default function ProjetoDetalhes() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { projetos, updateProjeto } = useProjetos();
  const { tarefas, isLoading, createTarefa, updateTarefa, deleteTarefa } = useProjetoTarefas(id);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedTarefa, setSelectedTarefa] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newPrazo, setNewPrazo] = useState("");
  const [newPrioridade, setNewPrioridade] = useState("media");
  const [newDataInicio, setNewDataInicio] = useState("");
  const [newDataFim, setNewDataFim] = useState("");

  const projeto = projetos.find((p) => p.id === id);
  if (!projeto) return <div className="p-8 text-muted-foreground">Projeto não encontrado</div>;

  const total = tarefas.length;
  const done = tarefas.filter((t) => t.status === "concluido").length;
  const progress = total > 0 ? Math.round((done / total) * 100) : 0;

  const handleCreateTarefa = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    createTarefa.mutate(
      { projeto_id: id, titulo: newTitle, descricao: newDesc, prazo: newPrazo || undefined, prioridade: newPrioridade, data_inicio: newDataInicio || undefined, data_fim: newDataFim || undefined } as any,
      { onSuccess: () => { setDialogOpen(false); setNewTitle(""); setNewDesc(""); setNewPrazo(""); setNewDataInicio(""); setNewDataFim(""); } }
    );
  };

  const moveTask = (taskId: string, newStatus: string) => {
    updateTarefa.mutate({ id: taskId, status: newStatus } as any);
  };

  // Gantt data
  const ganttTarefas = tarefas.filter((t) => t.data_inicio || t.prazo);
  const ganttStart = ganttTarefas.length > 0
    ? new Date(Math.min(...ganttTarefas.map((t) => new Date(t.data_inicio || t.prazo!).getTime())))
    : new Date();
  const ganttEnd = ganttTarefas.length > 0
    ? new Date(Math.max(...ganttTarefas.map((t) => new Date(t.data_fim || t.prazo || t.data_inicio!).getTime())))
    : addDays(new Date(), 30);
  const ganttDays = Math.max(differenceInDays(ganttEnd, ganttStart) + 7, 14);

  return (
    <div className="max-w-[1400px] space-y-6">
      <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-4">
        <Button variant="ghost" size="icon" onClick={() => navigate("/projetos")}><ArrowLeft size={20} /></Button>
        <div className="p-3 rounded-xl bg-primary/10 text-primary"><FolderKanban size={24} /></div>
        <div className="flex-1">
          <h1 className="text-2xl font-display font-bold text-foreground">{projeto.nome}</h1>
          <p className="text-sm text-muted-foreground mt-0.5">{projeto.descricao || "Sem descrição"}</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-right">
            <p className="text-xs text-muted-foreground">{done}/{total} tarefas</p>
            <Progress value={progress} className="h-1.5 w-24" />
          </div>
          <Button onClick={() => setDialogOpen(true)}><Plus size={16} className="mr-2" />Nova Tarefa</Button>
        </div>
      </motion.div>

      <Tabs defaultValue="kanban" className="space-y-4">
        <TabsList>
          <TabsTrigger value="kanban" className="gap-1.5"><LayoutGrid size={14} />Kanban</TabsTrigger>
          <TabsTrigger value="gantt" className="gap-1.5"><BarChart3 size={14} />Gantt</TabsTrigger>
        </TabsList>

        {/* Kanban View */}
        <TabsContent value="kanban">
          {isLoading ? <p className="text-center py-8 text-muted-foreground">Carregando...</p> : (
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              {KANBAN_COLS.map((col) => {
                const colTasks = tarefas.filter((t) => t.status === col.key);
                return (
                  <div key={col.key} className={`rounded-xl p-3 ${col.color} min-h-[300px]`}>
                    <div className="flex items-center justify-between mb-3">
                      <h3 className="text-xs font-semibold text-foreground uppercase tracking-wide">{col.label}</h3>
                      <Badge variant="secondary" className="text-[10px]">{colTasks.length}</Badge>
                    </div>
                    <div className="space-y-2">
                      {colTasks.map((t) => (
                        <Card key={t.id} className="bg-card border-border cursor-pointer hover:shadow-sm transition-shadow" onClick={() => setSelectedTarefa(t.id)}>
                          <CardContent className="p-3 space-y-2">
                            <p className="text-sm font-medium text-foreground">{t.titulo}</p>
                            {t.descricao && <p className="text-xs text-muted-foreground line-clamp-2">{t.descricao}</p>}
                            <div className="flex items-center gap-2">
                              <Badge className={`text-[10px] ${PRIORIDADE_COLORS[t.prioridade] || ""}`}>{t.prioridade}</Badge>
                              {t.prazo && <span className="text-[10px] text-muted-foreground">{format(new Date(t.prazo), "dd/MM")}</span>}
                            </div>
                            {/* Quick status buttons */}
                            <div className="flex gap-1 pt-1">
                              {KANBAN_COLS.filter((c) => c.key !== t.status).map((c) => (
                                <button
                                  key={c.key}
                                  onClick={(e) => { e.stopPropagation(); moveTask(t.id, c.key); }}
                                  className="text-[9px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground hover:bg-primary/10 hover:text-primary transition-colors"
                                >
                                  → {c.label}
                                </button>
                              ))}
                            </div>
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* Gantt View */}
        <TabsContent value="gantt">
          <Card className="bg-card border-border overflow-x-auto">
            <CardContent className="p-4">
              {ganttTarefas.length === 0 ? (
                <p className="text-center py-8 text-muted-foreground">Adicione datas de início/fim às tarefas para visualizar o Gantt.</p>
              ) : (
                <div className="min-w-[800px]">
                  {/* Header - days */}
                  <div className="flex border-b border-border pb-2 mb-2">
                    <div className="w-[200px] shrink-0 text-xs font-semibold text-muted-foreground">Tarefa</div>
                    <div className="flex-1 flex">
                      {Array.from({ length: Math.min(ganttDays, 60) }, (_, i) => {
                        const d = addDays(ganttStart, i);
                        return (
                          <div key={i} className="flex-1 min-w-[24px] text-center text-[8px] text-muted-foreground">
                            {i % 7 === 0 ? format(d, "dd/MM") : ""}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                  {/* Rows */}
                  {ganttTarefas.map((t) => {
                    const start = new Date(t.data_inicio || t.prazo!);
                    const end = new Date(t.data_fim || t.prazo || t.data_inicio!);
                    const offsetDays = differenceInDays(start, ganttStart);
                    const duration = Math.max(differenceInDays(end, start) + 1, 1);
                    const leftPct = (offsetDays / Math.min(ganttDays, 60)) * 100;
                    const widthPct = (duration / Math.min(ganttDays, 60)) * 100;

                    return (
                      <div key={t.id} className="flex items-center h-8 border-b border-border/50">
                        <div className="w-[200px] shrink-0 text-xs text-foreground truncate pr-2">{t.titulo}</div>
                        <div className="flex-1 relative h-5">
                          <div
                            className="absolute h-full rounded bg-primary/70 flex items-center px-1"
                            style={{ left: `${Math.max(leftPct, 0)}%`, width: `${Math.min(widthPct, 100)}%` }}
                          >
                            <span className="text-[8px] text-primary-foreground truncate">{duration}d</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Task Detail Dialog */}
      {selectedTarefa && <TarefaDetailDialog tarefaId={selectedTarefa} onClose={() => setSelectedTarefa(null)} onDelete={(id) => { deleteTarefa.mutate(id); setSelectedTarefa(null); }} />}

      {/* Create Task Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>Nova Tarefa</DialogTitle></DialogHeader>
          <form onSubmit={handleCreateTarefa} className="space-y-4">
            <div><Label>Título *</Label><Input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} required /></div>
            <div><Label>Descrição</Label><Textarea value={newDesc} onChange={(e) => setNewDesc(e.target.value)} rows={2} /></div>
            <div className="grid grid-cols-2 gap-4">
              <div><Label>Prioridade</Label>
                <Select value={newPrioridade} onValueChange={setNewPrioridade}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="alta">Alta</SelectItem>
                    <SelectItem value="media">Média</SelectItem>
                    <SelectItem value="baixa">Baixa</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div><Label>Prazo</Label><Input type="date" value={newPrazo} onChange={(e) => setNewPrazo(e.target.value)} /></div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div><Label>Data Início</Label><Input type="date" value={newDataInicio} onChange={(e) => setNewDataInicio(e.target.value)} /></div>
              <div><Label>Data Fim</Label><Input type="date" value={newDataFim} onChange={(e) => setNewDataFim(e.target.value)} /></div>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Cancelar</Button>
              <Button type="submit" disabled={createTarefa.isPending}>Criar</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function TarefaDetailDialog({ tarefaId, onClose, onDelete }: { tarefaId: string; onClose: () => void; onDelete: (id: string) => void }) {
  const { checklist, addItem, toggleItem, deleteItem } = useTarefaChecklist(tarefaId);
  const [newItem, setNewItem] = useState("");

  const total = checklist.length;
  const done = checklist.filter((c) => c.concluido).length;

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center justify-between">
            <span>Checklist da Tarefa</span>
            <Button variant="ghost" size="icon" onClick={() => onDelete(tarefaId)}><Trash2 size={16} className="text-destructive" /></Button>
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          {total > 0 && (
            <div className="space-y-1">
              <div className="flex justify-between text-xs text-muted-foreground"><span>{done}/{total}</span><span>{total > 0 ? Math.round((done / total) * 100) : 0}%</span></div>
              <Progress value={total > 0 ? (done / total) * 100 : 0} className="h-1.5" />
            </div>
          )}
          <div className="space-y-2">
            {checklist.map((item) => (
              <div key={item.id} className="flex items-center gap-2 group">
                <Checkbox checked={item.concluido} onCheckedChange={(checked) => toggleItem.mutate({ id: item.id, concluido: !!checked })} />
                <span className={`text-sm flex-1 ${item.concluido ? "line-through text-muted-foreground" : "text-foreground"}`}>{item.texto}</span>
                <button onClick={() => deleteItem.mutate(item.id)} className="text-destructive opacity-0 group-hover:opacity-100 transition-opacity"><Trash2 size={12} /></button>
              </div>
            ))}
          </div>
          <form onSubmit={(e) => { e.preventDefault(); if (newItem.trim()) { addItem.mutate(newItem); setNewItem(""); } }} className="flex gap-2">
            <Input value={newItem} onChange={(e) => setNewItem(e.target.value)} placeholder="Novo item..." className="flex-1" />
            <Button type="submit" size="sm" disabled={addItem.isPending}>Adicionar</Button>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
