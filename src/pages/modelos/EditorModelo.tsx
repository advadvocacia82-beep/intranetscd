import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import TextAlign from "@tiptap/extension-text-align";
import { Table, TableRow, TableCell, TableHeader } from "@tiptap/extension-table";
import Image from "@tiptap/extension-image";
import Highlight from "@tiptap/extension-highlight";
import { TextStyle, Color, FontFamily, FontSize, LineHeight } from "@tiptap/extension-text-style";
import { ArrowLeft, Check, Eye, Loader2, Save } from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import {
  useDocAreas,
  useDocTipos,
  useTemplateVersoes,
  type DocTemplateVersao,
} from "@/hooks/useTemplates";
import { useCatalogoVariaveis, type CatalogoVariaveis } from "@/lib/modelos/catalogo";
import { useIdentidadeVisual } from "@/hooks/useIdentidadeVisual";
import {
  VariavelNode,
  definirLookupVariaveis,
  editorParaHtml,
  htmlParaEditor,
} from "@/lib/modelos/variavelNode";
import { RecuoExtension } from "@/lib/modelos/recuoExtension";
import { normalizarRotulo } from "@/lib/modelos/normalizar";
import { slugificar } from "@/lib/modelos/texto";
import EditorToolbar from "@/components/modelos/editor/EditorToolbar";
import MenusVariaveis from "@/components/modelos/editor/MenusVariaveis";
import PainelDireito, { type MargensCm } from "@/components/modelos/editor/PainelDireito";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Variavel } from "@/lib/modelos/types";
import { cn } from "@/lib/utils";

const MARGENS_PADRAO: MargensCm = { top: 2.5, right: 2, bottom: 2.5, left: 3 };
const SEM_TIPO = "__none__";

interface TemplateRegistro {
  id: string;
  nome: string;
  conteudo: string | null;
  tipo_id: string | null;
  area_id: string | null;
  margens: unknown;
  marca_dagua: string | null;
  orientacao: string | null;
  papel_timbrado: boolean;
  publico: boolean;
  origem: string | null;
  versao: number;
}

function lerMargens(valor: unknown): MargensCm {
  if (!valor || typeof valor !== "object") return MARGENS_PADRAO;
  const m = valor as Record<string, unknown>;
  const num = (v: unknown, padrao: number) => (typeof v === "number" && v >= 0 ? v : padrao);
  return {
    top: num(m.top, MARGENS_PADRAO.top),
    right: num(m.right, MARGENS_PADRAO.right),
    bottom: num(m.bottom, MARGENS_PADRAO.bottom),
    left: num(m.left, MARGENS_PADRAO.left),
  };
}

/* ------------------------------------------------------------------ */
/* Wrapper: carrega catálogo + modelo ANTES de montar o editor.        */
/* O editor é criado uma única vez, já com o conteúdo convertido em    */
/* nós de variável — nada de setContent depois da montagem.           */
/* ------------------------------------------------------------------ */
export default function EditorModelo() {
  const { id } = useParams<{ id: string }>();
  const novo = !id || id === "novo";
  const templateId = novo ? null : (id as string);

  const { data: catalogo } = useCatalogoVariaveis();

  const templateQuery = useQuery<TemplateRegistro | null>({
    queryKey: ["doc-template-editor", templateId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("doc_templates")
        .select(
          "id, nome, conteudo, tipo_id, area_id, margens, marca_dagua, orientacao, papel_timbrado, publico, origem, versao"
        )
        .eq("id", templateId!)
        .maybeSingle();
      if (error) throw error;
      return (data as TemplateRegistro | null) ?? null;
    },
    enabled: !!templateId,
    refetchOnWindowFocus: false,
    staleTime: Infinity,
  });

  // O lookup é registrado no próprio render (não em efeito): o editor é criado
  // durante o render do filho, antes de qualquer useEffect rodar, e as pílulas
  // nasceriam sem cor se o catálogo ainda não estivesse ligado.
  if (catalogo) {
    definirLookupVariaveis((rotulo) => {
      const v = catalogo.get(normalizarRotulo(rotulo));
      if (!v) return { status: "desconhecida" as const };
      return {
        status: v.automatica ? ("auto" as const) : ("manual" as const),
        grupo: v.grupo,
        formato: v.formato,
      };
    });
  }

  const carregando = !catalogo || (!!templateId && !templateQuery.isFetched);

  if (carregando) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-16 w-full rounded-2xl" />
        <Skeleton className="h-10 w-full rounded-xl" />
        <Skeleton className="mx-auto h-[60vh] w-full max-w-[21cm]" />
      </div>
    );
  }

  if (templateId && templateQuery.error) {
    return (
      <Alert variant="destructive">
        <AlertTitle>Não foi possível abrir o modelo</AlertTitle>
        <AlertDescription className="text-xs">
          {templateQuery.error instanceof Error ? templateQuery.error.message : "Erro desconhecido."}
        </AlertDescription>
      </Alert>
    );
  }

  if (templateId && !templateQuery.data) {
    return (
      <Alert>
        <AlertTitle>Modelo não encontrado</AlertTitle>
        <AlertDescription className="text-xs">
          O modelo pode ter sido excluído definitivamente.
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <EditorCarregado
      key={templateQuery.data?.id ?? "novo"}
      catalogo={catalogo!}
      registro={templateQuery.data ?? null}
    />
  );
}

