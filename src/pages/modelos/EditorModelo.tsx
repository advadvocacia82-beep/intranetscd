import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import TextAlign from "@tiptap/extension-text-align";
import { Table, TableRow, TableCell, TableHeader } from "@tiptap/extension-table";
import Highlight from "@tiptap/extension-highlight";
import { TextStyle, Color, FontFamily, FontSize } from "@tiptap/extension-text-style";
import {
  ArrowLeft,
  Check,
  Eye,
  EyeOff,
  FileDown,
  FileText,
  Loader2,
  Printer,
  Save,
  Settings2,
} from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useUserRole } from "@/hooks/useUserRole";
import {
  useDocAreas,
  useDocTipos,
  useTemplateVersoes,
  type DocTemplateVersao,
} from "@/hooks/useTemplates";
import { useCatalogoVariaveis, type CatalogoVariaveis } from "@/lib/modelos/catalogo";
import { useIdentidadeVisual } from "@/hooks/useIdentidadeVisual";
import { useDocConfigGlobal } from "@/hooks/useDocConfigGlobal";
import {
  useContextoPreenchimento,
  type ClienteResumo,
  type ProcessoResumo,
} from "@/hooks/useContextoPreenchimento";
import {
  VariavelNode,
  definirLookupVariaveis,
  editorParaHtml,
  htmlParaEditor,
} from "@/lib/modelos/variavelNode";
import { RecuoExtension } from "@/lib/modelos/recuoExtension";
import {
  EntrelinhaParagrafo,
  EspacamentoParagrafo,
  RecuoPrimeiraLinha,
} from "@/lib/modelos/paragrafoExtensions";
import { limparHtmlColado } from "@/lib/modelos/colar";
import { ImagemNode } from "@/lib/modelos/imagemNode";
import { QuebraPaginaNode } from "@/lib/modelos/quebraPagina";
import { chavesParaMarcadores } from "@/lib/modelos/campos";
import { preencher } from "@/lib/modelos/preencher";
import { normalizarRotulo } from "@/lib/modelos/normalizar";
import { slugificar } from "@/lib/modelos/texto";
import {
  CONFIG_PADRAO,
  padraoDoConfig,
  MARGENS_PADRAO,
  lerMargens,
  resolverConfig,
  type MargensCm,
} from "@/lib/modelos/configDocumento";
import { baixarDocx, type SaidaDocumento } from "@/lib/modelos/exportarDocumento";
import { PreviaImpressaoDialog } from "@/components/modelos/PreviaImpressaoDialog";
import { aplicarPlaceholders } from "@/lib/papelTimbrado";
import EditorToolbar from "@/components/modelos/editor/EditorToolbar";
import AjusteVariavel from "@/components/modelos/editor/AjusteVariavel";
import MenusVariaveis from "@/components/modelos/editor/MenusVariaveis";
import PainelDireito from "@/components/modelos/editor/PainelDireito";
import BarraContexto from "@/components/modelos/editor/BarraContexto";
import ConfigDocumentoDialog, {
  type ConfigModeloEditavel,
} from "@/components/modelos/editor/ConfigDocumentoDialog";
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
import EstiloDocumentoCss from "@/components/modelos/editor/EstiloDocumentoCss";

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
  usar_config_global: boolean;
  cabecalho_html: string | null;
  rodape_html: string | null;
  fonte_padrao: string | null;
  tamanho_fonte: string | null;
  numerar_paginas: boolean;
}

const COLUNAS =
  "id, nome, conteudo, tipo_id, area_id, margens, marca_dagua, orientacao, papel_timbrado, publico, origem, versao, usar_config_global, cabecalho_html, rodape_html, fonte_padrao, tamanho_fonte, numerar_paginas";

