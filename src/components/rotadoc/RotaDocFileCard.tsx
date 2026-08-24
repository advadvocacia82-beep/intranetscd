import { useState, useEffect } from 'react';
import { GripVertical, X, Wand2, Loader2, RotateCw, Crop, FileText, Sparkles, ZoomIn, ArrowUp, ArrowDown, Scissors, FileType } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ImageCropEditor } from './ImageCropEditor';
import { PDFSplitDialog } from './PDFSplitDialog';
import { pdfToWord, wordToPdf } from '@/lib/rotadoc-ops';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

export interface AutoCropResult {
  success: boolean;
  cropX: number;
  cropY: number;
  cropWidth: number;
  cropHeight: number;
  rotation: number;
  confidence: number;
  documentType?: string;
  message?: string;
}

interface Props {
  file: File;
  originalFile?: File;
  index: number;
  total: number;
  isDragging: boolean;
  isBatchProcessing: boolean;
  onRemove: () => void;
  onFileChange: (file: File) => void;
  onAddFile?: (file: File) => void;
  onPreview?: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onDragStart: () => void;
  onDragOver: (e: React.DragEvent) => void;
  onDragEnd: () => void;
}

function resizeForAnalysis(file: File, maxDim: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const s = maxDim / Math.max(width, height);
        width = Math.round(width * s); height = Math.round(height * s);
      }
      canvas.width = width; canvas.height = height;
      ctx?.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL('image/jpeg', 0.8));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Erro')); };
    img.src = url;
  });
}

function getDimensions(file: File): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => { URL.revokeObjectURL(url); resolve({ width: img.width, height: img.height }); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Erro')); };
    img.src = url;
  });
}

export function applyCrop(file: File, cxP: number, cyP: number, cwP: number, chP: number, rotation: number): Promise<File> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    img.onload = () => {
      URL.revokeObjectURL(url);
      const { width, height } = img;
      const cx = Math.round((cxP / 100) * width);
      const cy = Math.round((cyP / 100) * height);
      const cw = Math.round((cwP / 100) * width);
      const ch = Math.round((chP / 100) * height);
      if (rotation === 90 || rotation === 270) { canvas.width = ch; canvas.height = cw; }
      else { canvas.width = cw; canvas.height = ch; }
      if (!ctx) { reject(new Error('canvas')); return; }
      ctx.save();
      if (rotation === 90) { ctx.translate(canvas.width, 0); ctx.rotate(Math.PI / 2); }
      else if (rotation === 180) { ctx.translate(canvas.width, canvas.height); ctx.rotate(Math.PI); }
      else if (rotation === 270) { ctx.translate(0, canvas.height); ctx.rotate(3 * Math.PI / 2); }
      ctx.drawImage(img, cx, cy, cw, ch, 0, 0, cw, ch);
      ctx.restore();
      canvas.toBlob((blob) => {
        if (blob) resolve(new File([blob], file.name, { type: 'image/jpeg' }));
        else reject(new Error('blob'));
      }, 'image/jpeg', 0.92);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('img')); };
    img.src = url;
  });
}

function rotate90(file: File): Promise<File> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const canvas = document.createElement('canvas');
      canvas.width = img.height; canvas.height = img.width;
      const ctx = canvas.getContext('2d');
      if (!ctx) { reject(new Error('canvas')); return; }
      ctx.translate(canvas.width, 0);
      ctx.rotate(Math.PI / 2);
      ctx.drawImage(img, 0, 0);
      canvas.toBlob((blob) => {
        if (blob) resolve(new File([blob], file.name, { type: 'image/jpeg' }));
        else reject(new Error('blob'));
      }, 'image/jpeg', 0.92);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('img')); };
    img.src = url;
  });
}

