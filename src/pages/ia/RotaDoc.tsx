import { useState } from 'react';
import { FileUpload } from '@/components/rotadoc/FileUpload';
import { ProcessingStatus } from '@/components/rotadoc/ProcessingStatus';
import { RotaDocFileCard } from '@/components/rotadoc/RotaDocFileCard';
import { applyCrop } from '@/lib/rotadoc-crop';
import { Button } from '@/components/ui/button';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { AlertTriangle, Sparkles, Loader2, FileStack } from 'lucide-react';
import heic2any from 'heic2any';
import { PDFDocument } from 'pdf-lib';

interface ProcessedDocument {
  name: string;
  url: string;
  pageCount: number;
}

interface AutoCropResult {
  success: boolean;
  cropX: number;
  cropY: number;
  cropWidth: number;
  cropHeight: number;
  rotation: number;
  confidence: number;
  documentType?: string;
}

export default function RotaDoc() {
  const [files, setFiles] = useState<File[]>([]);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [processing, setProcessing] = useState(false);
  const [processedDocuments, setProcessedDocuments] = useState<ProcessedDocument[]>([]);
  const [mergeAll, setMergeAll] = useState<'merge' | 'separate'>('merge');
  const [progress, setProgress] = useState({ current: 0, total: 0, startTime: 0, estimatedTimeRemaining: 0 });
  const [warnings, setWarnings] = useState<string[]>([]);
  const [batchAiProgress, setBatchAiProgress] = useState({ current: 0, total: 0 });
  const [batchAiRunning, setBatchAiRunning] = useState(false);
  const { toast } = useToast();

  const handleRemoveFile = (i: number) => setFiles((p) => p.filter((_, idx) => idx !== i));
  const handleFileChange = (i: number, f: File) => setFiles((p) => { const n = [...p]; n[i] = f; return n; });
  const moveFile = (from: number, to: number) => {
    const n = [...files];
    const [m] = n.splice(from, 1);
    n.splice(to, 0, m);
    setFiles(n);
  };

  const handleDragStart = (i: number) => setDraggedIndex(i);
  const handleDragOver = (e: React.DragEvent, i: number) => {
    e.preventDefault();
    if (draggedIndex !== null && draggedIndex !== i) {
      moveFile(draggedIndex, i);
      setDraggedIndex(i);
    }
  };
  const handleDragEnd = () => setDraggedIndex(null);

  const convertHeic = async (file: File): Promise<File> => {
    if (file.type === 'image/heic' || file.type === 'image/heif' ||
        /\.(heic|heif)$/i.test(file.name)) {
      try {
        const blob = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.92 });
        const result = Array.isArray(blob) ? blob[0] : blob;
        return new File([result], file.name.replace(/\.(heic|heif)$/i, '.jpg'), { type: 'image/jpeg' });
      } catch {
        throw new Error(`Não foi possível converter ${file.name}`);
      }
    }
    return file;
  };

  const resizeImage = (file: File, maxDim = 1200): Promise<File> =>
    new Promise((resolve) => {
      if (file.type === 'application/pdf') { resolve(file); return; }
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
        canvas.toBlob(
          (b) => resolve(b ? new File([b], file.name, { type: 'image/jpeg' }) : file),
          'image/jpeg', 0.85
        );
      };
      img.onerror = () => { URL.revokeObjectURL(url); resolve(file); };
      img.src = url;
    });

  const fileToBase64 = (file: File): Promise<string> =>
    new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve((reader.result as string).split(',')[1]);
      reader.readAsDataURL(file);
    });

  const handleBatchAI = async () => {
    const imageEntries = files.map((f, i) => ({ f, i })).filter(({ f }) => f.type.startsWith('image/'));
    if (imageEntries.length === 0) {
      toast({ title: 'Nenhuma imagem', description: 'Apenas imagens podem ser processadas pela IA.' });
      return;
    }

    setBatchAiRunning(true);
    setBatchAiProgress({ current: 0, total: imageEntries.length });
    const newFiles = [...files];

    for (let step = 0; step < imageEntries.length; step++) {
      const { f: file, i: fileIndex } = imageEntries[step];
      setBatchAiProgress({ current: step + 1, total: imageEntries.length });

      try {
        const analysisUrl = await new Promise<string>((resolve, reject) => {
          const img = new Image();
          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d');
          const url = URL.createObjectURL(file);
          img.onload = () => {
            URL.revokeObjectURL(url);
            let { width, height } = img;
            if (width > 800 || height > 800) {
              const s = 800 / Math.max(width, height);
              width = Math.round(width * s); height = Math.round(height * s);
            }
            canvas.width = width; canvas.height = height;
            ctx?.drawImage(img, 0, 0, width, height);
            resolve(canvas.toDataURL('image/jpeg', 0.8));
          };
          img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('e')); };
          img.src = url;
        });

        const dimUrl = URL.createObjectURL(file);
        const dims = await new Promise<{ width: number; height: number }>((resolve, reject) => {
          const img = new Image();
          img.onload = () => { URL.revokeObjectURL(dimUrl); resolve({ width: img.width, height: img.height }); };
          img.onerror = () => { URL.revokeObjectURL(dimUrl); reject(new Error('e')); };
          img.src = dimUrl;
        });

        const { data, error } = await supabase.functions.invoke('auto-crop-document', {
          body: {
            imageBase64: analysisUrl.split(',')[1],
            imageType: file.type || 'image/jpeg',
            originalWidth: dims.width,
            originalHeight: dims.height,
          },
        });
        if (error || !data) continue;
        const r = data as AutoCropResult;
        if (!r.success) continue;

        const significant =
          r.cropX > 3 || r.cropY > 3 || r.cropWidth < 94 || r.cropHeight < 94 || r.rotation !== 0;
        if (significant) {
          newFiles[fileIndex] = await applyCrop(file, r.cropX, r.cropY, r.cropWidth, r.cropHeight, r.rotation);
        }
      } catch (err) {
        console.error(`[RotaDoc] batch AI ${file.name}:`, err);
      }
    }

    setFiles(newFiles);
    setBatchAiRunning(false);
    toast({ title: '✨ IA aplicada em lote', description: `${imageEntries.length} imagem(ns) processada(s).` });
  };

  const handleProcess = async () => {
    if (files.length === 0) {
      toast({ title: 'Nenhum arquivo', description: 'Adicione arquivos antes de processar.', variant: 'destructive' });
      return;
    }

    setProcessing(true);
    setWarnings([]);
    const startTime = Date.now();
    setProgress({ current: 0, total: files.length, startTime, estimatedTimeRemaining: 0 });

    try {
      const imageFiles: { file: File; originalIndex: number }[] = [];
      const pdfFiles: { file: File; originalIndex: number }[] = [];

      for (let i = 0; i < files.length; i++) {
        if (files[i].type === 'application/pdf') pdfFiles.push({ file: files[i], originalIndex: i });
        else imageFiles.push({ file: files[i], originalIndex: i });
      }

      const converted = await Promise.all(
        imageFiles.map(async ({ file, originalIndex }) => {
          const c = await convertHeic(file);
          const r = await resizeImage(c, 1200);
          return { file: r, originalIndex };
        })
      );

      const BATCH = 2;
      const byIndex = new Map<number, ProcessedDocument>();
      const allWarnings: string[] = [];

      for (let i = 0; i < converted.length; i += BATCH) {
        const batch = converted.slice(i, i + BATCH);
        setProgress((p) => ({
          ...p,
          current: i,
          estimatedTimeRemaining: Math.round(((Date.now() - startTime) / (i + 1)) * (converted.length - i - 1) / 1000),
        }));

        const filesData = await Promise.all(
          batch.map(async ({ file }) => ({ name: file.name, data: await fileToBase64(file), type: file.type }))
        );

        const { data, error } = await supabase.functions.invoke('process-documents', {
          body: { files: filesData, mergeAll: false },
        });
        if (error) { allWarnings.push(`Erro no lote: ${error.message}`); continue; }
        if (data?.documents) {
          data.documents.forEach((doc: ProcessedDocument & { sourceIndex?: number | null }, bIdx: number) => {
            // O servidor devolve só os documentos válidos: casar pela posição embaralhava a ordem
            // quando um arquivo era descartado. Usa o índice de origem informado pelo servidor.
            const alvo = typeof doc.sourceIndex === 'number' ? batch[doc.sourceIndex] : (data.documents.length === batch.length ? batch[bIdx] : undefined);
            if (!alvo) {
              allWarnings.push(`${doc.name}: não foi possível identificar o arquivo de origem.`);
              return;
            }
            const { sourceIndex: _s, ...limpo } = doc;
            byIndex.set(alvo.originalIndex, limpo as ProcessedDocument);
          });
        }
        if (data?.legibilityWarnings) allWarnings.push(...data.legibilityWarnings);
      }

      for (const { file, originalIndex } of pdfFiles) {
        const b64 = await fileToBase64(file);
        byIndex.set(originalIndex, {
          name: file.name, url: `data:application/pdf;base64,${b64}`, pageCount: 1,
        });
      }

      const ordered: ProcessedDocument[] = [];
      for (let i = 0; i < files.length; i++) {
        const doc = byIndex.get(i);
        if (doc) ordered.push(doc);
      }
      if (ordered.length === 0) throw new Error('Nenhum documento processado');

      let final: ProcessedDocument[];
      if (mergeAll === 'merge' && ordered.length > 1) {
        try {
          const merged = await PDFDocument.create();
          for (const doc of ordered) {
            const data = doc.url.split(',')[1];
            const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
            const src = await PDFDocument.load(bytes);
            const pages = await merged.copyPages(src, src.getPageIndices());
            pages.forEach((p) => merged.addPage(p));
          }
          const out = await merged.save();
          // Conversão em blocos: a versão byte a byte travava/estourava a memória em PDFs grandes.
          let bin = '';
          for (let i = 0; i < out.length; i += 0x8000) bin += String.fromCharCode(...out.subarray(i, i + 0x8000));
          const b64 = btoa(bin);
          const ts = new Date().toISOString().slice(0, 10).replace(/-/g, '');
          final = [{
            name: `Documento_Mesclado_${ts}.pdf`,
            url: `data:application/pdf;base64,${b64}`,
            pageCount: merged.getPageCount(),
          }];
        } catch (e) {
          console.error('[RotaDoc] merge error:', e);
          allWarnings.push('Não foi possível mesclar os PDFs.');
          final = ordered;
        }
      } else {
        final = ordered;
      }

      setProcessedDocuments(final);
      if (allWarnings.length > 0) setWarnings(allWarnings);
      toast({ title: 'Concluído', description: `${final.length} documento(s) gerado(s)!` });
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Erro';
      console.error('[RotaDoc]', e);
      toast({ title: 'Erro no processamento', description: msg, variant: 'destructive' });
    } finally {
      setProcessing(false);
    }
  };

  const handleDownload = (url: string, name: string) => {
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
  };
  const handleDownloadAll = () => processedDocuments.forEach((d) => handleDownload(d.url, d.name));
  const handleReset = () => {
    setFiles([]); setProcessedDocuments([]); setWarnings([]);
    setProgress({ current: 0, total: 0, startTime: 0, estimatedTimeRemaining: 0 });
  };

  const imageCount = files.filter((f) => f.type.startsWith('image/')).length;

  return (
    <div className="container mx-auto p-6 max-w-4xl space-y-8">
      <div>
        <div className="flex items-center gap-3 mb-2">
          <FileStack className="w-8 h-8 text-primary" />
          <h1 className="text-3xl md:text-4xl font-bold text-foreground">RotaDoc</h1>
        </div>
        <p className="text-muted-foreground text-lg">Rotação e Organização Inteligente de Documentos com IA</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Como funciona?</CardTitle>
          <CardDescription>Ferramenta de IA para processamento automatizado de documentos</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="text-sm text-muted-foreground space-y-2 list-disc pl-5">
            <li><strong>Pré-visualização antes de processar:</strong> revise, reordene e ajuste cada arquivo.</li>
            <li><strong>Recorte e rotação por IA:</strong> botões "Recortar IA" / "Rotacionar IA" por arquivo, ou "✨ Aplicar IA em todos".</li>
            <li><strong>Ajuste manual:</strong> editor de recorte completo (rotação, espelho, zoom, proporções).</li>
            <li><strong>Ampliar miniatura:</strong> clique em qualquer thumbnail.</li>
            <li><strong>Reordenar:</strong> arraste-e-solte os cards.</li>
            <li><strong>Formatos:</strong> JPG, PNG, HEIC e PDFs.</li>
          </ul>
        </CardContent>
      </Card>

      {files.length === 0 && <FileUpload onFilesSelected={setFiles} files={files} />}

      {files.length > 0 && !processing && processedDocuments.length === 0 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h3 className="text-lg font-semibold text-foreground">
              Pré-visualização ({files.length} arquivo{files.length > 1 ? 's' : ''})
            </h3>
            <div className="flex gap-2 flex-wrap">
              <Button variant="outline" size="sm" onClick={() => setFiles([])}>Trocar arquivos</Button>
              {imageCount >= 1 && (
                <Button size="sm" className="gap-2" onClick={handleBatchAI} disabled={batchAiRunning}>
                  {batchAiRunning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                  {batchAiRunning
                    ? `IA processando ${batchAiProgress.current}/${batchAiProgress.total}...`
                    : `✨ Aplicar IA em todos (${imageCount})`}
                </Button>
              )}
            </div>
          </div>

          {batchAiRunning && (
            <div className="space-y-1">
              <Progress value={(batchAiProgress.current / batchAiProgress.total) * 100} className="h-2" />
              <p className="text-xs text-muted-foreground text-center">
                Processando {batchAiProgress.current} de {batchAiProgress.total}...
              </p>
            </div>
          )}

          <div className="space-y-3">
            {files.map((file, index) => (
              <RotaDocFileCard
                key={`${file.name}-${index}`}
                file={file}
                index={index}
                total={files.length}
                isDragging={draggedIndex === index}
                isBatchProcessing={batchAiRunning}
                onRemove={() => handleRemoveFile(index)}
                onFileChange={(f) => handleFileChange(index, f)}
                onMoveUp={() => moveFile(index, index - 1)}
                onMoveDown={() => moveFile(index, index + 1)}
                onDragStart={() => handleDragStart(index)}
                onDragOver={(e) => handleDragOver(e, index)}
                onDragEnd={handleDragEnd}
              />
            ))}
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Opções de saída</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <RadioGroup value={mergeAll} onValueChange={(v) => setMergeAll(v as 'merge' | 'separate')}>
                <div className="flex items-start gap-3">
                  <RadioGroupItem value="merge" id="merge" className="mt-1" />
                  <Label htmlFor="merge" className="cursor-pointer">
                    <span className="font-medium">Juntar tudo em 1 PDF único</span>
                    <p className="text-sm text-muted-foreground">Todos mesclados em um único documento</p>
                  </Label>
                </div>
                <div className="flex items-start gap-3">
                  <RadioGroupItem value="separate" id="separate" className="mt-1" />
                  <Label htmlFor="separate" className="cursor-pointer">
                    <span className="font-medium">Manter documentos separados</span>
                    <p className="text-sm text-muted-foreground">Cada arquivo vira um PDF individual</p>
                  </Label>
                </div>
              </RadioGroup>

              <Button onClick={handleProcess} disabled={processing} className="w-full" size="lg">
                {processing ? 'Processando...' : 'Processar Documentos'}
              </Button>
            </CardContent>
          </Card>
        </div>
      )}

      {warnings.length > 0 && (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Avisos</AlertTitle>
          <AlertDescription>
            <ul className="list-disc list-inside mt-2 space-y-1">
              {warnings.map((w, i) => <li key={i} className="text-sm">{w}</li>)}
            </ul>
          </AlertDescription>
        </Alert>
      )}

      <ProcessingStatus
        isProcessing={processing}
        processedDocuments={processedDocuments}
        processingProgress={progress}
        onDownload={handleDownload}
        onDownloadAll={handleDownloadAll}
        onReset={handleReset}
      />
    </div>
  );
}
