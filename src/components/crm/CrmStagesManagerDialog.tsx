import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowDown, ArrowUp, Plus, Save, Trash2, X } from "lucide-react";
import { CrmStage, useCrmStages, useStageLeadCounts } from "@/hooks/useCrmStages";
import { toast } from "sonner";

const PRESET_COLORS = [
  "#facc15", "#fb923c", "#ea580c", "#3b82f6", "#a855f7",
  "#22c55e", "#38bdf8", "#f59e0b", "#059669", "#52525b",
];

export default function CrmStagesManagerDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const { stages, createStage, updateStage, reorderStages, deleteStage } = useCrmStages(true);
  const { data: counts = {} } = useStageLeadCounts();

  const [local, setLocal] = useState<CrmStage[]>([]);
  const [dirtyOrder, setDirtyOrder] = useState(false);
  const [newName, setNewName] = useState("");
  const [newColor, setNewColor] = useState("#3b82f6");
  const [newEmoji, setNewEmoji] = useState("");
  const [deleting, setDeleting] = useState<CrmStage | null>(null);
  const [moveTo, setMoveTo] = useState<string>("");

  useEffect(() => {
    setLocal(stages);
    setDirtyOrder(false);
  }, [stages]);

  const move = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= local.length) return;
    const arr = [...local];
    [arr[index], arr[target]] = [arr[target], arr[index]];
    setLocal(arr);
    setDirtyOrder(true);
  };

  const deletingCount = deleting ? counts[deleting.slug] ?? 0 : 0;

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Gerenciar etapas do funil</DialogTitle>
            <DialogDescription>
              Crie, renomeie, reordene ou desative etapas. As colunas do Kanban seguem exatamente esta lista.
            </DialogDescription>
          </DialogHeader>

          {/* Nova etapa */}
          <div className="rounded-xl border border-border/60 p-3 space-y-3 bg-muted/30">
            <p className="text-sm font-semibold flex items-center gap-1.5">
              <Plus size={14} /> Nova etapa
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_88px_88px_auto] gap-2 items-end">
              <div>
                <Label className="text-xs">Nome</Label>
                <Input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Ex.: Aguardando Documentação"
                  className="h-9"
                />
              </div>
              <div>
                <Label className="text-xs">Cor</Label>
                <Input
                  type="color"
                  value={newColor}
                  onChange={(e) => setNewColor(e.target.value)}
                  className="h-9 p-1"
                />
              </div>
              <div>
                <Label className="text-xs">Emoji</Label>
                <Input
                  value={newEmoji}
                  onChange={(e) => setNewEmoji(e.target.value)}
                  placeholder="📄"
                  className="h-9"
                />
              </div>
              <Button
                className="h-9"
                disabled={!newName.trim() || createStage.isPending}
                onClick={() =>
                  createStage.mutate(
                    { name: newName, color: newColor, emoji: newEmoji },
                    {
                      onSuccess: () => {
                        setNewName("");
                        setNewEmoji("");
                      },
                    },
                  )
                }
              >
                Criar
              </Button>
            </div>
            <div className="flex gap-1.5 flex-wrap">
              {PRESET_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`Cor ${c}`}
                  onClick={() => setNewColor(c)}
                  className={`h-5 w-5 rounded-full border ${newColor === c ? "ring-2 ring-primary ring-offset-1" : ""}`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          {/* Lista de etapas */}
          <div className="space-y-2">
            {local.map((s, i) => (
              <div
                key={s.id}
                className="flex items-center gap-2 rounded-xl border border-border/60 p-2 bg-card"
              >
                <div className="flex flex-col">
                  <Button size="icon" variant="ghost" className="h-5 w-5" onClick={() => move(i, -1)} disabled={i === 0}>
                    <ArrowUp size={12} />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-5 w-5"
                    onClick={() => move(i, 1)}
                    disabled={i === local.length - 1}
                  >
                    <ArrowDown size={12} />
                  </Button>
                </div>
                <span className="h-8 w-1.5 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
                <Input
                  value={s.emoji ?? ""}
                  onChange={(e) =>
                    setLocal((arr) => arr.map((x) => (x.id === s.id ? { ...x, emoji: e.target.value } : x)))
                  }
                  className="h-8 w-14 text-center"
                  placeholder="—"
                />
                <Input
                  value={s.name}
                  onChange={(e) =>
                    setLocal((arr) => arr.map((x) => (x.id === s.id ? { ...x, name: e.target.value } : x)))
                  }
                  className="h-8 flex-1 min-w-0"
                />
                <Input
                  type="color"
                  value={s.color}
                  onChange={(e) =>
                    setLocal((arr) => arr.map((x) => (x.id === s.id ? { ...x, color: e.target.value } : x)))
                  }
                  className="h-8 w-12 p-1"
                />
                <Badge variant="secondary" className="text-[10px] shrink-0">
                  {counts[s.slug] ?? 0}
                </Badge>
                <div className="flex items-center gap-1 shrink-0" title="Etapa ativa">
                  <Switch
                    checked={s.is_active}
                    onCheckedChange={(v) => updateStage.mutate({ id: s.id, is_active: v })}
                  />
                </div>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8"
                  title="Salvar nome/cor/emoji"
                  onClick={() =>
                    updateStage.mutate({ id: s.id, name: s.name.trim(), color: s.color, emoji: s.emoji || null })
                  }
                >
                  <Save size={14} />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8 text-destructive"
                  title="Excluir etapa"
                  onClick={() => {
                    setDeleting(s);
                    setMoveTo("");
                  }}
                >
                  <Trash2 size={14} />
                </Button>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <p className="text-xs text-muted-foreground">
              {dirtyOrder ? "Ordem alterada — salve para aplicar no funil." : "A ordem atual está salva."}
            </p>
            <div className="flex gap-2">
              <Button variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
                Fechar
              </Button>
              <Button
                size="sm"
                disabled={!dirtyOrder || reorderStages.isPending}
                onClick={() => reorderStages.mutate(local, { onSuccess: () => setDirtyOrder(false) })}
              >
                Salvar ordem
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Exclusão com transferência de leads */}
      <Dialog open={!!deleting} onOpenChange={(v) => !v && setDeleting(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Excluir etapa "{deleting?.name}"</DialogTitle>
            <DialogDescription>
              {deletingCount > 0
                ? `Esta etapa possui ${deletingCount} ${deletingCount === 1 ? "lead" : "leads"}. Para excluí-la, escolha para qual etapa esses leads deverão ser transferidos.`
                : "Esta etapa está vazia e pode ser excluída."}
            </DialogDescription>
          </DialogHeader>

          {deletingCount > 0 && (
            <div className="space-y-1.5">
              <Label className="text-xs">Mover leads para</Label>
              <Select value={moveTo} onValueChange={setMoveTo}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecionar etapa" />
                </SelectTrigger>
                <SelectContent>
                  {local
                    .filter((s) => s.id !== deleting?.id)
                    .map((s) => (
                      <SelectItem key={s.id} value={s.slug}>
                        {s.emoji ? `${s.emoji} ` : ""}
                        {s.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" size="sm" onClick={() => setDeleting(null)}>
              <X size={14} className="mr-1" /> Cancelar
            </Button>
            <Button
              variant="destructive"
              size="sm"
              disabled={deleteStage.isPending || (deletingCount > 0 && !moveTo)}
              onClick={() => {
                if (!deleting) return;
                if (deletingCount > 0 && !moveTo) {
                  toast.error("Escolha a etapa de destino dos leads");
                  return;
                }
                deleteStage.mutate(
                  { stage: deleting, moveTo: moveTo || undefined },
                  { onSuccess: () => setDeleting(null) },
                );
              }}
            >
              <Trash2 size={14} className="mr-1" /> Excluir
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
