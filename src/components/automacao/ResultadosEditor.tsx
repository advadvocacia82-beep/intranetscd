import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { chaveDeRotulo, novoOutcome } from "@/lib/automacao/graph";
import type { FlowNode, FlowOutcome } from "@/types/automacao";

const SEM_DESTINO = "__sem_destino__";

interface Props {
  node: FlowNode;
  /** Blocos que podem receber a ligação (o próprio bloco fica de fora). */
  destinos: { step_key: string; rotulo: string }[];
  onChange: (outcomes: FlowOutcome[]) => void;
  /** Ramificação não usa exemplos para a IA; tarefa usa. */
  mostrarExemplos?: boolean;
}

export function ResultadosEditor({ node, destinos, onChange, mostrarExemplos = true }: Props) {
  const outcomes = node.outcomes;

  const atualizar = (i: number, patch: Partial<FlowOutcome>) =>
    onChange(outcomes.map((o, idx) => (idx === i ? { ...o, ...patch } : o)));

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Resultados possíveis
        </Label>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-7 gap-1 text-xs"
          onClick={() => onChange([...outcomes, novoOutcome(outcomes)])}
        >
          <Plus className="h-3 w-3" />
          Novo resultado
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Descreva cada desfecho possível desta etapa e para onde o processo segue em cada caso.
      </p>

      {outcomes.length === 0 && (
        <p className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">
          Nenhum resultado cadastrado. Sem resultados, o fluxo segue direto para a próxima etapa.
        </p>
      )}

      {outcomes.map((o, i) => (
        <div key={o.outcome_key || i} className="space-y-2 rounded-lg border bg-muted/30 p-3">
          <div className="flex items-start gap-2">
            <div className="flex-1 space-y-1">
              <Label className="text-xs">Como você chama esse resultado</Label>
              <Input
                value={o.rotulo}
                placeholder="Ex.: Documentação completa"
                onChange={(e) =>
                  atualizar(i, {
                    rotulo: e.target.value,
                    outcome_key: chaveDeRotulo(e.target.value) || o.outcome_key,
                  })
                }
              />
            </div>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label="Remover resultado"
              className="mt-6 h-8 w-8"
              onClick={() => onChange(outcomes.filter((_, idx) => idx !== i))}
            >
              <Trash2 className="h-3.5 w-3.5 text-destructive" />
            </Button>
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Próxima etapa quando isso acontecer</Label>
            <Select
              value={o.proximo_step_key ?? SEM_DESTINO}
              onValueChange={(v) =>
                atualizar(i, { proximo_step_key: v === SEM_DESTINO ? null : v })
              }
            >
              <SelectTrigger>
                <SelectValue placeholder="Escolha a próxima etapa" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={SEM_DESTINO}>Ainda não definida</SelectItem>
                {destinos.map((d) => (
                  <SelectItem key={d.step_key} value={d.step_key}>
                    {d.rotulo}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {mostrarExemplos && (
            <div className="space-y-1">
              <Label className="text-xs">Frases que indicam esse resultado</Label>
              <Textarea
                rows={3}
                value={(o.exemplos ?? []).join("\n")}
                placeholder={"Uma frase por linha, ex.:\ncliente entregou todos os documentos\ndocumentação ok"}
                onChange={(e) =>
                  atualizar(i, {
                    exemplos: e.target.value
                      .split("\n")
                      .map((s) => s.trim())
                      .filter(Boolean),
                  })
                }
              />
              <p className="text-[11px] text-muted-foreground">
                Estas frases ensinam o sistema a reconhecer o resultado pelo texto que o
                colaborador escreve ao concluir a tarefa no ADVBOX.
              </p>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
