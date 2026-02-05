import { useState } from "react";
import { FileSearch, Copy, CheckCheck, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import FileUpload from "@/components/ia/FileUpload";
import MarkdownRenderer from "@/components/ia/MarkdownRenderer";
import { callAI } from "@/lib/ai-client";
import { toast } from "sonner";

export default function IASumarizacao() {
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [summary, setSummary] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleFileContent = (content: string, name: string) => {
    setText(content);
    setFileName(name);
  };

  const handleSummarize = async () => {
    if (!text.trim()) {
      toast.error("Insira ou faça upload de um texto para sumarizar.");
      return;
    }
    setIsLoading(true);
    setSummary("");
    try {
      const result = await callAI({ type: "summarize", content: text });
      setSummary(result);
      toast.success("Resumo gerado com sucesso!");
    } catch (err: any) {
      toast.error(err.message || "Erro ao sumarizar");
    } finally {
      setIsLoading(false);
    }
  };

  const copyToClipboard = async () => {
    await navigator.clipboard.writeText(summary);
    setCopied(true);
    toast.success("Resumo copiado!");
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-3">
          <FileSearch className="w-7 h-7 text-primary" />
          Sumarização de Processos
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          IA que lê andamentos, decisões e despachos e gera resumos concisos para revisão rápida
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Documento para Sumarização</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <FileUpload
            onFileContent={handleFileContent}
            accept=".txt,.md,.doc,.docx,.pdf"
            label="Upload de Documento"
            description="Arraste um arquivo ou clique para selecionar (TXT, MD, DOC, PDF)"
          />

          <div className="flex items-center gap-4">
            <div className="flex-1 h-px bg-border" />
            <span className="text-xs text-muted-foreground uppercase">ou cole o texto</span>
            <div className="flex-1 h-px bg-border" />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">
              Texto para Sumarização
            </label>
            <Textarea
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setFileName(null);
              }}
              placeholder="Cole aqui o conteúdo do processo, decisão ou despacho para sumarização..."
              rows={10}
              className="resize-y"
            />
          </div>

          {fileName && (
            <p className="text-xs text-muted-foreground">
              Arquivo carregado:{" "}
              <span className="font-medium text-foreground">{fileName}</span>
            </p>
          )}

          <Button
            onClick={handleSummarize}
            disabled={isLoading || !text.trim()}
            className="w-full"
            size="lg"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Sumarizando com IA...
              </>
            ) : (
              <>
                <FileSearch className="w-4 h-4 mr-2" />
                Sumarizar
              </>
            )}
          </Button>
        </CardContent>
      </Card>

      {isLoading && (
        <Card>
          <CardContent className="py-12 flex flex-col items-center gap-3">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground">
              Analisando o documento e gerando resumo...
            </p>
          </CardContent>
        </Card>
      )}

      {summary && !isLoading && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle className="text-lg">Resumo Gerado</CardTitle>
            <Button variant="outline" size="sm" onClick={copyToClipboard}>
              {copied ? (
                <CheckCheck className="w-4 h-4 mr-1" />
              ) : (
                <Copy className="w-4 h-4 mr-1" />
              )}
              {copied ? "Copiado" : "Copiar Resumo"}
            </Button>
          </CardHeader>
          <CardContent>
            <div className="prose prose-sm dark:prose-invert max-w-none bg-muted/30 rounded-lg p-4 border">
              <MarkdownRenderer content={summary} />
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
