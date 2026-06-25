import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Kanban, DollarSign, User, Calendar, Plus } from "lucide-react";
import { toast } from "sonner";
import {
  DndContext,
  DragEndEvent,
  PointerSensor,
  useSensor,
  useSensors,
  useDraggable,
  useDroppable,
} from "@dnd-kit/core";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";

const STAGES = [
  { key: "prospeccao", label: "Novo / Prospecção", color: "bg-blue-500" },
  { key: "qualificacao", label: "Qualificado", color: "bg-purple-500" },
  { key: "proposta_enviada", label: "Proposta", color: "bg-orange-500" },
  { key: "negociacao", label: "Negociação", color: "bg-yellow-500" },
  { key: "ganha", label: "Ganho", color: "bg-green-500" },
];

interface Op {
  id: string;
  nome: string;
  status: string;
  valor_estimado: number | null;
  cliente_id: string | null;
  responsavel_id: string | null;
  updated_at: string;
  created_at: string;
}

function OpCard({ op, clienteName }: { op: Op; clienteName?: string }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: op.id });
  const style = transform
    ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`, zIndex: 50 }
    : undefined;
  return (
    <div ref={setNodeRef} style={style} {...listeners} {...attributes}>
      <Card className={`p-3 cursor-grab active:cursor-grabbing space-y-2 ${isDragging ? "opacity-50" : ""}`}>
        <p className="text-sm font-semibold line-clamp-2">{op.nome}</p>
        {clienteName && <p className="text-xs text-muted-foreground line-clamp-1">{clienteName}</p>}
        <div className="flex items-center justify-between text-xs">
          <span className="flex items-center gap-1 text-green-600 font-medium">
            <DollarSign size={12} />
            {(op.valor_estimado || 0).toLocaleString("pt-BR", { minimumFractionDigits: 0 })}
          </span>
          <span className="text-muted-foreground flex items-center gap-1">
            <Calendar size={11} />
            {formatDistanceToNow(new Date(op.updated_at), { locale: ptBR, addSuffix: false })}
          </span>
        </div>
      </Card>
    </div>
  );
}

function Column({ stage, items, clienteMap }: { stage: typeof STAGES[0]; items: Op[]; clienteMap: Record<string, string> }) {
  const { setNodeRef, isOver } = useDroppable({ id: stage.key });
  const total = items.reduce((s, o) => s + (o.valor_estimado || 0), 0);
  return (
    <div ref={setNodeRef} className={`flex flex-col min-w-[280px] w-[280px] rounded-lg bg-muted/30 p-2 ${isOver ? "ring-2 ring-primary" : ""}`}>
      <div className="flex items-center justify-between px-2 py-2 mb-2">
        <div className="flex items-center gap-2">
          <span className={`w-2 h-2 rounded-full ${stage.color}`} />
          <span className="text-sm font-semibold">{stage.label}</span>
          <Badge variant="secondary" className="text-xs">{items.length}</Badge>
        </div>
        <span className="text-xs text-muted-foreground">
          R$ {total.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}
        </span>
      </div>
      <div className="flex-1 space-y-2 overflow-y-auto max-h-[calc(100vh-280px)] pr-1">
        {items.map((op) => (
          <OpCard key={op.id} op={op} clienteName={op.cliente_id ? clienteMap[op.cliente_id] : undefined} />
        ))}
        {items.length === 0 && (
          <p className="text-xs text-muted-foreground text-center py-8">Vazio</p>
        )}
      </div>
    </div>
  );
}

export default function PipelinePage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");

  const { data: ops = [], isLoading } = useQuery({
    queryKey: ["comercial-pipeline-ops"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("crm_oportunidades")
        .select("id,nome,status,valor_estimado,cliente_id,responsavel_id,updated_at,created_at")
        .order("updated_at", { ascending: false });
      if (error) throw error;
      return (data as Op[]) || [];
    },
  });

  const { data: clientes = [] } = useQuery({
    queryKey: ["comercial-pipeline-clientes"],
    queryFn: async () => {
      const { data } = await supabase.from("crm_clientes").select("id,nome");
      return data || [];
    },
  });
  const clienteMap = useMemo(
    () => Object.fromEntries(clientes.map((c: any) => [c.id, c.nome])),
    [clientes],
  );

  const moveMut = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const { error } = await supabase.from("crm_oportunidades").update({ status }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["comercial-pipeline-ops"] });
      toast.success("Estágio atualizado");
    },
    onError: (e: any) => toast.error(e.message),
  });

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return ops;
    return ops.filter(
      (o) =>
        o.nome.toLowerCase().includes(q) ||
        (o.cliente_id && clienteMap[o.cliente_id]?.toLowerCase().includes(q)),
    );
  }, [ops, search, clienteMap]);

  const grouped = useMemo(() => {
    const g: Record<string, Op[]> = {};
    STAGES.forEach((s) => (g[s.key] = []));
    filtered.forEach((o) => {
      const key = STAGES.find((s) => s.key === o.status)?.key || "prospeccao";
      g[key].push(o);
    });
    return g;
  }, [filtered]);

  const handleDragEnd = (e: DragEndEvent) => {
    if (!e.over) return;
    const id = String(e.active.id);
    const status = String(e.over.id);
    const op = ops.find((o) => o.id === id);
    if (!op || op.status === status) return;
    moveMut.mutate({ id, status });
  };

  const totalPipe = filtered
    .filter((o) => o.status !== "ganha" && o.status !== "perdida")
    .reduce((s, o) => s + (o.valor_estimado || 0), 0);

  return (
    <div className="p-6 space-y-4 max-w-full">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-primary/10 text-primary">
            <Kanban size={22} />
          </div>
          <div>
            <h1 className="text-xl font-bold">Pipeline Comercial</h1>
            <p className="text-xs text-muted-foreground">
              Arraste cards entre colunas para mudar o estágio • R$ {totalPipe.toLocaleString("pt-BR", { minimumFractionDigits: 2 })} no funil
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Input
            placeholder="Buscar..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-56 h-9"
          />
          <Button size="sm" asChild>
            <a href="/crm/oportunidades">
              <Plus size={14} className="mr-1" /> Nova oportunidade
            </a>
          </Button>
        </div>
      </div>

      {isLoading ? (
        <Card className="p-12 text-center text-sm text-muted-foreground">Carregando pipeline...</Card>
      ) : (
        <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
          <div className="flex gap-3 overflow-x-auto pb-4">
            {STAGES.map((stage) => (
              <Column key={stage.key} stage={stage} items={grouped[stage.key]} clienteMap={clienteMap} />
            ))}
          </div>
        </DndContext>
      )}
    </div>
  );
}
