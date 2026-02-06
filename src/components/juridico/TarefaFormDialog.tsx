import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import type { TarefaProcessual, StatusTarefa, PrioridadeTarefa, Processo } from "@/types/juridico";
import { STATUS_TAREFA_LABELS, PRIORIDADE_LABELS } from "@/types/juridico";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (values: Partial<TarefaProcessual>) => void;
  isLoading?: boolean;
  initialData?: TarefaProcessual | null;
  processos?: Processo[];
}

export default function TarefaFormDialog({ open, onOpenChange, onSubmit, isLoading, initialData, processos = [] }: Props) {
  const { user } = useAuth();
  const [form, setForm] = useState({
    titulo: initialData?.titulo || "",
    descricao: initialData?.descricao || "",
    processo_id: initialData?.processo_id || "",
    status: initialData?.status || "pendente" as StatusTarefa,
    prioridade: initialData?.prioridade || "normal" as PrioridadeTarefa,
    prazo: initialData?.prazo || "",
    tipo_tarefa: initialData?.tipo_tarefa || "",
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      ...form,
      processo_id: form.processo_id || null,
      prazo: form.prazo || null,
      tipo_tarefa: form.tipo_tarefa || null,
      descricao: form.descricao || null,
      responsavel_id: initialData?.responsavel_id || user?.id,
    });
  };

  const set = (key: string, value: any) => setForm((p) => ({ ...p, [key]: value }));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display">{initialData ? "Editar Tarefa" : "Nova Tarefa"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label>Título *</Label>
            <Input value={form.titulo} onChange={(e) => set("titulo", e.target.value)} placeholder="Título da tarefa" required />
          </div>
          <div className="space-y-2">
            <Label>Processo Vinculado</Label>
            <Select value={form.processo_id || "none"} onValueChange={(v) => set("processo_id", v === "none" ? "" : v)}>
              <SelectTrigger><SelectValue placeholder="Selecione um processo" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Nenhum</SelectItem>
                {processos.map((p) => (
                  <SelectItem key={p.id} value={p.id}>{p.numero_processo} - {p.titulo}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Status</Label>
              <Select value={form.status} onValueChange={(v) => set("status", v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(STATUS_TAREFA_LABELS).map(([k, v]) => (
                    <SelectItem key={k} value={k}>{v}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Prioridade</Label>
              <Select value={form.prioridade} onValueChange={(v) => set("prioridade", v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(PRIORIDADE_LABELS).map(([k, v]) => (
                    <SelectItem key={k} value={k}>{v}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-2">
            <Label>Prazo</Label>
            <Input type="date" value={form.prazo} onChange={(e) => set("prazo", e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Descrição</Label>
            <Textarea value={form.descricao} onChange={(e) => set("descricao", e.target.value)} placeholder="Descrição da tarefa..." rows={3} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
            <Button type="submit" disabled={isLoading}>
              {isLoading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              {initialData ? "Salvar" : "Criar Tarefa"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
