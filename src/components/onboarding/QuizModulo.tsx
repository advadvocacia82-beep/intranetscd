import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, XCircle, ClipboardCheck } from "lucide-react";
import { useObQuiz, useRegistrarTentativaQuiz } from "@/hooks/useOnboarding";

export default function QuizModulo({ moduloId, titulo }: { moduloId: string; titulo?: string }) {
  const { data: perguntas } = useObQuiz(moduloId);
  const registrar = useRegistrarTentativaQuiz();
  const [respostas, setRespostas] = useState<Record<string, number>>({});
  const [enviado, setEnviado] = useState(false);

  if (!perguntas?.length) return null;

  const acertos = perguntas.filter((p) => respostas[p.id] === p.correta).length;
  const nota = Math.round((acertos / perguntas.length) * 100);
  const aprovado = nota >= 80;
  const completo = perguntas.every((p) => respostas[p.id] !== undefined);

  const enviar = () => {
    setEnviado(true);
    registrar.mutate({ modulo_id: moduloId, nota, aprovado, respostas });
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-sm flex items-center gap-2">
          <ClipboardCheck size={16} className="text-primary" />
          Quiz {titulo ? `— ${titulo}` : ""}
          {enviado && (
            <Badge variant={aprovado ? "default" : "destructive"}>
              {nota}% {aprovado ? "aprovado" : "refaça"}
            </Badge>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        {perguntas.map((p, idx) => (
          <div key={p.id} className="space-y-2">
            <p className="text-sm font-medium">{idx + 1}. {p.pergunta}</p>
            <div className="space-y-1.5">
              {(p.opcoes || []).map((op, i) => {
                const marcada = respostas[p.id] === i;
                const correta = enviado && i === p.correta;
                const errada = enviado && marcada && i !== p.correta;
                return (
                  <button
                    key={i}
                    type="button"
                    disabled={enviado}
                    onClick={() => setRespostas((r) => ({ ...r, [p.id]: i }))}
                    className={`w-full text-left text-sm px-3 py-2 rounded-lg border transition-colors ${
                      correta
                        ? "border-emerald-500 bg-emerald-500/10"
                        : errada
                        ? "border-destructive bg-destructive/10"
                        : marcada
                        ? "border-primary bg-primary/5"
                        : "border-border hover:bg-muted/60"
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      {correta && <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />}
                      {errada && <XCircle size={14} className="text-destructive shrink-0" />}
                      {op}
                    </span>
                  </button>
                );
              })}
            </div>
            {enviado && p.explicacao && (
              <p className="text-xs text-muted-foreground border-l-2 border-primary/40 pl-2">{p.explicacao}</p>
            )}
          </div>
        ))}

        {!enviado ? (
          <Button onClick={enviar} disabled={!completo}>Corrigir quiz</Button>
        ) : (
          <Button variant="outline" onClick={() => { setEnviado(false); setRespostas({}); }}>
            Refazer quiz
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
