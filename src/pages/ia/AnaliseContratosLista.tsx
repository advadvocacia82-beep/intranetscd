import { useState, useRef } from "react";
import { FileSearch, Upload, Trash2, Eye, Loader2, CheckCircle, AlertCircle, Clock, X } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { toast } from "@/hooks/use-toast";
import { callAI } from "@/lib/ai-client";
import { useAnaliseContratos, type AnaliseContrato } from "@/hooks/useAnaliseContratos";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

function parseAnaliseResult(resultado: string): { nivel_risco: "baixo" | "medio" | "alto"; clausulas: number } {
  const lower = resultado.toLowerCase();
  let nivel_risco: "baixo" | "medio" | "alto" = "baixo";
  if (lower.includes("risco alto") || lower.includes("alto risco") || lower.includes("cláusula abusiva")) {
    nivel_risco = "alto";
  } else if (lower.includes("risco médio") || lower.includes("risco moderado") || lower.includes("atenção")) {
    nivel_risco = "medio";
  }
  const matches = resultado.match(/cláusula\s+\d+/gi) || [];
  const clausulas = Math.max(matches.length, resultado.split("##").length - 1);
  return { nivel_risco, clausulas: clausulas || 1 };
}

function StatusBadge({ status }: { status: AnaliseContrato["status"] }) {
  const map: Record<string, { label: string; icon: React.ReactNode; variant: "default" | "secondary" | "destructive" | "outline" }> = {
    pendente: { label: "Pendente", icon: <Clock className="w-3 h-3" />, variant: "secondary" },
    em_analise: { label: "Em Análise", icon: <Loader2 className="w-3 h-3 animate-spin" />, variant: "default" },
    concluido: { label: "Concluído", icon: <CheckCircle className="w-3 h-3" />, variant: "outline" },
    erro: { label: "Erro", icon: <AlertCircle className="w-3 h-3" />, variant: "destructive" },
  };
  const cfg = map[status] ?? map.pendente;
  return (
    <Badge variant={cfg.variant} className="gap-1 text-xs">
      {cfg.icon} {cfg.label}
    </Badge>
  );
}

