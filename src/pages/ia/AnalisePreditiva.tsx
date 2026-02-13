import { useState } from "react";
import { TrendingUp, BarChart3, Clock, DollarSign, Lightbulb, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import MarkdownRenderer from "@/components/ia/MarkdownRenderer";
import FileUpload from "@/components/ia/FileUpload";
import { callAI } from "@/lib/ai-client";
import { toast } from "@/hooks/use-toast";

const tiposAcao = [
  "Trabalhista", "Cível", "Criminal", "Previdenciário", "Tributário",
  "Família e Sucessões", "Consumidor", "Ambiental", "Administrativo",
  "Direito da Pessoa com Deficiência", "Outro",
];

interface AnaliseResult {
  chanceExito: number;
  tempoEstimado: string;
  valorEstimado: string;
  fatoresChave: string[];
  recomendacoes: string;
  analiseCompleta: string;
}

export default function AnalisePreditiva() {
  const [tipoAcao, setTipoAcao] = useState("");
  const [jurisdicao, setJurisdicao] = useState("");
  const [autor, setAutor] = useState("");
  const [reu, setReu] = useState("");
  const [fatos, setFatos] = useState("");
  const [valorCausa, setValorCausa] = useState("");
  const [docContent, setDocContent] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AnaliseResult | null>(null);

  const handleAnalise = async () => {
    if (!tipoAcao || !fatos.trim()) {
      toast({ title: "Campos obrigatórios", description: "Informe o tipo de ação e os fatos relevantes.", variant: "destructive" });
      return;
    }

    setLoading(true);
    setResult(null);

    try {
      const content = [
        `Tipo de Ação: ${tipoAcao}`,
        jurisdicao && `Jurisdição/Comarca: ${jurisdicao}`,
        autor && `Autor: ${autor}`,
        reu && `Réu: ${reu}`,
        `Fatos Relevantes: ${fatos}`,
        valorCausa && `Valor da Causa: R$ ${valorCausa}`,
        docContent && `\nDocumento Anexo:\n${docContent.slice(0, 4000)}`,
      ].filter(Boolean).join("\n");

      const res = await callAI({ type: "predictive-analysis", content });

      // Parse structured fields from response
      const chanceMatch = res.match(/(\d{1,3})%/);
      const tempoMatch = res.match(/(\d+\s*(?:a|e|-)\s*\d+\s*meses|\d+\s*meses?|\d+\s*(?:a|e|-)\s*\d+\s*anos?)/i);
      const valorMatch = res.match(/R\$\s*[\d.,]+(?:\s*(?:a|-)\s*R\$\s*[\d.,]+)?/);

      setResult({
        chanceExito: chanceMatch ? parseInt(chanceMatch[1]) : 60,
        tempoEstimado: tempoMatch?.[0] || "12 a 24 meses",
        valorEstimado: valorMatch?.[0] || "Não estimado",
        fatoresChave: [],
        recomendacoes: "",
        analiseCompleta: res,
      });
    } catch (err) {
      toast({
        title: "Erro na análise",
        description: err instanceof Error ? err.message : "Falha ao gerar análise preditiva.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const getExitoColor = (value: number) => {
    if (value >= 70) return "text-green-500";
    if (value >= 40) return "text-yellow-500";
    return "text-destructive";
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground flex items-center gap-3">
          <TrendingUp className="w-7 h-7 text-primary" />
          Análise Preditiva de Processos
        </h1>
        <p className="text-muted-foreground mt-1">
          IA analisa chances de êxito, tempo estimado e valores de condenação
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Form */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Dados do Caso</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="text-sm font-medium text-foreground">Tipo de Ação *</label>
              <Select value={tipoAcao} onValueChange={setTipoAcao}>
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="Selecione o tipo de ação" />
                </SelectTrigger>
                <SelectContent>
                  {tiposAcao.map((t) => (
                    <SelectItem key={t} value={t}>{t}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="text-sm font-medium text-foreground">Jurisdição / Comarca</label>
              <Input className="mt-1" placeholder="Ex: Comarca de São Paulo" value={jurisdicao} onChange={(e) => setJurisdicao(e.target.value)} />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-medium text-foreground">Autor</label>
                <Input className="mt-1" placeholder="Nome do autor" value={autor} onChange={(e) => setAutor(e.target.value)} />
              </div>
              <div>
                <label className="text-sm font-medium text-foreground">Réu</label>
                <Input className="mt-1" placeholder="Nome do réu" value={reu} onChange={(e) => setReu(e.target.value)} />
              </div>
            </div>

            <div>
              <label className="text-sm font-medium text-foreground">Fatos Relevantes *</label>
              <Textarea className="mt-1 min-h-[120px]" placeholder="Descreva os fatos relevantes do caso..." value={fatos} onChange={(e) => setFatos(e.target.value)} />
            </div>

            <div>
              <label className="text-sm font-medium text-foreground">Valor da Causa (R$)</label>
              <Input className="mt-1" placeholder="0,00" value={valorCausa} onChange={(e) => setValorCausa(e.target.value)} />
            </div>

            <FileUpload
              onFileContent={(content) => setDocContent(content)}
              label="Documento Anexo (opcional)"
              description="Anexe um documento para análise contextual"
            />

            <Button onClick={handleAnalise} disabled={loading} className="w-full">
              {loading ? (
                <><Loader2 className="w-4 h-4 animate-spin mr-2" /> Analisando...</>
              ) : (
                <><TrendingUp className="w-4 h-4 mr-2" /> Gerar Análise Preditiva</>
              )}
            </Button>
          </CardContent>
        </Card>

        {/* Results */}
        <div className="space-y-4">
          {result ? (
            <>
              {/* KPI Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Card>
                  <CardContent className="pt-4 pb-4 text-center">
                    <BarChart3 className="w-6 h-6 mx-auto mb-2 text-primary" />
                    <p className="text-xs text-muted-foreground">Chance de Êxito</p>
                    <p className={`text-2xl font-bold ${getExitoColor(result.chanceExito)}`}>
                      {result.chanceExito}%
                    </p>
                    <Progress value={result.chanceExito} className="mt-2 h-2" />
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="pt-4 pb-4 text-center">
                    <Clock className="w-6 h-6 mx-auto mb-2 text-primary" />
                    <p className="text-xs text-muted-foreground">Tempo Estimado</p>
                    <p className="text-lg font-bold text-foreground">{result.tempoEstimado}</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="pt-4 pb-4 text-center">
                    <DollarSign className="w-6 h-6 mx-auto mb-2 text-primary" />
                    <p className="text-xs text-muted-foreground">Valor Estimado</p>
                    <p className="text-lg font-bold text-foreground">{result.valorEstimado}</p>
                  </CardContent>
                </Card>
              </div>

              {/* Full Analysis */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base flex items-center gap-2">
                    <Lightbulb className="w-4 h-4 text-primary" />
                    Análise Completa
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <MarkdownRenderer content={result.analiseCompleta} />
                </CardContent>
              </Card>
            </>
          ) : (
            <Card>
              <CardContent className="py-16 text-center">
                <TrendingUp className="w-12 h-12 text-muted-foreground/30 mx-auto mb-3" />
                <p className="text-muted-foreground text-sm">Preencha os dados e clique em "Gerar Análise" para obter a predição.</p>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
