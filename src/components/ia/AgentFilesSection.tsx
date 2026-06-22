import { useState, useMemo, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { toast } from "sonner";
import { Upload, Trash2, Star, Loader2, FileText, RefreshCw, Eye, FileQuestion, ScanText, Zap } from "lucide-react";
import { md5OfFile, findCachedByMd5, upsertCache } from "@/lib/aiFileCache";
import { extractPdfText, extractDocxText, extractPlainText } from "@/lib/fileExtract";

const ACCEPTED = ".pdf,.docx,.txt,.md,.png,.jpg,.jpeg,.webp";
const MAX_BYTES = 100 * 1024 * 1024;

type Doc = {
  id: string;
  agent_id: string | null;
  file_name: string | null;
  title: string | null;
  content_type: string | null;
  file_size_bytes: number | null;
  status: string;
  is_primary: boolean;
  content: string | null;
  created_at: string;
  file_url: string | null;
  ocr_status?: string | null;
  ocr_text?: string | null;
};

function formatSize(b: number | null) {
  if (!b) return "—";
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / 1024 / 1024).toFixed(2)} MB`;
}

interface Props {
  agentId: string | null;
}

export default function AgentFilesSection({ agentId }: Props) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [viewing, setViewing] = useState<Doc | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const { data: docs = [], isLoading } = useQuery({
    queryKey: ["agent-docs", agentId],
    queryFn: async () => {
      if (!agentId) return [];
      const { data, error } = await supabase
        .from("ai_training_documents")
        .select("*")
        .eq("agent_id", agentId)
        .order("is_primary", { ascending: false })
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []) as Doc[];
    },
    enabled: !!agentId,
    refetchInterval: (q) => {
      const list = (q.state.data as Doc[] | undefined) || [];
      return list.some((d) => d.status === "processing") ? 3000 : false;
    },
  });

  const upload = useMutation({
    mutationFn: async (files: FileList) => {
      if (!agentId || !user) throw new Error("Salve o agente antes de enviar arquivos");
      let cacheHits = 0;
      for (const file of Array.from(files)) {
        if (file.size > MAX_BYTES) {
          toast.error(`${file.name}: maior que 100MB`);
          continue;
        }

        // 1) MD5 + cache lookup (30 dias)
        let md5: string | null = null;
        let cached: Awaited<ReturnType<typeof findCachedByMd5>> = null;
        try {
          md5 = await md5OfFile(file);
          cached = await findCachedByMd5(md5);
        } catch (e) {
          console.warn("[upload] MD5/cache falhou", e);
        }

        // 2) Upload físico (sempre — preserva preview/download)
        const ext = file.name.split(".").pop() || "bin";
        const path = `${agentId}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const { error: upErr } = await supabase.storage
          .from("ai-training-files")
          .upload(path, file, { contentType: file.type, upsert: false });
        if (upErr) throw upErr;

        // 3) Insert do documento — se cache hit, já entra com status=ready e content
        const { data: inserted, error: insErr } = await supabase
          .from("ai_training_documents")
          .insert({
            agent_id: agentId,
            user_id: user.id,
            title: file.name,
            file_name: file.name,
            file_url: path,
            content_type: file.type || null,
            file_size_bytes: file.size,
            status: cached?.content_text ? "ready" : "processing",
            content: cached?.content_text ?? "",
          })
          .select("id")
          .single();
        if (insErr) throw insErr;

        if (cached?.content_text) {
          cacheHits++;
          continue; // pula extração — texto reaproveitado do cache
        }

        // 4) Cache miss → dispara edge function de extração
        supabase.functions
          .invoke("extract-training-doc", { body: { document_id: inserted.id } })
          .catch((e) => console.error("extract failed", e));

        // 5) Em paralelo, extrai no browser e popula cache para próximos uploads
        if (md5) {
          (async () => {
            try {
              const mime = (file.type || "").toLowerCase();
              const name = file.name.toLowerCase();
              let text = "";
              if (mime === "application/pdf" || name.endsWith(".pdf")) text = await extractPdfText(file);
              else if (mime.includes("officedocument.wordprocessingml") || name.endsWith(".docx")) text = await extractDocxText(file);
              else if (mime.startsWith("text/") || /\.(txt|md|csv|json)$/i.test(name)) text = await extractPlainText(file);
              if (text && text.trim()) {
                await upsertCache({
                  md5,
                  file_name: file.name,
                  mime_type: file.type || null,
                  byte_size: file.size,
                  content_text: text,
                  extractor: "browser",
                });
              }
            } catch (e) {
              console.warn("[cache populate] falhou:", e);
            }
          })();
        }
      }
      return { cacheHits };
    },
    onSuccess: (res) => {
      if (res.cacheHits > 0) {
        toast.success(`Upload concluído — ${res.cacheHits} arquivo(s) reaproveitado(s) do cache`);
      } else {
        toast.success("Upload iniciado — processando…");
      }
      qc.invalidateQueries({ queryKey: ["agent-docs", agentId] });
    },
    onError: (e: any) => toast.error(e?.message || "Falha no upload"),
  });

  const remove = useMutation({
    mutationFn: async (doc: Doc) => {
      if (doc.file_url) {
        await supabase.storage.from("ai-training-files").remove([doc.file_url]);
      }
      const { error } = await supabase.from("ai_training_documents").delete().eq("id", doc.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Arquivo removido");
      qc.invalidateQueries({ queryKey: ["agent-docs", agentId] });
    },
  });

  const togglePrimary = useMutation({
    mutationFn: async (doc: Doc) => {
      if (!doc.is_primary && doc.agent_id) {
        await supabase
          .from("ai_training_documents")
          .update({ is_primary: false })
          .eq("agent_id", doc.agent_id)
          .eq("is_primary", true);
      }
      const { error } = await supabase
        .from("ai_training_documents")
        .update({ is_primary: !doc.is_primary })
        .eq("id", doc.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["agent-docs", agentId] }),
  });

  const reextract = useMutation({
    mutationFn: async (doc: Doc) => {
      await supabase.from("ai_training_documents").update({ status: "processing" }).eq("id", doc.id);
      await supabase.functions.invoke("extract-training-doc", { body: { document_id: doc.id } });
    },
    onSuccess: () => {
      toast.success("Reprocessando…");
      qc.invalidateQueries({ queryKey: ["agent-docs", agentId] });
    },
  });

  if (!agentId) {
    return (
      <div className="col-span-2 border rounded-lg p-4 bg-muted/30 text-sm text-muted-foreground">
        Salve o agente primeiro para vincular arquivos de referência.
      </div>
    );
  }

  return (
    <div className="col-span-2 space-y-2 border rounded-lg p-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <Label>Arquivos de referência do agente</Label>
          <p className="text-xs text-muted-foreground">
            A IA lerá esses arquivos antes de gerar qualquer documento e seguirá a mesma estrutura. Marque um como principal para priorizá-lo.
          </p>
        </div>
        <input
          ref={fileRef}
          type="file"
          multiple
          accept={ACCEPTED}
          className="hidden"
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              upload.mutate(e.target.files);
              e.target.value = "";
            }
          }}
        />
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => fileRef.current?.click()}
          disabled={upload.isPending}
        >
          {upload.isPending ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : <Upload className="h-3.5 w-3.5 mr-1.5" />}
          Enviar arquivo
        </Button>
      </div>

      {isLoading ? (
        <div className="py-6 text-center text-muted-foreground"><Loader2 className="h-4 w-4 mx-auto animate-spin" /></div>
      ) : docs.length === 0 ? (
        <div className="py-6 text-center text-muted-foreground space-y-1">
          <FileQuestion className="h-7 w-7 mx-auto opacity-40" />
          <p className="text-xs">Nenhum arquivo vinculado. Aceita PDF, DOCX, TXT e imagens.</p>
        </div>
      ) : (
        <div className="divide-y max-h-64 overflow-y-auto">
          {docs.map((d) => (
            <div key={d.id} className="flex items-center gap-2 py-2">
              <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-sm font-medium truncate">{d.file_name || d.title || "Arquivo"}</span>
                  {d.is_primary && (
                    <Badge className="bg-amber-500/15 text-amber-600 border-amber-500/30 hover:bg-amber-500/15 text-[10px] py-0">
                      <Star className="h-2.5 w-2.5 mr-0.5 fill-current" /> Principal
                    </Badge>
                  )}
                  {d.status === "processing" && (
                    <Badge variant="secondary" className="text-[10px] py-0">
                      <Loader2 className="h-2.5 w-2.5 mr-0.5 animate-spin" /> Processando
                    </Badge>
                  )}
                  {d.status === "ready" && (
                    <Badge className="bg-emerald-500/15 text-emerald-600 border-emerald-500/30 hover:bg-emerald-500/15 text-[10px] py-0">Pronto</Badge>
                  )}
                  {d.ocr_status === "done" && (
                    <Badge className="bg-violet-500/15 text-violet-600 border-violet-500/30 hover:bg-violet-500/15 text-[10px] py-0" title="Texto extraído via OCR (Gemini Vision)">
                      <ScanText className="h-2.5 w-2.5 mr-0.5" /> OCR
                    </Badge>
                  )}
                  {d.ocr_status === "failed" && (
                    <Badge variant="outline" className="text-[10px] py-0 border-amber-500/40 text-amber-600">OCR falhou</Badge>
                  )}
                  {d.status === "error" && <Badge variant="destructive" className="text-[10px] py-0">Erro</Badge>}
                </div>
                <div className="text-[11px] text-muted-foreground">
                  {formatSize(d.file_size_bytes)} · {d.content?.length || 0} caracteres extraídos
                </div>
              </div>
              <div className="flex">
                <Button type="button" size="icon" variant="ghost" className="h-7 w-7" onClick={() => setViewing(d)} title="Ver conteúdo extraído">
                  <Eye className="h-3.5 w-3.5" />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7"
                  onClick={() => togglePrimary.mutate(d)}
                  title={d.is_primary ? "Desmarcar principal" : "Marcar como principal"}
                >
                  <Star className={`h-3.5 w-3.5 ${d.is_primary ? "fill-amber-500 text-amber-500" : ""}`} />
                </Button>
                {d.status === "error" && (
                  <Button type="button" size="icon" variant="ghost" className="h-7 w-7" onClick={() => reextract.mutate(d)} title="Reprocessar">
                    <RefreshCw className="h-3.5 w-3.5" />
                  </Button>
                )}
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7"
                  onClick={() => {
                    if (confirm(`Remover "${d.file_name}"?`)) remove.mutate(d);
                  }}
                  title="Remover"
                >
                  <Trash2 className="h-3.5 w-3.5 text-destructive" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={!!viewing} onOpenChange={(o) => !o && setViewing(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>{viewing?.file_name || "Conteúdo extraído"}</DialogTitle>
          </DialogHeader>
          <ScrollArea className="h-[60vh] rounded-xl border p-4 bg-muted/30">
            <pre className="text-xs whitespace-pre-wrap font-mono">
              {viewing?.content || "(sem conteúdo extraído ainda)"}
            </pre>
          </ScrollArea>
        </DialogContent>
      </Dialog>
    </div>
  );
}
