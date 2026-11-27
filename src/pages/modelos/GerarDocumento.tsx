import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import TextAlign from "@tiptap/extension-text-align";
import { Table, TableRow, TableCell, TableHeader } from "@tiptap/extension-table";
import { ImagemNode } from "@/lib/modelos/imagemNode";
import { QuebraPaginaNode } from "@/lib/modelos/quebraPagina";
import Highlight from "@tiptap/extension-highlight";
import { TextStyle, Color, FontFamily, FontSize } from "@tiptap/extension-text-style";
import {
  ArrowLeft,
  CloudUpload,
  FileDown,
  FileText,
  Loader2,
  Minus,
  Plus,
  Printer,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useUserRole } from "@/hooks/useUserRole";
import { useIdentidadeVisual } from "@/hooks/useIdentidadeVisual";
import { useCatalogoVariaveis, type CatalogoVariaveis } from "@/lib/modelos/catalogo";
import {
  useAdvogadosEscritorio,
  useContextoPreenchimento,
  type ClienteResumo,
  type ProcessoResumo,
} from "@/hooks/useContextoPreenchimento";
import { extrairVariaveis } from "@/lib/modelos/extrair";
import { normalizarRotulo } from "@/lib/modelos/normalizar";
import { preencher } from "@/lib/modelos/preencher";
import {
  COMPLEMENTO_POR_CHAVE,
  TABELAS_COMPLEMENTO,
  TABELA_CLIENTE_COMPL,
} from "@/lib/modelos/resolver";
import { RecuoExtension } from "@/lib/modelos/recuoExtension";
import {
  EntrelinhaParagrafo,
  EspacamentoParagrafo,
  RecuoPrimeiraLinha,
} from "@/lib/modelos/paragrafoExtensions";
import { limparHtmlColado } from "@/lib/modelos/colar";
import { chavesParaMarcadores } from "@/lib/modelos/campos";
import {
  ATRIBUTO_VAZIO,
  MarcadorVazioNode,
  editorParaSaida,
  preenchidoParaEditor,
} from "@/lib/modelos/marcadorVazio";
import {
  baixarDocx,
  type MargensCm,
  type SaidaDocumento,
} from "@/lib/modelos/exportarDocumento";
import { PreviaImpressaoDialog } from "@/components/modelos/PreviaImpressaoDialog";
import { useDocConfigGlobal } from "@/hooks/useDocConfigGlobal";
import { padraoDoConfig, resolverConfig } from "@/lib/modelos/configDocumento";
import { aplicarPlaceholders } from "@/lib/papelTimbrado";

import EditorToolbar from "@/components/modelos/editor/EditorToolbar";
import PainelPreenchimento, { type CampoManual } from "@/components/modelos/gerar/PainelPreenchimento";
import CompletarCadastroDialog, {
  type CampoComplemento,
} from "@/components/modelos/gerar/CompletarCadastroDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
import { cn } from "@/lib/utils";
import EstiloDocumentoCss from "@/components/modelos/editor/EstiloDocumentoCss";

const MARGENS_PADRAO: MargensCm = { top: 2.5, right: 2, bottom: 2.5, left: 3 };

interface TemplateRegistro {
  id: string;
  nome: string;
  conteudo: string | null;
  margens: unknown;
  marca_dagua: string | null;
  orientacao: string | null;
  papel_timbrado: boolean;
  usar_config_global: boolean | null;
  cabecalho_html: string | null;
  rodape_html: string | null;
  fonte_padrao: string | null;
  tamanho_fonte: string | null;
  numerar_paginas: boolean | null;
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
/* Wrapper: catálogo e modelo carregam ANTES de montar o editor, para  */
/* o preenchimento nunca rodar com catálogo vazio.                     */
/* ------------------------------------------------------------------ */
export default function GerarDocumento() {
  const { templateId } = useParams<{ templateId: string }>();
  const emBranco = !templateId || templateId === "novo";
  const navigate = useNavigate();

  const { data: catalogo, isLoading: carregandoCatalogo } = useCatalogoVariaveis();

  const {
    data: template,
    isLoading: carregandoTemplate,
    error,
  } = useQuery<TemplateRegistro | null>({
    queryKey: ["doc-template-gerar", templateId],
    enabled: !emBranco,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("doc_templates")
        .select(
          "id, nome, conteudo, margens, marca_dagua, orientacao, papel_timbrado, usar_config_global, cabecalho_html, rodape_html, fonte_padrao, tamanho_fonte, numerar_paginas"
        )

        .eq("id", templateId!)
        .is("deleted_at", null)
        .maybeSingle();
      if (error) throw error;
      return (data ?? null) as TemplateRegistro | null;
    },
    // Sempre o texto atual do modelo: corrigir no editor e gerar de novo não pode usar a versão antiga em cache.
    refetchOnMount: "always",
    staleTime: 0,
  });

