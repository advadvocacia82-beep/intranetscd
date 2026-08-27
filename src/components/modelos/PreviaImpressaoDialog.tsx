/**
 * Prévia EDITÁVEL do módulo Documentos > Modelos.
 *
 * A folha mostrada aqui é a mesma renderização usada na impressão/PDF (iframe
 * com o HTML da folha) e agora é editável: a advogada clica no texto e digita,
 * apaga, formata (negrito/itálico/sublinhado), muda alinhamento e desfaz/refaz.
 * O que ela deixar na tela é exatamente o que sai no Salvar, no PDF e na
 * impressão — nada é remontado nem reconstruído.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Loader2,
  Printer,
  ArrowLeft,
  FileDown,
  Bold,
  Italic,
  Underline,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  Undo2,
  Redo2,
  CloudUpload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { htmlFolha, aguardarRecursos } from "@/lib/modelos/folhaImpressao";
import type { SaidaDocumento } from "@/lib/modelos/exportarDocumento";

interface Props {
  saida: SaidaDocumento | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  /** Recebe o HTML do corpo a cada edição feita na folha. */
  onAlterado?: (html: string) => void;
  /** Quando informado, mostra o botão "Salvar" na barra da prévia. */
  onSalvar?: () => void | Promise<void>;
  salvando?: boolean;
}

export function PreviaImpressaoDialog({
  saida,
  open,
  onOpenChange,
  onAlterado,
  onSalvar,
  salvando,
}: Props) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    if (open) setCarregando(true);
  }, [open, saida]);

  const doc = () => iframeRef.current?.contentDocument ?? null;
  const corpo = () => doc()?.querySelector<HTMLElement>(".doc-conteudo") ?? null;

  const comando = useCallback(
    (nome: string, valor?: string) => {
      const d = doc();
      const alvo = corpo();
      if (!d || !alvo) return;
      alvo.focus();
      d.execCommand(nome, false, valor);
      onAlterado?.(alvo.innerHTML);
    },
    [onAlterado]
  );

  const imprimir = async () => {
    const janela = iframeRef.current?.contentWindow;
    const d = doc();
    if (!janela || !d) return;
    await aguardarRecursos(d);
    janela.focus();
    janela.print();
  };

  /** Liga a edição direta na folha e propaga cada mudança para a página. */
  const prepararEdicao = useCallback(() => {
    const d = doc();
    const alvo = corpo();
    if (!d || !alvo) return;
    alvo.setAttribute("contenteditable", "true");
    alvo.setAttribute("spellcheck", "true");
    alvo.style.outline = "none";
    try {
      d.execCommand("styleWithCSS", false, "true");
    } catch {
      /* navegador sem suporte: mantém tags padrão */
    }
    alvo.addEventListener("input", () => onAlterado?.(alvo.innerHTML));
  }, [onAlterado]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[92vh] max-w-[min(96vw,980px)] flex-col gap-0 p-0">
        <DialogHeader className="flex-row items-center justify-between gap-2 border-b px-4 py-3">
          <DialogTitle className="text-base">Prévia do documento (editável)</DialogTitle>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
              <ArrowLeft className="mr-1.5 size-4" />
              Voltar
            </Button>
            {onSalvar && (
              <Button variant="outline" size="sm" onClick={() => void onSalvar()} disabled={salvando}>
                {salvando ? (
                  <Loader2 className="mr-1.5 size-4 animate-spin" />
                ) : (
                  <CloudUpload className="mr-1.5 size-4" />
                )}
                Salvar
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={imprimir}>
              <FileDown className="mr-1.5 size-4" />
              Baixar PDF
            </Button>
            <Button size="sm" onClick={imprimir}>
              <Printer className="mr-1.5 size-4" />
              Imprimir
            </Button>
          </div>
        </DialogHeader>

        {/* Mini Word: formatação aplicada direto na folha A4 abaixo. */}
        <div className="flex flex-wrap items-center gap-1 border-b bg-muted/40 px-3 py-1.5">
          <Button variant="ghost" size="icon" className="size-8" title="Negrito" onClick={() => comando("bold")}>
            <Bold className="size-4" />
          </Button>
          <Button variant="ghost" size="icon" className="size-8" title="Itálico" onClick={() => comando("italic")}>
            <Italic className="size-4" />
          </Button>
          <Button variant="ghost" size="icon" className="size-8" title="Sublinhado" onClick={() => comando("underline")}>
            <Underline className="size-4" />
          </Button>
          <Separator orientation="vertical" className="mx-1 h-5" />
          <Button variant="ghost" size="icon" className="size-8" title="Alinhar à esquerda" onClick={() => comando("justifyLeft")}>
            <AlignLeft className="size-4" />
          </Button>
          <Button variant="ghost" size="icon" className="size-8" title="Centralizar" onClick={() => comando("justifyCenter")}>
            <AlignCenter className="size-4" />
          </Button>
          <Button variant="ghost" size="icon" className="size-8" title="Alinhar à direita" onClick={() => comando("justifyRight")}>
            <AlignRight className="size-4" />
          </Button>
          <Button variant="ghost" size="icon" className="size-8" title="Justificar" onClick={() => comando("justifyFull")}>
            <AlignJustify className="size-4" />
          </Button>
          <Separator orientation="vertical" className="mx-1 h-5" />
          <Button variant="ghost" size="icon" className="size-8" title="Desfazer" onClick={() => comando("undo")}>
            <Undo2 className="size-4" />
          </Button>
          <Button variant="ghost" size="icon" className="size-8" title="Refazer" onClick={() => comando("redo")}>
            <Redo2 className="size-4" />
          </Button>
          <span className="ml-2 text-[11px] text-muted-foreground">
            Clique no texto da folha para editar — o que estiver aqui é o que vai para PDF, impressão e
            Salvar.
          </span>
        </div>

        <div className="relative flex-1 overflow-hidden bg-muted">
          {carregando && (
            <div className="absolute inset-0 z-10 flex items-center justify-center bg-muted">
              <Loader2 className="size-5 animate-spin text-muted-foreground" />
            </div>
          )}
          {saida && (
            <iframe
              ref={iframeRef}
              title="Prévia do documento"
              className="size-full border-0 bg-muted"
              srcDoc={htmlFolha(saida, "previa")}
              onLoad={async () => {
                const d = iframeRef.current?.contentDocument;
                if (d) await aguardarRecursos(d, 4000);
                prepararEdicao();
                setCarregando(false);
              }}
            />
          )}
        </div>

        <p className="border-t px-4 py-2 text-[11px] text-muted-foreground">
          Para o PDF sair sem data, URL e número de página do navegador, na janela de impressão
          escolha “Salvar como PDF”, margens “Nenhuma” e desmarque “Cabeçalhos e rodapés”.
        </p>
      </DialogContent>
    </Dialog>
  );
}
