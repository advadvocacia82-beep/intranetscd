import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { GraduationCap, Plus, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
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
  const [usados, setUsados] = useState<string[]>([]);

  /**
   * Correções feitas por humanos em Exceções desta etapa: viram sugestões de frase de exemplo,
   * nunca alteram o fluxo sozinhas.
   */
  const { data: aprendizado } = useQuery({
    queryKey: ["flow_learning_examples", node.step_key],
    enabled: mostrarExemplos && !!node.step_key,
    staleTime: 1000 * 60 * 5,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const { data } = await supabase
        .from("flow_learning_examples")
        .select("id, outcome_key, texto")
        .eq("step_key", node.step_key)
        .order("created_at", { ascending: false })
        .limit(20);
      return (data ?? []) as { id: string; outcome_key: string; texto: string }[];
    },
  });

  const sugestoesPorOutcome = useMemo(() => {
    const mapa: Record<string, { id: string; texto: string }[]> = {};
    (aprendizado ?? [])
      .filter((a) => !usados.includes(a.id))
      .forEach((a) => {
        if (!mapa[a.outcome_key]) mapa[a.outcome_key] = [];
        mapa[a.outcome_key].push({ id: a.id, texto: a.texto });
      });
    return mapa;
  }, [aprendizado, usados]);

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
              {(sugestoesPorOutcome[o.outcome_key] ?? []).length > 0 && (
                <div className="space-y-1 rounded-md border border-primary/30 bg-primary/5 p-2">
                  <p className="flex items-center gap-1 text-[11px] font-medium text-primary">
                    <GraduationCap className="h-3 w-3" />
                    Aprendido com correções da equipe — clique para usar como exemplo
                  </p>
                  {(sugestoesPorOutcome[o.outcome_key] ?? []).slice(0, 3).map((sug) => (
                    <button
                      key={sug.id}
                      type="button"
                      className="block w-full truncate rounded px-1 text-left text-[11px] hover:bg-primary/10"
                      onClick={() => {
                        const atuais = o.exemplos ?? [];
                        if (!atuais.includes(sug.texto)) atualizar(i, { exemplos: [...atuais, sug.texto] });
                        setUsados((u) => [...u, sug.id]);
                      }}
                    >
                      “{sug.texto}”
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
