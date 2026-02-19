import { useState } from "react";
import { ClipboardList, Loader2, Search, Plus, CheckCircle2, Circle, AlertTriangle, Star } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { useAdvboxPosts, useAdvboxCreatePost, useAdvboxSettings } from "@/hooks/useAdvbox";
import ExportButtons from "@/components/advbox/ExportButtons";
import type { ExportColumn } from "@/lib/export-utils";
import { toast } from "sonner";

const exportColumns: ExportColumn[] = [
  { key: "title", label: "Tarefa", format: (v, r) => v || r.task_type_name || "Tarefa" },
  { key: "process_number", label: "Nº Processo" },
  { key: "users", label: "Responsável(eis)", format: (v) => Array.isArray(v) ? v.map((u: any) => u.name || u.user_name).join(", ") : "—" },
  { key: "date_start", label: "Início" },
  { key: "date_end", label: "Fim" },
  { key: "deadline", label: "Prazo" },
  { key: "done", label: "Status", format: (v) => v ? "Concluída" : "Pendente" },
  { key: "urgent", label: "Urgente", format: (v) => v ? "Sim" : "Não" },
  { key: "important", label: "Importante", format: (v) => v ? "Sim" : "Não" },
  { key: "reward", label: "Pontos" },
];

export default function AdvboxTarefas() {
  const [offset, setOffset] = useState(0);
  const [statusFilter, setStatusFilter] = useState("all");
  const [searchText, setSearchText] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const params: Record<string, string> = { offset: String(offset) };
  if (statusFilter === "done") params.done = "true";
  if (statusFilter === "pending") params.done = "false";

  const { data, isLoading, error } = useAdvboxPosts(params);
  const posts: any[] = data?.data || [];
  const totalCount = data?.totalCount || 0;

  const filtered = posts.filter((p: any) => {
    if (!searchText.trim()) return true;
    const text = searchText.toLowerCase();
    return (
      (p.title || p.task_type_name || "").toLowerCase().includes(text) ||
      (p.process_number || "").toLowerCase().includes(text)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-3">
            <ClipboardList className="w-7 h-7 text-primary" />
            Tarefas ADVBOX
          </h1>
          <p className="text-sm text-muted-foreground mt-1">Gerencie as tarefas do escritório no ADVBOX</p>
        </div>
        <div className="flex gap-2">
          <ExportButtons data={filtered} columns={exportColumns} filename="tarefas-advbox" title="Tarefas ADVBOX" />
          <Button onClick={() => setShowCreate(true)}><Plus className="w-4 h-4 mr-1" />Nova Tarefa</Button>
        </div>
      </div>

      <Card>
        <CardContent className="p-4">
          <div className="flex flex-wrap gap-3 items-end">
            <Input className="flex-1 min-w-[200px]" placeholder="Buscar tarefa ou processo..." value={searchText} onChange={(e) => setSearchText(e.target.value)} />
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas</SelectItem>
                <SelectItem value="pending">Pendentes</SelectItem>
                <SelectItem value="done">Concluídas</SelectItem>
              </SelectContent>
            </Select>
            <Button onClick={() => setOffset(0)}><Search className="w-4 h-4 mr-2" />Buscar</Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>
          ) : error ? (
            <div className="text-center py-12 text-destructive text-sm">{(error as Error).message}</div>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Status</TableHead>
                    <TableHead>Tarefa</TableHead>
                    <TableHead>Processo</TableHead>
                    <TableHead>Responsável(eis)</TableHead>
                    <TableHead>Início</TableHead>
                    <TableHead>Prazo</TableHead>
                    <TableHead>Flags</TableHead>
                    <TableHead className="text-right">Pts</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.length === 0 ? (
                    <TableRow><TableCell colSpan={8} className="text-center text-muted-foreground py-8">Nenhuma tarefa encontrada</TableCell></TableRow>
                  ) : filtered.map((p: any) => {
                    const users = Array.isArray(p.users) ? p.users.map((u: any) => u.name || u.user_name).join(", ") : "";
                    const isExpanded = expandedId === p.id;
                    return (
                      <>
                        <TableRow key={p.id} className="cursor-pointer hover:bg-muted/50" onClick={() => setExpandedId(isExpanded ? null : p.id)}>
                          <TableCell>
                            {p.done ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                            ) : (
                              <Circle className="w-4 h-4 text-muted-foreground" />
                            )}
                          </TableCell>
                          <TableCell className="text-sm font-medium">{p.title || p.task_type_name || "Tarefa"}</TableCell>
                          <TableCell className="font-mono text-xs">{p.process_number || "—"}</TableCell>
                          <TableCell className="text-xs">{users || "—"}</TableCell>
                          <TableCell className="text-xs whitespace-nowrap">{p.date_start || "—"}</TableCell>
                          <TableCell className="text-xs whitespace-nowrap">{p.deadline || p.date_end || "—"}</TableCell>
                          <TableCell>
                            <div className="flex gap-1">
                              {p.urgent && <AlertTriangle className="w-3.5 h-3.5 text-red-500" />}
                              {p.important && <Star className="w-3.5 h-3.5 text-amber-500" />}
                            </div>
                          </TableCell>
                          <TableCell className="text-right text-xs font-mono">{p.reward || 0}</TableCell>
                        </TableRow>
                        {isExpanded && (
                          <TableRow key={`${p.id}-detail`}>
                            <TableCell colSpan={8} className="bg-muted/30 p-4">
                              <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-sm">
                                {p.location && <div><span className="text-muted-foreground">Local:</span> {p.location}</div>}
                                {p.date_end && <div><span className="text-muted-foreground">Fim:</span> {p.date_end}</div>}
                                {p.time_start && <div><span className="text-muted-foreground">Hora início:</span> {p.time_start}</div>}
                                {p.time_end && <div><span className="text-muted-foreground">Hora fim:</span> {p.time_end}</div>}
                                {p.lawsuit_id && <div><span className="text-muted-foreground">ID Processo:</span> {p.lawsuit_id}</div>}
                                {p.task_type_name && <div><span className="text-muted-foreground">Tipo:</span> {p.task_type_name}</div>}
                              </div>
                              {p.notes && <div className="mt-3 text-sm"><span className="text-muted-foreground">Observações:</span><p className="mt-1">{p.notes}</p></div>}
                              {Array.isArray(p.users) && p.users.length > 0 && (
                                <div className="mt-3">
                                  <span className="text-sm text-muted-foreground">Usuários:</span>
                                  <div className="flex flex-wrap gap-2 mt-1">
                                    {p.users.map((u: any, i: number) => (
                                      <Badge key={i} variant={u.done ? "default" : "outline"} className="text-xs">
                                        {u.name || u.user_name} {u.done ? "✓" : ""}
                                      </Badge>
                                    ))}
                                  </div>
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
                <span className="text-xs text-muted-foreground">{totalCount} tarefa(s)</span>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - 50))}>Anterior</Button>
                  <Button size="sm" variant="outline" disabled={offset + 50 >= totalCount} onClick={() => setOffset(offset + 50)}>Próximo</Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <CreateTaskDialog open={showCreate} onClose={() => setShowCreate(false)} />
    </div>
  );
}

function CreateTaskDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data: settings } = useAdvboxSettings();
  const createPost = useAdvboxCreatePost();

  const [form, setForm] = useState({
    task_type_id: "",
    lawsuit_id: "",
    date_start: "",
    time_start: "",
    date_end: "",
    time_end: "",
    deadline: "",
    location: "",
    notes: "",
    urgent: false,
    important: false,
  });

  const taskTypes: any[] = settings?.tasks || settings?.data?.tasks || [];

  const handleSubmit = () => {
    if (!form.task_type_id) { toast.error("Selecione o tipo de tarefa"); return; }
    if (!form.date_start) { toast.error("Informe a data de início"); return; }

    createPost.mutate(
      {
        task_type_id: Number(form.task_type_id),
        lawsuit_id: form.lawsuit_id ? Number(form.lawsuit_id) : undefined,
        date_start: form.date_start,
        time_start: form.time_start || undefined,
        date_end: form.date_end || undefined,
        time_end: form.time_end || undefined,
        deadline: form.deadline || undefined,
        location: form.location || undefined,
        notes: form.notes || undefined,
        urgent: form.urgent,
        important: form.important,
      },
      {
        onSuccess: () => { toast.success("Tarefa criada com sucesso!"); onClose(); },
        onError: (e) => toast.error(e.message),
      }
    );
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Nova Tarefa ADVBOX</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <div>
            <Label>Tipo de Tarefa *</Label>
            <Select value={form.task_type_id} onValueChange={(v) => setForm((f) => ({ ...f, task_type_id: v }))}>
              <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
              <SelectContent>
                {taskTypes.map((t: any) => (
                  <SelectItem key={t.id} value={String(t.id)}>{t.name || t.title}</SelectItem>
                ))}
                {taskTypes.length === 0 && <SelectItem value="" disabled>Carregando...</SelectItem>}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>ID do Processo (opcional)</Label>
            <Input placeholder="Ex: 12345" value={form.lawsuit_id} onChange={(e) => setForm((f) => ({ ...f, lawsuit_id: e.target.value }))} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Data Início *</Label><Input type="date" value={form.date_start} onChange={(e) => setForm((f) => ({ ...f, date_start: e.target.value }))} /></div>
            <div><Label>Hora Início</Label><Input type="time" value={form.time_start} onChange={(e) => setForm((f) => ({ ...f, time_start: e.target.value }))} /></div>
            <div><Label>Data Fim</Label><Input type="date" value={form.date_end} onChange={(e) => setForm((f) => ({ ...f, date_end: e.target.value }))} /></div>
            <div><Label>Hora Fim</Label><Input type="time" value={form.time_end} onChange={(e) => setForm((f) => ({ ...f, time_end: e.target.value }))} /></div>
          </div>
          <div><Label>Prazo</Label><Input type="date" value={form.deadline} onChange={(e) => setForm((f) => ({ ...f, deadline: e.target.value }))} /></div>
          <div><Label>Local</Label><Input value={form.location} onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))} /></div>
          <div><Label>Observações</Label><Textarea value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} /></div>
          <div className="flex gap-6">
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={form.urgent} onCheckedChange={(v) => setForm((f) => ({ ...f, urgent: !!v }))} />
              Urgente
            </label>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={form.important} onCheckedChange={(v) => setForm((f) => ({ ...f, important: !!v }))} />
              Importante
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>Cancelar</Button>
            <Button onClick={handleSubmit} disabled={createPost.isPending}>
              {createPost.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : null}
              Criar Tarefa
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