/* ------------------------------------------------------------------ */

function EditorCarregado({
  catalogo,
  registro,
}: {
  catalogo: CatalogoVariaveis;
  registro: TemplateRegistro | null;
}) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const qc = useQueryClient();

  const [templateId, setTemplateId] = useState<string | null>(registro?.id ?? null);
  const [nome, setNome] = useState(registro?.nome ?? "");
  const [tipoId, setTipoId] = useState(registro?.tipo_id ?? SEM_TIPO);
  const [areaId, setAreaId] = useState(registro?.area_id ?? SEM_TIPO);
  const [papelTimbrado, setPapelTimbrado] = useState(registro ? !!registro.papel_timbrado : true);
  const [publico, setPublico] = useState(!!registro?.publico);
  const [orientacao, setOrientacao] = useState<"retrato" | "paisagem">(
    registro?.orientacao === "paisagem" ? "paisagem" : "retrato"
  );
  const [margens, setMargens] = useState<MargensCm>(lerMargens(registro?.margens));
  const [marcaDagua, setMarcaDagua] = useState(registro?.marca_dagua ?? "");
  const origem = registro?.origem ?? null;

  const [sujo, setSujo] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [avisoAdvbox, setAvisoAdvbox] = useState(false);
  const [, forcarRender] = useState(0);

  const { data: tipos = [] } = useDocTipos();
  const { data: areas = [] } = useDocAreas();
  const { identidade } = useIdentidadeVisual();
  const { data: versoes = [], isLoading: carregandoVersoes } = useTemplateVersoes(templateId);

  const conteudoInicial = useRef(htmlParaEditor(registro?.conteudo ?? "<p></p>"));

  const variaveis = useMemo<Variavel[]>(() => {
    const unicas = new Map<string, Variavel>();
    for (const v of catalogo.values()) unicas.set(v.id, v);
    return [...unicas.values()].sort(
      (a, b) => a.grupo.localeCompare(b.grupo) || a.rotulo.localeCompare(b.rotulo, "pt-BR")
    );
  }, [catalogo]);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        link: { openOnClick: false, autolink: false },
        heading: { levels: [1, 2, 3] },
      }),
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      Table.configure({ resizable: true }),
      TableRow,
      TableHeader,
      TableCell,
      Image.configure({ inline: false }),
      Highlight.configure({ multicolor: true }),
      TextStyle,
      Color,
      FontFamily,
      FontSize,
      LineHeight,
      RecuoExtension,
      VariavelNode,
    ],
    content: conteudoInicial.current,
    editorProps: {
      attributes: { class: "modelo-editor-prose focus:outline-none", spellcheck: "true" },
    },
    onUpdate: () => {
      setSujo(true);
      forcarRender((n) => n + 1);
    },
    onSelectionUpdate: () => forcarRender((n) => n + 1),
  });

  const salvar = useCallback(
    async (silencioso: boolean) => {
      if (!editor || editor.isDestroyed) return;
      const conteudo = editorParaHtml(editor.getHTML());
      const nomeFinal = nome.trim() || "Modelo sem título";
      const payload = {
        nome: nomeFinal,
        conteudo,
        tipo_id: tipoId === SEM_TIPO ? null : tipoId,
        area_id: areaId === SEM_TIPO ? null : areaId,
        margens: margens as unknown as Record<string, number>,
        marca_dagua: marcaDagua.trim() || null,
        orientacao,
        papel_timbrado: papelTimbrado,
        publico,
        updated_by: user?.id ?? null,
      };

      setSalvando(true);
      try {
        if (templateId) {
          const { error } = await supabase
            .from("doc_templates")
            .update(payload)
            .eq("id", templateId);
          if (error) throw error;
        } else {
          const { data, error } = await supabase
            .from("doc_templates")
            .insert({
              ...payload,
              slug: `${slugificar(nomeFinal)}-${Date.now().toString(36)}`,
              origem: "interno",
              created_by: user?.id ?? null,
            })
            .select("id")
            .single();
          if (error) throw error;
          setTemplateId(data.id as string);
          window.history.replaceState(null, "", `/modelos/editor/${data.id}`);
        }
        setSujo(false);
        qc.invalidateQueries({ queryKey: ["doc-templates"] });
        qc.invalidateQueries({ queryKey: ["doc-template-versoes"] });
        qc.invalidateQueries({ queryKey: ["doc-template-editor"] });
        if (!silencioso) toast.success("Modelo salvo.");
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Não foi possível salvar o modelo.");
      } finally {
        setSalvando(false);
      }
    },
    [
      editor,
      nome,
      tipoId,
      areaId,
      margens,
      marcaDagua,
      orientacao,
      papelTimbrado,
      publico,
      templateId,
      user?.id,
      qc,
    ]
  );

  // Autosave após 3s de inatividade.
  useEffect(() => {
    if (!sujo || salvando) return;
    const t = window.setTimeout(() => void salvar(true), 3000);
    return () => window.clearTimeout(t);
  }, [sujo, salvando, salvar]);

  useEffect(() => {
    if (sujo && origem === "advbox") setAvisoAdvbox(true);
  }, [sujo, origem]);

  const autoresIds = useMemo(
    () => [...new Set(versoes.map((v) => v.autor_id).filter((v): v is string => !!v))],
    [versoes]
  );
  const { data: nomesAutores = {} } = useQuery<Record<string, string>>({
    queryKey: ["doc-versoes-autores", autoresIds],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, full_name")
        .in("id", autoresIds);
      if (error) throw error;
      return Object.fromEntries((data ?? []).map((p) => [p.id, p.full_name ?? "—"]));
    },
    enabled: autoresIds.length > 0,
    refetchOnWindowFocus: false,
  });

  const restaurarVersao = (versao: DocTemplateVersao) => {
    if (!editor || editor.isDestroyed) return;
    editor.commands.setContent(htmlParaEditor(versao.conteudo ?? "<p></p>"));
    if (versao.nome) setNome(versao.nome);
    setSujo(true);
    toast.success(`Versão ${versao.versao} carregada no editor. Salve para confirmar.`);
  };

  const larguraFolha = orientacao === "retrato" ? "21cm" : "29.7cm";

  if (!editor) {
    return <Skeleton className="mx-auto h-[70vh] w-full max-w-[21cm]" />;
  }

  return (
    <div className="space-y-4">
      {/* Faixa 1 — identificação e ações */}
      <div className="rounded-2xl border bg-card p-3">
        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => navigate("/modelos")}
            aria-label="Voltar para a biblioteca"
          >
            <ArrowLeft size={16} />
          </Button>

          <Input
            value={nome}
            onChange={(e) => {
              setNome(e.target.value);
              setSujo(true);
            }}
            placeholder="Modelo sem título"
            aria-label="Nome do modelo"
            className="h-9 max-w-xs border-transparent bg-transparent px-2 text-base font-semibold shadow-none hover:border-input focus-visible:border-input"
          />

          {origem === "advbox" && (
            <Badge variant="outline" className="border-primary/30 text-[11px] text-primary">
              Importado do ADVBOX
            </Badge>
          )}

          <Select
            value={tipoId}
            onValueChange={(v) => {
              setTipoId(v);
              setSujo(true);
            }}
          >
            <SelectTrigger className="h-9 w-[170px] text-xs" aria-label="Tipo do documento">
              <SelectValue placeholder="Tipo" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={SEM_TIPO}>Sem tipo</SelectItem>
              {tipos.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={areaId}
            onValueChange={(v) => {
              setAreaId(v);
              setSujo(true);
            }}
          >
            <SelectTrigger className="h-9 w-[170px] text-xs" aria-label="Área">
              <SelectValue placeholder="Área" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={SEM_TIPO}>Sem área</SelectItem>
              {areas.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={orientacao}
            onValueChange={(v) => {
              setOrientacao(v as "retrato" | "paisagem");
              setSujo(true);
            }}
          >
            <SelectTrigger className="h-9 w-[130px] text-xs" aria-label="Orientação">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="retrato">Retrato</SelectItem>
              <SelectItem value="paisagem">Paisagem</SelectItem>
            </SelectContent>
          </Select>

          <div className="flex items-center gap-2">
            <Switch
              id="timbrado"
              checked={papelTimbrado}
              onCheckedChange={(v) => {
                setPapelTimbrado(v);
                setSujo(true);
              }}
            />
            <Label htmlFor="timbrado" className="text-xs">
              Papel timbrado
            </Label>
          </div>

          <div className="flex items-center gap-2">
            <Switch
              id="publico"
              checked={publico}
              onCheckedChange={(v) => {
                setPublico(v);
                setSujo(true);
              }}
            />
            <Label htmlFor="publico" className="text-xs">
              Disponível na biblioteca pública
            </Label>
          </div>

          <div className="ml-auto flex items-center gap-2">
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              {salvando ? (
                <>
                  <Loader2 size={13} className="animate-spin" /> Salvando
                </>
              ) : sujo ? (
                "Alterações não salvas"
              ) : (
                <>
                  <Check size={13} className="text-emerald-600" /> Salvo
                </>
              )}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void salvar(false)}
              disabled={salvando}
            >
              <Save size={14} className="mr-1.5" />
              Salvar
            </Button>
            <Button
              size="sm"
              disabled={!templateId}
              onClick={() => templateId && navigate(`/modelos/gerar/${templateId}`)}
            >
              <Eye size={14} className="mr-1.5" />
              Visualizar
            </Button>
          </div>
        </div>

        {avisoAdvbox && (
          <Alert className="mt-3">
            <AlertTitle className="text-sm">Modelo importado</AlertTitle>
            <AlertDescription className="text-xs">
              Este modelo veio do ADVBOX. Ao salvar, a versão original fica guardada no histórico.
            </AlertDescription>
          </Alert>
        )}
      </div>

      <div className="flex flex-col gap-4 lg:flex-row">
        <div className="min-w-0 flex-1 overflow-hidden rounded-2xl border bg-card">
          {/* Faixa 2 — variáveis e ferramentas */}
          <MenusVariaveis editor={editor} variaveis={variaveis} />
          <EditorToolbar editor={editor} />

          {/* Faixa 3 — folha A4 */}
          <div className="max-h-[72vh] overflow-auto bg-muted/40 px-4 py-6">
            <div className="mx-auto" style={{ width: larguraFolha }}>
              <div className="modelo-regua" aria-hidden="true" />
              <div className="modelo-folha" style={{ width: larguraFolha }}>
                {marcaDagua.trim() && <div className="modelo-marca-dagua">{marcaDagua}</div>}
                <div
                  style={{
                    padding: `${margens.top}cm ${margens.right}cm ${margens.bottom}cm ${margens.left}cm`,
                  }}
                >
                  {papelTimbrado && identidade?.cabecalho_html && (
                    <div
                      className="modelo-timbre mb-6"
                      dangerouslySetInnerHTML={{ __html: identidade.cabecalho_html }}
                    />
                  )}
                  <EditorContent editor={editor} />
                  {papelTimbrado && identidade?.rodape_html && (
                    <div
                      className={cn("modelo-timbre", "mt-8 border-t pt-3")}
                      dangerouslySetInnerHTML={{ __html: identidade.rodape_html }}
                    />
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        <PainelDireito
          editor={editor}
          catalogo={catalogo}
          variaveis={variaveis}
          margens={margens}
          onMargens={(m) => {
            setMargens(m);
            setSujo(true);
          }}
          marcaDagua={marcaDagua}
          onMarcaDagua={(v) => {
            setMarcaDagua(v);
            setSujo(true);
          }}
          orientacao={orientacao}
          onOrientacao={(v) => {
            setOrientacao(v);
            setSujo(true);
          }}
          versoes={versoes}
          carregandoVersoes={carregandoVersoes}
          onRestaurar={restaurarVersao}
          nomesAutores={nomesAutores}
        />
      </div>
    </div>
  );
}
