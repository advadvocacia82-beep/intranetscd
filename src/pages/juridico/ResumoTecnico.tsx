import { useState, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import ModulePage from "@/components/layout/ModulePage";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import LoadingAI from "@/components/ia/LoadingAI";
import MarkdownRenderer from "@/components/ia/MarkdownRenderer";
import { toast } from "sonner";
import { FileText, Copy, Search, RefreshCw, AlertCircle, CheckCircle2, Printer } from "lucide-react";
import { Badge } from "@/components/ui/badge";

const CNJ_REGEX = /^\d{7}-\d{2}\.\d{4}\.\d\.\d{2}\.\d{4}$/;

interface ProcessoInfo {
  tribunal: string;
  classe?: string;
  assuntos?: string[];
  movimentacoes: any[];
  total: number;
}

export default function ResumoTecnico() {
  const [cnj, setCnj] = useState("");
  const [processoInfo, setProcessoInfo] = useState<ProcessoInfo | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [resumo, setResumo] = useState("");
  const [gerando, setGerando] = useState(false);
  const resultRef = useRef<HTMLDivElement>(null);

  const cnjValido = CNJ_REGEX.test(cnj.trim());

  async function buscarProcesso(retry = true) {
    if (!cnjValido) {
      toast.error("Número de processo inválido. Use o formato: 0000000-00.0000.0.00.0000");
      return;
    }

    if (retry) {
      setBuscando(true);
      setProcessoInfo(null);
      setResumo("");
    }

    try {
      console.log("CNJ:", cnj.trim());

      const { data, error } = await supabase.functions.invoke("consulta-tribunal", {
        body: { numero_processo: cnj.trim() },
      });

      console.log("Dados processo:", JSON.stringify(data, null, 2));

      if (error) throw new Error(error.message || "Erro ao consultar tribunal");

      if (data?.error) {
        throw new Error(data.error);
      }

      const movimentacoes = data?.movimentacoes || [];

      setProcessoInfo({
        tribunal: data?.tribunal || "Desconhecido",
        classe: data?.classe,
        assuntos: data?.assuntos,
        movimentacoes,
        total: data?.total || movimentacoes.length,
      });

      if (movimentacoes.length === 0) {
        toast.warning("Processo encontrado, mas sem movimentações disponíveis.");
      } else {
        toast.success(`Processo encontrado com ${movimentacoes.length} movimentações.`);
      }
    } catch (err: any) {
      console.error("Erro ao buscar processo:", err);
      if (retry) {
        console.log("Tentando novamente em 2 segundos...");
        await new Promise(r => setTimeout(r, 2000));
        return buscarProcesso(false);
      }
      const msg = err.message || "Erro ao buscar processo.";
      if (msg.includes("não configurada")) {
        toast.error("Chave da API DataJud não configurada. Contate o administrador.");
      } else if (msg.includes("identificar o tribunal")) {
        toast.error("Não foi possível identificar o tribunal pelo número CNJ informado.");
      } else {
        toast.error(msg);
      }
    } finally {
      setBuscando(false);
    }
  }

  async function gerarResumo() {
    if (!processoInfo) {
      toast.error("Busque um processo primeiro.");
      return;
    }

    setGerando(true);
    setResumo("");

    try {
      let textoMov = "Nenhuma movimentação disponível no DataJud para este processo.";
      if (processoInfo.movimentacoes.length > 0) {
        textoMov = processoInfo.movimentacoes
          .sort((a, b) => new Date(a.data_movimentacao || 0).getTime() - new Date(b.data_movimentacao || 0).getTime())
          .map((m, i) => {
            const data = m.data_movimentacao || "Sem data";
            const desc = m.descricao || "Sem descrição";
            const comp = m.complemento ? ` (${m.complemento})` : "";
            return `${i + 1}. [${data}] ${desc}${comp}`;
          })
          .join("\n");
      }

      const conteudo = `Processo: ${cnj.trim()}\nTribunal: ${processoInfo.tribunal}\nClasse: ${processoInfo.classe || "N/A"}\nAssuntos: ${processoInfo.assuntos?.join(", ") || "N/A"}\n\nMovimentações:\n${textoMov}`;

      console.log("Enviando para IA, conteúdo:", conteudo.substring(0, 500) + "...");
      console.log("Movimentações:", processoInfo.movimentacoes);

      const { data: aiData, error: aiError } = await supabase.functions.invoke("ai-legal", {
        body: { type: "resumo-estrategico", content: conteudo },
      });

      if (aiError) throw new Error(aiError.message || "Erro ao gerar análise");

      console.log("Resposta IA:", aiData);

      const resultado = aiData?.result || "Nenhum resultado retornado pela IA.";
      setResumo(resultado);
      console.log("Resumo IA:", resultado);
      setTimeout(() => resultRef.current?.scrollIntoView({ behavior: "smooth" }), 200);
    } catch (err: any) {
      console.error("Erro ao gerar análise estratégica:", err);
      toast.error(err.message || "Erro ao gerar análise estratégica.");
    } finally {
      setGerando(false);
    }
  }

  function copiarResumo() {
    navigator.clipboard.writeText(resumo);
    toast.success("Análise copiada para a área de transferência!");
  }

  function gerarPDF() {
    window.print();
  }

  return (
    <ModulePage
      title="Resumo Técnico Estratégico"
      icon={FileText}
      description="Análise estratégica completa com roteiro de audiência, alegações finais, teses jurídicas e análise de prescrição — gerada por IA a partir das movimentações processuais."
    >
      {/* Etapa 1: Buscar processo */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Número do Processo (CNJ)</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-2">
            <Input
              placeholder="0000000-00.0000.0.00.0000"
              value={cnj}
              onChange={(e) => setCnj(e.target.value)}
              className="font-mono"
              disabled={buscando || gerando}
            />
            <Button onClick={() => buscarProcesso()} disabled={!cnjValido || buscando || gerando}>
              {buscando ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <Search className="mr-2 h-4 w-4" />}
              Buscar Processo
            </Button>
          </div>
          {cnj && !cnjValido && (
            <p className="text-sm text-destructive flex items-center gap-1">
              <AlertCircle className="h-4 w-4" /> Formato inválido. Use: 0000000-00.0000.0.00.0000
            </p>
          )}
        </CardContent>
      </Card>

      {/* Etapa 2: Info do processo */}
      {processoInfo && (
        <Card className="mt-4">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle className="text-base flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-primary" /> Processo Encontrado
            </CardTitle>
            <Badge variant="secondary">{processoInfo.total} movimentações</Badge>
          </CardHeader>
          <CardContent className="space-y-2">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-sm">
              <div><span className="font-medium text-muted-foreground">Tribunal:</span> {processoInfo.tribunal}</div>
              {processoInfo.classe && <div><span className="font-medium text-muted-foreground">Classe:</span> {processoInfo.classe}</div>}
              {processoInfo.assuntos?.length ? (
                <div><span className="font-medium text-muted-foreground">Assuntos:</span> {processoInfo.assuntos.join(", ")}</div>
              ) : null}
            </div>

            <div className="pt-2">
              <Button
                onClick={gerarResumo}
                disabled={gerando || processoInfo.movimentacoes.length === 0}
              >
                {gerando ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <FileText className="mr-2 h-4 w-4" />}
                Gerar Análise Estratégica Completa
              </Button>
              {processoInfo.movimentacoes.length === 0 && (
                <p className="text-sm text-muted-foreground mt-2">Não foi possível obter movimentações deste processo.</p>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Loading */}
      {gerando && (
        <Card className="mt-4">
          <CardContent className="py-8">
            <LoadingAI message="Gerando análise estratégica e roteiro de audiência... Isso pode levar alguns minutos." />
          </CardContent>
        </Card>
      )}

      {/* Resultado */}
      {resumo && !gerando && (
        <Card className="mt-4 print:shadow-none print:border-none" ref={resultRef}>
          <CardHeader className="flex-row items-center justify-between space-y-0 print:hidden">
            <CardTitle className="text-base">Análise Estratégica + Roteiro de Audiência</CardTitle>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={gerarPDF}>
                <Printer className="mr-2 h-4 w-4" /> Gerar PDF
              </Button>
              <Button size="sm" variant="outline" onClick={copiarResumo}>
                <Copy className="mr-2 h-4 w-4" /> Copiar
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <MarkdownRenderer
              content={resumo}
              className="leading-relaxed [&_h2]:mt-8 [&_h2]:mb-4 [&_h2]:text-lg [&_h2]:font-bold [&_h3]:mt-6 [&_h3]:mb-3 [&_h3]:text-base [&_h3]:font-semibold [&_p]:mb-3 [&_ul]:mb-4 [&_ol]:mb-4 [&_li]:mb-1"
            />
          </CardContent>
        </Card>
      )}
    </ModulePage>
  );
}
