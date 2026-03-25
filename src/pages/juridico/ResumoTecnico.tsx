import { useState, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAdvboxAllLawsuits } from "@/hooks/useAdvbox";
import ModulePage from "@/components/layout/ModulePage";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import LoadingAI from "@/components/ia/LoadingAI";
import MarkdownRenderer from "@/components/ia/MarkdownRenderer";
import { toast } from "sonner";
import { FileText, Copy, FileDown, RefreshCw } from "lucide-react";

export default function ResumoTecnico() {
  const { data: advboxData, isLoading: loadingLawsuits } = useAdvboxAllLawsuits();
  const lawsuits: any[] = advboxData?.data || [];

  const [selectedId, setSelectedId] = useState("");
  const [resumo, setResumo] = useState("");
  const [loading, setLoading] = useState(false);
  const resultRef = useRef<HTMLDivElement>(null);

  const selectedLawsuit = lawsuits.find((l) => String(l.id) === selectedId);

  async function gerarResumo() {
    if (!selectedLawsuit) {
      toast.error("Selecione um processo.");
      return;
    }

    const numero = selectedLawsuit.code_law || selectedLawsuit.title || "";
    if (!numero) {
      toast.error("Processo sem número CNJ identificado.");
      return;
    }

    setLoading(true);
    setResumo("");

    try {
      // 1. Buscar movimentações via consulta-tribunal
      const { data: movData, error: movError } = await supabase.functions.invoke("consulta-tribunal", {
        body: { numero_processo: numero },
      });

      if (movError) throw new Error(movError.message || "Erro ao buscar movimentações");

      const movimentacoes = movData?.movimentacoes || movData?.data || [];

      if (!movimentacoes.length) {
        toast.warning("Não há movimentações disponíveis para gerar o resumo.");
        setLoading(false);
        return;
      }

      // 2. Formatar movimentações como texto
      const textoMov = movimentacoes
        .sort((a: any, b: any) => new Date(a.dataHora || a.data || 0).getTime() - new Date(b.dataHora || b.data || 0).getTime())
        .map((m: any, i: number) => {
          const data = m.dataHora || m.data || "Sem data";
          const desc = m.complementosTabelados?.map((c: any) => c.descricao).join(", ") || m.nome || m.descricao || "Sem descrição";
          return `${i + 1}. [${data}] ${desc}`;
        })
        .join("\n");

      const conteudo = `Processo: ${numero}\n\nMovimentações:\n${textoMov}`;

      // 3. Enviar para IA
      const { data: aiData, error: aiError } = await supabase.functions.invoke("ai-legal", {
        body: { type: "resumo-tecnico", content: conteudo },
      });

      if (aiError) throw new Error(aiError.message || "Erro ao gerar resumo");

      setResumo(aiData?.result || "Nenhum resultado retornado pela IA.");

      // Scroll para resultado
      setTimeout(() => resultRef.current?.scrollIntoView({ behavior: "smooth" }), 200);
    } catch (err: any) {
      console.error("Erro ao gerar resumo técnico:", err);
      toast.error(err.message || "Erro ao gerar resumo técnico.");
    } finally {
      setLoading(false);
    }
  }

  function copiarResumo() {
    navigator.clipboard.writeText(resumo);
    toast.success("Resumo copiado para a área de transferência!");
  }

  return (
    <ModulePage title="Resumo Técnico do Processo" icon={FileText} description="Gere um resumo técnico completo via IA a partir das movimentações processuais.">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Selecione o Processo</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Select value={selectedId} onValueChange={setSelectedId} disabled={loadingLawsuits}>
            <SelectTrigger>
              <SelectValue placeholder={loadingLawsuits ? "Carregando processos..." : "Selecione um processo"} />
            </SelectTrigger>
            <SelectContent>
              {lawsuits.map((l) => (
                <SelectItem key={l.id} value={String(l.id)}>
                  {l.code_law || l.title || `Processo #${l.id}`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <div className="flex gap-2">
            <Button onClick={gerarResumo} disabled={loading || !selectedId}>
              {loading ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <FileText className="mr-2 h-4 w-4" />}
              Gerar Resumo Técnico
            </Button>
          </div>
        </CardContent>
      </Card>

      {loading && (
        <Card className="mt-4">
          <CardContent className="py-8">
            <LoadingAI message="Analisando movimentações e gerando resumo técnico..." />
          </CardContent>
        </Card>
      )}

      {resumo && !loading && (
        <Card className="mt-4" ref={resultRef}>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle className="text-base">Resumo Técnico</CardTitle>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={copiarResumo}>
                <Copy className="mr-2 h-4 w-4" /> Copiar
              </Button>
              <Button size="sm" variant="outline" disabled>
                <FileDown className="mr-2 h-4 w-4" /> Gerar PDF
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <MarkdownRenderer content={resumo} />
          </CardContent>
        </Card>
      )}
    </ModulePage>
  );
}
