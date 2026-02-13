import { useState, useCallback } from "react";
import { FileText, Upload, X, Eye, Tag, FolderOpen, Loader2, CheckCircle, AlertCircle, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import MarkdownRenderer from "@/components/ia/MarkdownRenderer";
import { callAI } from "@/lib/ai-client";
import { toast } from "@/hooks/use-toast";

interface ProcessedDoc {
  id: string;
  fileName: string;
  fileSize: number;
  status: "processing" | "completed" | "error";
  uploadedAt: Date;
  tipoIdentificado?: string;
  tags?: string[];
  organizacaoSugerida?: string;
  analise?: string;
  errorMessage?: string;
}

export default function ProcessamentoDocumentos() {
  const [documents, setDocuments] = useState<ProcessedDoc[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [selectedDoc, setSelectedDoc] = useState<ProcessedDoc | null>(null);
  const [filterStatus, setFilterStatus] = useState<string>("todos");

  const processFile = useCallback(async (file: File) => {
    const docId = crypto.randomUUID();
    const newDoc: ProcessedDoc = {
      id: docId,
      fileName: file.name,
      fileSize: file.size,
      status: "processing",
      uploadedAt: new Date(),
    };

    setDocuments((prev) => [newDoc, ...prev]);

    try {
      const text = await file.text();
      const truncated = text.slice(0, 8000);

      const result = await callAI({
        type: "process-document",
        content: `Arquivo: ${file.name}\nTamanho: ${(file.size / 1024).toFixed(1)}KB\nConteúdo:\n${truncated}`,
      });

      // Parse AI response for structured data
      const tipoMatch = result.match(/\*\*Tipo[^*]*\*\*[:\s]*([^\n]+)/i);
      const tagsMatch = result.match(/\*\*Tags[^*]*\*\*[:\s]*([^\n]+)/i);
      const orgMatch = result.match(/\*\*Organiza[çc][ãa]o[^*]*\*\*[:\s]*([^\n]+)/i);

      setDocuments((prev) =>
        prev.map((d) =>
          d.id === docId
            ? {
                ...d,
                status: "completed",
                tipoIdentificado: tipoMatch?.[1]?.trim() || "Documento Jurídico",
                tags: tagsMatch?.[1]?.split(",").map((t) => t.trim()).filter(Boolean) || ["jurídico"],
                organizacaoSugerida: orgMatch?.[1]?.trim() || "Pasta Geral",
                analise: result,
              }
            : d
        )
      );
    } catch (err) {
      setDocuments((prev) =>
        prev.map((d) =>
          d.id === docId
            ? { ...d, status: "error", errorMessage: err instanceof Error ? err.message : "Erro no processamento" }
            : d
        )
      );
      toast({
        title: "Erro no processamento",
        description: err instanceof Error ? err.message : "Falha ao processar documento.",
        variant: "destructive",
      });
    }
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      const files = Array.from(e.dataTransfer.files);
      files.forEach((f) => processFile(f));
    },
    [processFile]
  );

  const handleFileInput = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(e.target.files || []);
      files.forEach((f) => processFile(f));
      e.target.value = "";
    },
    [processFile]
  );

  const removeDoc = (id: string) => {
    setDocuments((prev) => prev.filter((d) => d.id !== id));
  };

  const filtered = documents.filter((d) => filterStatus === "todos" || d.status === filterStatus);

  const statusIcon = (status: ProcessedDoc["status"]) => {
    switch (status) {
      case "processing": return <Loader2 className="w-4 h-4 animate-spin text-primary" />;
      case "completed": return <CheckCircle className="w-4 h-4 text-green-500" />;
      case "error": return <AlertCircle className="w-4 h-4 text-destructive" />;
    }
  };

  const statusLabel = (status: ProcessedDoc["status"]) => {
    switch (status) {
      case "processing": return "Processando";
      case "completed": return "Concluído";
      case "error": return "Erro";
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground flex items-center gap-3">
          <Sparkles className="w-7 h-7 text-primary" />
          RotaDoc - Processamento Inteligente
        </h1>
        <p className="text-muted-foreground mt-1">
          Upload de documentos para classificação automática, extração de tags e sugestão de organização via IA
        </p>
      </div>

      {/* Upload Area */}
      <Card>
        <CardContent className="pt-6">
          <div
            onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={cn(
              "border-2 border-dashed rounded-lg p-10 text-center cursor-pointer transition-colors",
              isDragging ? "border-primary bg-primary/5" : "border-border hover:border-primary/50 hover:bg-muted/30"
            )}
            onClick={() => document.getElementById("rotadoc-upload")?.click()}
          >
            <Upload className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
            <p className="text-sm font-medium text-foreground">Arraste seus documentos aqui ou clique para selecionar</p>
            <p className="text-xs text-muted-foreground mt-1">PDF, DOCX, TXT, MD, JPG, PNG (múltiplos arquivos)</p>
            <input
              id="rotadoc-upload"
              type="file"
              multiple
              accept=".pdf,.docx,.txt,.md,.jpg,.jpeg,.png"
              onChange={handleFileInput}
              className="hidden"
            />
          </div>
        </CardContent>
      </Card>

      {/* Filters */}
      {documents.length > 0 && (
        <div className="flex items-center gap-3">
          <Select value={filterStatus} onValueChange={setFilterStatus}>
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos</SelectItem>
              <SelectItem value="processing">Processando</SelectItem>
              <SelectItem value="completed">Concluído</SelectItem>
              <SelectItem value="error">Erro</SelectItem>
            </SelectContent>
          </Select>
          <span className="text-sm text-muted-foreground">{filtered.length} documento(s)</span>
        </div>
      )}

      {/* Document List */}
      {filtered.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Documentos Processados</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {filtered.map((doc) => (
              <div key={doc.id} className="flex items-center gap-3 p-3 rounded-lg border bg-muted/20 hover:bg-muted/40 transition-colors">
                <FileText className="w-5 h-5 text-primary shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{doc.fileName}</p>
                  <div className="flex items-center gap-2 mt-1">
                    {statusIcon(doc.status)}
                    <span className="text-xs text-muted-foreground">{statusLabel(doc.status)}</span>
                    {doc.tipoIdentificado && (
                      <Badge variant="secondary" className="text-[10px]">{doc.tipoIdentificado}</Badge>
                    )}
                    {doc.tags?.slice(0, 3).map((tag) => (
                      <Badge key={tag} variant="outline" className="text-[10px]">
                        <Tag className="w-2.5 h-2.5 mr-1" />{tag}
                      </Badge>
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {doc.status === "completed" && (
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setSelectedDoc(doc)}>
                      <Eye className="w-4 h-4" />
                    </Button>
                  )}
                  <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => removeDoc(doc.id)}>
                    <X className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {documents.length === 0 && (
        <Card>
          <CardContent className="py-12 text-center">
            <FileText className="w-12 h-12 text-muted-foreground/30 mx-auto mb-3" />
            <p className="text-muted-foreground text-sm">Nenhum documento processado. Faça upload para começar.</p>
          </CardContent>
        </Card>
      )}

      {/* Detail Dialog */}
      <Dialog open={!!selectedDoc} onOpenChange={() => setSelectedDoc(null)}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileText className="w-5 h-5 text-primary" />
              {selectedDoc?.fileName}
            </DialogTitle>
          </DialogHeader>
          {selectedDoc && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-muted-foreground">Tipo Identificado</p>
                  <p className="text-sm font-medium">{selectedDoc.tipoIdentificado}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Organização Sugerida</p>
                  <p className="text-sm font-medium flex items-center gap-1">
                    <FolderOpen className="w-3.5 h-3.5" /> {selectedDoc.organizacaoSugerida}
                  </p>
                </div>
              </div>
              {selectedDoc.tags && selectedDoc.tags.length > 0 && (
                <div>
                  <p className="text-xs text-muted-foreground mb-1">Tags Extraídas</p>
                  <div className="flex flex-wrap gap-1">
                    {selectedDoc.tags.map((tag) => (
                      <Badge key={tag} variant="secondary">{tag}</Badge>
                    ))}
                  </div>
                </div>
              )}
              {selectedDoc.analise && (
                <div className="border-t pt-4">
                  <p className="text-xs text-muted-foreground mb-2">Análise Completa</p>
                  <MarkdownRenderer content={selectedDoc.analise} />
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
