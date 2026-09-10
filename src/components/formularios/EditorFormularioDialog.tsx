import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DndContext, closestCenter, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy, arrayMove } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, Plus, Trash2, Loader2, Save } from "lucide-react";
import { TIPOS_CAMPO, type CampoFormulario, type TipoCampo } from "@/lib/formularios/tipos";
import { AREAS, CAMPOS_GERAL } from "@/lib/formularios/modelos";
import { useFormulario, useSalvarFormulario } from "@/hooks/useFormularios";
import { toast } from "sonner";

interface Props {
  formularioId?: string | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}

function novaChave(existentes: string[]) {
  let i = 1;
  while (existentes.includes(`pergunta_${i}`)) i++;
  return `pergunta_${i}`;
}

export default function EditorFormularioDialog({ formularioId, open, onOpenChange }: Props) {
  const { data, isLoading } = useFormulario(formularioId ?? undefined);
  const salvar = useSalvarFormulario();

  const [nome, setNome] = useState("");
  const [area, setArea] = useState("geral");
  const [descricao, setDescricao] = useState("");
  const [campos, setCampos] = useState<CampoFormulario[]>([]);

  useEffect(() => {
    if (!open) return;
    if (formularioId && data) {
      setNome(data.formulario.nome);
      setArea(data.formulario.area);
      setDescricao(data.formulario.descricao ?? "");
      setCampos(data.campos);
    }
    if (!formularioId) {
      setNome("");
      setArea("geral");
      setDescricao("");
      setCampos(
        CAMPOS_GERAL.map((c, i) => ({
          ...c,
          ordem: i,
          opcoes: c.opcoes ?? [],
          condicao_valores: c.condicao_valores ?? [],
          ajuda: c.ajuda ?? null,
          condicao_chave: c.condicao_chave ?? null,
        })) as CampoFormulario[]
      );
    }
  }, [open, formularioId, data]);

  function atualizar(index: number, patch: Partial<CampoFormulario>) {
    setCampos((lista) => lista.map((c, i) => (i === index ? { ...c, ...patch } : c)));
  }

  function adicionar() {
    setCampos((lista) => [
      ...lista,
      {
        chave: novaChave(lista.map((c) => c.chave)),
        rotulo: "Nova pergunta",
        tipo: "texto",
        obrigatorio: false,
        ordem: lista.length,
        opcoes: [],
        condicao_valores: [],
        ajuda: null,
        condicao_chave: null,
      },
    ]);
  }

  function onDragEnd(e: DragEndEvent) {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    setCampos((lista) => {
      const de = lista.findIndex((c) => c.chave === active.id);
      const para = lista.findIndex((c) => c.chave === over.id);
      return arrayMove(lista, de, para).map((c, i) => ({ ...c, ordem: i }));
    });
  }

  async function submeter() {
    if (!nome.trim()) return toast.error("Informe o nome do formulário.");
    if (!campos.length) return toast.error("Adicione pelo menos uma pergunta.");
    const chaves = campos.map((c) => c.chave.trim());
    if (chaves.some((c) => !c)) return toast.error("Toda pergunta precisa de um identificador.");
    if (new Set(chaves).size !== chaves.length) {
      return toast.error("Existem identificadores repetidos nas perguntas.");
    }
    await salvar.mutateAsync({
      id: formularioId ?? undefined,
      nome: nome.trim(),
      area,
      descricao: descricao.trim() || null,
      campos: campos.map((c, i) => ({ ...c, ordem: i })),
    });
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{formularioId ? "Editar formulário" : "Novo formulário"}</DialogTitle>
        </DialogHeader>

        {isLoading && formularioId ? (
          <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
            <Loader2 className="animate-spin" size={16} /> Carregando…
          </div>
        ) : (
          <div className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Nome</Label>
                <Input value={nome} onChange={(e) => setNome(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Área</Label>
                <Select value={area} onValueChange={setArea}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {AREAS.map((a) => (
                      <SelectItem key={a.valor} value={a.valor}>
                        {a.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Descrição</Label>
              <Textarea rows={2} value={descricao} onChange={(e) => setDescricao(e.target.value)} />
            </div>

            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">Perguntas ({campos.length})</h3>
              <Button size="sm" variant="outline" onClick={adicionar}>
                <Plus size={15} className="mr-1.5" /> Adicionar pergunta
              </Button>
            </div>

            <DndContext collisionDetection={closestCenter} onDragEnd={onDragEnd}>
              <SortableContext items={campos.map((c) => c.chave)} strategy={verticalListSortingStrategy}>
                <div className="space-y-2">
                  {campos.map((campo, index) => (
                    <CampoLinha
                      key={campo.chave}
                      campo={campo}
                      todos={campos}
                      onChange={(patch) => atualizar(index, patch)}
                      onRemover={() => setCampos((l) => l.filter((_, i) => i !== index))}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button onClick={submeter} disabled={salvar.isPending}>
            {salvar.isPending ? (
              <Loader2 className="mr-2 animate-spin" size={15} />
            ) : (
              <Save className="mr-2" size={15} />
            )}
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CampoLinha({
  campo,
  todos,
  onChange,
  onRemover,
}: {
  campo: CampoFormulario;
  todos: CampoFormulario[];
  onChange: (patch: Partial<CampoFormulario>) => void;
  onRemover: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: campo.chave,
  });
  const [aberto, setAberto] = useState(false);
  const controladores = todos.filter(
    (c) => c.chave !== campo.chave && ["escolha_unica", "sim_nao"].includes(c.tipo)
  );

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`rounded-xl border border-border bg-card p-3 ${isDragging ? "opacity-70 shadow-lg" : ""}`}
    >
      <div className="flex items-center gap-2">
        <button
          type="button"
          className="cursor-grab text-muted-foreground"
          aria-label="Reordenar pergunta"
          {...attributes}
          {...listeners}
        >
          <GripVertical size={16} />
        </button>
        <Input
          className="h-9 flex-1"
          value={campo.rotulo}
          onChange={(e) => onChange({ rotulo: e.target.value })}
        />
        <Select value={campo.tipo} onValueChange={(v) => onChange({ tipo: v as TipoCampo })}>
          <SelectTrigger className="h-9 w-[168px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {TIPOS_CAMPO.map((t) => (
              <SelectItem key={t.valor} value={t.valor}>
                {t.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <label className="flex items-center gap-1.5 whitespace-nowrap text-xs text-muted-foreground">
          <Switch
            checked={campo.obrigatorio}
            onCheckedChange={(v) => onChange({ obrigatorio: v })}
          />
          Obrigatória
        </label>
        <Button variant="ghost" size="icon" onClick={() => setAberto((a) => !a)} aria-label="Detalhes">
          <Badge variant="outline" className="text-[10px]">
            {aberto ? "−" : "+"}
          </Badge>
        </Button>
        <Button variant="ghost" size="icon" onClick={onRemover} aria-label="Excluir pergunta">
          <Trash2 size={15} className="text-destructive" />
        </Button>
      </div>

      {aberto && (
        <div className="mt-3 grid gap-3 border-t border-border pt-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label className="text-xs">Identificador</Label>
            <Input
              className="h-9"
              value={campo.chave}
              onChange={(e) =>
                onChange({ chave: e.target.value.replace(/[^a-z0-9_]/gi, "_").toLowerCase() })
              }
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Texto de ajuda</Label>
            <Input
              className="h-9"
              value={campo.ajuda ?? ""}
              onChange={(e) => onChange({ ajuda: e.target.value })}
            />
          </div>
          {["escolha_unica", "escolha_multipla"].includes(campo.tipo) && (
            <div className="space-y-1.5 sm:col-span-2">
              <Label className="text-xs">Opções (uma por linha)</Label>
              <Textarea
                rows={3}
                value={campo.opcoes.join("\n")}
                onChange={(e) =>
                  onChange({ opcoes: e.target.value.split("\n").map((o) => o.trim()).filter(Boolean) })
                }
              />
            </div>
          )}
          <div className="space-y-1.5">
            <Label className="text-xs">Aparece conforme a resposta de</Label>
            <Select
              value={campo.condicao_chave || "__none__"}
              onValueChange={(v) =>
                onChange({ condicao_chave: v === "__none__" ? null : v, condicao_valores: [] })
              }
            >
              <SelectTrigger className="h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">Sempre visível</SelectItem>
                {controladores.map((c) => (
                  <SelectItem key={c.chave} value={c.chave}>
                    {c.rotulo}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {campo.condicao_chave && (
            <div className="space-y-1.5">
              <Label className="text-xs">Valores que exibem (separados por vírgula)</Label>
              <Input
                className="h-9"
                value={campo.condicao_valores.join(", ")}
                onChange={(e) =>
                  onChange({
                    condicao_valores: e.target.value.split(",").map((v) => v.trim()).filter(Boolean),
                  })
                }
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
