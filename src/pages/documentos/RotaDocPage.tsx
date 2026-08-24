import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { PDFDocument } from 'pdf-lib';
import { FileUpload } from '@/components/rotadoc/FileUpload';
import { ProcessingStatus } from '@/components/rotadoc/ProcessingStatus';
import { RotaDocFileCard } from '@/components/rotadoc/RotaDocFileCard';
import { RotaDocLightbox } from '@/components/rotadoc/RotaDocLightbox';
import { Button } from '@/components/ui/button';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { AlertTriangle, FileStack, Wrench, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';

const MAX_BYTES = 100 * 1024 * 1024;

interface Item {
  id: string;
  file: File;
  originalFile: File;
  warnings: string[];
}

interface ProcessedDocument { name: string; url: string; pageCount: number }

const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

const isDocx = (f: File) => /\.docx?$/i.test(f.name);
const isImage = (f: File) => !isDocx(f) && (f.type.startsWith('image/') || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name));
const isPdf = (f: File) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);

function computeImageWarnings(name: string, w: number, h: number): string[] {
  const out: string[] = [];
  if (Math.min(w, h) < 800) out.push(`${name}: Resolução baixa (${w}x${h}px) — o texto pode sair ilegível.`);
  if (w * h < 1.2e6) out.push(`${name}: Foto pequena (menos de 1,2 MP) — prefira reenviar em melhor qualidade.`);
  return out;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Não foi possível ler a imagem'));
    img.src = url;
  });
}

function bytesToBase64(bytes: Uint8Array): string {
  let out = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    out += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(out);
}

async function convertHeic(file: File): Promise<File> {
  if (!/\.(heic|heif)$/i.test(file.name) && file.type !== 'image/heic' && file.type !== 'image/heif') return file;
  const heic2any = (await import('heic2any')).default as any;
  const blob = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.92 });
  const result = Array.isArray(blob) ? blob[0] : blob;
  return new File([result], file.name.replace(/\.(heic|heif)$/i, '.jpg'), { type: 'image/jpeg' });
}

