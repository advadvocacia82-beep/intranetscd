import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import TextAlign from "@tiptap/extension-text-align";
import { Table, TableRow, TableCell, TableHeader } from "@tiptap/extension-table";
import Image from "@tiptap/extension-image";
import Highlight from "@tiptap/extension-highlight";
import { TextStyle, Color, FontFamily, FontSize, LineHeight } from "@tiptap/extension-text-style";
import {
  ArrowLeft,
  CloudUpload,
  FileDown,
  FileText,
  Loader2,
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
  ATRIBUTO_VAZIO,
  MarcadorVazioNode,
  editorParaSaida,
  preenchidoParaEditor,
} from "@/lib/modelos/marcadorVazio";
import { baixarDocx, imprimirDocumento, type MargensCm } from "@/lib/modelos/exportarDocumento";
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

const MARGENS_PADRAO: MargensCm = { top: 2.5, right: 2, bottom: 2.5, left: 3 };

interface TemplateRegistro {
  id: string;
  nome: string;
  conteudo: string | null;
  margens: unknown;
  marca_dagua: string | null;
  orientacao: string | null;
  papel_timbrado: boolean;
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
        .select("id, nome, conteudo, margens, marca_dagua, orientacao, papel_timbrado")
        .eq("id", templateId!)
        .is("deleted_at", null)
        .maybeSingle();
      if (error) throw error;
      return (data ?? null) as TemplateRegistro | null;
    },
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
  const { data: advogados = [] } = useAdvogadosEscritorio();

  const htmlOriginal = useMemo(
    () => (emBranco ? "<p></p>" : template?.conteudo || "<p></p>"),
    [emBranco, template?.conteudo]
  );
  const margens = useMemo(() => lerMargens(template?.margens), [template?.margens]);
  const orientacao = template?.orientacao === "paisagem" ? "paisagem" : "retrato";
  const usarTimbrado = template?.papel_timbrado ?? true;
  const larguraFolha = orientacao === "paisagem" ? "29.7cm" : "21cm";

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

  const { registros, advogados: advogadosContexto, isFetching } = useContextoPreenchimento({
    clienteId: cliente?.advbox_id ?? null,
    processoId: processo?.advbox_id ?? null,
    usuarioId,
  });

  /* Substituição: SEMPRE sobre o HTML original do modelo, nunca sobre o
     resultado anterior — é o que impede valor dentro de valor. */
  const resultado = useMemo(
    () =>
      preencher(
        htmlOriginal,
        { registros, advogados: advogadosContexto, manuais },
        catalogo
      ),
    [htmlOriginal, registros, advogadosContexto, manuais, catalogo]
  );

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
      Image.configure({ inline: false }),
      Highlight.configure({ multicolor: true }),
      TextStyle,
      Color,
      FontFamily,
      FontSize,
      LineHeight,
      RecuoExtension,
      MarcadorVazioNode,
    ],
    content: conteudoInicial.current,
    editorProps: {
      attributes: { class: "modelo-editor-prose focus:outline-none", spellcheck: "true" },
    },
    onUpdate: () => setSujo(true),
  });

  /** Joga o resultado do motor no editor. Sobrescreve o texto — é o ponto onde
      a edição manual se perde, por isso só roda com aval explícito. */
  const aplicar = useCallback(
    (html: string) => {
      if (!editor || editor.isDestroyed) return;
      editor.commands.setContent(preenchidoParaEditor(html), { emitUpdate: false });
      setSujo(false);
    },
    [editor]
  );

  const htmlAplicado = useRef(resultado.html);
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    if (resultado.html === htmlAplicado.current) return;
    if (sujo) return; // há edição manual: espera o "Reaplicar" ou a confirmação
    htmlAplicado.current = resultado.html;
    aplicar(resultado.html);
  }, [resultado.html, editor, sujo, aplicar]);

  /** Troca de cadastro com texto editado à mão: avisa antes de perder. */
  const trocarComAviso = (acao: () => void) => {
    if (sujo) {
      setConfirmacao(() => () => {
        htmlAplicado.current = "";
        setSujo(false);
        acao();
      });
      return;
    }
    acao();
  };

  const reaplicar = () => {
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
    html: editorParaSaida(editor?.getHTML() ?? ""),
    titulo: nome.trim() || "documento",
    margens,
    orientacao: orientacao as "retrato" | "paisagem",
    identidade,
    usarTimbrado,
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
        conteudo_final: editorParaSaida(editor.getHTML()),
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
    setExportando("pdf");
    try {
      imprimirDocumento(saida());
      toast.info("Na janela de impressão, escolha “Salvar como PDF”.");
    } catch (e) {
      toast.error("Falha ao abrir a impressão", { description: (e as Error).message });
    } finally {
      setExportando(null);
    }
  };

  const totalPendencias = resultado.pendentes.length;

  return (
    <div className="space-y-4 p-4 lg:p-6">
      {/* Faixa 1 — identificação e ações */}
      <div className="rounded-2xl border bg-card p-4">
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate("/modelos")} aria-label="Voltar">
            <ArrowLeft className="size-4" />
          </Button>
          <div className="min-w-0 flex-1">
            <Input
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              className="h-9 border-none px-0 text-lg font-semibold shadow-none focus-visible:ring-0"
              aria-label="Nome do documento"
            />
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              {template ? (
                <>
                  <FileText className="size-3" /> Modelo: {template.nome}
                </>
              ) : (
                "Documento em branco"
              )}
              {isFetching && <Loader2 className="size-3 animate-spin" />}
            </p>
          </div>

          <Badge variant={totalPendencias ? "destructive" : "secondary"}>
            {totalPendencias
              ? `${totalPendencias} pendência${totalPendencias > 1 ? "s" : ""}`
              : "Sem pendências"}
          </Badge>

          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={salvarNaNuvem} disabled={salvando}>
              {salvando ? (
                <Loader2 className="mr-2 size-4 animate-spin" />
              ) : (
                <CloudUpload className="mr-2 size-4" />
              )}
              Salvar na nuvem
            </Button>
            <Button variant="outline" size="sm" onClick={exportarDocx} disabled={exportando === "docx"}>
              {exportando === "docx" ? (
                <Loader2 className="mr-2 size-4 animate-spin" />
              ) : (
                <FileDown className="mr-2 size-4" />
              )}
              Baixar .docx
            </Button>
            <Button variant="outline" size="sm" onClick={exportarPdf}>
              <FileDown className="mr-2 size-4" />
              Baixar .pdf
            </Button>
            <Button size="sm" onClick={exportarPdf}>
              <Printer className="mr-2 size-4" />
              Imprimir
            </Button>
          </div>
        </div>

        {sujo && (
          <Alert className="mt-3">
            <AlertTitle className="text-sm">Você editou o texto à mão</AlertTitle>
            <AlertDescription className="flex flex-wrap items-center gap-3 text-xs">
              O preenchimento automático está pausado para não apagar suas alterações.
              <Button size="sm" variant="outline" onClick={reaplicar}>
                <RefreshCw className="mr-2 size-3.5" />
                Reaplicar preenchimento
              </Button>
            </AlertDescription>
          </Alert>
        )}
      </div>

      <div className="flex flex-col gap-4 lg:flex-row">
        <div className="min-w-0 flex-1 overflow-hidden rounded-2xl border bg-card">
          {editor && <EditorToolbar editor={editor} />}

          <div className="max-h-[72vh] overflow-auto bg-muted/40 px-4 py-6">
            <div className="mx-auto" style={{ width: larguraFolha }}>
              <div className="modelo-folha" style={{ width: larguraFolha }}>
                {template?.marca_dagua?.trim() && (
                  <div className="modelo-marca-dagua">{template.marca_dagua}</div>
                )}
                <div
                  style={{
                    padding: `${margens.top}cm ${margens.right}cm ${margens.bottom}cm ${margens.left}cm`,
                  }}
                >
                  {usarTimbrado && identidade?.cabecalho_html && (
                    <div
                      className="modelo-timbre mb-6"
                      dangerouslySetInnerHTML={{ __html: identidade.cabecalho_html }}
                    />
                  )}
                  <EditorContent editor={editor} />
                  {usarTimbrado && identidade?.rodape_html && (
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
