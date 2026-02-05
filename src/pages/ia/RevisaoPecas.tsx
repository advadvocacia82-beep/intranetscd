import { useState } from "react";
import { FileCheck, Download, ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import FileUpload from "@/components/ia/FileUpload";
import MarkdownRenderer from "@/components/ia/MarkdownRenderer";
import LoadingAI from "@/components/ia/LoadingAI";
import { callAI } from "@/lib/ai-client";
import { toast } from "@/hooks/use-toast";

export default function RevisaoPecas() {
  const [content, setContent] = useState("");
  const [fileName, setFileName] = useState("");
  const [result, setResult] = useState("");
  const [loading, setLoading] = useState(false);
  const [useUpload, setUseUpload] = useState(true);

  const handleFileContent = (fileContent: string, name: string) => {
    setContent(fileContent);
    setFileName(name);
    setResult("");
  };

  const handleReview = async () => {
    if (!content.trim()) {
      toast({ title: "Erro", description: "Insira o conteúdo da peça para revisão.", variant: "destructive" });
      return;
    }
    setLoading(true);
    setResult("");
    try {
      const prompt = `Revise a seguinte peça jurídica${fileName ? ` (${fileName})` : ""}:\n\n${content}`;
      const res = await callAI({ type: "review-document", content: prompt });
      setResult(res);
    } catch (err) {
      toast({
        title: "Erro na revisão",
        description: err instanceof Error ? err.message : "Erro ao revisar a peça.",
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
    a.download = `revisao-${fileName || "peca"}.md`;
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
            <FileCheck className="w-7 h-7 text-primary" />
            Revisão de Peças
          </h1>
          <p className="text-muted-foreground mt-1">
            Analise peças jurídicas para identificar erros e sugestões de melhoria
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Peça para Revisão</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex gap-2">
              <Button
                variant={useUpload ? "default" : "outline"}
                size="sm"
                onClick={() => setUseUpload(true)}
              >
                Upload de Arquivo
              </Button>
              <Button
                variant={!useUpload ? "default" : "outline"}
                size="sm"
                onClick={() => setUseUpload(false)}
              >
                Colar Texto
              </Button>
            </div>

            {useUpload ? (
              <FileUpload
                onFileContent={handleFileContent}
                label="Peça Jurídica"
                description="Arraste um arquivo ou clique para selecionar (TXT, MD, DOC)"
              />
            ) : (
              <Textarea
                placeholder="Cole o texto da peça jurídica aqui..."
                value={content}
                onChange={(e) => setContent(e.target.value)}
                rows={12}
              />
            )}

            <Button onClick={handleReview} disabled={!content || loading} className="w-full">
              {loading ? "Revisando..." : "Revisar Peça"}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">Resultado da Revisão</CardTitle>
            {result && (
              <Button variant="outline" size="sm" onClick={handleDownload}>
                <Download className="w-4 h-4 mr-1" /> Baixar
              </Button>
            )}
          </CardHeader>
          <CardContent>
            {loading ? (
              <LoadingAI message="Revisando peça jurídica..." />
            ) : result ? (
              <div className="max-h-[600px] overflow-y-auto">
                <MarkdownRenderer content={result} />
              </div>
            ) : (
              <p className="text-muted-foreground text-sm text-center py-12">
                Envie a peça e clique em "Revisar" para ver o relatório de revisão.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
