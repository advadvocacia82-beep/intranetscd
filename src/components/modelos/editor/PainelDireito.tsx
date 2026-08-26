import { useMemo, useState } from "react";
import { type Editor } from "@tiptap/react";
import { AlertTriangle, History, Replace, Settings2, Variable } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { normalizarRotulo } from "@/lib/modelos/normalizar";
import type { CatalogoVariaveis } from "@/lib/modelos/catalogo";
import type { Variavel } from "@/lib/modelos/types";
import type { DocTemplateVersao } from "@/hooks/useTemplates";
import { cn } from "@/lib/utils";

export interface MargensCm {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

interface Props {
  editor: Editor;
  catalogo: CatalogoVariaveis;
  variaveis: Variavel[];
  margens: MargensCm;
  onMargens: (m: MargensCm) => void;
  marcaDagua: string;
  onMarcaDagua: (v: string) => void;
  orientacao: "retrato" | "paisagem";
  onOrientacao: (v: "retrato" | "paisagem") => void;
  versoes: DocTemplateVersao[];
  carregandoVersoes: boolean;
  onRestaurar: (versao: DocTemplateVersao) => void;
  nomesAutores: Record<string, string>;
}

interface UsoVariavel {
  rotulo: string;
  ocorrencias: number;
  grupo: string;
  conhecida: boolean;
}

function coletarUsos(editor: Editor, catalogo: CatalogoVariaveis): UsoVariavel[] {
  const mapa = new Map<string, UsoVariavel>();
  editor.state.doc.descendants((node) => {
    if (node.type.name !== "variavel") return;
    const rotulo = String(node.attrs.rotulo ?? "").trim();
    const chave = normalizarRotulo(rotulo);
    const variavel = catalogo.get(chave);
    const atual = mapa.get(chave);
    if (atual) {
      atual.ocorrencias += 1;
      return;
    }
    mapa.set(chave, {
      rotulo,
      ocorrencias: 1,
      grupo: variavel?.grupo ?? "desconhecida",
      conhecida: !!variavel,
    });
  });
  return [...mapa.values()].sort((a, b) => a.rotulo.localeCompare(b.rotulo, "pt-BR"));
}

/** Troca todas as ocorrências de um rótulo por outro, numa única transação. */
function substituirRotulo(editor: Editor, de: string, para: string) {
  const alvo = normalizarRotulo(de);
  const posicoes: number[] = [];
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === "variavel" && normalizarRotulo(String(node.attrs.rotulo ?? "")) === alvo) {
      posicoes.push(pos);
    }
  });
  if (posicoes.length === 0) return;
  const tr = editor.state.tr;
  for (const pos of posicoes.reverse()) {
    const node = tr.doc.nodeAt(pos);
    if (!node) continue;
    tr.setNodeMarkup(pos, undefined, { ...node.attrs, rotulo: para });
  }
  editor.view.dispatch(tr);
}

