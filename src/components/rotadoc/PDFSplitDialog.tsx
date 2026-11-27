import { useCallback, useEffect, useState } from 'react';
import { PDFDocument } from '@cantoo/pdf-lib';
import { abrirPdfEditavel } from '@/lib/pdf-abrir';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Loader2, Scissors } from 'lucide-react';
import { toast } from 'sonner';

interface Props {
  file: File | null;
  isOpen: boolean;
  onClose: () => void;
  /** Substituir o arquivo original na lista */
  onReplace: (file: File) => void;
  /** Adicionar como novo arquivo na lista */
  onNewFile: (file: File) => void;
}

export const PDFSplitDialog = ({ file, isOpen, onClose, onReplace, onNewFile }: Props) => {
  const [thumbs, setThumbs] = useState<string[]>([]);
  const [selected, setSelected] = useState<boolean[]>([]);
  const [loading, setLoading] = useState(false);
  const [working, setWorking] = useState(false);

  const load = useCallback(async (f: File) => {
    setLoading(true);
    setThumbs([]);
    try {
      const bytes = new Uint8Array(await f.arrayBuffer());
      const doc = await abrirPdfEditavel(bytes);
      const total = doc.getPageCount();
      setSelected(Array.from({ length: total }, () => false));

      // pdfjs em import dinâmico para não pesar o bundle inicial.
      // Worker vem do próprio pacote instalado — CDN fixo causava
      // "API version does not match the Worker version".
      const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
      const workerUrl = (await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')).default;
      pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
      const pdf = await pdfjs.getDocument({ data: bytes.slice(0) }).promise;

      const out: string[] = [];
      try {
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const viewport = page.getViewport({ scale: 0.5 });
        const canvas = document.createElement('canvas');
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        await page.render({ canvasContext: canvas.getContext('2d')!, viewport, canvas } as unknown as Parameters<typeof page.render>[0]).promise;
        out.push(canvas.toDataURL('image/jpeg', 0.7));
        setThumbs([...out]);
      }
      } finally {
        void pdf.destroy(); // libera o documento no worker
      }
    } catch (e) {
      console.error('[RotaDoc] split preview', e);
      toast.error('Não foi possível gerar as miniaturas deste PDF.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen && file) load(file);
    if (!isOpen) { setThumbs([]); setSelected([]); }
  }, [isOpen, file, load]);

  const all = () => setSelected((s) => s.map(() => true));
  const none = () => setSelected((s) => s.map(() => false));
  const invert = () => setSelected((s) => s.map((v) => !v));
  const toggle = (i: number) => setSelected((s) => s.map((v, idx) => (idx === i ? !v : v)));

  const build = async (): Promise<File | null> => {
    if (!file) return null;
    const idx = selected.map((v, i) => (v ? i : -1)).filter((i) => i >= 0);
    if (idx.length === 0) { toast.error('Selecione ao menos uma página.'); return null; }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const src = await abrirPdfEditavel(bytes);
    const out = await PDFDocument.create();
    const pages = await out.copyPages(src, idx);
    pages.forEach((p) => out.addPage(p));
    const saved = await out.save();
    const name = file.name.replace(/\.pdf$/i, '') + `_paginas_${idx.length}.pdf`;
    return new File([new Uint8Array(saved)], name, { type: 'application/pdf' });
  };

  const run = async (mode: 'new' | 'replace') => {
    setWorking(true);
    try {
      const result = await build();
      if (!result) return;
      if (mode === 'new') { onNewFile(result); toast.success('Novo PDF adicionado à lista.'); }
      else { onReplace(result); toast.success('PDF original substituído.'); }
      onClose();
    } catch (e) {
      console.error('[RotaDoc] split', e);
      toast.error('Falha ao desmembrar o PDF.');
    } finally {
      setWorking(false);
    }
  };

  const count = selected.filter(Boolean).length;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Scissors className="w-4 h-4" /> Desmembrar PDF
          </DialogTitle>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={all} disabled={loading}>Todas</Button>
          <Button variant="outline" size="sm" onClick={none} disabled={loading}>Nenhuma</Button>
          <Button variant="outline" size="sm" onClick={invert} disabled={loading}>Inverter</Button>
          <span className="text-xs text-muted-foreground ml-auto">
            {count} de {selected.length} página(s) selecionada(s)
          </span>
        </div>

        <div className="flex-1 overflow-y-auto">
          {loading && thumbs.length === 0 ? (
            <div className="flex items-center justify-center gap-2 py-12 text-muted-foreground">
              <Loader2 className="w-5 h-5 animate-spin" /> Carregando páginas...
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 p-1">
              {selected.map((sel, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => toggle(i)}
                  className={`relative rounded-lg border-2 overflow-hidden bg-muted text-left transition-all ${
                    sel ? 'border-primary ring-2 ring-primary/30' : 'border-border hover:border-primary/40'
                  }`}
                  style={{ aspectRatio: '0.75' }}
                >
                  {thumbs[i] ? (
                    <img src={thumbs[i]} alt={`Página ${i + 1}`} className="w-full h-full object-contain" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
                    </div>
                  )}
                  <div className="absolute top-1.5 left-1.5">
                    <Checkbox checked={sel} className="bg-background" />
                  </div>
                  <span className="absolute bottom-1 right-1.5 text-[10px] px-1.5 py-0.5 rounded bg-background/90 text-foreground">
                    pág. {i + 1}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose} disabled={working}>Cancelar</Button>
          <Button variant="secondary" onClick={() => run('replace')} disabled={working || count === 0}>
            {working && <Loader2 className="w-4 h-4 mr-2 animate-spin" />} Substituir original
          </Button>
          <Button onClick={() => run('new')} disabled={working || count === 0}>
            {working && <Loader2 className="w-4 h-4 mr-2 animate-spin" />} Salvar como novo PDF
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
