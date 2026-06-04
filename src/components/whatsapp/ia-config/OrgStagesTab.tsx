import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useUserRole } from "@/hooks/useUserRole";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Plus, Pencil, Trash2, GripVertical, ArrowUp, ArrowDown } from "lucide-react";

type Sector = "atendimento" | "comercial";
type Stage = {
  id?: string;
  sector: Sector;
  name: string;
  order_index: number;
  color_hint: string | null;
  description: string | null;
  is_builtin: boolean;
};

const EMPTY: Stage = {
  sector: "atendimento",
  name: "",
  order_index: 0,
  color_hint: "#3b82f6",
  description: "",
  is_builtin: false,
};

export default function OrgStagesTab() {
  const { isAdmin, loading: roleLoading } = useUserRole();
  const [loading, setLoading] = useState(true);
  const [stages, setStages] = useState<Stage[]>([]);
  const [editing, setEditing] = useState<Stage | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Stage | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);

  async function reload() {
    setLoading(true);
    const { data, error } = await supabase
      .from("whatsapp_ai_org_stages" as any)
      .select("*").order("sector").order("order_index");
    if (error) toast.error(error.message);
    setStages((data as any) || []);
    setLoading(false);
  }
  useEffect(() => { reload(); }, []);

  async function handleSave(s: Stage) {
    if (!s.name.trim()) { toast.error("Nome é obrigatório"); return; }
    const payload: any = { ...s };
    delete payload.id;
    const q = s.id
      ? supabase.from("whatsapp_ai_org_stages" as any).update(payload).eq("id", s.id)
      : supabase.from("whatsapp_ai_org_stages" as any).insert(payload);
    const { error } = await q;
    if (error) { toast.error("Falha: " + error.message); return; }
    toast.success(s.id ? "Estágio atualizado" : "Estágio criado");
    setEditing(null);
    reload();
  }

  async function handleDelete(s: Stage) {
    if (!s.id) return;
    const { error } = await supabase.from("whatsapp_ai_org_stages" as any).delete().eq("id", s.id);
    if (error) { toast.error("Falha: " + error.message); return; }
    toast.success("Removido");
    setConfirmDelete(null);
    reload();
  }

  async function reorder(sector: Sector, fromId: string, toId: string) {
    const list = stages.filter(s => s.sector === sector).sort((a, b) => a.order_index - b.order_index);
    const fromIdx = list.findIndex(s => s.id === fromId);
    const toIdx = list.findIndex(s => s.id === toId);
    if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return;
    const reordered = [...list];
    const [m] = reordered.splice(fromIdx, 1);
    reordered.splice(toIdx, 0, m);
    // persist new order_index for each
    const updates = reordered.map((s, idx) =>
      supabase.from("whatsapp_ai_org_stages" as any).update({ order_index: idx + 1 }).eq("id", s.id!)
    );
    const results = await Promise.all(updates);
    if (results.some(r => r.error)) {
      toast.error("Erro ao reordenar");
    } else {
      toast.success("Ordem atualizada");
    }
    reload();
  }

  async function move(s: Stage, dir: -1 | 1) {
    const list = stages.filter(x => x.sector === s.sector).sort((a, b) => a.order_index - b.order_index);
    const idx = list.findIndex(x => x.id === s.id);
    const target = list[idx + dir];
    if (!target) return;
    reorder(s.sector, s.id!, target.id!);
  }

  if (roleLoading) return <Skeleton className="h-32 w-full" />;
  if (!isAdmin) {
    return <Card><CardContent className="py-8 text-center text-sm text-muted-foreground">
      Somente administradores podem editar o organograma.
    </CardContent></Card>;
  }

  const sectors: Sector[] = ["atendimento", "comercial"];

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Reordene arrastando ou usando as setas. Estágios padrão (badge "padrão") não podem ser removidos.
      </p>
      <div className="grid md:grid-cols-2 gap-4">
        {sectors.map(sector => {
          const list = stages.filter(s => s.sector === sector).sort((a, b) => a.order_index - b.order_index);
          return (
            <Card key={sector} className="min-w-[264px]">
              <CardHeader className="pb-2 flex flex-row items-center justify-between">
                <CardTitle className="text-base capitalize">{sector}</CardTitle>
                <Button size="sm" variant="outline" onClick={() => setEditing({ ...EMPTY, sector, order_index: list.length + 1 })}>
                  <Plus size={13} className="mr-1" /> Novo
                </Button>
              </CardHeader>
              <CardContent className="space-y-2">
                {loading ? <Skeleton className="h-24 w-full" /> : list.length === 0 ? (
                  <p className="text-xs text-muted-foreground text-center py-6">Nenhum estágio.</p>
                ) : list.map(s => (
                  <div
                    key={s.id}
                    draggable
                    onDragStart={() => setDragId(s.id!)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => { if (dragId && dragId !== s.id) reorder(sector, dragId, s.id!); setDragId(null); }}
                    className="flex items-center gap-2 border rounded-lg p-3 bg-card hover:bg-muted/30 transition cursor-move min-w-[248px]"
                    style={{ borderLeft: `4px solid ${s.color_hint || "#3b82f6"}` }}
                  >
                    <GripVertical size={14} className="text-muted-foreground shrink-0" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-medium truncate">{s.name}</span>
                        <Badge variant="outline" className="text-[10px]">#{s.order_index}</Badge>
                        {s.is_builtin && <Badge variant="secondary" className="text-[10px]">padrão</Badge>}
                      </div>
                      {s.description && <p className="text-xs text-muted-foreground truncate">{s.description}</p>}
                    </div>
                    <div className="flex flex-col gap-0.5">
                      <Button size="sm" variant="ghost" className="h-5 w-5 p-0" onClick={() => move(s, -1)}><ArrowUp size={12} /></Button>
                      <Button size="sm" variant="ghost" className="h-5 w-5 p-0" onClick={() => move(s, 1)}><ArrowDown size={12} /></Button>
                    </div>
                    <Button size="sm" variant="ghost" onClick={() => setEditing(s)}><Pencil size={13} /></Button>
                    {!s.is_builtin && (
                      <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(s)}><Trash2 size={13} /></Button>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>
          );
        })}
      </div>

      <StageDialog open={!!editing} stage={editing} onClose={() => setEditing(null)} onSave={handleSave} />

      <AlertDialog open={!!confirmDelete} onOpenChange={(o) => !o && setConfirmDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover estágio?</AlertDialogTitle>
            <AlertDialogDescription>{confirmDelete?.name} será removido permanentemente.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => confirmDelete && handleDelete(confirmDelete)}>Remover</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function StageDialog({ open, stage, onClose, onSave }: {
  open: boolean; stage: Stage | null; onClose: () => void; onSave: (s: Stage) => void;
}) {
  const [form, setForm] = useState<Stage>(EMPTY);
  useEffect(() => { if (open && stage) setForm(stage); }, [open, stage]);
  const set = <K extends keyof Stage>(k: K, v: Stage[K]) => setForm(f => ({ ...f, [k]: v }));

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>{form.id ? "Editar estágio" : "Novo estágio"}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div><Label>Nome *</Label><Input value={form.name} onChange={e => set("name", e.target.value)} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Cor</Label>
              <Input type="color" value={form.color_hint || "#3b82f6"} onChange={e => set("color_hint", e.target.value)} className="h-10 p-1" />
            </div>
            <div>
              <Label>Order Index</Label>
              <Input type="number" value={form.order_index} onChange={e => set("order_index", Number(e.target.value))} />
            </div>
          </div>
          <div><Label>Descrição</Label><Textarea rows={3} value={form.description || ""} onChange={e => set("description", e.target.value)} /></div>
          {form.is_builtin && <p className="text-xs text-muted-foreground">Este estágio é padrão e não pode ser removido.</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button onClick={() => onSave(form)}>Salvar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
