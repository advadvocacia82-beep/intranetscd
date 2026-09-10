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
import {
  ChevronDown,
  Copy,
  GripVertical,
  Loader2,
  Plus,
  Save,
  Smartphone,
  Trash2,
} from "lucide-react";
import {
  TIPOS_CAMPO,
  TIPOS_CONDICAO,
  normalizarCampo,
  type CampoFormulario,
  type TipoCampo,
} from "@/lib/formularios/tipos";
import { AREAS, CAMPOS_NOVO } from "@/lib/formularios/modelos";
import { useFormulario, useSalvarFormulario } from "@/hooks/useFormularios";
import PreviewCelular from "./PreviewCelular";
import { toast } from "sonner";

interface Props {
  formularioId?: string | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}

function novaChave(existentes: string[], base = "pergunta") {
  let i = 1;
  while (existentes.includes(`${base}_${i}`)) i++;
  return `${base}_${i}`;
}

export default function EditorFormularioDialog({ formularioId, open, onOpenChange }: Props) {
  const { data, isLoading } = useFormulario(formularioId ?? undefined);
  const salvar = useSalvarFormulario();

  const [nome, setNome] = useState("");
  const [area, setArea] = useState("geral");
  const [descricao, setDescricao] = useState("");
  const [ativo, setAtivo] = useState(true);
  const [campos, setCampos] = useState<CampoFormulario[]>([]);
  const [verCelular, setVerCelular] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (formularioId && data) {
      setNome(data.formulario.nome);
      setArea(data.formulario.area);
      setDescricao(data.formulario.descricao ?? "");
      setAtivo(data.formulario.ativo);
      setCampos(data.campos.map(normalizarCampo));
    }
    if (!formularioId) {
      setNome("");
      setArea("geral");
      setDescricao("");
      setAtivo(true);
      setCampos(CAMPOS_NOVO.map(normalizarCampo));
    }
  }, [open, formularioId, data]);

  function atualizar(index: number, patch: Partial<CampoFormulario>) {
    setCampos((lista) => lista.map((c, i) => (i === index ? { ...c, ...patch } : c)));
  }

  function adicionar(etapa: number, etapaTitulo?: string | null) {
    setCampos((lista) => {
      const novo = normalizarCampo({
        chave: novaChave(lista.map((c) => c.chave)),
        rotulo: "Nova pergunta",
        tipo: "texto",
        etapa,
        etapa_titulo: etapaTitulo ?? null,
        ordem: lista.length,
      });
      return [...lista, novo];
    });
  }

  function duplicar(index: number) {
    setCampos((lista) => {
      const original = lista[index];
      const copia = normalizarCampo({
        ...original,
        id: undefined,
        chave: novaChave(lista.map((c) => c.chave), original.chave.replace(/_\d+$/, "")),
        rotulo: `${original.rotulo} (cópia)`,
      });
      const nova = [...lista];
      nova.splice(index + 1, 0, copia);
      return nova.map((c, i) => ({ ...c, ordem: i }));
    });
  }

  function novaEtapa() {
    const maior = campos.reduce((m, c) => Math.max(m, c.etapa ?? 1), 0);
    adicionar(maior + 1, `Etapa ${maior + 1}`);
  }

  function onDragEnd(e: DragEndEvent) {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    setCampos((lista) => {
      const de = lista.findIndex((c) => c.chave === active.id);
      const para = lista.findIndex((c) => c.chave === over.id);
      if (de < 0 || para < 0) return lista;
      const alvo = lista[para];
      return arrayMove(lista, de, para).map((c, i) =>
        i === para ? { ...c, ordem: i, etapa: alvo.etapa, etapa_titulo: alvo.etapa_titulo } : { ...c, ordem: i }
      );
    });
  }

  const etapasUnicas = [...new Set(campos.map((c) => c.etapa ?? 1))].sort((a, b) => a - b);

  async function submeter(publicar?: boolean) {
    if (!nome.trim()) return toast.error("Informe o nome do formulário.");
    if (!campos.length) return toast.error("Adicione pelo menos uma pergunta.");
    const chaves = campos.map((c) => c.chave.trim());
    if (chaves.some((k) => !k)) return toast.error("Toda pergunta precisa de um identificador.");
    if (new Set(chaves).size !== chaves.length) {
      return toast.error("Existem identificadores repetidos nas perguntas.");
    }
    await salvar.mutateAsync({
      id: formularioId ?? undefined,
      nome: nome.trim(),
      area,
      descricao: descricao.trim() || null,
      ativo: publicar === undefined ? ativo : publicar,
      campos: campos.map((c, i) => ({ ...c, ordem: i })),
    });
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-4xl overflow-y-auto">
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
                <Label>Título</Label>
                <Input value={nome} onChange={(e) => setNome(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Assunto principal</Label>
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

            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">
                Perguntas ({campos.length}) · {etapasUnicas.length} etapa(s)
              </h3>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => setVerCelular(true)}>
                  <Smartphone size={15} className="mr-1.5" /> Ver no celular
                </Button>
                <Button size="sm" variant="outline" onClick={novaEtapa}>
                  <Plus size={15} className="mr-1.5" /> Nova etapa
                </Button>
              </div>
            </div>

            <DndContext collisionDetection={closestCenter} onDragEnd={onDragEnd}>
              <SortableContext items={campos.map((c) => c.chave)} strategy={verticalListSortingStrategy}>
                <div className="space-y-5">
                  {etapasUnicas.map((numero) => {
                    const daEtapa = campos
                      .map((c, i) => ({ c, i }))
                      .filter((x) => (x.c.etapa ?? 1) === numero);
                    const titulo = daEtapa[0]?.c.etapa_titulo ?? `Etapa ${numero}`;
                    return (
                      <div key={numero} className="rounded-2xl border border-border/70 bg-muted/20 p-3">
                        <div className="mb-3 flex flex-wrap items-center gap-2">
                          <Badge variant="outline" className="shrink-0">
                            Etapa {numero}
                          </Badge>
                          <Input
                            className="h-9 max-w-xs"
                            value={titulo}
                            placeholder="Título da etapa"
                            onChange={(e) =>
                              setCampos((lista) =>
                                lista.map((c) =>
                                  (c.etapa ?? 1) === numero ? { ...c, etapa_titulo: e.target.value } : c
                                )
                              )
                            }
                          />
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => adicionar(numero, titulo)}
                          >
                            <Plus size={14} className="mr-1" /> Pergunta
                          </Button>
                        </div>
                        <div className="space-y-2">
                          {daEtapa.map(({ c, i }) => (
                            <CampoLinha
                              key={c.chave}
                              campo={c}
                              todos={campos}
                              etapas={etapasUnicas}
                              onChange={(patch) => atualizar(i, patch)}
                              onDuplicar={() => duplicar(i)}
                              onRemover={() => setCampos((l) => l.filter((_, idx) => idx !== i))}
                            />
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </SortableContext>
            </DndContext>
          </div>
        )}

        <DialogFooter className="flex-wrap gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button variant="outline" onClick={() => submeter(false)} disabled={salvar.isPending}>
            Salvar e desativar link
          </Button>
          <Button onClick={() => submeter(true)} disabled={salvar.isPending}>
            {salvar.isPending ? (
              <Loader2 className="mr-2 animate-spin" size={15} />
            ) : (
              <Save className="mr-2" size={15} />
            )}
            Salvar e publicar
          </Button>
        </DialogFooter>

        <PreviewCelular
          open={verCelular}
          onOpenChange={setVerCelular}
          nome={nome || "Formulário"}
          descricao={descricao}
          campos={campos}
        />
      </DialogContent>
    </Dialog>
  );
}

function CampoLinha({
  campo,
  todos,
  etapas,
  onChange,
  onDuplicar,
  onRemover,
}: {
  campo: CampoFormulario;
  todos: CampoFormulario[];
  etapas: number[];
  onChange: (patch: Partial<CampoFormulario>) => void;
  onDuplicar: () => void;
  onRemover: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: campo.chave,
  });
  const [aberto, setAberto] = useState(false);
  const controladores = todos.filter(
    (c) => c.chave !== campo.chave && TIPOS_CONDICAO.includes(c.tipo)
  );
  const controlador = controladores.find((c) => c.chave === campo.condicao_chave);
  const valoresPossiveis =
    controlador?.tipo === "sim_nao"
      ? ["Sim", "Não"]
      : controlador?.tipo === "sim_nao_naosei"
        ? ["Sim", "Não", "Não sei"]
        : (controlador?.opcoes ?? []);

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`rounded-xl border border-border bg-card p-3 ${isDragging ? "opacity-70 shadow-lg" : ""} ${
        campo.ativo === false ? "opacity-60" : ""
      }`}
    >
      <div className="flex flex-wrap items-center gap-2">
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
          className="h-9 min-w-[180px] flex-1"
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
            aria-label="Resposta obrigatória"
            onCheckedChange={(v) => onChange({ obrigatorio: v })}
          />
          {campo.obrigatorio ? "Obrigatória" : "Opcional"}
        </label>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setAberto((a) => !a)}
          aria-label="Mais opções da pergunta"
        >
          <ChevronDown size={16} className={aberto ? "rotate-180 transition-transform" : "transition-transform"} />
        </Button>
        <Button variant="ghost" size="icon" onClick={onDuplicar} aria-label="Duplicar pergunta">
          <Copy size={15} />
        </Button>
        <Button variant="ghost" size="icon" onClick={onRemover} aria-label="Excluir pergunta">
          <Trash2 size={15} className="text-destructive" />
        </Button>
      </div>

      {aberto && (
        <div className="mt-3 grid gap-3 border-t border-border pt-3 sm:grid-cols-2">
          <div className="flex items-center gap-2 sm:col-span-2">
            <Switch
              checked={campo.ativo !== false}
              aria-label="Pergunta ativa"
              onCheckedChange={(v) => onChange({ ativo: v })}
            />
            <span className="text-xs text-muted-foreground">
              {campo.ativo === false
                ? "Desativada: fica guardada, mas não aparece para o cliente"
                : "Ativa: aparece para o cliente"}
            </span>
          </div>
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
            <Label className="text-xs">Etapa</Label>
            <Select
              value={String(campo.etapa ?? 1)}
              onValueChange={(v) => onChange({ etapa: Number(v) })}
            >
              <SelectTrigger className="h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {etapas.map((n) => (
                  <SelectItem key={n} value={String(n)}>
                    Etapa {n}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label className="text-xs">Explicação ou exemplo (aparece abaixo da pergunta)</Label>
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
              <Label className="text-xs">Só aparece quando a resposta for</Label>
              {valoresPossiveis.length ? (
                <div className="flex flex-wrap gap-1.5">
                  {valoresPossiveis.map((v) => {
                    const marcado = campo.condicao_valores.includes(v);
                    return (
                      <Button
                        key={v}
                        type="button"
                        size="sm"
                        variant={marcado ? "default" : "outline"}
                        onClick={() =>
                          onChange({
                            condicao_valores: marcado
                              ? campo.condicao_valores.filter((x) => x !== v)
                              : [...campo.condicao_valores, v],
                          })
                        }
                      >
                        {v}
                      </Button>
                    );
                  })}
                </div>
              ) : (
                <Input
                  className="h-9"
                  value={campo.condicao_valores.join(", ")}
                  onChange={(e) =>
                    onChange({
                      condicao_valores: e.target.value.split(",").map((v) => v.trim()).filter(Boolean),
                    })
                  }
                />
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
