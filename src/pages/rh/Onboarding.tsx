import { useState } from "react";
import ModulePage from "@/components/layout/ModulePage";
import { UserPlus, Plus, CheckCircle, Clock, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { Checkbox } from "@/components/ui/checkbox";
import { useOnboardings, useCreateOnboarding, useUpdateOnboarding, useOnboardingTarefas, useCreateOnboardingTarefa, useUpdateOnboardingTarefa, useColaboradores } from "@/hooks/useRH";
import { format } from "date-fns";

export default function Onboarding() {
  const { data: onboardings, isLoading } = useOnboardings();
  const { data: colaboradores } = useColaboradores();
  const createOnb = useCreateOnboarding();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [form, setForm] = useState({ colaborador_id: "", data_inicio: new Date().toISOString().split("T")[0] });

  const handleCreate = () => {
    if (!form.colaborador_id) return;
    createOnb.mutate({ colaborador_id: form.colaborador_id, data_inicio: form.data_inicio } as any, {
      onSuccess: () => { setDialogOpen(false); setForm({ colaborador_id: "", data_inicio: new Date().toISOString().split("T")[0] }); },
    });
  };

  const selectedOnb = onboardings?.find((o) => o.id === detailId);

  return (
    <ModulePage title="Onboarding" description="Integração de novos colaboradores" icon={UserPlus}>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <Card><CardContent className="pt-6"><div className="flex items-center gap-3"><Clock className="text-yellow-600" size={20} /><div><p className="text-sm text-muted-foreground">Ativos</p><p className="text-2xl font-bold">{onboardings?.filter((o) => o.status === "ativo").length || 0}</p></div></div></CardContent></Card>
        <Card><CardContent className="pt-6"><div className="flex items-center gap-3"><CheckCircle className="text-green-600" size={20} /><div><p className="text-sm text-muted-foreground">Concluídos</p><p className="text-2xl font-bold text-green-600">{onboardings?.filter((o) => o.status === "concluido").length || 0}</p></div></div></CardContent></Card>
        <Card><CardContent className="pt-6"><div className="flex items-center gap-3"><AlertCircle className="text-muted-foreground" size={20} /><div><p className="text-sm text-muted-foreground">Total</p><p className="text-2xl font-bold">{onboardings?.length || 0}</p></div></div></CardContent></Card>
      </div>

      <div className="flex justify-end mb-4">
        <Button onClick={() => setDialogOpen(true)}><Plus size={16} className="mr-1" /> Iniciar Onboarding</Button>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader><TableRow><TableHead>Colaborador</TableHead><TableHead>Data Início</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Ações</TableHead></TableRow></TableHeader>
            <TableBody>
              {isLoading ? <TableRow><TableCell colSpan={4} className="text-center py-8 text-muted-foreground">Carregando...</TableCell></TableRow> :
              !onboardings?.length ? <TableRow><TableCell colSpan={4} className="text-center py-8 text-muted-foreground">Nenhum onboarding</TableCell></TableRow> :
              onboardings.map((o) => (
                <TableRow key={o.id} className="cursor-pointer" onClick={() => setDetailId(o.id)}>
                  <TableCell className="font-medium">{(o as any).rh_colaboradores?.nome || "—"}</TableCell>
                  <TableCell>{format(new Date(o.data_inicio), "dd/MM/yyyy")}</TableCell>
                  <TableCell><Badge variant={o.status === "ativo" ? "default" : o.status === "concluido" ? "secondary" : "destructive"}>{o.status === "ativo" ? "Ativo" : o.status === "concluido" ? "Concluído" : "Cancelado"}</Badge></TableCell>
                  <TableCell className="text-right"><Button size="sm" variant="outline">Ver Detalhes</Button></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Create Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Iniciar Onboarding</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div><Label>Colaborador *</Label><Select value={form.colaborador_id} onValueChange={(v) => setForm({ ...form, colaborador_id: v })}><SelectTrigger><SelectValue placeholder="Selecionar..." /></SelectTrigger><SelectContent>{colaboradores?.map((c) => <SelectItem key={c.id} value={c.id}>{c.nome} — {c.cargo}</SelectItem>)}</SelectContent></Select></div>
            <div><Label>Data de Início</Label><Input type="date" value={form.data_inicio} onChange={(e) => setForm({ ...form, data_inicio: e.target.value })} /></div>
            <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setDialogOpen(false)}>Cancelar</Button><Button onClick={handleCreate} disabled={!form.colaborador_id || createOnb.isPending}>Iniciar</Button></div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Detail Dialog */}
      {selectedOnb && <OnboardingDetailDialog onboarding={selectedOnb} open={!!detailId} onOpenChange={(o) => !o && setDetailId(null)} />}
    </ModulePage>
  );
}

function OnboardingDetailDialog({ onboarding, open, onOpenChange }: { onboarding: any; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { data: tarefas } = useOnboardingTarefas(onboarding.id);
  const createTarefa = useCreateOnboardingTarefa();
  const updateTarefa = useUpdateOnboardingTarefa();
  const updateOnb = useUpdateOnboarding();
  const [newTarefa, setNewTarefa] = useState({ titulo: "", prazo: "" });

  const total = tarefas?.length || 0;
  const concluidas = tarefas?.filter((t) => t.status === "concluida").length || 0;
  const progresso = total > 0 ? Math.round((concluidas / total) * 100) : 0;

  const handleAddTarefa = () => {
    if (!newTarefa.titulo) return;
    createTarefa.mutate({ onboarding_id: onboarding.id, titulo: newTarefa.titulo, prazo: newTarefa.prazo || null, ordem: total } as any);
    setNewTarefa({ titulo: "", prazo: "" });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Onboarding: {onboarding.rh_colaboradores?.nome}</DialogTitle></DialogHeader>

        <div className="mb-4">
          <div className="flex justify-between text-sm mb-1"><span>Progresso</span><span>{progresso}%</span></div>
          <Progress value={progresso} />
        </div>

        {onboarding.status === "ativo" && progresso === 100 && (
          <Button className="w-full mb-4" onClick={() => updateOnb.mutate({ id: onboarding.id, status: "concluido" })}>
            <CheckCircle size={16} className="mr-1" /> Marcar como Concluído
          </Button>
        )}

        <Card className="mb-4">
          <CardHeader><CardTitle className="text-sm">Adicionar Tarefa</CardTitle></CardHeader>
          <CardContent className="flex gap-2">
            <Input placeholder="Título da tarefa..." value={newTarefa.titulo} onChange={(e) => setNewTarefa({ ...newTarefa, titulo: e.target.value })} className="flex-1" />
            <Input type="date" value={newTarefa.prazo} onChange={(e) => setNewTarefa({ ...newTarefa, prazo: e.target.value })} className="w-40" />
            <Button onClick={handleAddTarefa} disabled={createTarefa.isPending}>Adicionar</Button>
          </CardContent>
        </Card>

        <div className="space-y-2">
          {tarefas?.map((t) => (
            <div key={t.id} className="flex items-center gap-3 p-3 border rounded-lg">
              <Checkbox checked={t.status === "concluida"} onCheckedChange={(checked) => updateTarefa.mutate({ id: t.id, status: checked ? "concluida" : "pendente" })} />
              <div className="flex-1">
                <p className={`text-sm ${t.status === "concluida" ? "line-through text-muted-foreground" : "font-medium"}`}>{t.titulo}</p>
                {t.prazo && <p className="text-xs text-muted-foreground">Prazo: {format(new Date(t.prazo), "dd/MM/yyyy")}</p>}
              </div>
              <Badge variant={t.status === "concluida" ? "default" : t.status === "em_andamento" ? "secondary" : "outline"}>
                {t.status === "concluida" ? "Concluída" : t.status === "em_andamento" ? "Em Andamento" : "Pendente"}
              </Badge>
            </div>
          ))}
          {!tarefas?.length && <p className="text-sm text-muted-foreground text-center py-4">Nenhuma tarefa. Adicione tarefas ao checklist.</p>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
