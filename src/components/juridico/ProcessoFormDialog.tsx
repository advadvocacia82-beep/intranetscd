import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import type { Processo, TipoProcesso, FaseProcessual, StatusProcesso, ResultadoProcesso } from "@/types/juridico";
import { TIPO_PROCESSO_LABELS, FASE_LABELS, STATUS_PROCESSO_LABELS, RESULTADO_LABELS } from "@/types/juridico";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (values: Partial<Processo>) => void;
  isLoading?: boolean;
  initialData?: Processo | null;
}

export default function ProcessoFormDialog({ open, onOpenChange, onSubmit, isLoading, initialData }: Props) {
  const { user } = useAuth();
  const [form, setForm] = useState<Partial<Processo>>({
    numero_processo: initialData?.numero_processo || "",
    titulo: initialData?.titulo || "",
    tipo: initialData?.tipo || "civel",
    descricao: initialData?.descricao || "",
    cliente_nome: initialData?.cliente_nome || "",
    fase: initialData?.fase || "inicial",
    status: initialData?.status || "em_andamento",
    resultado: initialData?.resultado || null,
    tribunal: initialData?.tribunal || "",
    vara: initialData?.vara || "",
    comarca: initialData?.comarca || "",
    valor_causa: initialData?.valor_causa || null,
    data_distribuicao: initialData?.data_distribuicao || "",
    observacoes: initialData?.observacoes || "",
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      ...form,
      advogado_responsavel_id: initialData?.advogado_responsavel_id || user?.id,
      valor_causa: form.valor_causa ? Number(form.valor_causa) : null,
      data_distribuicao: form.data_distribuicao || null,
    });
  };

  const set = (key: string, value: any) => setForm((p) => ({ ...p, [key]: value }));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display">{initialData ? "Editar Processo" : "Novo Processo"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Número do Processo *</Label>
              <Input value={form.numero_processo} onChange={(e) => set("numero_processo", e.target.value)} placeholder="0000000-00.0000.0.00.0000" required />
            </div>
            <div className="space-y-2">
              <Label>Título *</Label>
              <Input value={form.titulo} onChange={(e) => set("titulo", e.target.value)} placeholder="Título do processo" required />
            </div>
            <div className="space-y-2">
              <Label>Tipo *</Label>
              <Select value={form.tipo} onValueChange={(v) => set("tipo", v as TipoProcesso)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(TIPO_PROCESSO_LABELS).map(([k, v]) => (
                    <SelectItem key={k} value={k}>{v}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Fase</Label>
              <Select value={form.fase} onValueChange={(v) => set("fase", v as FaseProcessual)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(FASE_LABELS).map(([k, v]) => (
                    <SelectItem key={k} value={k}>{v}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Status</Label>
              <Select value={form.status} onValueChange={(v) => set("status", v as StatusProcesso)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(STATUS_PROCESSO_LABELS).map(([k, v]) => (
                    <SelectItem key={k} value={k}>{v}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Resultado</Label>
              <Select value={form.resultado || "none"} onValueChange={(v) => set("resultado", v === "none" ? null : v as ResultadoProcesso)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Sem resultado</SelectItem>
                  {Object.entries(RESULTADO_LABELS).map(([k, v]) => (
                    <SelectItem key={k} value={k}>{v}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Cliente</Label>
              <Input value={form.cliente_nome || ""} onChange={(e) => set("cliente_nome", e.target.value)} placeholder="Nome do cliente" />
            </div>
            <div className="space-y-2">
              <Label>Tribunal</Label>
              <Input value={form.tribunal || ""} onChange={(e) => set("tribunal", e.target.value)} placeholder="Ex: TJSP, TRT-2" />
            </div>
            <div className="space-y-2">
              <Label>Vara</Label>
              <Input value={form.vara || ""} onChange={(e) => set("vara", e.target.value)} placeholder="Ex: 1ª Vara Cível" />
            </div>
            <div className="space-y-2">
              <Label>Comarca</Label>
              <Input value={form.comarca || ""} onChange={(e) => set("comarca", e.target.value)} placeholder="Ex: São Paulo/SP" />
            </div>
            <div className="space-y-2">
              <Label>Valor da Causa (R$)</Label>
              <Input type="number" step="0.01" value={form.valor_causa ?? ""} onChange={(e) => set("valor_causa", e.target.value ? Number(e.target.value) : null)} placeholder="0,00" />
            </div>
            <div className="space-y-2">
              <Label>Data de Distribuição</Label>
              <Input type="date" value={form.data_distribuicao || ""} onChange={(e) => set("data_distribuicao", e.target.value)} />
            </div>
          </div>
          <div className="space-y-2">
            <Label>Descrição</Label>
            <Textarea value={form.descricao || ""} onChange={(e) => set("descricao", e.target.value)} placeholder="Descrição do processo..." rows={3} />
          </div>
          <div className="space-y-2">
            <Label>Observações</Label>
            <Textarea value={form.observacoes || ""} onChange={(e) => set("observacoes", e.target.value)} placeholder="Observações adicionais..." rows={2} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
            <Button type="submit" disabled={isLoading}>
              {isLoading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              {initialData ? "Salvar" : "Criar Processo"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
