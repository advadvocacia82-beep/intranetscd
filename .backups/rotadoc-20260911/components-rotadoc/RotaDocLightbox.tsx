import { useEffect, useState } from 'react';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { X, ChevronLeft, ChevronRight } from 'lucide-react';

interface Props {
  file: File | null;
  imageUrl: string | null;
  isOpen: boolean;
  onClose: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  hasPrev?: boolean;
  hasNext?: boolean;
}

export const RotaDocLightbox = ({
  file, imageUrl, isOpen, onClose, onPrev, onNext, hasPrev, hasNext,
}: Props) => {
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const isPdf = file?.type === 'application/pdf';

  useEffect(() => {
    if (!isOpen || !file || file.type !== 'application/pdf') { setPdfUrl(null); return; }
    const url = URL.createObjectURL(file);
    setPdfUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [isOpen, file]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' && hasPrev) onPrev?.();
      if (e.key === 'ArrowRight' && hasNext) onNext?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, hasPrev, hasNext, onPrev, onNext]);

  if (!file) return null;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-[90vw] w-[90vw] h-[90vh] p-2 flex flex-col">
        <div className="flex items-center gap-2 px-2 py-1">
          <span className="text-sm font-medium text-foreground truncate flex-1">{file.name}</span>
          {(onPrev || onNext) && (
            <>
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onPrev} disabled={!hasPrev} aria-label="Anterior">
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onNext} disabled={!hasNext} aria-label="Próximo">
                <ChevronRight className="h-4 w-4" />
              </Button>
            </>
          )}
          <Button variant="ghost" size="icon" onClick={onClose} className="h-7 w-7" aria-label="Fechar">
            <X className="h-4 w-4" />
          </Button>
        </div>
        <div className="flex-1 min-h-0 flex items-center justify-center overflow-auto">
          {isPdf ? (
            pdfUrl && (
              <iframe
                src={`${pdfUrl}#toolbar=1&navpanes=0`}
                title={file.name}
                className="w-full h-full rounded border border-border"
              />
            )
          ) : imageUrl ? (
            <img src={imageUrl} alt={file.name} className="max-w-full max-h-full object-contain rounded" />
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
};
