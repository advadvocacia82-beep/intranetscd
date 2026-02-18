import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import {
  ArrowLeft, FileSearch, AlertTriangle, CheckCircle, Info,
  ChevronDown, ChevronRight, Loader2, Download
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useAnaliseContratos, type AnaliseContrato } from "@/hooks/useAnaliseContratos";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import MarkdownRenderer from "@/components/ia/MarkdownRenderer";

interface Clausula {
  titulo: string;
  conteudo: string;
  nivel: "alto" | "medio" | "baixo";
  risco: string;
  sugestao: string;
  comparacao?: string;
}

function parseClausulas(resultado: string): { clausulas: Clausula[]; sugestoesGerais: string } {
  // Tenta extrair seções markdown com ## e nível de risco
  const sections = resultado.split(/\n(?=##\s)/);
  const clausulas: Clausula[] = [];
  let sugestoesGerais = "";

  for (const sec of sections) {
    const lines = sec.trim().split("\n");
    const title = lines[0]?.replace(/^#+\s*/, "").trim();
    if (!title) continue;

    const lower = sec.toLowerCase();
    const isGeral = lower.includes("sugestão geral") || lower.includes("sugestões gerais") || lower.includes("recomendação geral");
    if (isGeral) {
      sugestoesGerais = sec;
      continue;
    }

    let nivel: Clausula["nivel"] = "baixo";
    if (lower.includes("risco alto") || lower.includes("alto risco")) nivel = "alto";
    else if (lower.includes("risco médio") || lower.includes("médio") || lower.includes("moderado")) nivel = "medio";

    const sugestaoMatch = sec.match(/sugestão[:\s]+([^\n]+(?:\n(?!##)[^\n]+)*)/i);
    const riscoMatch = sec.match(/risco[:\s]+([^\n]+)/i);

    clausulas.push({
      titulo: title,
      conteudo: lines.slice(1, 4).join("\n").trim() || sec.slice(0, 200),
      nivel,
      risco: riscoMatch?.[1]?.trim() || "Verificar esta cláusula com atenção.",
      sugestao: sugestaoMatch?.[1]?.trim() || "Consulte um especialista para sugestões específicas.",
      comparacao: sec.includes("modelo") ? "Comparação com modelo padrão disponível no texto completo." : undefined,
    });
  }

  if (clausulas.length === 0) {
    // fallback: exibir tudo como uma cláusula geral
    clausulas.push({
      titulo: "Análise Completa",
      conteudo: resultado.slice(0, 300) + "...",
      nivel: "medio",
      risco: "Ver resultado completo abaixo.",
      sugestao: "Consulte a análise completa para recomendações detalhadas.",
    });
  }

  return { clausulas, sugestoesGerais: sugestoesGerais || "" };
}

const nivelConfig = {
  alto: { label: "Alto", icon: AlertTriangle, cls: "text-destructive bg-destructive/10 border-destructive/20" },
  medio: { label: "Médio", icon: Info, cls: "text-amber-700 dark:text-amber-400 bg-amber-500/10 border-amber-500/20" },
  baixo: { label: "Baixo", icon: CheckCircle, cls: "text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20" },
};

const riscoBadgeCls = {
  alto: "bg-destructive/15 text-destructive",
  medio: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  baixo: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
};

export default function AnaliseContratosDetalhes() {
  const { id } = useParams<{ id: string }>();
  const { getAnalise } = useAnaliseContratos();
  const [analise, setAnalise] = useState<AnaliseContrato | null>(null);
  const [loading, setLoading] = useState(true);
  const [openClauses, setOpenClauses] = useState<number[]>([0]);

  useEffect(() => {
    if (!id) return;
    getAnalise(id).then((data) => {
      setAnalise(data);
      setLoading(false);
    });
  }, [id]);

  const handleDownload = () => {
    if (!analise?.resultado) return;
    const blob = new Blob([analise.resultado], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `analise-${analise.file_name}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[300px]">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!analise) {
    return (
      <div className="space-y-4">
        <Link to="/ia/agentes/analise-contratos">
          <Button variant="ghost" size="sm"><ArrowLeft className="w-4 h-4 mr-1" /> Voltar</Button>
        </Link>
        <Card><CardContent className="py-12 text-center text-muted-foreground">Análise não encontrada.</CardContent></Card>
      </div>
    );
  }

  const { clausulas, sugestoesGerais } = analise.resultado
    ? parseClausulas(analise.resultado)
    : { clausulas: [], sugestoesGerais: "" };

  const nivelGeral = analise.nivel_risco ?? "baixo";
  const nivelCfg = nivelConfig[nivelGeral as keyof typeof nivelConfig] ?? nivelConfig.baixo;
  const NivelIcon = nivelCfg.icon;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start gap-3">
        <Link to="/ia/agentes/analise-contratos">
          <Button variant="ghost" size="icon"><ArrowLeft className="w-5 h-5" /></Button>
        </Link>
        <div className="flex-1">
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-3">
            <FileSearch className="w-7 h-7 text-primary" />
            Detalhes da Análise
          </h1>
          <p className="text-muted-foreground mt-1 text-sm">{analise.file_name}</p>
        </div>
        <Button variant="outline" size="sm" onClick={handleDownload}>
          <Download className="w-4 h-4 mr-1" /> Exportar
        </Button>
      </div>

      {/* Resumo Geral */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Resumo Geral</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <p className="text-xs text-muted-foreground">Nome do Contrato</p>
              <p className="text-sm font-medium truncate mt-1">{analise.file_name}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Data da Análise</p>
              <p className="text-sm font-medium mt-1">
                {format(new Date(analise.created_at), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Cláusulas Identificadas</p>
              <p className="text-sm font-medium mt-1">{clausulas.length}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Nível de Risco Geral</p>
              <div className="mt-1">
                <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold border ${nivelCfg.cls}`}>
                  <NivelIcon className="w-3.5 h-3.5" />
                  {nivelCfg.label}
                </span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Cláusulas de Risco */}
      {clausulas.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Cláusulas Identificadas</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {clausulas.map((c, i) => {
              const cfg = nivelConfig[c.nivel] ?? nivelConfig.baixo;
              const Icon = cfg.icon;
              const isOpen = openClauses.includes(i);
              return (
                <Collapsible key={i} open={isOpen} onOpenChange={(o) =>
                  setOpenClauses((prev) => o ? [...prev, i] : prev.filter((x) => x !== i))
                }>
                  <div className={`rounded-lg border ${cfg.cls.includes("destructive") ? "border-destructive/20" : cfg.cls.includes("amber") ? "border-amber-500/20" : "border-emerald-500/20"}`}>
                    <CollapsibleTrigger className="w-full flex items-center justify-between p-4 text-left hover:bg-muted/30 rounded-lg transition-colors">
                      <div className="flex items-center gap-3 min-w-0">
                        <Icon className={`w-4 h-4 shrink-0 ${cfg.cls.split(" ")[0]}`} />
                        <span className="text-sm font-medium truncate">{c.titulo}</span>
                        <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium shrink-0 ${riscoBadgeCls[c.nivel]}`}>
                          {cfg.label}
                        </span>
                      </div>
                      {isOpen ? <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" /> : <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />}
                    </CollapsibleTrigger>
                    <CollapsibleContent>
                      <div className="px-4 pb-4 space-y-3 border-t border-border/50 pt-3">
                        {c.conteudo && (
                          <div>
                            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1">Trecho da Cláusula</p>
                            <p className="text-sm text-foreground/80 bg-muted/40 rounded-md p-3 italic">{c.conteudo}</p>
                          </div>
                        )}
                        <div>
                          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1">Descrição do Risco</p>
                          <p className="text-sm text-foreground/80">{c.risco}</p>
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1">Sugestão de Melhoria</p>
                          <p className="text-sm text-foreground/80">{c.sugestao}</p>
                        </div>
                        {c.comparacao && (
                          <div>
                            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1">Comparação com Modelo</p>
                            <p className="text-sm text-foreground/80">{c.comparacao}</p>
                          </div>
                        )}
                      </div>
                    </CollapsibleContent>
                  </div>
                </Collapsible>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* Sugestões Gerais */}
      {sugestoesGerais && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Info className="w-4 h-4 text-primary" />
              Sugestões Gerais
            </CardTitle>
          </CardHeader>
          <CardContent>
            <MarkdownRenderer content={sugestoesGerais} />
          </CardContent>
        </Card>
      )}

      {/* Resultado Completo */}
      {analise.resultado && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Análise Completa</CardTitle>
          </CardHeader>
          <CardContent>
            <MarkdownRenderer content={analise.resultado} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