  if (carregandoCatalogo || (!emBranco && carregandoTemplate)) {
    return (
      <div className="space-y-4 p-6">
        <Skeleton className="h-16 w-full rounded-2xl" />
        <div className="flex gap-4">
          <Skeleton className="h-[60vh] flex-1 rounded-2xl" />
          <Skeleton className="hidden h-[60vh] w-[380px] rounded-2xl lg:block" />
        </div>
      </div>
    );
  }

  if (error || (!emBranco && !template)) {
    return (
      <div className="mx-auto max-w-xl space-y-4 py-16 text-center">
        <h1 className="font-display text-xl font-semibold">Modelo não encontrado</h1>
        <p className="text-sm text-muted-foreground">
          {(error as Error | null)?.message ?? "Ele pode ter sido excluído ou movido para a lixeira."}
        </p>
        <Button variant="outline" onClick={() => navigate("/modelos")}>
          Voltar para a biblioteca
        </Button>
      </div>
    );
  }

  return (
    <GeradorInterno
      catalogo={catalogo ?? new Map()}
      template={template ?? null}
      emBranco={emBranco}
    />
  );
}

/* ------------------------------------------------------------------ */

function GeradorInterno({
  catalogo,
  template,
  emBranco,
}: {
  catalogo: CatalogoVariaveis;
  template: TemplateRegistro | null;
  emBranco: boolean;
}) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { isAdmin } = useUserRole();
  const { identidade } = useIdentidadeVisual();
  const { config: configGlobal } = useDocConfigGlobal();
  const { data: advogados = [] } = useAdvogadosEscritorio();

  const htmlOriginal = useMemo(
    () => chavesParaMarcadores(emBranco ? "<p></p>" : template?.conteudo || "<p></p>"),
    [emBranco, template?.conteudo]
  );
  const margens = useMemo(() => lerMargens(template?.margens), [template?.margens]);
  const orientacao = template?.orientacao === "paisagem" ? "paisagem" : "retrato";
  const usarTimbrado = template?.papel_timbrado ?? true;

  /* Identidade documental: config do modelo → padrão do escritório. */
  const configResolvida = useMemo(
    () =>
      resolverConfig(configGlobal, {
        usar_config_global: template?.usar_config_global ?? true,
        cabecalho_html: template?.cabecalho_html ?? null,
        rodape_html: template?.rodape_html ?? null,
        fonte_padrao: template?.fonte_padrao ?? null,
        tamanho_fonte: template?.tamanho_fonte ?? null,
        numerar_paginas: template?.numerar_paginas ?? false,
        margens: template?.margens,
      }),
    [configGlobal, template]
  );
  const cabecalhoFolha = usarTimbrado
    ? aplicarPlaceholders(configResolvida.cabecalho_html || "", identidade)
    : "";
  const rodapeFolha = usarTimbrado
    ? aplicarPlaceholders(configResolvida.rodape_html || "", identidade)
    : "";

  /* 96dpi: A4 retrato = 21cm ≈ 794px; paisagem = 29,7cm ≈ 1123px. */
  const larguraFolhaPx = orientacao === "paisagem" ? 1123 : 794;

  /* Prévia de impressão (mesma renderização do PDF). */
  const [previaAberta, setPreviaAberta] = useState(false);
  const [saidaPrevia, setSaidaPrevia] = useState<SaidaDocumento | null>(null);
  /** Edições feitas direto na folha da prévia — vencem o conteúdo do editor. */
  const [htmlPrevia, setHtmlPrevia] = useState<string | null>(null);

  /* Zoom: null = ajustar automaticamente à largura disponível. */
  const [zoom, setZoom] = useState<number | null>(null);
  const [escalaAuto, setEscalaAuto] = useState(1);
  const [alturaFolha, setAlturaFolha] = useState<number | null>(null);
  const areaRef = useRef<HTMLDivElement | null>(null);
  const folhaRef = useRef<HTMLDivElement | null>(null);
  const escala = zoom ?? escalaAuto;

  useEffect(() => {
    const area = areaRef.current;
    if (!area) return;
    const medir = () => {
      const disponivel = area.clientWidth - 32;
      if (disponivel > 0) {
        setEscalaAuto(Math.min(1, Math.max(0.45, disponivel / larguraFolhaPx)));
      }
    };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(area);
    return () => ro.disconnect();
  }, [larguraFolhaPx]);

  useEffect(() => {
    const folha = folhaRef.current;
    if (!folha) return;
    const medir = () => setAlturaFolha(folha.offsetHeight);
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(folha);
    return () => ro.disconnect();
  }, []);

  const [nome, setNome] = useState(template?.nome ? `${template.nome}` : "Documento em branco");
  const [cliente, setCliente] = useState<ClienteResumo | null>(null);
  const [processo, setProcesso] = useState<ProcessoResumo | null>(null);
  const [usuarioId, setUsuarioId] = useState<string | null>(user?.id ?? null);
  const [manuais, setManuais] = useState<Record<string, string>>({});
  const [sujo, setSujo] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [exportando, setExportando] = useState<"docx" | "pdf" | null>(null);
  const [dialogComplemento, setDialogComplemento] = useState(false);
  const [confirmacao, setConfirmacao] = useState<null | (() => void)>(null);
  const documentoId = useRef<string | null>(null);

  useEffect(() => {
    if (!usuarioId && user?.id) setUsuarioId(user.id);
  }, [user?.id, usuarioId]);

  const { registros, advogados: advogadosContexto, isFetching, error: erroContexto } = useContextoPreenchimento({
    clienteId: cliente?.advbox_id ?? null,
    processoId: processo?.advbox_id ?? null,
    usuarioId,
  });
  // Falha ao carregar os dados do cliente/processo: avisar (antes o documento saía todo com [[...]] em silêncio).
  useEffect(() => {
    if (erroContexto) {
      toast.error(`Não foi possível carregar os dados do cliente/processo: ${erroContexto.message}. Os campos podem sair vazios.`);
    }
  }, [erroContexto]);

  /* Substituição: SEMPRE sobre o HTML original do modelo, nunca sobre o
     resultado anterior — é o que impede valor dentro de valor. */
  const formatacaoV2 = configGlobal?.formatacao_v2 === true;

  const resultado = useMemo(() => {
    const inicio = performance.now();
    const preenchido = preencher(
        htmlOriginal,
        { registros, advogados: advogadosContexto, manuais },
        catalogo,
        { formatacaoV2 }
      );
    if (import.meta.env.DEV) {
      console.debug("[Modelos] preenchimento concluído", {
        duracaoMs: Math.round((performance.now() - inicio) * 10) / 10,
        pendencias: preenchido.pendentes.length,
      });
    }
    return preenchido;
  }, [htmlOriginal, registros, advogadosContexto, manuais, catalogo, formatacaoV2]);

  const conteudoInicial = useRef(preenchidoParaEditor(resultado.html));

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
      // Mesmas extensões do editor: sem allowBase64 as imagens (timbre, logos) e as quebras de página sumiam do documento gerado.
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
      MarcadorVazioNode,
    ],
    content: conteudoInicial.current,
    editorProps: {
      attributes: { class: "modelo-editor-prose focus:outline-none", spellcheck: "true" },
      // Colar do Word/Docs mantendo formatação, sem o lixo `mso-*`.
      transformPastedHTML: (html) => limparHtmlColado(html),
    },
    onUpdate: () => {
      setSujo(true);
      setHtmlPrevia(null);
    },
  });

  /** Joga o resultado do motor no editor. Sobrescreve o texto — é o ponto onde
      a edição manual se perde, por isso só roda com aval explícito. */
  const aplicar = useCallback(
    (html: string) => {
      if (!editor || editor.isDestroyed) return;
      editor.commands.setContent(preenchidoParaEditor(html), { emitUpdate: false });
      setHtmlPrevia(null);
      setSujo(false);
    },
    [editor]
  );

  const htmlAplicado = useRef(resultado.html);
  // Uma prévia editada vale só para o preenchimento em que foi feita.
  useEffect(() => {
    setHtmlPrevia(null);
  }, [resultado.html]);
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    if (resultado.html === htmlAplicado.current) return;
    if (sujo) return; // há edição manual: espera o "Reaplicar" ou a confirmação
    htmlAplicado.current = resultado.html;
    aplicar(resultado.html);
  }, [resultado.html, editor, sujo, aplicar]);

  /** Troca de cadastro com texto editado à mão: avisa antes de perder. */
  const trocarComAviso = (acao: () => void) => {
    if (sujo || htmlPrevia !== null) {
      setConfirmacao(() => () => {
        htmlAplicado.current = "";
        setHtmlPrevia(null);
        setSujo(false);
        acao();
      });
      return;
    }
    setHtmlPrevia(null);
    acao();
  };

  const reaplicar = () => {
    setHtmlPrevia(null);
    htmlAplicado.current = resultado.html;
    aplicar(resultado.html);
    toast.success("Preenchimento reaplicado a partir do modelo.");
  };

  /* ------------------------------------------------ campos e pendências */

  const camposManuais = useMemo<CampoManual[]>(() => {
    const vistos = new Set<string>();
    const lista: CampoManual[] = [];
    for (const rotulo of extrairVariaveis(htmlOriginal)) {
      const norm = normalizarRotulo(rotulo);
      if (vistos.has(norm)) continue;
      vistos.add(norm);
      const variavel = catalogo.get(norm);
      if (variavel?.automatica) continue;
      lista.push({
        rotulo,
        formato: variavel?.formato ?? "texto",
        chave: variavel?.chave ?? null,
        conhecida: Boolean(variavel),
      });
    }
    return lista;
  }, [htmlOriginal, catalogo]);

  const camposComplemento = useMemo<CampoComplemento[]>(() => {
    const saida: CampoComplemento[] = [];
    const vistos = new Set<string>();
    for (const p of resultado.pendentes) {
      if (p.motivo !== "sem_dado") continue;
      const variavel = catalogo.get(normalizarRotulo(p.rotulo));
      if (!variavel) continue;
      const mapa =
        COMPLEMENTO_POR_CHAVE[variavel.chave] ??
        (variavel.origem_tabela && TABELAS_COMPLEMENTO.includes(variavel.origem_tabela)
          ? { tabela: variavel.origem_tabela, coluna: variavel.origem_coluna ?? "" }
          : null);
      if (!mapa || !mapa.coluna) continue;
      const id = `${mapa.tabela}.${mapa.coluna}`;
      if (vistos.has(id)) continue;
      vistos.add(id);
      saida.push({
        rotulo: variavel.rotulo,
        tabela: mapa.tabela,
        coluna: mapa.coluna,
        formato: variavel.formato,
      });
    }
    return saida;
  }, [resultado.pendentes, catalogo]);

  const valoresComplementoAtuais = useMemo(() => {
    const atuais: Record<string, unknown> = {};
    for (const tabela of TABELAS_COMPLEMENTO) {
      const registro = registros[tabela];
      if (!registro) continue;
      for (const [coluna, valor] of Object.entries(registro)) {
        atuais[`${tabela}.${coluna}`] = valor;
      }
    }
    return atuais;
  }, [registros]);

  const podeCompletar =
    camposComplemento.length > 0 &&
    camposComplemento.every((c) =>
      c.tabela === TABELA_CLIENTE_COMPL ? Boolean(cliente) : Boolean(processo)
    );

  /** Leva a advogada até o buraco no papel e pisca o marcador. */
  const irPara = (rotulo: string) => {
    const raiz = editor?.view.dom;
    if (!raiz) return;
    const alvo = raiz.querySelector(`span[${ATRIBUTO_VAZIO}="${rotulo.replace(/"/g, '\\"')}"]`);
    if (!alvo) {
      toast.info("Este campo não aparece no texto atual do documento.");
      return;
    }
    alvo.scrollIntoView({ behavior: "smooth", block: "center" });
    alvo.classList.add("var-vazia-foco");
    window.setTimeout(() => alvo.classList.remove("var-vazia-foco"), 1600);
  };

  /* ----------------------------------------------------------- ações */

  const saida = () => ({
    html: htmlPrevia ?? editorParaSaida(editor?.getHTML() ?? ""),
    titulo: nome.trim() || "documento",
    margens,
    orientacao: orientacao as "retrato" | "paisagem",
    identidade,
    usarTimbrado,
    config: configResolvida,
  });


  const salvarNaNuvem = async () => {
    if (!editor) return;
    setSalvando(true);
    try {
      const payload = {
        nome: nome.trim() || "Documento sem título",
        template_id: template?.id ?? null,
        template_nome: template?.nome ?? null,
        cliente_id: cliente ? String(cliente.advbox_id) : null,
        cliente_nome: cliente?.name ?? null,
        processo_id: processo ? String(processo.advbox_id) : null,
        processo_numero: processo?.number ?? null,
        conteudo_final: htmlPrevia ?? editorParaSaida(editor.getHTML()),
        valores_manuais: manuais as unknown as Record<string, string>,
        status: "rascunho",
        created_by: user?.id ?? null,
      };

      if (documentoId.current) {
        const { error } = await supabase
          .from("doc_documentos")
          .update(payload as any)
          .eq("id", documentoId.current);
        if (error) throw error;
      } else {
        const { data, error } = await supabase
          .from("doc_documentos")
          .insert(payload as any)
          .select("id")
          .single();
        if (error) throw error;
        documentoId.current = data.id;
      }
      toast.success("Documento salvo em Documentos gerados.");
    } catch (e) {
      toast.error("Não foi possível salvar na nuvem", { description: (e as Error).message });
    } finally {
      setSalvando(false);
    }
  };

  const exportarDocx = async () => {
    setExportando("docx");
    try {
      await baixarDocx(saida());
      toast.success("Arquivo .docx gerado.");
    } catch (e) {
      toast.error("Falha ao gerar o .docx", { description: (e as Error).message });
    } finally {
      setExportando(null);
    }
  };

  const exportarPdf = () => {
    try {
      // Não zera a edição da prévia: reabrir mostrava o texto editado mas o .docx/Salvar saíam sem ela.
      // (A edição continua expirando quando muda o cliente/processo ou o texto do editor.)
      setSaidaPrevia(saida());
      setPreviaAberta(true);
    } catch (e) {
      toast.error("Falha ao abrir a prévia", { description: (e as Error).message });
    }
  };

  const totalPendencias = resultado.pendentes.length;

  return (
    <div className="flex min-h-0 flex-col gap-3 p-3 lg:p-5">
      <EstiloDocumentoCss padrao={padraoDoConfig(configResolvida)} />
      {/* Faixa 1 — identificação e ações (compacta e fixa) */}
      <div className="sticky top-0 z-20 rounded-2xl border bg-card/95 px-3 py-2.5 backdrop-blur supports-[backdrop-filter]:bg-card/80">
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            className="size-8 shrink-0"
            onClick={() => navigate("/modelos")}
            aria-label="Voltar"
          >
            <ArrowLeft className="size-4" />
          </Button>

          <div className="min-w-0 flex-1">
            <Input
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              className="h-7 truncate border-none px-0 text-base font-semibold shadow-none focus-visible:ring-0"
              aria-label="Nome do documento"
            />
            <p className="flex items-center gap-1.5 truncate text-[11px] text-muted-foreground">
              <FileText className="size-3 shrink-0" />
              <span className="truncate">
                {template ? `Modelo: ${template.nome}` : "Documento em branco"}
              </span>
              {isFetching && <Loader2 className="size-3 shrink-0 animate-spin" />}
            </p>
          </div>

          <Badge
            variant={totalPendencias ? "destructive" : "secondary"}
            className="hidden shrink-0 sm:inline-flex"
          >
            {totalPendencias
              ? `${totalPendencias} pendência${totalPendencias > 1 ? "s" : ""}`
              : "Sem pendências"}
          </Badge>

          <div className="flex shrink-0 items-center gap-1.5">
            <Button
              variant="ghost"
              size="sm"
              className="h-8 px-2"
              onClick={salvarNaNuvem}
              disabled={salvando}
              title="Salvar em Documentos gerados"
            >
              {salvando ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <CloudUpload className="size-4" />
              )}
              <span className="ml-1.5 hidden xl:inline">Salvar</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-8 px-2"
              onClick={exportarDocx}
              disabled={exportando === "docx"}
              title="Baixar .docx"
            >
              {exportando === "docx" ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <FileDown className="size-4" />
              )}
              <span className="ml-1.5 hidden lg:inline">.docx</span>
            </Button>
            <Button
              size="sm"
              className="h-8 px-2.5"
              onClick={exportarPdf}
              title="PDF ou impressão"
            >
              <Printer className="size-4" />
              <span className="ml-1.5 hidden lg:inline">PDF / Imprimir</span>
            </Button>
          </div>
        </div>

        {sujo && (
          <Alert className="mt-2 py-2">
            <AlertTitle className="text-xs">Você editou o texto à mão</AlertTitle>
            <AlertDescription className="flex flex-wrap items-center gap-2 text-[11px]">
              O preenchimento automático está pausado para não apagar suas alterações.
              <Button size="sm" variant="outline" className="h-7" onClick={reaplicar}>
                <RefreshCw className="mr-1.5 size-3.5" />
                Reaplicar preenchimento
              </Button>
            </AlertDescription>
          </Alert>
        )}
      </div>

      <div className="flex min-w-0 flex-col gap-3 xl:flex-row xl:items-start">
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border bg-card">
          {editor && (
            <div className="overflow-x-auto border-b [&::-webkit-scrollbar]:h-1.5 [&>div]:flex-nowrap [&>div]:border-b-0">
              <EditorToolbar editor={editor} />
            </div>
          )}

          <div className="flex items-center justify-between gap-2 border-b bg-muted/30 px-3 py-1.5">
            <span className="text-[11px] text-muted-foreground">
              Folha A4 {orientacao === "paisagem" ? "paisagem" : "retrato"} — visual igual ao arquivo
              final
            </span>
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                className="size-7"
                onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.1).toFixed(2))))}
                aria-label="Reduzir zoom"
              >
                <Minus className="size-3.5" />
              </Button>
              <button
                type="button"
                onClick={() => setZoom(null)}
                className="min-w-[3.2rem] rounded-md px-1 text-[11px] font-medium tabular-nums text-muted-foreground hover:bg-muted"
                title="Ajustar à largura"
              >
                {Math.round(escala * 100)}%
              </button>
              <Button
                variant="ghost"
                size="icon"
                className="size-7"
                onClick={() => setZoom((z) => Math.min(1.6, Number(((z ?? escala) + 0.1).toFixed(2))))}
                aria-label="Aumentar zoom"
              >
                <Plus className="size-3.5" />
              </Button>
            </div>
          </div>

          <div ref={areaRef} className="max-h-[calc(100vh-14rem)] overflow-auto bg-muted/40 p-4">
            <div
              className="mx-auto"
              style={{
                width: `${larguraFolhaPx * escala}px`,
                height: alturaFolha ? `${alturaFolha * escala}px` : undefined,
              }}
            >
              <div
                className="modelo-folha"
                ref={folhaRef}
                style={{
                  width: `${larguraFolhaPx}px`,
                  transform: `scale(${escala})`,
                  transformOrigin: "top left",
                }}
              >
                {template?.marca_dagua?.trim() && (
                  <div className="modelo-marca-dagua">{template.marca_dagua}</div>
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
                  }}
                >
                  <EditorContent editor={editor} />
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

        <PainelPreenchimento
          cliente={cliente}
          onCliente={(c) => trocarComAviso(() => setCliente(c))}
          processo={processo}
          onProcesso={(p) => trocarComAviso(() => setProcesso(p))}
          usuarioId={usuarioId}
          onUsuario={(id) => trocarComAviso(() => setUsuarioId(id))}
          advogados={advogados}
          camposManuais={camposManuais}
          valores={manuais}
          onValores={setManuais}
          pendencias={resultado.pendentes}
          podeCompletar={podeCompletar}
          onCompletarCadastro={() => setDialogComplemento(true)}
          onIrPara={irPara}
          isAdmin={isAdmin}
          carregando={isFetching}
        />
      </div>


      <PreviaImpressaoDialog
        saida={saidaPrevia}
        open={previaAberta}
        onOpenChange={(v) => {
          setPreviaAberta(v);
          if (!v) setSaidaPrevia(null);
        }}
        onAlterado={setHtmlPrevia}
        onSalvar={salvarNaNuvem}
        salvando={salvando}
      />

      <CompletarCadastroDialog
        aberto={dialogComplemento}
        onFechar={() => setDialogComplemento(false)}
        campos={camposComplemento}
        clienteId={cliente?.advbox_id ?? null}
        processoId={processo?.advbox_id ?? null}
        atuais={valoresComplementoAtuais}
      />

      <AlertDialog open={Boolean(confirmacao)} onOpenChange={(v) => !v && setConfirmacao(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Suas edições manuais serão perdidas</AlertDialogTitle>
            <AlertDialogDescription>
              Trocar o cliente, o processo ou o usuário refaz o documento a partir do modelo. O texto
              que você digitou à mão será substituído.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setConfirmacao(null)}>
              Manter minhas edições
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                confirmacao?.();
                setConfirmacao(null);
              }}
            >
              Refazer o documento
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
