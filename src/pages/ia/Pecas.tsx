import { useState } from "react";
import { FileText, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import MarkdownRenderer from "@/components/ia/MarkdownRenderer";
import LoadingAI from "@/components/ia/LoadingAI";
import { callAI } from "@/lib/ai-client";
import { toast } from "@/hooks/use-toast";

const tiposPeca = [
  { value: "peticao-inicial", label: "Petição Inicial" },
  { value: "contestacao", label: "Contestação" },
  { value: "recurso-apelacao", label: "Recurso de Apelação" },
  { value: "recurso-especial", label: "Recurso Especial" },
  { value: "agravo", label: "Agravo de Instrumento" },
  { value: "mandado-seguranca", label: "Mandado de Segurança" },
  { value: "habeas-corpus", label: "Habeas Corpus" },
  { value: "embargos-declaracao", label: "Embargos de Declaração" },
  { value: "acao-indenizatoria", label: "Ação Indenizatória" },
  { value: "tutela-antecipada", label: "Tutela Antecipada" },
];

export default function IAPecas() {
  const [tipoPeca, setTipoPeca] = useState("");
  const [autor, setAutor] = useState("");
  const [reu, setReu] = useState("");
  const [fatos, setFatos] = useState("");
  const [fundamentos, setFundamentos] = useState("");
  const [pedidos, setPedidos] = useState("");
  const [result, setResult] = useState("");
  const [loading, setLoading] = useState(false);

  const handleGenerate = async () => {
    if (!tipoPeca || !fatos.trim()) {
      toast({ title: "Erro", description: "Selecione o tipo de peça e preencha os fatos.", variant: "destructive" });
      return;
    }
    setLoading(true);
    setResult("");
    try {
      const tipoLabel = tiposPeca.find((t) => t.value === tipoPeca)?.label || tipoPeca;
      const content = `Gere uma ${tipoLabel} com as seguintes informações:

**Tipo de Peça:** ${tipoLabel}
${autor ? `**Autor/Requerente:** ${autor}` : ""}
${reu ? `**Réu/Requerido:** ${reu}` : ""}

**Fatos:**
${fatos}

${fundamentos ? `**Fundamentos Jurídicos:**\n${fundamentos}` : ""}

${pedidos ? `**Pedidos:**\n${pedidos}` : ""}

Elabore a peça completa com toda a estrutura formal necessária.`;

      const res = await callAI({ type: "generate-document", content });
      setResult(res);
    } catch (err) {
      toast({
        title: "Erro na geração",
        description: err instanceof Error ? err.message : "Erro ao gerar a peça.",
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
    a.download = `${tipoPeca || "peca-juridica"}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground flex items-center gap-3">
          <FileText className="w-7 h-7 text-primary" />
          Geração de Peças Jurídicas
        </h1>
        <p className="text-muted-foreground mt-1">
          Criação automatizada de petições e peças processuais com IA
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Dados da Peça</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="text-sm font-medium">Tipo de Peça *</label>
              <Select value={tipoPeca} onValueChange={setTipoPeca}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione o tipo de peça" />
                </SelectTrigger>
                <SelectContent>
                  {tiposPeca.map((t) => (
                    <SelectItem key={t.value} value={t.value}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-medium">Autor/Requerente</label>
                <Input
                  placeholder="Nome do autor"
                  value={autor}
                  onChange={(e) => setAutor(e.target.value)}
                />
              </div>
              <div>
                <label className="text-sm font-medium">Réu/Requerido</label>
                <Input
                  placeholder="Nome do réu"
                  value={reu}
                  onChange={(e) => setReu(e.target.value)}
                />
              </div>
            </div>
            <div>
              <label className="text-sm font-medium">Fatos *</label>
              <Textarea
                placeholder="Descreva os fatos do caso..."
                value={fatos}
                onChange={(e) => setFatos(e.target.value)}
                rows={5}
              />
            </div>
            <div>
              <label className="text-sm font-medium">Fundamentos Jurídicos (opcional)</label>
              <Textarea
                placeholder="Indique os fundamentos legais, artigos de lei, súmulas..."
                value={fundamentos}
                onChange={(e) => setFundamentos(e.target.value)}
                rows={3}
              />
            </div>
            <div>
              <label className="text-sm font-medium">Pedidos (opcional)</label>
              <Textarea
                placeholder="Liste os pedidos..."
                value={pedidos}
                onChange={(e) => setPedidos(e.target.value)}
                rows={3}
              />
            </div>
            <Button onClick={handleGenerate} disabled={loading} className="w-full">
              {loading ? "Gerando..." : "Gerar Peça"}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">Peça Gerada</CardTitle>
            {result && (
              <Button variant="outline" size="sm" onClick={handleDownload}>
                <Download className="w-4 h-4 mr-1" /> Baixar
              </Button>
            )}
          </CardHeader>
          <CardContent>
            {loading ? (
              <LoadingAI message="Gerando peça jurídica..." />
            ) : result ? (
              <div className="max-h-[700px] overflow-y-auto">
                <MarkdownRenderer content={result} />
              </div>
            ) : (
              <p className="text-muted-foreground text-sm text-center py-12">
                Preencha os dados e clique em "Gerar Peça" para ver o resultado.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