/* ------------------------------------------------------------------ */
/* Wrapper: carrega catálogo + modelo ANTES de montar o editor.        */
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
        .select(COLUNAS)
        .eq("id", templateId!)
        .maybeSingle();
      if (error) throw error;
      return (data as TemplateRegistro | null) ?? null;
    },
    enabled: !!templateId,
    refetchOnWindowFocus: false,
    staleTime: Infinity,
    refetchOnMount: "always", // reabrir o editor sempre traz a versão do banco (ex.: depois de restaurar versão)
  });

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
  const { isAdmin } = useUserRole();
  const qc = useQueryClient();

  const [templateId, setTemplateId] = useState<string | null>(registro?.id ?? null);
  const [nome, setNome] = useState(registro?.nome ?? "");
  const [tipoId, setTipoId] = useState(registro?.tipo_id ?? SEM_TIPO);
  const [areaId, setAreaId] = useState(registro?.area_id ?? SEM_TIPO);
  const [publico, setPublico] = useState(!!registro?.publico);
  const origem = registro?.origem ?? null;

  const [conf, setConf] = useState<ConfigModeloEditavel>({
    usar_config_global: registro ? !!registro.usar_config_global : true,
    cabecalho_html: registro?.cabecalho_html ?? "",
    rodape_html: registro?.rodape_html ?? "",
    fonte_padrao: registro?.fonte_padrao ?? CONFIG_PADRAO.fonte_padrao,
    tamanho_fonte: registro?.tamanho_fonte ?? CONFIG_PADRAO.tamanho_fonte,
    numerar_paginas: !!registro?.numerar_paginas,
    margens: lerMargens(registro?.margens, MARGENS_PADRAO),
    orientacao: registro?.orientacao === "paisagem" ? "paisagem" : "retrato",
    papel_timbrado: registro ? !!registro.papel_timbrado : true,
    marca_dagua: registro?.marca_dagua ?? "",
  });

  const [sujo, setSujoState] = useState(false);
  // Contador de edições: o que for digitado DURANTE um salvamento não pode ficar marcado como salvo.
  const revisaoRef = useRef(0);
  const setSujo = useCallback((v: boolean) => {
    if (v) revisaoRef.current += 1;
    setSujoState(v);
  }, []);
  const [salvando, setSalvando] = useState(false);
  const [exportando, setExportando] = useState(false);
  const [configAberta, setConfigAberta] = useState(false);
  const [avisoAdvbox, setAvisoAdvbox] = useState(false);
  const [previaAberta, setPreviaAberta] = useState(false);
  const [saidaPrevia, setSaidaPrevia] = useState<SaidaDocumento | null>(null);
  const [preVisualizar, setPreVisualizar] = useState(true);
  const [, forcarRender] = useState(0);

  const [cliente, setCliente] = useState<ClienteResumo | null>(null);
  const [processo, setProcesso] = useState<ProcessoResumo | null>(null);
  const [usuarioId, setUsuarioId] = useState<string | null>(user?.id ?? null);

  const { data: tipos = [] } = useDocTipos();
  const { data: areas = [] } = useDocAreas();
  const { identidade } = useIdentidadeVisual();
  const { config: configGlobal } = useDocConfigGlobal();
  const formatacaoV2 = configGlobal?.formatacao_v2 === true;
  const { data: versoes = [], isLoading: carregandoVersoes } = useTemplateVersoes(templateId);

  const { registros, advogados, isFetching: carregandoContexto } = useContextoPreenchimento({
    clienteId: cliente?.advbox_id ?? null,
    processoId: processo?.advbox_id ?? null,
    usuarioId,
  });

  const configResolvida = useMemo(
    () =>
      resolverConfig(configGlobal, {
        usar_config_global: conf.usar_config_global,
        cabecalho_html: conf.cabecalho_html || null,
        rodape_html: conf.rodape_html || null,
        fonte_padrao: conf.fonte_padrao || null,
        tamanho_fonte: conf.tamanho_fonte || null,
        numerar_paginas: conf.numerar_paginas,
        margens: conf.margens,
      }),
    [configGlobal, conf]
  );

  // Margens: quando o modelo segue o padrão global, a folha usa as do escritório.
  const margens: MargensCm = conf.usar_config_global ? configResolvida.margens : conf.margens;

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
      ImagemNode.configure({ inline: false, allowBase64: true }),
      QuebraPaginaNode,
      Highlight.configure({ multicolor: true }),
      TextStyle,
      Color,
      FontFamily,
      FontSize,
      // Fase 3: entrelinha/espaços/recuo passam a ser atributos do parágrafo.
      EntrelinhaParagrafo,
      EspacamentoParagrafo,
      RecuoPrimeiraLinha,
      RecuoExtension,
      VariavelNode,
    ],
    content: conteudoInicial.current,
    editorProps: {
      attributes: { class: "modelo-editor-prose focus:outline-none", spellcheck: "true" },
      // Colar do Word/Docs mantendo formatação, sem o lixo `mso-*`.
      transformPastedHTML: (html) => limparHtmlColado(html),
    },
    onUpdate: () => {
      setSujo(true);
      forcarRender((n) => n + 1);
    },
    onSelectionUpdate: () => forcarRender((n) => n + 1),
  });

  const alterarConf = (valores: Partial<ConfigModeloEditavel>) => {
    setConf((c) => ({ ...c, ...valores }));
    setSujo(true);
  };

  /* -------------------------------- HTML puro e pré-visualização --------- */

  const htmlModelo = useCallback(
    () => (editor && !editor.isDestroyed ? editorParaHtml(editor.getHTML()) : ""),
    [editor]
  );

  const contexto = useMemo(
    () => ({ registros, advogados, manuais: {} as Record<string, string> }),
    [registros, advogados]
  );

  const temContexto = !!cliente || !!processo;

  /**
   * Pré-visualização preenchida: NÃO altera o modelo. O marcador original
   * continua no editor; aqui só mostramos como o documento sai com os dados.
   */
  const previa = useMemo(() => {
    if (!preVisualizar || !temContexto || !editor) return null;
    const base = chavesParaMarcadores(htmlModelo());
    return preencher(base, contexto, catalogo, { formatacaoV2 });
  }, [preVisualizar, temContexto, editor, htmlModelo, contexto, catalogo, sujo, formatacaoV2]);

  const htmlDeSaida = () =>
    previa?.html ??
    preencher(chavesParaMarcadores(htmlModelo()), contexto, catalogo, { formatacaoV2 }).html;

  const saida = () => ({
    html: htmlDeSaida(),
    titulo: nome.trim() || "Documento",
    margens,
    orientacao: conf.orientacao,
    identidade,
    usarTimbrado: conf.papel_timbrado,
    config: { ...configResolvida, margens, numerar_paginas: conf.numerar_paginas },
  });

  /* ------------------------------------------------------ salvar / export */

  const salvar = useCallback(
    async (silencioso: boolean) => {
      const revisaoNoInicio = revisaoRef.current;
      if (!editor || editor.isDestroyed) return;
      const conteudo = editorParaHtml(editor.getHTML());
      const nomeFinal = nome.trim() || "Modelo sem título";
      const payload = {
        nome: nomeFinal,
        conteudo,
        tipo_id: tipoId === SEM_TIPO ? null : tipoId,
        area_id: areaId === SEM_TIPO ? null : areaId,
        margens: conf.margens as unknown as Record<string, number>,
        marca_dagua: conf.marca_dagua.trim() || null,
        orientacao: conf.orientacao,
        papel_timbrado: conf.papel_timbrado,
        publico,
        usar_config_global: conf.usar_config_global,
        cabecalho_html: conf.cabecalho_html.trim() || null,
        rodape_html: conf.rodape_html.trim() || null,
        fonte_padrao: conf.fonte_padrao || null,
        tamanho_fonte: conf.tamanho_fonte || null,
        numerar_paginas: conf.numerar_paginas,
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
        if (revisaoRef.current === revisaoNoInicio) setSujo(false);
        qc.invalidateQueries({ queryKey: ["doc-templates"] });
        qc.invalidateQueries({ queryKey: ["doc-template-versoes"] });
        qc.invalidateQueries({ queryKey: ["doc-template-editor"] });
        qc.invalidateQueries({ queryKey: ["doc-template-gerar"] }); // Gerar passa a usar o texto recém-salvo
        if (!silencioso) toast.success("Modelo salvo.");
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Não foi possível salvar o modelo.");
      } finally {
        setSalvando(false);
      }
    },
    [editor, nome, tipoId, areaId, conf, publico, templateId, user?.id, qc]
  );

  // Sair da tela (Voltar / Gerar documento) salva antes o que ainda não foi gravado.
  const sairSalvando = useCallback(
    async (destino: string) => {
      if (sujo) await salvar(true);
      navigate(destino);
    },
    [sujo, salvar, navigate]
  );
  // Fechar/recarregar a aba com alterações pendentes: o navegador pede confirmação.
  useEffect(() => {
    if (!sujo) return;
    const aviso = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", aviso);
    return () => window.removeEventListener("beforeunload", aviso);
  }, [sujo]);

  useEffect(() => {
    if (!sujo || salvando) return;
    const t = window.setTimeout(() => void salvar(true), 3000);
    return () => window.clearTimeout(t);
  }, [sujo, salvando, salvar]);

  useEffect(() => {
    if (sujo && origem === "advbox") setAvisoAdvbox(true);
  }, [sujo, origem]);

  const baixar = async () => {
    setExportando(true);
    try {
      await baixarDocx(saida());
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível gerar o .docx.");
    } finally {
      setExportando(false);
    }
  };

  const imprimir = () => {
    try {
      setSaidaPrevia(saida());
      setPreviaAberta(true);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível abrir a prévia.");
    }
  };

  /* --------------------------------------------------------- versões etc. */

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

  const larguraFolha = conf.orientacao === "retrato" ? "21cm" : "29.7cm";

  const cabecalhoFolha = conf.papel_timbrado
    ? aplicarPlaceholders(configResolvida.cabecalho_html || "", identidade)
    : "";
  const rodapeFolha = conf.papel_timbrado
    ? aplicarPlaceholders(configResolvida.rodape_html || "", identidade)
    : "";

  if (!editor) {
    return <Skeleton className="mx-auto h-[70vh] w-full max-w-[21cm]" />;
  }

  return (
    <div className="space-y-4">
      <EstiloDocumentoCss padrao={padraoDoConfig(configResolvida)} />
      {/* Faixa 1 — título e ações */}
      <div className="rounded-2xl border bg-card p-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => void sairSalvando("/modelos")}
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
            className="h-9 max-w-sm border-transparent bg-transparent px-2 text-base font-semibold shadow-none hover:border-input focus-visible:border-input"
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
            <SelectTrigger className="h-9 w-[150px] text-xs" aria-label="Tipo do documento">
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
            <SelectTrigger className="h-9 w-[150px] text-xs" aria-label="Área">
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

          <div className="flex items-center gap-2 rounded-lg border px-2 py-1">
            <Switch
              id="publico"
              checked={publico}
              onCheckedChange={(v) => {
                setPublico(v);
                setSujo(true);
              }}
            />
            <Label htmlFor="publico" className="text-[11px]">
              Biblioteca da equipe
            </Label>
          </div>

          <div className="ml-auto flex flex-wrap items-center gap-2">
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

            <Button variant="ghost" size="sm" onClick={() => setConfigAberta(true)}>
              <Settings2 size={14} className="mr-1.5" />
              Timbre e página
            </Button>
            <Button variant="outline" size="sm" onClick={() => void salvar(false)} disabled={salvando}>
              <Save size={14} className="mr-1.5" />
              Salvar
            </Button>
            <Button variant="outline" size="sm" onClick={() => void baixar()} disabled={exportando}>
              {exportando ? (
                <Loader2 size={14} className="mr-1.5 animate-spin" />
              ) : (
                <FileDown size={14} className="mr-1.5" />
              )}
              .docx
            </Button>
            <Button variant="outline" size="sm" onClick={imprimir}>
              <Printer size={14} className="mr-1.5" />
              PDF / Imprimir
            </Button>
            <Button
              size="sm"
              disabled={!templateId}
              onClick={() => templateId && void sairSalvando(`/modelos/gerar/${templateId}`)}
            >
              <FileText size={14} className="mr-1.5" />
              Gerar documento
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
          {/* Faixa 2 — cliente, processo e responsável */}
          <BarraContexto
            cliente={cliente}
            onCliente={setCliente}
            processo={processo}
            onProcesso={setProcesso}
            usuarioId={usuarioId}
            onUsuario={setUsuarioId}
            carregando={carregandoContexto}
          />

          {/* Faixa 3 — variáveis e ferramentas */}
          <MenusVariaveis editor={editor} variaveis={variaveis} />
          <EditorToolbar editor={editor} />
          <AjusteVariavel editor={editor} variaveis={variaveis} />

          {temContexto && (
            <div className="flex flex-wrap items-center gap-2 border-b bg-card/60 px-3 py-2">
              <Button
                variant={preVisualizar ? "secondary" : "ghost"}
                size="sm"
                className="h-8 text-xs"
                onClick={() => setPreVisualizar((v) => !v)}
              >
                {preVisualizar ? (
                  <EyeOff size={13} className="mr-1.5" />
                ) : (
                  <Eye size={13} className="mr-1.5" />
                )}
                {preVisualizar ? "Editar modelo" : "Ver preenchido"}
              </Button>
              <span className="text-[11px] text-muted-foreground">
                {preVisualizar
                  ? "Pré-visualização com os dados do cliente. O modelo original continua intacto."
                  : "Modo edição: os marcadores voltam a aparecer."}
              </span>
              {previa && previa.pendentes.length > 0 && (
                <Badge variant="outline" className="border-amber-500/40 text-[11px] text-amber-600">
                  {previa.pendentes.length} campo(s) sem dado
                </Badge>
              )}
            </div>
          )}

          {/* Faixa 4 — folha A4 */}
          <div className="max-h-[72vh] overflow-auto bg-muted/40 px-4 py-6">
            <div className="mx-auto" style={{ width: larguraFolha }}>
              <div className="modelo-regua" aria-hidden="true" />
              <div className="modelo-folha" style={{ width: larguraFolha }}>
                {conf.marca_dagua.trim() && (
                  <div className="modelo-marca-dagua">{conf.marca_dagua}</div>
                )}
                {cabecalhoFolha && (
                  <div
                    className="modelo-timbre modelo-timbre-sangria [&_img]:block [&_img]:w-full [&_p]:m-0"
                    dangerouslySetInnerHTML={{ __html: cabecalhoFolha }}
                  />
                )}
                <div
                  style={{
                    padding: `${margens.top}cm ${margens.right}cm ${margens.bottom}cm ${margens.left}cm`,
                    fontFamily: configResolvida.fonte_padrao,
                    fontSize: configResolvida.tamanho_fonte,
                  }}
                >
                  {previa ? (
                    <div
                      className="modelo-editor-prose"
                      dangerouslySetInnerHTML={{ __html: previa.html }}
                    />
                  ) : (
                    <EditorContent editor={editor} />
                  )}

                  {conf.numerar_paginas && (
                    <div className="mt-4 text-center text-[10pt] text-muted-foreground">
                      Página 1
                    </div>
                  )}
                </div>
                {rodapeFolha && (
                  <div
                    className="modelo-timbre modelo-timbre-sangria mt-auto [&_img]:block [&_img]:w-full [&_p]:m-0"
                    dangerouslySetInnerHTML={{ __html: rodapeFolha }}
                  />
                )}

              </div>
            </div>
          </div>
        </div>

        <PainelDireito
          editor={editor}
          catalogo={catalogo}
          variaveis={variaveis}
          margens={conf.margens}
          onMargens={(m) => alterarConf({ margens: m })}
          marcaDagua={conf.marca_dagua}
          onMarcaDagua={(v) => alterarConf({ marca_dagua: v })}
          orientacao={conf.orientacao}
          onOrientacao={(v) => alterarConf({ orientacao: v })}
          versoes={versoes}
          carregandoVersoes={carregandoVersoes}
          onRestaurar={restaurarVersao}
          nomesAutores={nomesAutores}
        />
      </div>

      <ConfigDocumentoDialog
        aberto={configAberta}
        onAberto={setConfigAberta}
        modelo={conf}
        onModelo={alterarConf}
        podeEditarGlobal={!!isAdmin}
      />

      <PreviaImpressaoDialog
        saida={saidaPrevia}
        open={previaAberta}
        onOpenChange={(v) => {
          setPreviaAberta(v);
          if (!v) setSaidaPrevia(null);
        }}
      />

    </div>
  );
}
