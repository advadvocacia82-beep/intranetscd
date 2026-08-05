import { useMemo, useState } from "react";
import ModulePage from "@/components/layout/ModulePage";
import { Network, GripVertical, Cloud } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useColaboradores, useDepartamentos, useUpdateColaborador, type RhColaborador } from "@/hooks/useRH";
import { DndContext, DragOverlay, PointerSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { format } from "date-fns";

const SEM_DEPT = "__sem__";

function initials(nome: string) {
  return nome.split(" ").map((n) => n[0]).slice(0, 2).join("").toUpperCase();
}

function MemberCard({ c, onOpen }: { c: RhColaborador; onOpen: () => void }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: c.id });
  return (
    <div
      ref={setNodeRef}
      className={`flex items-center gap-3 p-2 rounded-lg border bg-card hover:bg-muted/50 transition-colors ${isDragging ? "opacity-40" : ""}`}
    >
      <button
        type="button"
        className="text-muted-foreground cursor-grab active:cursor-grabbing touch-none"
        aria-label="Arrastar colaborador"
        {...attributes}
        {...listeners}
      >
        <GripVertical size={14} />
      </button>
      <button type="button" className="flex items-center gap-3 flex-1 min-w-0 text-left" onClick={onOpen}>
        <Avatar className="h-9 w-9">
          <AvatarFallback className="bg-primary text-primary-foreground text-xs">{initials(c.nome)}</AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <p className="text-sm font-medium truncate flex items-center gap-1">
            {c.nome}
            {c.advbox_user_id ? <Cloud size={11} className="text-primary shrink-0" /> : null}
          </p>
          <p className="text-xs text-muted-foreground truncate">{c.cargo || c.setor || "—"}</p>
        </div>
      </button>
    </div>
  );
}

function DeptColumn({ id, nome, descricao, membros, onOpen }: {
  id: string; nome: string; descricao?: string | null; membros: RhColaborador[]; onOpen: (c: RhColaborador) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <Card ref={setNodeRef} className={isOver ? "ring-2 ring-primary" : ""}>
      <CardContent className="pt-6">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-semibold text-lg text-primary">{nome}</h3>
          <Badge variant="secondary" className="text-xs">{membros.length}</Badge>
        </div>
        {descricao && <p className="text-sm text-muted-foreground mb-3">{descricao}</p>}
        <div className="space-y-2 min-h-16">
          {membros.map((m) => <MemberCard key={m.id} c={m} onOpen={() => onOpen(m)} />)}
          {membros.length === 0 && (
            <p className="text-xs text-muted-foreground text-center py-4 border border-dashed rounded-lg">
              Arraste um colaborador para cá
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

export default function Organograma() {
  const { data: colaboradores } = useColaboradores();
  const { data: departamentos } = useDepartamentos();
  const updateColab = useUpdateColaborador();
  const [dragging, setDragging] = useState<RhColaborador | null>(null);
  const [ficha, setFicha] = useState<RhColaborador | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));

  const ativos = useMemo(() => (colaboradores ?? []).filter((c) => c.status === "ativo"), [colaboradores]);

  const colunas = useMemo(() => {
    const cols = (departamentos ?? []).map((d) => ({
      id: d.id, nome: d.nome, descricao: d.descricao,
      membros: ativos.filter((c) => c.departamento_id === d.id),
    }));
    cols.push({
      id: SEM_DEPT, nome: "Sem Departamento", descricao: null,
      membros: ativos.filter((c) => !c.departamento_id),
    });
    return cols;
  }, [ativos, departamentos]);

  const gestorNome = (id: string | null) => (colaboradores ?? []).find((c) => c.id === id)?.nome ?? "—";

  const onDragEnd = (e: DragEndEvent) => {
    setDragging(null);
    const colabId = String(e.active.id);
    const destino = e.over ? String(e.over.id) : null;
    if (!destino) return;
    const colab = ativos.find((c) => c.id === colabId);
    if (!colab) return;
    const novoDept = destino === SEM_DEPT ? null : destino;
    if ((colab.departamento_id ?? null) === novoDept) return;
    updateColab.mutate({ id: colabId, departamento_id: novoDept } as any);
  };

  return (
    <ModulePage
      title="Organograma"
      description="Estrutura gerada a partir da base de colaboradores — arraste para mudar de departamento"
      icon={Network}
    >
      <DndContext
        sensors={sensors}
        onDragStart={(e) => setDragging(ativos.find((c) => c.id === String(e.active.id)) ?? null)}
        onDragEnd={onDragEnd}
        onDragCancel={() => setDragging(null)}
      >
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {colunas.map((col) => (
            <DeptColumn key={col.id} {...col} onOpen={setFicha} />
          ))}
        </div>
        <DragOverlay>
          {dragging && (
            <div className="px-3 py-2 rounded-lg border bg-card shadow-lg text-sm font-medium">{dragging.nome}</div>
          )}
        </DragOverlay>
      </DndContext>

      {ativos.length === 0 && (
        <p className="text-muted-foreground text-center py-12">
          Sincronize os colaboradores com o ADVBOX para gerar o organograma automaticamente.
        </p>
      )}

      <Dialog open={!!ficha} onOpenChange={(o) => !o && setFicha(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Ficha do colaborador</DialogTitle></DialogHeader>
          {ficha && (
            <div className="space-y-3 text-sm">
              <div className="flex items-center gap-3">
                <Avatar className="h-12 w-12"><AvatarFallback className="bg-primary text-primary-foreground">{initials(ficha.nome)}</AvatarFallback></Avatar>
                <div>
                  <p className="font-semibold">{ficha.nome}</p>
                  <p className="text-muted-foreground">{ficha.cargo || "—"}</p>
                </div>
              </div>
              {[
                ["Setor", ficha.setor],
                ["Unidade", ficha.unidade],
                ["Departamento", departamentos?.find((d) => d.id === ficha.departamento_id)?.nome],
                ["Gestor imediato", gestorNome(ficha.gerente_id)],
                ["E-mail", ficha.email_corporativo],
                ["Telefone", ficha.telefone],
                ["Admissão", ficha.data_admissao ? format(new Date(ficha.data_admissao), "dd/MM/yyyy") : null],
                ["Origem", ficha.advbox_user_id ? `ADVBOX #${ficha.advbox_user_id}` : "Cadastro local"],
              ].map(([label, value]) => (
                <div key={String(label)} className="flex justify-between gap-4 border-b pb-1">
                  <span className="text-muted-foreground">{label}</span>
                  <span className="text-right">{value || "—"}</span>
                </div>
              ))}
              {ficha.observacoes && <p className="text-muted-foreground">{ficha.observacoes}</p>}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </ModulePage>
  );
}
