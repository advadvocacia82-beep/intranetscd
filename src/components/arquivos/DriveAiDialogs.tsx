import { useMemo, useState } from "react";
import { Loader2, Sparkles, FolderInput, History, RotateCcw, AlertTriangle, CheckCircle2 } from "lucide-react";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";
import { DOCUMENT_CATEGORIES, categoryLabel, CONFIDENCE_AUTO } from "@/lib/drive-categories";
import {
  useApplyCategory, useOrganizeFolder, useClassificationLog, useUndoMove,
  type Classification, type OrganizeProposal, type DriveFile,
} from "@/hooks/useGoogleDrive";

export function ConfidenceBadge({ value }: { value?: number | null }) {
  if (value == null) return null;
  const pct = Math.round(value * 100);
  const tone = value >= CONFIDENCE_AUTO ? "text-emerald-600 border-emerald-600/30 bg-emerald-500/10"
    : value >= 0.6 ? "text-amber-600 border-amber-600/30 bg-amber-500/10"
    : "text-destructive border-destructive/30 bg-destructive/10";
  return <Badge variant="outline" className={cn("text-[10px] font-medium", tone)}>IA {pct}%</Badge>;
}

/** Revisão de classificação com confiança média/baixa */
export function ClassificationReviewDialog({
  file, result, clientFolderId, clientFolderName, onClose,
}: {
  file: DriveFile;
  result: Classification;
  clientFolderId: string;
  clientFolderName?: string;
  onClose: () => void;
}) {
  const apply = useApplyCategory();
  const [category, setCategory] = useState(result.category || "outros");

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" /> Classificação sugerida
          </DialogTitle>
          <DialogDescription className="truncate">{file.name}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3 text-sm">
          <div className="rounded-xl border bg-muted/40 p-3 space-y-1.5">
            <div>
              <span className="text-muted-foreground">Documento identificado: </span>
              <span className="font-medium">{result.document_type || "—"}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-muted-foreground">Confiança:</span>
              <ConfidenceBadge value={result.confidence} />
            </div>
            {result.reason && <p className="text-xs text-muted-foreground">{result.reason}</p>}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Pasta de destino</label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {DOCUMENT_CATEGORIES.map((c) => (
                  <SelectItem key={c.key} value={c.key}>{c.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Manter onde está</Button>
          <Button
            disabled={apply.isPending}
            onClick={async () => {
              const res = await apply.mutateAsync({
                fileId: file.id, category, clientFolderId, clientFolderName,
                confidence: result.confidence, documentType: result.document_type,
                reason: result.reason, source: "ai_confirm", replaceLogId: result.logId,
              });
              if (res?.moved) toast.success(`Organizado em ${res.destinationFolderName}`);
              onClose();
            }}
          >
            {apply.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Confirmar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Mover manualmente para uma categoria controlada */
export function MoveToCategoryDialog({
  file, clientFolderId, clientFolderName, onClose,
}: {
  file: DriveFile;
  clientFolderId: string;
  clientFolderName?: string;
  onClose: () => void;
}) {
  const apply = useApplyCategory();
  const [category, setCategory] = useState<string>("");

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FolderInput className="h-4 w-4 text-primary" /> Mover para categoria
          </DialogTitle>
          <DialogDescription className="truncate">{file.name}</DialogDescription>
        </DialogHeader>
        <Select value={category} onValueChange={setCategory}>
          <SelectTrigger><SelectValue placeholder="Selecione a categoria" /></SelectTrigger>
          <SelectContent>
            {DOCUMENT_CATEGORIES.map((c) => (
              <SelectItem key={c.key} value={c.key}>{c.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button
            disabled={!category || apply.isPending}
            onClick={async () => {
              const res = await apply.mutateAsync({ fileId: file.id, category, clientFolderId, clientFolderName });
              if (res?.alreadyThere) toast.info("O arquivo já está nessa pasta");
              else if (res?.moved) toast.success(`Movido para ${res.destinationFolderName}`);
              onClose();
            }}
          >
            {apply.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Mover
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Organizar a pasta inteira com IA — prévia antes de mover */
export function OrganizeFolderDialog({
  folderId, folderName, onClose,
}: {
  folderId: string;
  folderName: string;
  onClose: () => void;
}) {
  const organize = useOrganizeFolder();
  const apply = useApplyCategory();
  const [proposals, setProposals] = useState<OrganizeProposal[] | null>(null);
  const [applying, setApplying] = useState<{ done: number; total: number } | null>(null);
  const [detail, setDetail] = useState(false);

  const movable = useMemo(
    () => (proposals ?? []).filter((p) => p.category && p.confidence >= 0.6),
    [proposals],
  );
  const resumo = useMemo(() => {
    const m: Record<string, number> = {};
    for (const p of movable) m[p.category!] = (m[p.category!] || 0) + 1;
    return Object.entries(m).sort((a, b) => b[1] - a[1]);
  }, [movable]);

  async function run() {
    const res = await organize.mutateAsync({ folderId });
    setProposals(res.proposals);
  }

  async function confirmAll() {
    setApplying({ done: 0, total: movable.length });
    let ok = 0;
    for (let i = 0; i < movable.length; i++) {
      const p = movable[i];
      try {
        await apply.mutateAsync({
          fileId: p.fileId, category: p.category!, clientFolderId: folderId,
          clientFolderName: folderName, confidence: p.confidence,
          documentType: p.document_type || undefined, source: "ai_confirm",
        });
        ok++;
      } catch { /* segue com os demais */ }
      setApplying({ done: i + 1, total: movable.length });
    }
    setApplying(null);
    toast.success(`${ok} documento(s) organizados em ${folderName}`);
    onClose();
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" /> Organizar pasta com IA
          </DialogTitle>
          <DialogDescription>
            Os arquivos soltos de <strong>{folderName}</strong> serão analisados. Nada é movido antes da sua confirmação
            e nenhuma pasta criada pela equipe é alterada.
          </DialogDescription>
        </DialogHeader>

        {!proposals ? (
          <div className="py-6 text-center text-sm text-muted-foreground">
            {organize.isPending ? (
              <span className="inline-flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" /> Analisando documentos...
              </span>
            ) : (
              "Clique em Analisar para gerar a proposta de organização."
            )}
          </div>
        ) : (
          <div className="space-y-3 text-sm">
            <p>A IA analisou <strong>{proposals.length}</strong> documento(s).</p>
            <div className="rounded-xl border divide-y">
              {resumo.length === 0 ? (
                <div className="p-3 text-muted-foreground text-xs">Nenhuma sugestão confiável encontrada.</div>
              ) : resumo.map(([cat, n]) => (
                <div key={cat} className="flex items-center justify-between px-3 py-2">
                  <span>{categoryLabel(cat)}</span>
                  <Badge variant="secondary">{n}</Badge>
                </div>
              ))}
            </div>
            {proposals.length > movable.length && (
              <p className="text-xs text-amber-600 flex items-center gap-1">
                <AlertTriangle className="h-3 w-3" />
                {proposals.length - movable.length} documento(s) ficarão onde estão (confiança baixa ou falha na leitura).
              </p>
            )}
            <Button variant="link" size="sm" className="px-0 h-auto" onClick={() => setDetail((v) => !v)}>
              {detail ? "Ocultar detalhes" : "Revisar arquivo por arquivo"}
            </Button>
            {detail && (
              <ScrollArea className="max-h-52 border rounded-xl">
                <div className="divide-y">
                  {proposals.map((p) => (
                    <div key={p.fileId} className="px-3 py-2 flex items-center gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-medium">{p.fileName}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {p.category ? categoryLabel(p.category) : p.error || "não identificado"}
                        </div>
                      </div>
                      <ConfidenceBadge value={p.confidence} />
                    </div>
                  ))}
                </div>
              </ScrollArea>
            )}
            {applying && (
              <div className="text-xs text-muted-foreground">
                Organizando... {applying.done}/{applying.total}
              </div>
            )}
          </div>
        )}

        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          {!proposals ? (
            <Button onClick={run} disabled={organize.isPending}>
              {organize.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Analisar
            </Button>
          ) : (
            <Button onClick={confirmAll} disabled={!movable.length || !!applying}>
              {applying && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Confirmar organização ({movable.length})
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Histórico de movimentações automáticas, com desfazer */
export function ClassificationHistoryDialog({ onClose }: { onClose: () => void }) {
  const { data: logs = [], isLoading } = useClassificationLog();
  const undo = useUndoMove();

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <History className="h-4 w-4 text-primary" /> Histórico de organização
          </DialogTitle>
          <DialogDescription>Movimentações automáticas e manuais dos documentos.</DialogDescription>
        </DialogHeader>
        {isLoading ? (
          <div className="py-8 flex justify-center"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
        ) : logs.length === 0 ? (
          <div className="py-8 text-center text-sm text-muted-foreground">Nenhuma movimentação registrada.</div>
        ) : (
          <ScrollArea className="max-h-[60vh]">
            <div className="divide-y">
              {logs.map((l) => (
                <div key={l.id} className="py-2.5 flex items-start gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="text-sm font-medium truncate">{l.file_name || l.file_id}</div>
                    <div className="text-xs text-muted-foreground">
                      {l.source_folder_name || "origem"} → {l.destination_folder_name || categoryLabel(l.category)}
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {l.category && <Badge variant="secondary" className="text-[10px]">{categoryLabel(l.category)}</Badge>}
                      <ConfidenceBadge value={l.confidence} />
                      <Badge variant="outline" className="text-[10px]">{l.performed_by}</Badge>
                      {l.status === "failed" && (
                        <Badge variant="outline" className="text-[10px] text-destructive border-destructive/30">
                          Classificação pendente
                        </Badge>
                      )}
                      {l.status === "needs_review" && (
                        <Badge variant="outline" className="text-[10px] text-amber-600 border-amber-600/30">
                          Aguardando confirmação
                        </Badge>
                      )}
                      {l.undone && <Badge variant="outline" className="text-[10px]">desfeita</Badge>}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      {format(new Date(l.created_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}
                    </div>
                  </div>
                  {l.moved && !l.undone && l.source_folder_id && (
                    <Button
                      size="sm" variant="outline"
                      onClick={() => undo.mutate(l.id)}
                      disabled={undo.isPending}
                    >
                      <RotateCcw className="mr-1.5 h-3 w-3" /> Desfazer
                    </Button>
                  )}
                  {l.status === "classified" && l.undone === false && !l.moved && (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 mt-1" />
                  )}
                </div>
              ))}
            </div>
          </ScrollArea>
        )}
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Fechar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