function RiscoBadge({ nivel }: { nivel: string | null }) {
  if (!nivel) return <span className="text-muted-foreground text-xs">—</span>;
  const map: Record<string, string> = {
    baixo: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
    medio: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
    alto: "bg-destructive/15 text-destructive",
  };
  const labels: Record<string, string> = { baixo: "Baixo", medio: "Médio", alto: "Alto" };
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${map[nivel] ?? ""}`}>
      {labels[nivel] ?? nivel}
    </span>
  );
}

export default function AnaliseContratosLista() {
  const { analises, loading, createAnalise, updateAnalise, deleteAnalise } = useAnaliseContratos();
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const processFile = async (file: File) => {
    const allowed = ["application/pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "text/plain", "text/markdown"];
    if (!allowed.includes(file.type) && !file.name.endsWith(".md") && !file.name.endsWith(".txt")) {
      toast({ title: "Formato não suportado", description: "Use PDF, DOCX, TXT ou MD.", variant: "destructive" });
      return;
    }

    setUploading(true);
    const id = await createAnalise(file.name, file.size);
    if (!id) { setUploading(false); return; }

    await updateAnalise(id, { status: "em_analise" });

    try {
      const text = await file.text();
      const content = text.length > 8000 ? text.slice(0, 8000) + "\n\n[documento truncado para análise]" : text;

      const resultado = await callAI({
        type: "analyze-contract",
        content: `Analise o seguinte contrato jurídico do arquivo "${file.name}". Identifique: 1) Cláusulas de risco (numeradas com nível Alto/Médio/Baixo), 2) Sugestões de melhoria para cada cláusula problemática, 3) Comparação com modelo padrão quando aplicável, 4) Sugestões gerais para o contrato. Avalie o nível de risco geral (Alto/Médio/Baixo).\n\n${content}`,
      });

      const { nivel_risco, clausulas } = parseAnaliseResult(resultado);
      await updateAnalise(id, { status: "concluido", resultado, nivel_risco, clausulas_risco: clausulas });
      toast({ title: "Análise concluída!", description: `"${file.name}" foi analisado com sucesso.` });
    } catch (err) {
      await updateAnalise(id, { status: "erro" });
      toast({
        title: "Erro na análise",
        description: err instanceof Error ? err.message : "Erro ao processar o contrato.",
        variant: "destructive",
      });
    } finally {
      setUploading(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) processFile(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
    e.target.value = "";
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground flex items-center gap-3">
          <FileSearch className="w-7 h-7 text-primary" />
          Análise de Contratos com IA
        </h1>
        <p className="text-muted-foreground mt-1">
          Faça upload de contratos para identificar cláusulas de risco, sugestões de melhoria e comparação com modelos padrão.
        </p>
      </div>

      {/* Upload Zone */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Novo Contrato para Análise</CardTitle>
        </CardHeader>
        <CardContent>
          <div
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            onClick={() => !uploading && fileRef.current?.click()}
            className={`border-2 border-dashed rounded-xl p-10 text-center cursor-pointer transition-all duration-200 ${
              dragging
                ? "border-primary bg-primary/5 scale-[1.01]"
                : "border-border hover:border-primary/50 hover:bg-muted/30"
            } ${uploading ? "pointer-events-none opacity-60" : ""}`}
          >
            <input ref={fileRef} type="file" className="hidden" accept=".pdf,.docx,.txt,.md" onChange={handleFileChange} />
            {uploading ? (
              <div className="flex flex-col items-center gap-3">
                <Loader2 className="w-10 h-10 text-primary animate-spin" />
                <p className="text-sm font-medium text-foreground">Analisando contrato com IA...</p>
                <p className="text-xs text-muted-foreground">Isso pode levar alguns instantes</p>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-3">
                <div className="w-14 h-14 rounded-full bg-primary/10 flex items-center justify-center">
                  <Upload className="w-7 h-7 text-primary" />
                </div>
                <div>
                  <p className="text-sm font-medium text-foreground">Arraste um contrato aqui ou clique para selecionar</p>
                  <p className="text-xs text-muted-foreground mt-1">Formatos aceitos: PDF, DOCX, TXT, MD</p>
                </div>
                <Button variant="outline" size="sm" onClick={(e) => { e.stopPropagation(); fileRef.current?.click(); }}>
                  Selecionar Arquivo
                </Button>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Histórico */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Histórico de Análises</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-10">
              <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
            </div>
          ) : analises.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <FileSearch className="w-10 h-10 mx-auto mb-3 opacity-30" />
              <p className="text-sm">Nenhuma análise realizada ainda.</p>
              <p className="text-xs mt-1">Faça upload de um contrato para começar.</p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nome do Arquivo</TableHead>
                  <TableHead>Data</TableHead>
                  <TableHead>Risco</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {analises.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell className="font-medium max-w-[220px] truncate">{a.file_name}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {format(new Date(a.created_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}
                    </TableCell>
                    <TableCell><RiscoBadge nivel={a.nivel_risco} /></TableCell>
                    <TableCell><StatusBadge status={a.status} /></TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        {a.status === "concluido" && (
                          <Button variant="outline" size="sm" asChild>
                            <Link to={`/ia/agentes/analise-contratos/${a.id}`}>
                              <Eye className="w-3.5 h-3.5 mr-1" /> Ver Detalhes
                            </Link>
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-muted-foreground hover:text-destructive"
                          onClick={() => setDeleteId(a.id)}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Delete confirm */}
      <AlertDialog open={!!deleteId} onOpenChange={(o) => !o && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir análise?</AlertDialogTitle>
            <AlertDialogDescription>Esta ação não pode ser desfeita.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => { if (deleteId) deleteAnalise(deleteId); setDeleteId(null); }}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
