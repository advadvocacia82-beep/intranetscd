import { useEffect, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Download, Loader2, FileWarning } from 'lucide-react';
import { PdfPreview } from '@/components/rotadoc/PdfPreview';


export interface PreviewAlvo {
  name: string;
  /** Blob do resultado (ferramentas) — preferido. */
  blob?: Blob;
  /** URL/data URL do resultado (fluxo principal). */
  url?: string;
}

interface Props {
  alvo: PreviewAlvo | null;
  onClose: () => void;
  onDownload: (alvo: PreviewAlvo) => void;
}

const ext = (nome: string) => (nome.split('.').pop() ?? '').toLowerCase();

/**
 * Prévia do arquivo gerado pelo RotaDoc antes de baixar:
 * PDF em visualizador nativo, imagens direto e .docx renderizado com docx-preview.
 */
export function ResultadoPreviewDialog({ alvo, onClose, onDownload }: Props) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [blobPdf, setBlobPdf] = useState<Blob | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const docxRef = useRef<HTMLDivElement>(null);

  const tipo = alvo ? ext(alvo.name) : '';
  const isPdf = tipo === 'pdf';
  const isImagem = ['jpg', 'jpeg', 'png', 'webp'].includes(tipo);
  const isDocx = tipo === 'docx';

  // Fonte do arquivo (blob ou url) → URL utilizável na imagem
  useEffect(() => {
    setErro(null);
    if (!alvo) { setObjectUrl(null); return; }
    if (alvo.blob) {
      const u = URL.createObjectURL(alvo.blob);
      setObjectUrl(u);
      return () => URL.revokeObjectURL(u);
    }
    setObjectUrl(alvo.url ?? null);
  }, [alvo]);

  // PDF: renderizado com pdf.js (o visualizador nativo do navegador não abre
  // dentro de iframes aninhados/sandbox, o que deixava a prévia em branco).
  useEffect(() => {
    let cancelado = false;
    setBlobPdf(null);
    if (!alvo || !isPdf) return;
    if (alvo.blob) { setBlobPdf(alvo.blob); return; }
    if (!alvo.url) return;
    setCarregando(true);
    fetch(alvo.url)
      .then((r) => r.blob())
      .then((b) => { if (!cancelado) setBlobPdf(b); })
      .catch(() => { if (!cancelado) setErro('Não foi possível carregar o PDF gerado. Baixe o arquivo para conferir.'); })
      .finally(() => { if (!cancelado) setCarregando(false); });
    return () => { cancelado = true; };
  }, [alvo, isPdf]);



  // Renderização fiel do .docx
  useEffect(() => {
    if (!alvo || !isDocx) return;
    let cancelado = false;
    setCarregando(true);
    (async () => {
      try {
        const blob = alvo.blob ?? (await (await fetch(alvo.url!)).blob());
        const { renderAsync } = await import('docx-preview');
        if (cancelado || !docxRef.current) return;
        docxRef.current.innerHTML = '';
        await renderAsync(blob, docxRef.current, undefined, {
          className: 'docx',
          inWrapper: true,
          ignoreWidth: false,
          ignoreHeight: false,
          breakPages: true,
        });
      } catch (e) {
        console.error('[RotaDoc] prévia docx', e);
        if (!cancelado) setErro('Não foi possível montar a prévia deste Word. Baixe o arquivo para conferir.');
      } finally {
        if (!cancelado) setCarregando(false);
      }
    })();
    return () => { cancelado = true; };
  }, [alvo, isDocx]);

  return (
    <Dialog open={!!alvo} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-5xl w-[95vw] h-[90vh] flex flex-col gap-3 p-4">
        <DialogHeader className="pr-10">
          <DialogTitle className="truncate text-base">Prévia — {alvo?.name}</DialogTitle>
        </DialogHeader>

        <div className="flex-1 min-h-0 overflow-auto rounded-xl border bg-muted/30">
          {erro ? (
            <div className="h-full flex flex-col items-center justify-center gap-2 p-6 text-center">
              <FileWarning className="h-8 w-8 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">{erro}</p>
            </div>
          ) : isPdf ? (
            blobPdf ? (
              <PdfPreview arquivo={blobPdf} altura="h-full" titulo={alvo?.name} />
            ) : (
              <div className="h-full flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Montando a prévia do PDF…
              </div>
            )

          ) : isImagem && objectUrl ? (
            <div className="p-4 flex justify-center">
              <img src={objectUrl} alt={alvo?.name} className="max-w-full rounded-lg shadow" />
            </div>
          ) : isDocx ? (
            <div className="p-4">
              {carregando && (
                <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" /> Montando a prévia do Word…
                </div>
              )}
              <div ref={docxRef} className="mx-auto" />
            </div>
          ) : (
            <div className="h-full flex flex-col items-center justify-center gap-2 p-6 text-center">
              <FileWarning className="h-8 w-8 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">
                Este formato não tem prévia no navegador. Baixe o arquivo para conferir.
              </p>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>Fechar</Button>
          <Button onClick={() => alvo && onDownload(alvo)}>
            <Download className="h-4 w-4 mr-1.5" /> Baixar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