export const RotaDocFileCard = ({
  file, originalFile, index, total, isDragging, isBatchProcessing,
  onRemove, onFileChange, onAddFile, onPreview, onMoveUp, onMoveDown, onDragStart, onDragOver, onDragEnd,
}: Props) => {
  const [thumbUrl, setThumbUrl] = useState<string | null>(null);
  const [aiCropping, setAiCropping] = useState(false);
  const [aiRotating, setAiRotating] = useState(false);
  const [manualRot, setManualRot] = useState(false);
  const [showCrop, setShowCrop] = useState(false);
  const [showSplit, setShowSplit] = useState(false);
  const [converting, setConverting] = useState(false);

  const isDocx = /\.docx?$/i.test(file.name);
  const isPdf = !isDocx && (file.type === 'application/pdf' || /\.pdf$/i.test(file.name));
  const isImage = !isDocx && !isPdf && (file.type.startsWith('image/') || /\.(jpe?g|png|webp)$/i.test(file.name));
  const busy = aiCropping || aiRotating || manualRot || converting || isBatchProcessing;

  useEffect(() => {
    if (!isImage) { setThumbUrl(null); return; }
    const url = URL.createObjectURL(file);
    setThumbUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file, isImage]);

  const callAI = async (): Promise<AutoCropResult | null> => {
    try {
      const dataUrl = await resizeForAnalysis(file, 800);
      const dims = await getDimensions(file);
      const { data, error } = await supabase.functions.invoke('auto-crop-document', {
        body: {
          imageBase64: dataUrl.split(',')[1],
          imageType: file.type || 'image/jpeg',
          originalWidth: dims.width,
          originalHeight: dims.height,
        },
      });
      if (error) throw new Error(error.message);
      return data as AutoCropResult;
    } catch (e) {
      console.error('[RotaDoc] AI:', e);
      return null;
    }
  };

  const handleAiCrop = async () => {
    if (!isImage) return;
    setAiCropping(true);
    try {
      const r = await callAI();
      if (!r || !r.success) { toast.info('IA não detectou documento. Use o editor manual.'); return; }
      const cropped = await applyCrop(file, r.cropX, r.cropY, r.cropWidth, r.cropHeight, r.rotation);
      onFileChange(cropped);
      toast.success(`Recorte aplicado (${Math.round(r.confidence * 100)}%)`);
    } catch { toast.error('Erro no recorte automático.'); }
    finally { setAiCropping(false); }
  };

  const handleAiRotate = async () => {
    if (!isImage) return;
    setAiRotating(true);
    try {
      const r = await callAI();
      if (!r || !r.success || r.rotation === 0) { toast.info('Imagem já está correta.'); return; }
      const rotated = await applyCrop(file, 0, 0, 100, 100, r.rotation);
      onFileChange(rotated);
      toast.success(`Rotação aplicada (${r.rotation}°)`);
    } catch { toast.error('Erro na rotação.'); }
    finally { setAiRotating(false); }
  };

  const handleManualRotate = async () => {
    if (!isImage) return;
    setManualRot(true);
    try { onFileChange(await rotate90(file)); }
    catch { toast.error('Erro ao rotacionar.'); }
    finally { setManualRot(false); }
  };

  const handlePdfToWord = async () => {
    setConverting(true);
    try {
      const res = await pdfToWord(file);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(res.blob);
      a.download = res.name;
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      URL.revokeObjectURL(a.href);
      toast.success('Word gerado e baixado.');
    } catch (e) {
      console.error('[RotaDoc] pdf->word', e);
      toast.error('Não foi possível converter este PDF para Word.');
    } finally { setConverting(false); }
  };

  const handleWordToPdf = async () => {
    setConverting(true);
    try {
      const res = await wordToPdf(file);
      const pdfFile = new File([res.blob], res.name, { type: 'application/pdf' });
      if (onAddFile) { onAddFile(pdfFile); toast.success('PDF gerado e adicionado à lista.'); }
      else { onFileChange(pdfFile); toast.success('Arquivo convertido para PDF.'); }
    } catch (e) {
      console.error('[RotaDoc] word->pdf', e);
      toast.error('Não foi possível converter este Word para PDF.');
    } finally { setConverting(false); }
  };

  return (
    <>
      <div
        draggable
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
        className={`rounded-xl border bg-card transition-all ${
          isDragging ? 'opacity-50 scale-95 border-primary' : 'border-border hover:border-primary/40'
        }`}
      >
        <div className="flex items-start gap-3 p-4">
          <div className="flex flex-col items-center gap-1 pt-1 shrink-0">
            <GripVertical className="w-5 h-5 text-muted-foreground cursor-move" />
            <Button variant="ghost" size="icon" className="h-6 w-6" onClick={onMoveUp} disabled={index === 0 || busy}>
              <ArrowUp className="w-3 h-3" />
            </Button>
            <Button variant="ghost" size="icon" className="h-6 w-6" onClick={onMoveDown} disabled={index === total - 1 || busy}>
              <ArrowDown className="w-3 h-3" />
            </Button>
          </div>

          <div
            className="shrink-0 w-28 h-28 rounded-lg overflow-hidden bg-muted border border-border flex items-center justify-center cursor-pointer group relative"
            onClick={() => onPreview?.()}
          >
            {isPdf ? (
              <div className="flex flex-col items-center gap-1 text-muted-foreground">
                <FileText className="w-10 h-10 text-primary" />
                <span className="text-[10px]">PDF</span>
              </div>
            ) : thumbUrl ? (
              <>
                <img src={thumbUrl} alt={file.name} className="w-full h-full object-cover" />
                <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                  <ZoomIn className="w-6 h-6 text-white" />
                </div>
              </>
            ) : (
              <FileText className="w-8 h-8 text-muted-foreground" />
            )}
          </div>

          <div className="flex-1 min-w-0 space-y-2">
            <div>
              <p className="text-sm font-medium text-foreground truncate">{file.name}</p>
              <p className="text-xs text-muted-foreground">
                {(file.size / 1024 / 1024).toFixed(2)} MB • {isPdf ? 'PDF' : file.type}
              </p>
            </div>

            {isImage && (
              <div className="space-y-1">
                <p className="text-xs text-muted-foreground font-medium">IA:</p>
                <div className="flex flex-wrap gap-1.5">
                  <Button variant="outline" size="sm" className="h-7 text-xs gap-1" onClick={handleAiCrop} disabled={busy}>
                    {aiCropping ? <Loader2 className="w-3 h-3 animate-spin" /> : <Wand2 className="w-3 h-3" />}
                    Recortar IA
                  </Button>
                  <Button variant="outline" size="sm" className="h-7 text-xs gap-1" onClick={handleAiRotate} disabled={busy}>
                    {aiRotating ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                    Rotacionar IA
                  </Button>
                </div>
              </div>
            )}

            <div className="space-y-1">
              <p className="text-xs text-muted-foreground font-medium">Manual:</p>
              <div className="flex flex-wrap gap-1.5">
                {isImage && (
                  <>
                    <Button variant="secondary" size="sm" className="h-7 text-xs gap-1" onClick={() => setShowCrop(true)} disabled={busy}>
                      <Crop className="w-3 h-3" /> Recortar
                    </Button>
                    <Button variant="secondary" size="sm" className="h-7 text-xs gap-1" onClick={handleManualRotate} disabled={busy}>
                      {manualRot ? <Loader2 className="w-3 h-3 animate-spin" /> : <RotateCw className="w-3 h-3" />}
                      Girar 90°
                    </Button>
                  </>
                )}
                {isPdf && (
                  <>
                    <Button variant="secondary" size="sm" className="h-7 text-xs gap-1" onClick={() => setShowSplit(true)} disabled={busy}>
                      <Scissors className="w-3 h-3" /> Desmembrar PDF
                    </Button>
                    <Button variant="secondary" size="sm" className="h-7 text-xs gap-1" onClick={handlePdfToWord} disabled={busy}>
                      {converting ? <Loader2 className="w-3 h-3 animate-spin" /> : <FileType className="w-3 h-3" />}
                      Converter p/ Word
                    </Button>
                  </>
                )}
                {isDocx && (
                  <Button variant="secondary" size="sm" className="h-7 text-xs gap-1" onClick={handleWordToPdf} disabled={busy}>
                    {converting ? <Loader2 className="w-3 h-3 animate-spin" /> : <FileType className="w-3 h-3" />}
                    Converter p/ PDF
                  </Button>
                )}
              </div>
            </div>
          </div>

          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 shrink-0 text-destructive hover:text-destructive"
            onClick={onRemove}
            disabled={busy}
          >
            <X className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {isImage && (
        <ImageCropEditor
          file={originalFile ?? file}
          isOpen={showCrop}
          onClose={() => setShowCrop(false)}
          onSave={(edited) => { onFileChange(edited); setShowCrop(false); }}
        />
      )}

      {isPdf && (
        <PDFSplitDialog
          file={file}
          isOpen={showSplit}
          onClose={() => setShowSplit(false)}
          onReplace={(f) => onFileChange(f)}
          onNewFile={(f) => (onAddFile ? onAddFile(f) : onFileChange(f))}
        />
      )}
    </>
  );
};
