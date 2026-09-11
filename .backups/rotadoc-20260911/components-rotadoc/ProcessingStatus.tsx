import { useEffect, useState } from 'react';
import { Loader2, CheckCircle2, FileText, Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { ETA_TICK_MS, textoConcluidoEm, textoTempoRestante } from '@/lib/eta';
import { Eye } from 'lucide-react';
import { ResultadoPreviewDialog, type PreviewAlvo } from '@/components/rotadoc/ResultadoPreviewDialog';

interface ProcessedDocument { name: string; url: string; pageCount: number; }

interface Props {
  isProcessing: boolean;
  processedDocuments: ProcessedDocument[];
  processingProgress: { current: number; total: number; startTime: number; estimatedTimeRemaining: number };
  /** Duração total do último processamento, em ms. */
  elapsedMs?: number;
  onDownload: (url: string, name: string) => void;
  onDownloadAll: () => void;
  onReset: () => void;
}

export const ProcessingStatus = ({
  isProcessing, processedDocuments, processingProgress, elapsedMs, onDownload, onDownloadAll, onReset,
}: Props) => {
  const [agora, setAgora] = useState(() => Date.now());
  const [previa, setPrevia] = useState<PreviewAlvo | null>(null);

  useEffect(() => {
    if (!isProcessing) return;
    setAgora(Date.now());
    const id = setInterval(() => setAgora(Date.now()), ETA_TICK_MS);
    return () => clearInterval(id);
  }, [isProcessing]);

  if (isProcessing) {
    const fracao = processingProgress.total > 0
      ? Math.min(processingProgress.current / processingProgress.total, 1)
      : 0;
    const pct = fracao * 100;
    const decorrido = processingProgress.startTime > 0 ? agora - processingProgress.startTime : 0;

    return (
      <div className="flex flex-col items-center justify-center py-12 space-y-6">
        <Loader2 className="w-12 h-12 text-primary animate-spin" />
        <div className="text-center space-y-4 w-full max-w-md">
          <div>
            <p className="text-lg font-medium text-foreground">Processando documentos...</p>
            <p className="text-sm text-muted-foreground mt-1">
              Lote {processingProgress.current} de {processingProgress.total}
            </p>
          </div>
          <div className="space-y-2">
            <Progress value={pct} className="h-2" />
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>{Math.round(pct)}% concluído</span>
              <span className="font-medium flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {textoTempoRestante(decorrido, fracao)}
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }


  if (processedDocuments.length === 0) return null;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <CheckCircle2 className="w-6 h-6 text-primary" />
          <h3 className="text-lg font-semibold text-foreground">Processamento concluído</h3>
          {elapsedMs !== undefined && elapsedMs > 0 && (
            <span className="text-xs text-muted-foreground flex items-center gap-1">
              <Clock className="w-3 h-3" />{textoConcluidoEm(elapsedMs)}
            </span>
          )}
        </div>

        <div className="flex gap-2">
          <Button onClick={onReset} variant="outline">Nova tarefa</Button>
          {processedDocuments.length > 1 && (
            <Button onClick={onDownloadAll}>Baixar todos</Button>
          )}
        </div>
      </div>
      <div className="grid gap-3">
        {processedDocuments.map((doc, i) => (
          <div key={i} className="flex items-center justify-between p-4 bg-card rounded-lg border border-border">
            <div className="flex items-center gap-3 min-w-0">
              <div className="p-2 bg-primary/10 rounded-lg shrink-0">
                <FileText className="w-5 h-5 text-primary" />
              </div>
              <div className="min-w-0">
                <p className="font-medium text-foreground truncate">{doc.name}</p>
                <p className="text-sm text-muted-foreground">
                  {doc.pageCount} {doc.pageCount === 1 ? 'página' : 'páginas'}
                </p>
              </div>
            </div>
            <div className="flex gap-2 shrink-0">
              <Button onClick={() => setPrevia({ name: doc.name, url: doc.url })} variant="secondary" size="sm">
                <Eye className="w-4 h-4 mr-1.5" /> Ver prévia
              </Button>
              <Button onClick={() => onDownload(doc.url, doc.name)} variant="outline" size="sm">
                Baixar
              </Button>
            </div>
          </div>
        ))}
      </div>

      <ResultadoPreviewDialog
        alvo={previa}
        onClose={() => setPrevia(null)}
        onDownload={(a) => onDownload(a.url!, a.name)}
      />
    </div>
  );
};
