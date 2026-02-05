import { useState } from "react";
import { PenTool, Download, ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import MarkdownRenderer from "@/components/ia/MarkdownRenderer";
import LoadingAI from "@/components/ia/LoadingAI";
import { callAI } from "@/lib/ai-client";
import { toast } from "@/hooks/use-toast";

export default function ElaboracaoPareceres() {
  const [tema, setTema] = useState("");
  const [fatos, setFatos] = useState("");
  const [questao, setQuestao] = useState("");
  const [result, setResult] = useState("");
  const [loading, setLoading] = useState(false);

  const handleGenerate = async () => {
    if (!tema.trim() || !fatos.trim()) {
      toast({ title: "Erro", description: "Preencha pelo menos o tema e os fatos.", variant: "destructive" });
      return;
    }
    setLoading(true);
    setResult("");
    try {
      const content = `Elabore um parecer jurídico sobre o seguinte:

**Tema:** ${tema}

**Fatos do Caso:**
${fatos}

${questao ? `**Questão Jurídica Específica:**\n${questao}` : ""}

Elabore o parecer completo com ementa, relatório, fundamentação, análise e conclusão.`;

      const res = await callAI({ type: "draft-opinion", content });
      setResult(res);
    } catch (err) {
      toast({
        title: "Erro na geração",
        description: err instanceof Error ? err.message : "Erro ao gerar parecer.",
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
    a.download = `parecer-${tema.slice(0, 30).replace(/\s+/g, "-")}.md`;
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
            <PenTool className="w-7 h-7 text-primary" />
            Elaboração de Pareceres
          </h1>
          <p className="text-muted-foreground mt-1">
            Gere pareceres jurídicos completos com fundamentação legal
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Dados do Parecer</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="text-sm font-medium">Tema</label>
              <Input
                placeholder="Ex: Direito à educação inclusiva de pessoa autista"
                value={tema}
                onChange={(e) => setTema(e.target.value)}
              />
            </div>
            <div>
              <label className="text-sm font-medium">Fatos do Caso</label>
              <Textarea
                placeholder="Descreva os fatos relevantes do caso..."
                value={fatos}
                onChange={(e) => setFatos(e.target.value)}
                rows={6}
              />
            </div>
            <div>
              <label className="text-sm font-medium">Questão Jurídica (opcional)</label>
              <Textarea
                placeholder="Qual a questão jurídica específica a ser analisada?"
                value={questao}
                onChange={(e) => setQuestao(e.target.value)}
                rows={3}
              />
            </div>
            <Button onClick={handleGenerate} disabled={loading} className="w-full">
              {loading ? "Gerando..." : "Gerar Parecer"}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">Parecer Gerado</CardTitle>
            {result && (
              <Button variant="outline" size="sm" onClick={handleDownload}>
                <Download className="w-4 h-4 mr-1" /> Baixar
              </Button>
            )}
          </CardHeader>
          <CardContent>
            {loading ? (
              <LoadingAI message="Elaborando parecer..." />
            ) : result ? (
              <div className="max-h-[600px] overflow-y-auto">
                <MarkdownRenderer content={result} />
              </div>
            ) : (
              <p className="text-muted-foreground text-sm text-center py-12">
                Preencha os dados e clique em "Gerar Parecer" para ver o resultado.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
