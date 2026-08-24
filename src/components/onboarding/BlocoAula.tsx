import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import {
  Info, Clock, User, ListOrdered, MapPin, FileText, CheckSquare,
  ArrowRightCircle, AlertTriangle, Lightbulb, HelpCircle,
} from "lucide-react";
import type { ObBloco } from "@/hooks/useOnboarding";

const META: Record<string, { label: string; icon: React.ElementType }> = {
  o_que_e: { label: "O que é", icon: Info },
  quando: { label: "Quando acontece", icon: Clock },
  responsavel: { label: "Quem é responsável", icon: User },
  passo_a_passo: { label: "Passo a passo", icon: ListOrdered },
  onde: { label: "Onde fazer", icon: MapPin },
  documentos: { label: "Documentos e informações", icon: FileText },
  checklist: { label: "Checklist", icon: CheckSquare },
  encaminhamento: { label: "Para onde vai depois", icon: ArrowRightCircle },
  nao_fazer: { label: "O que não fazer", icon: AlertTriangle },
  exemplo: { label: "Exemplo prático", icon: Lightbulb },
};

interface Props {
  bloco: ObBloco;
  checklist: Record<string, boolean>;
  onToggleChecklist: (key: string, value: boolean) => void;
}

export default function BlocoAula({ bloco, checklist, onToggleChecklist }: Props) {
  const meta = META[bloco.tipo] || { label: bloco.tipo, icon: HelpCircle };
  const Icon = meta.icon;
  const itens = Array.isArray(bloco.itens) ? bloco.itens : [];
  const isChecklist = bloco.tipo === "checklist";
  const isAlerta = bloco.tipo === "nao_fazer";

  return (
    <Card className={isAlerta ? "border-destructive/40" : undefined}>
      <CardHeader className="pb-3">
        <CardTitle className="text-sm flex items-center gap-2">
          <Icon size={16} className={isAlerta ? "text-destructive" : "text-primary"} />
          {bloco.titulo || meta.label}
          {bloco.status === "a_validar" && (
            <Badge variant="outline" className="text-[10px] border-amber-500 text-amber-600">a validar</Badge>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        {bloco.conteudo && <p className="text-muted-foreground leading-relaxed">{bloco.conteudo}</p>}

        {isChecklist ? (
          <div className="space-y-2">
            {itens.map((item, i) => {
              const key = `${bloco.id}:${i}`;
              return (
                <label key={key} className="flex items-start gap-2 cursor-pointer">
                  <Checkbox
                    checked={!!checklist[key]}
                    onCheckedChange={(c) => onToggleChecklist(key, !!c)}
                    className="mt-0.5"
                  />
                  <span className={checklist[key] ? "line-through text-muted-foreground" : ""}>{item}</span>
                </label>
              );
            })}
          </div>
        ) : bloco.tipo === "passo_a_passo" ? (
          <ol className="space-y-1.5 list-none">
            {itens.map((item, i) => (
              <li key={i} className="flex gap-2">
                <span className="shrink-0 w-5 h-5 rounded-full bg-primary/10 text-primary text-[11px] font-semibold flex items-center justify-center">
                  {i + 1}
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ol>
        ) : (
          itens.length > 0 && (
            <ul className="space-y-1 list-disc pl-5">
              {itens.map((item, i) => <li key={i}>{item}</li>)}
            </ul>
          )
        )}
      </CardContent>
    </Card>
  );
}
