import { useState } from "react";
import { Settings, Plus, Trash2, Loader2, GripVertical } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { TIPO_PROCESSO_LABELS } from "@/types/juridico";
import type { TaskTemplate, TipoProcesso } from "@/types/juridico";

export default function ConfigTarefas() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [filterTipo, setFilterTipo] = useState<string>("all");
  const [formOpen, setFormOpen] = useState(false);

  const { data: templates = [], isLoading } = useQuery({
    queryKey: ["task-templates"],
    queryFn: async () => {
      const { data, error } = await supabase.from("task_templates" as any).select("*").order("tipo_processo").order("ordem");
      if (error) throw error;
      return (data || []) as unknown as TaskTemplate[];
    },
    enabled: !!user,
  });

  const createTemplate = useMutation({
    mutationFn: async (values: Partial<TaskTemplate>) => {
      const { error } = await supabase.from("task_templates" as any).insert(values as any);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["task-templates"] });
      toast.success("Template criado!");
      setFormOpen(false);
    },
    onError: (err: any) => toast.error(err.message || "Erro ao criar"),
  });

  const deleteTemplate = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("task_templates" as any).delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["task-templates"] });
      toast.success("Template excluído!");
    },
    onError: (err: any) => toast.error(err.message || "Erro ao excluir"),
  });

  const filtered = filterTipo === "all" ? templates : templates.filter((t) => t.tipo_processo === filterTipo);

  // Group by tipo
  const grouped = filtered.reduce<Record<string, TaskTemplate[]>>((acc, t) => {
    (acc[t.tipo_processo] = acc[t.tipo_processo] || []).push(t);
    return acc;
  }, {});

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-3">
            <Settings className="w-7 h-7 text-primary" />
            Templates de Tarefas
          </h1>
          <p className="text-sm text-muted-foreground mt-1">Configure tarefas automáticas por tipo de processo</p>
        </div>
        <Button onClick={() => setFormOpen(true)}>
          <Plus className="w-4 h-4 mr-2" /> Novo Template
        </Button>
      </div>

      <div className="flex gap-3">
        <Select value={filterTipo} onValueChange={setFilterTipo}>
          <SelectTrigger className="w-[200px]"><SelectValue placeholder="Filtrar por tipo" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os Tipos</SelectItem>
            {Object.entries(TIPO_PROCESSO_LABELS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>
      ) : Object.keys(grouped).length === 0 ? (
        <div className="text-center py-20 text-muted-foreground">
          <Settings size={48} className="mx-auto mb-4 opacity-30" />
          <p>Nenhum template encontrado</p>
        </div>
      ) : (
        Object.entries(grouped).map(([tipo, items]) => (
          <Card key={tipo}>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-display flex items-center gap-2">
                <Badge variant="outline">{TIPO_PROCESSO_LABELS[tipo as TipoProcesso] || tipo}</Badge>
                <span className="text-muted-foreground font-normal">({items.length} tarefas)</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {items.sort((a, b) => a.ordem - b.ordem).map((t) => (
                <div key={t.id} className="flex items-center gap-3 p-3 rounded-lg border bg-muted/20">
                  <GripVertical className="w-4 h-4 text-muted-foreground shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium">{t.titulo_tarefa}</p>
                    <p className="text-xs text-muted-foreground">{t.descricao_tarefa || "Sem descrição"} • Prazo: {t.prazo_dias}d</p>
                  </div>
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive"><Trash2 className="w-4 h-4" /></Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Excluir Template</AlertDialogTitle>
                        <AlertDialogDescription>Deseja excluir "{t.titulo_tarefa}"?</AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancelar</AlertDialogCancel>
                        <AlertDialogAction onClick={() => deleteTemplate.mutate(t.id)} className="bg-destructive text-destructive-foreground">Excluir</AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              ))}
            </CardContent>
          </Card>
        ))
      )}

      <TemplateFormDialog open={formOpen} onOpenChange={setFormOpen} onSubmit={(v) => createTemplate.mutate(v)} isLoading={createTemplate.isPending} />
    </div>
  );
}

function TemplateFormDialog({ open, onOpenChange, onSubmit, isLoading }: { open: boolean; onOpenChange: (o: boolean) => void; onSubmit: (v: Partial<TaskTemplate>) => void; isLoading: boolean }) {
  const [form, setForm] = useState({ tipo_processo: "civel" as TipoProcesso, titulo_tarefa: "", descricao_tarefa: "", tipo_tarefa: "", ordem: 0, prazo_dias: 7 });
  const set = (k: string, v: any) => setForm((p) => ({ ...p, [k]: v }));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle className="font-display">Novo Template de Tarefa</DialogTitle></DialogHeader>
        <form onSubmit={(e) => { e.preventDefault(); onSubmit(form); }} className="space-y-4">
          <div className="space-y-2">
            <Label>Tipo de Processo</Label>
            <Select value={form.tipo_processo} onValueChange={(v) => set("tipo_processo", v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {Object.entries(TIPO_PROCESSO_LABELS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Título da Tarefa *</Label>
            <Input value={form.titulo_tarefa} onChange={(e) => set("titulo_tarefa", e.target.value)} required />
          </div>
          <div className="space-y-2">
            <Label>Descrição</Label>
            <Input value={form.descricao_tarefa} onChange={(e) => set("descricao_tarefa", e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Ordem</Label>
              <Input type="number" value={form.ordem} onChange={(e) => set("ordem", Number(e.target.value))} />
            </div>
            <div className="space-y-2">
              <Label>Prazo (dias)</Label>
              <Input type="number" value={form.prazo_dias} onChange={(e) => set("prazo_dias", Number(e.target.value))} />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
            <Button type="submit" disabled={isLoading}>
              {isLoading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Criar Template
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
