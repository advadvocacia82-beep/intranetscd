import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { GitBranch, ArrowRight } from "lucide-react";
import type { ObDecisao } from "@/hooks/useOnboarding";

export default function DecisaoCard({ decisao }: { decisao: ObDecisao }) {
  const caminhos = Array.isArray(decisao.caminhos) ? decisao.caminhos : [];
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-sm flex items-center gap-2">
          <GitBranch size={16} className="text-primary" />
          {decisao.pergunta}
          {decisao.status === "a_validar" && (
            <Badge variant="outline" className="text-[10px] border-amber-500 text-amber-600">a validar</Badge>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {caminhos.map((c, i) => (
          <div key={i} className="flex items-center gap-2 text-sm p-2 rounded-lg bg-muted/50">
            <span className="font-medium shrink-0">{c.resposta}</span>
            <ArrowRight size={14} className="text-muted-foreground shrink-0" />
            <span className="text-muted-foreground">{c.acao}</span>
          </div>
        ))}
        {decisao.pendencias && (
          <p className="text-xs text-amber-600 border-l-2 border-amber-500 pl-2">
            Pendente de validação: {decisao.pendencias}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
