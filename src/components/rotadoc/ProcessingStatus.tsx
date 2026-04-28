import { Loader2, CheckCircle2, FileText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';

interface ProcessedDocument { name: string; url: string; pageCount: number; }

interface Props {
  isProcessing: boolean;
  processedDocuments: ProcessedDocument[];
  processingProgress: { current: number; total: number; startTime: number; estimatedTimeRemaining: number };
  onDownload: (url: string, name: string) => void;
  onDownloadAll: () => void;
  onReset: () => void;
}

export const ProcessingStatus = ({
  isProcessing, processedDocuments, processingProgress, onDownload, onDownloadAll, onReset,
}: Props) => {
  if (isProcessing) {
    const pct = processingProgress.total > 0
      ? Math.min((processingProgress.current / processingProgress.total) * 100, 100)
      : 0;
    const fmt = (s: number) => s < 60 ? `${s}s` : `${Math.floor(s / 60)}min ${s % 60}s`;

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
              {processingProgress.estimatedTimeRemaining > 0 && (
                <span className="font-medium">~{fmt(processingProgress.estimatedTimeRemaining)} restante</span>
              )}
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
        <div className="flex items-center gap-2">
          <CheckCircle2 className="w-6 h-6 text-primary" />
          <h3 className="text-lg font-semibold text-foreground">Processamento concluído</h3>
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
            <Button onClick={() => onDownload(doc.url, doc.name)} variant="outline" size="sm">
              Baixar
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
};
