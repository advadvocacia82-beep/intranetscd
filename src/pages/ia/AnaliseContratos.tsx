import { useState } from "react";
import { FileSearch, Download, ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import FileUpload from "@/components/ia/FileUpload";
import MarkdownRenderer from "@/components/ia/MarkdownRenderer";
import LoadingAI from "@/components/ia/LoadingAI";
import { callAI } from "@/lib/ai-client";
import { toast } from "@/hooks/use-toast";

export default function AnaliseContratos() {
  const [fileContent, setFileContent] = useState("");
  const [fileName, setFileName] = useState("");
  const [result, setResult] = useState("");
  const [loading, setLoading] = useState(false);

  const handleFileContent = (content: string, name: string) => {
    setFileContent(content);
    setFileName(name);
    setResult("");
  };

  const handleAnalyze = async () => {
    if (!fileContent) {
      toast({ title: "Erro", description: "Selecione um documento para análise.", variant: "destructive" });
      return;
    }
    setLoading(true);
    setResult("");
    try {
      const res = await callAI({
        type: "analyze-contract",
        content: `Analise o seguinte contrato do arquivo "${fileName}":\n\n${fileContent}`,
      });
      setResult(res);
    } catch (err) {
      toast({
        title: "Erro na análise",
        description: err instanceof Error ? err.message : "Erro ao processar o contrato.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = () => {
    const blob = new Blob([result], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `analise-${fileName || "contrato"}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Link to="/ia/agentes">
          <Button variant="ghost" size="icon">
            <ArrowLeft className="w-5 h-5" />
          </Button>
        </Link>
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-3">
            <FileSearch className="w-7 h-7 text-primary" />
            Análise de Contratos
          </h1>
          <p className="text-muted-foreground mt-1">
            Faça upload de um contrato para análise automatizada com IA
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Documento</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <FileUpload
              onFileContent={handleFileContent}
              label="Contrato para Análise"
              description="Arraste um contrato ou clique para selecionar (TXT, MD, DOC)"
            />
            <Button
              onClick={handleAnalyze}
              disabled={!fileContent || loading}
              className="w-full"
            >
              {loading ? "Analisando..." : "Analisar Contrato"}
            </Button>
          </CardContent>
        </Card>

        <Card className="lg:row-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">Resultado da Análise</CardTitle>
            {result && (
              <Button variant="outline" size="sm" onClick={handleDownload}>
                <Download className="w-4 h-4 mr-1" /> Baixar
              </Button>
            )}
          </CardHeader>
          <CardContent>
            {loading ? (
              <LoadingAI message="Analisando contrato..." />
            ) : result ? (
              <MarkdownRenderer content={result} />
            ) : (
              <p className="text-muted-foreground text-sm text-center py-12">
                Faça upload de um contrato e clique em "Analisar" para ver os resultados aqui.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
