/**
 * Prévia de impressão do módulo Documentos > Modelos.
 *
 * Mostra o documento com a MESMA renderização usada na impressão/PDF (iframe
 * com o HTML da folha), sem nenhum elemento da intranet. Daqui o usuário volta,
 * imprime ou salva em PDF — o resultado é idêntico ao que está na tela.
 */
import { useEffect, useRef, useState } from "react";
import { Loader2, Printer, ArrowLeft, FileDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { htmlFolha, aguardarRecursos } from "@/lib/modelos/folhaImpressao";
import type { SaidaDocumento } from "@/lib/modelos/exportarDocumento";

interface Props {
  saida: SaidaDocumento | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}

export function PreviaImpressaoDialog({ saida, open, onOpenChange }: Props) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    if (open) setCarregando(true);
  }, [open, saida]);

  const imprimir = async () => {
    const janela = iframeRef.current?.contentWindow;
    const doc = iframeRef.current?.contentDocument;
    if (!janela || !doc) return;
    await aguardarRecursos(doc);
    janela.focus();
    janela.print();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[92vh] max-w-[min(96vw,980px)] flex-col gap-3 p-0">
        <DialogHeader className="flex-row items-center justify-between gap-2 border-b px-4 py-3">
          <DialogTitle className="text-base">Prévia de impressão</DialogTitle>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
              <ArrowLeft className="mr-1.5 size-4" />
              Voltar
            </Button>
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
                const doc = iframeRef.current?.contentDocument;
                if (doc) await aguardarRecursos(doc, 4000);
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