export default function PainelDireito(props: Props) {
  const {
    editor,
    catalogo,
    variaveis,
    margens,
    onMargens,
    marcaDagua,
    onMarcaDagua,
    orientacao,
    onOrientacao,
    versoes,
    carregandoVersoes,
    onRestaurar,
    nomesAutores,
  } = props;

  const [trocarDe, setTrocarDe] = useState<string | null>(null);
  const [buscaTroca, setBuscaTroca] = useState("");
  const [versaoAlvo, setVersaoAlvo] = useState<DocTemplateVersao | null>(null);

  const usos = useMemo(
    () => coletarUsos(editor, catalogo),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [editor, catalogo, editor.state.doc]
  );

  const porGrupo = useMemo(() => {
    const grupos = new Map<string, UsoVariavel[]>();
    for (const uso of usos) {
      const lista = grupos.get(uso.grupo) ?? [];
      lista.push(uso);
      grupos.set(uso.grupo, lista);
    }
    return [...grupos.entries()].sort(([a], [b]) => (a === "desconhecida" ? -1 : a.localeCompare(b)));
  }, [usos]);

  const candidatos = useMemo(() => {
    const termo = normalizarRotulo(buscaTroca);
    return variaveis.filter((v) => !termo || v.rotulo_norm.includes(termo)).slice(0, 60);
  }, [variaveis, buscaTroca]);

  const campoMargem = (chave: keyof MargensCm, rotulo: string) => (
    <div className="space-y-1">
      <Label className="text-xs">{rotulo}</Label>
      <Input
        type="number"
        step="0.1"
        min="0"
        max="10"
        value={margens[chave]}
        onChange={(e) => onMargens({ ...margens, [chave]: Number(e.target.value) })}
        className="h-8 text-xs"
      />
    </div>
  );

  return (
    <aside className="w-full shrink-0 rounded-2xl border bg-card lg:w-80">
      <Tabs defaultValue="variaveis">
        <TabsList className="w-full rounded-b-none rounded-t-2xl">
          <TabsTrigger value="variaveis" className="flex-1 gap-1.5 text-xs">
            <Variable size={13} /> Variáveis
          </TabsTrigger>
          <TabsTrigger value="config" className="flex-1 gap-1.5 text-xs">
            <Settings2 size={13} /> Config.
          </TabsTrigger>
          <TabsTrigger value="versoes" className="flex-1 gap-1.5 text-xs">
            <History size={13} /> Versões
          </TabsTrigger>
        </TabsList>

        <TabsContent value="variaveis" className="m-0">
          <ScrollArea className="h-[62vh] p-3">
            {usos.length === 0 ? (
              <p className="p-2 text-xs text-muted-foreground">
                Nenhuma variável neste modelo ainda. Use os menus acima para inserir.
              </p>
            ) : (
              <div className="space-y-4">
                {porGrupo.map(([grupo, lista]) => (
                  <div key={grupo} className="space-y-1.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      {grupo === "desconhecida" ? "Desconhecidas" : grupo}
                    </p>
                    {lista.map((uso) => (
                      <div
                        key={uso.rotulo}
                        className={cn(
                          "flex items-center justify-between gap-2 rounded-lg border px-2 py-1.5",
                          !uso.conhecida && "border-destructive/40 bg-destructive/5"
                        )}
                      >
                        <div className="min-w-0">
                          <p
                            className={cn(
                              "truncate text-xs font-medium",
                              !uso.conhecida && "text-destructive"
                            )}
                          >
                            {!uso.conhecida && (
                              <AlertTriangle size={11} className="mr-1 inline align-[-1px]" />
                            )}
                            {uso.rotulo}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {uso.ocorrencias} ocorrência{uso.ocorrencias > 1 ? "s" : ""}
                          </p>
                        </div>
                        {!uso.conhecida && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 shrink-0 gap-1 text-[11px]"
                            onClick={() => {
                              setTrocarDe(uso.rotulo);
                              setBuscaTroca("");
                            }}
                          >
                            <Replace size={11} /> trocar por
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </ScrollArea>
        </TabsContent>

        <TabsContent value="config" className="m-0 space-y-4 p-4">
          <div>
            <p className="mb-2 text-xs font-semibold">Margens (cm)</p>
            <div className="grid grid-cols-2 gap-2">
              {campoMargem("top", "Superior")}
              {campoMargem("bottom", "Inferior")}
              {campoMargem("left", "Esquerda")}
              {campoMargem("right", "Direita")}
            </div>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Marca d'água</Label>
            <Input
              value={marcaDagua}
              onChange={(e) => onMarcaDagua(e.target.value)}
              placeholder="Ex.: MINUTA"
              className="h-8 text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Orientação</Label>
            <Select value={orientacao} onValueChange={(v) => onOrientacao(v as "retrato" | "paisagem")}>
              <SelectTrigger className="h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="retrato">Retrato</SelectItem>
                <SelectItem value="paisagem">Paisagem</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </TabsContent>

        <TabsContent value="versoes" className="m-0">
          <ScrollArea className="h-[62vh] p-3">
            {carregandoVersoes ? (
              <p className="p-2 text-xs text-muted-foreground">Carregando histórico...</p>
            ) : versoes.length === 0 ? (
              <p className="p-2 text-xs text-muted-foreground">
                Nenhuma versão anterior. O histórico é gravado a cada salvamento que altera nome ou
                conteúdo.
              </p>
            ) : (
              <ul className="space-y-2">
                {versoes.map((v) => (
                  <li key={v.id} className="rounded-lg border p-2">
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="outline" className="text-[10px]">
                        v{v.versao}
                      </Badge>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 text-[11px]"
                        onClick={() => setVersaoAlvo(v)}
                      >
                        Restaurar
                      </Button>
                    </div>
                    <p className="mt-1 truncate text-xs font-medium">{v.nome ?? "—"}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {new Date(v.created_at).toLocaleString("pt-BR")}
                      {v.autor_id ? ` · ${nomesAutores[v.autor_id] ?? "autor não identificado"}` : ""}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </ScrollArea>
        </TabsContent>
      </Tabs>

      <Dialog open={!!trocarDe} onOpenChange={(a) => !a && setTrocarDe(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Trocar “{trocarDe}”</DialogTitle>
            <DialogDescription>
              Escolha a variável do catálogo. Todas as ocorrências deste modelo serão substituídas.
            </DialogDescription>
          </DialogHeader>
          <Input
            autoFocus
            value={buscaTroca}
            onChange={(e) => setBuscaTroca(e.target.value)}
            placeholder="Buscar no catálogo..."
            className="h-9"
          />
          <ScrollArea className="h-64">
            <ul className="space-y-0.5 pr-2">
              {candidatos.map((v) => (
                <li key={v.id}>
                  <button
                    type="button"
                    className="w-full rounded-md px-2 py-1.5 text-left text-xs hover:bg-muted"
                    onClick={() => {
                      if (trocarDe) substituirRotulo(editor, trocarDe, v.rotulo);
                      setTrocarDe(null);
                    }}
                  >
                    {v.rotulo}
                    <span className="ml-2 text-muted-foreground">{v.grupo}</span>
                  </button>
                </li>
              ))}
            </ul>
          </ScrollArea>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!versaoAlvo} onOpenChange={(a) => !a && setVersaoAlvo(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Restaurar a versão {versaoAlvo?.versao}?</AlertDialogTitle>
            <AlertDialogDescription>
              O conteúdo atual do editor será substituído pelo desta versão. O texto de agora fica
              guardado no histórico ao salvar.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (versaoAlvo) onRestaurar(versaoAlvo);
                setVersaoAlvo(null);
              }}
            >
              Restaurar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </aside>
  );
}
