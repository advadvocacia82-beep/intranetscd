import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import type { PrazoProcessual, Processo } from "@/types/juridico";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (values: Partial<PrazoProcessual>) => void;
  isLoading?: boolean;
  initialData?: PrazoProcessual | null;
  processos?: Processo[];
}

export default function PrazoFormDialog({ open, onOpenChange, onSubmit, isLoading, initialData, processos = [] }: Props) {
  const { user } = useAuth();
  const [form, setForm] = useState({
    titulo: initialData?.titulo || "",
    descricao: initialData?.descricao || "",
    processo_id: initialData?.processo_id || "",
    data_prazo: initialData?.data_prazo || "",
    tipo_prazo: initialData?.tipo_prazo || "judicial",
    status: initialData?.status || "pendente",
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      ...form,
      processo_id: form.processo_id || null,
      descricao: form.descricao || null,
      responsavel_id: initialData?.responsavel_id || user?.id,
    });
  };

  const set = (key: string, value: any) => setForm((p) => ({ ...p, [key]: value }));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display">{initialData ? "Editar Prazo" : "Novo Prazo"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label>Título *</Label>
            <Input value={form.titulo} onChange={(e) => set("titulo", e.target.value)} placeholder="Ex: Contestação" required />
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
              <Label>Data do Prazo *</Label>
              <Input type="date" value={form.data_prazo} onChange={(e) => set("data_prazo", e.target.value)} required />
            </div>
            <div className="space-y-2">
              <Label>Tipo</Label>
              <Select value={form.tipo_prazo} onValueChange={(v) => set("tipo_prazo", v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="judicial">Judicial</SelectItem>
                  <SelectItem value="administrativo">Administrativo</SelectItem>
                  <SelectItem value="interno">Interno</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-2">
            <Label>Status</Label>
            <Select value={form.status} onValueChange={(v) => set("status", v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="pendente">Pendente</SelectItem>
                <SelectItem value="cumprido">Cumprido</SelectItem>
                <SelectItem value="perdido">Perdido</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Descrição</Label>
            <Textarea value={form.descricao} onChange={(e) => set("descricao", e.target.value)} placeholder="Descrição do prazo..." rows={3} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
            <Button type="submit" disabled={isLoading}>
              {isLoading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              {initialData ? "Salvar" : "Criar Prazo"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