/** Normaliza qualquer imagem (inclusive webp) para JPEG, que o pdf-lib embute. */
async function imageToJpeg(file: File): Promise<{ bytes: Uint8Array; width: number; height: number }> {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    canvas.getContext('2d')!.drawImage(img, 0, 0);
    const blob: Blob = await new Promise((res) => canvas.toBlob((b) => res(b!), 'image/jpeg', 0.92));
    return { bytes: new Uint8Array(await blob.arrayBuffer()), width: canvas.width, height: canvas.height };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function saveBlob(url: string, name: string) {
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export default function RotaDocPage() {
  const [items, setItems] = useState<Item[]>([]);
  const [mode, setMode] = useState<'merge' | 'separate'>('merge');
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [processing, setProcessing] = useState(false);
  const [processed, setProcessed] = useState<ProcessedDocument[]>([]);
  const [progress, setProgress] = useState({ current: 0, total: 0, startTime: 0, estimatedTimeRemaining: 0 });
  const [elapsedMs, setElapsedMs] = useState(0);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [lightbox, setLightbox] = useState<number | null>(null);


  const files = useMemo(() => items.map((i) => i.file), [items]);

  const previewUrls = useMemo(
    () => items.map((i) => (isImage(i.file) ? URL.createObjectURL(i.file) : null)),
    [items],
  );

  const addFiles = async (incoming: File[]) => {
    const accepted: Item[] = [];
    const warns: string[] = [];
    for (const raw of incoming) {
      if (raw.size > MAX_BYTES) {
        toast.error(`${raw.name} passa de 100 MB e não pode ser processado.`);
        continue;
      }
      let file = raw;
      try {
        file = await convertHeic(raw);
      } catch {
        toast.error(`Não foi possível converter ${raw.name} (HEIC).`);
        continue;
      }
      let itemWarnings: string[] = [];
      if (isImage(file)) {
        try {
          const url = URL.createObjectURL(file);
          const img = await loadImage(url);
          itemWarnings = computeImageWarnings(file.name, img.naturalWidth, img.naturalHeight);
          URL.revokeObjectURL(url);
        } catch { /* segue sem aviso */ }
      } else if (isPdf(file)) {
        if (file.size > 30 * 1024 * 1024) itemWarnings.push(`${file.name}: PDF acima de 30 MB — o processamento pode demorar.`);
      }
      warns.push(...itemWarnings);
      accepted.push({ id: uid(), file, originalFile: file, warnings: itemWarnings });
    }
    if (accepted.length) setItems((p) => [...p, ...accepted]);
    if (warns.length) setWarnings((p) => [...p, ...warns]);
  };

  const handleFilesSelected = (next: File[]) => {
    // FileUpload devolve a lista completa; só processamos o que é novo
    const novos = next.slice(files.length);
    if (novos.length) addFiles(novos);
  };

  const updateFile = (index: number, file: File) =>
    setItems((p) => p.map((it, i) => (i === index ? { ...it, file } : it)));
  const addAfter = (index: number, file: File) =>
    setItems((p) => {
      const n = [...p];
      n.splice(index + 1, 0, { id: uid(), file, originalFile: file, warnings: [] });
      return n;
    });
  const removeAt = (index: number) => setItems((p) => p.filter((_, i) => i !== index));
  const move = (from: number, to: number) =>
    setItems((p) => {
      if (to < 0 || to >= p.length) return p;
      const n = [...p];
      const [m] = n.splice(from, 1);
      n.splice(to, 0, m);
      return n;
    });

  const handleProcess = async () => {
    if (items.length === 0) return;
    setProcessing(true);
    setProcessed([]);
    setElapsedMs(0);
    const startTime = Date.now();
    setProgress({ current: 0, total: items.length, startTime, estimatedTimeRemaining: 0 });
    const errs: string[] = [];

    try {
      const singles: ProcessedDocument[] = [];
      const merged = await PDFDocument.create();

      for (let i = 0; i < items.length; i++) {
        const { file } = items[i];
        const elapsed = (Date.now() - startTime) / 1000;
        setProgress({
          current: i + 1,
          total: items.length,
          startTime,
          estimatedTimeRemaining: i > 0 ? Math.round((elapsed / i) * (items.length - i)) : 0,
        });

        try {
          // Word entra como PDF automaticamente (nada de "formato não suportado").
          let atual = file;
          if (isDocx(file)) {
            const { wordToPdf } = await import('@/lib/rotadoc-ops');
            const conv = await wordToPdf(file);
            atual = new File([conv.blob], conv.name, { type: 'application/pdf' });
          }
          if (isPdf(atual)) {
            const bytes = new Uint8Array(await atual.arrayBuffer());
            const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
            if (mode === 'merge') {
              const pages = await merged.copyPages(src, src.getPageIndices());
              pages.forEach((p) => merged.addPage(p));
            } else {
              singles.push({
                name: atual.name,
                url: `data:application/pdf;base64,${bytesToBase64(bytes)}`,
                pageCount: src.getPageCount(),
              });
            }
          } else if (isImage(atual)) {
            const { bytes, width, height } = await imageToJpeg(atual);
            const target = mode === 'merge' ? merged : await PDFDocument.create();
            const jpg = await target.embedJpg(bytes);
            const page = target.addPage([width, height]);
            page.drawImage(jpg, { x: 0, y: 0, width, height });
            if (mode === 'separate') {
              const out = await target.save();
              singles.push({
                name: atual.name.replace(/\.[^.]+$/, '') + '.pdf',
                url: `data:application/pdf;base64,${bytesToBase64(new Uint8Array(out))}`,
                pageCount: 1,
              });
            }
          } else {
            errs.push(`${file.name}: formato não suportado (envie imagem, PDF ou Word).`);
          }

        } catch (e) {
          console.error('[RotaDoc] item', file.name, e);
          errs.push(`${file.name}: falha ao processar.`);
        }
      }

      let final: ProcessedDocument[];
      if (mode === 'merge') {
        if (merged.getPageCount() === 0) throw new Error('Nenhum documento processado.');
        const out = await merged.save();
        const ts = new Date().toISOString().slice(0, 10).replace(/-/g, '');
        final = [{
          name: `Documento_Mesclado_${ts}.pdf`,
          url: `data:application/pdf;base64,${bytesToBase64(new Uint8Array(out))}`,
          pageCount: merged.getPageCount(),
        }];
      } else {
        if (singles.length === 0) throw new Error('Nenhum documento processado.');
        final = singles;
      }

      setProcessed(final);
      if (errs.length) setWarnings((p) => [...p, ...errs]);
      toast.success(`${final.length} documento(s) gerado(s).`);
    } catch (e) {
      console.error('[RotaDoc] processar', e);
      toast.error(e instanceof Error ? e.message : 'Erro no processamento');
    } finally {
      setElapsedMs(Date.now() - startTime);
      setProcessing(false);
    }
  };

  const reset = () => {
    setItems([]);
    setProcessed([]);
    setWarnings([]);
    setProgress({ current: 0, total: 0, startTime: 0, estimatedTimeRemaining: 0 });
    setElapsedMs(0);
  };

  return (
    <div className="container mx-auto p-6 max-w-4xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <FileStack className="w-8 h-8 text-primary" />
            <h1 className="text-3xl md:text-4xl font-bold text-foreground">RotaDoc</h1>
          </div>
          <p className="text-muted-foreground">
            Organize, ajuste e transforme fotos e PDFs em documentos prontos — tudo dentro do seu navegador.
          </p>
        </div>
        <Button asChild variant="outline" className="gap-2">
          <Link to="/documentos/rotadoc/ferramentas">
            <Wrench className="w-4 h-4" /> Ferramentas de PDF
          </Link>
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-primary" /> Como funciona
          </CardTitle>
          <CardDescription>Nada sai do seu computador: todo o processamento é feito no navegador.</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="text-sm text-muted-foreground space-y-1.5 list-disc pl-5">
            <li>Envie fotos (JPG, PNG, WEBP, HEIC) e PDFs — até 100 MB por arquivo.</li>
            <li>Gire, recorte, desmembre páginas do PDF ou converta PDF ↔ Word.</li>
            <li>Arraste os cards para mudar a ordem e clique na miniatura para ampliar.</li>
            <li>Escolha se quer 1 PDF único ou PDFs separados e clique em “Processar Documentos”.</li>
          </ul>
        </CardContent>
      </Card>

      {items.length === 0 && !processing && processed.length === 0 && (
        <FileUpload onFilesSelected={handleFilesSelected} files={files} />
      )}

      {items.length > 0 && !processing && processed.length === 0 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h3 className="text-lg font-semibold text-foreground">
              Pré-visualização ({items.length} arquivo{items.length > 1 ? 's' : ''})
            </h3>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={reset}>Trocar arquivos</Button>
              <label className="inline-flex">
                <input
                  type="file"
                  multiple
                  className="hidden"
                  accept="image/*,application/pdf,.heic,.heif,.doc,.docx"
                  onChange={(e) => { if (e.target.files) addFiles(Array.from(e.target.files)); e.target.value = ''; }}
                />
                <Button size="sm" variant="secondary" asChild><span>Adicionar mais</span></Button>
              </label>
            </div>
          </div>

          <div className="space-y-3">
            {items.map((item, index) => (
              <RotaDocFileCard
                key={item.id}
                file={item.file}
                originalFile={item.originalFile}
                index={index}
                total={items.length}
                isDragging={draggedIndex === index}
                isBatchProcessing={false}
                onRemove={() => removeAt(index)}
                onFileChange={(f) => updateFile(index, f)}
                onAddFile={(f) => addAfter(index, f)}
                onPreview={() => setLightbox(index)}
                onMoveUp={() => move(index, index - 1)}
                onMoveDown={() => move(index, index + 1)}
                onDragStart={() => setDraggedIndex(index)}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (draggedIndex !== null && draggedIndex !== index) {
                    move(draggedIndex, index);
                    setDraggedIndex(index);
                  }
                }}
                onDragEnd={() => setDraggedIndex(null)}
              />
            ))}
          </div>

          <Card>
            <CardHeader><CardTitle className="text-base">Opções de saída</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <RadioGroup value={mode} onValueChange={(v) => setMode(v as 'merge' | 'separate')}>
                <div className="flex items-start gap-3">
                  <RadioGroupItem value="merge" id="rd-merge" className="mt-1" />
                  <Label htmlFor="rd-merge" className="cursor-pointer">
                    <span className="font-medium">1 PDF único (mesclado)</span>
                    <p className="text-sm text-muted-foreground">Tudo junto, na ordem dos cards</p>
                  </Label>
                </div>
                <div className="flex items-start gap-3">
                  <RadioGroupItem value="separate" id="rd-sep" className="mt-1" />
                  <Label htmlFor="rd-sep" className="cursor-pointer">
                    <span className="font-medium">PDFs separados</span>
                    <p className="text-sm text-muted-foreground">Cada arquivo vira um PDF individual</p>
                  </Label>
                </div>
              </RadioGroup>
              <Button onClick={handleProcess} className="w-full" size="lg">Processar Documentos</Button>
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
        processedDocuments={processed}
        processingProgress={progress}
        elapsedMs={elapsedMs}
        onDownload={saveBlob}
        onDownloadAll={() => processed.forEach((d) => saveBlob(d.url, d.name))}
        onReset={reset}
      />

      <RotaDocLightbox
        file={lightbox !== null ? items[lightbox]?.file ?? null : null}
        imageUrl={lightbox !== null ? previewUrls[lightbox] ?? null : null}
        isOpen={lightbox !== null}
        onClose={() => setLightbox(null)}
        onPrev={() => setLightbox((i) => (i !== null && i > 0 ? i - 1 : i))}
        onNext={() => setLightbox((i) => (i !== null && i < items.length - 1 ? i + 1 : i))}
        hasPrev={lightbox !== null && lightbox > 0}
        hasNext={lightbox !== null && lightbox < items.length - 1}
      />
    </div>
  );
}
