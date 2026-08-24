import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import ModulePage from "@/components/layout/ModulePage";
import { GraduationCap, CheckCircle2, ArrowLeft, AlertTriangle, Lightbulb } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import BlocoAula from "@/components/onboarding/BlocoAula";
import MiniFluxo from "@/components/onboarding/MiniFluxo";
import DecisaoCard from "@/components/onboarding/DecisaoCard";
import QuizModulo from "@/components/onboarding/QuizModulo";
import {
  useObAulaBySlug, useObAulas, useObProgresso, useSalvarProgresso,
} from "@/hooks/useOnboarding";
import { toast } from "sonner";

export default function AulaView() {
  const { slug } = useParams<{ slug: string }>();
  const { data, isLoading } = useObAulaBySlug(slug);
  const { data: aulas } = useObAulas();
  const { data: progresso } = useObProgresso();
  const salvar = useSalvarProgresso();
  const [checklist, setChecklist] = useState<Record<string, boolean>>({});
  const [respExercicio, setRespExercicio] = useState<Record<string, number>>({});

  const meuProgresso = useMemo(
    () => (progresso || []).find((p) => data?.aula && p.aula_id === data.aula.id),
    [progresso, data],
  );

  useEffect(() => {
    setChecklist((meuProgresso?.checklist as Record<string, boolean>) || {});
    setRespExercicio({});
  }, [meuProgresso?.id, slug]);

  const irrmaosDoModulo = useMemo(
    () => (aulas || []).filter((a) => a.modulo_id === data?.aula.modulo_id && a.publicado).sort((a, b) => a.ordem - b.ordem),
    [aulas, data],
  );
  const idx = irrmaosDoModulo.findIndex((a) => a.slug === slug);
  const proximaAula = idx >= 0 ? irrmaosDoModulo[idx + 1] : undefined;
  const ultimaDoModulo = idx >= 0 && idx === irrmaosDoModulo.length - 1;

  if (isLoading) {
    return (
      <ModulePage title="Onboarding" description="Carregando aula..." icon={GraduationCap}>
        <Skeleton className="h-40 w-full" />
      </ModulePage>
    );
  }

  if (!data?.aula) {
    return (
      <ModulePage title="Aula não encontrada" description="Este conteúdo pode ainda não estar publicado." icon={GraduationCap}>
        <Button variant="outline" asChild><Link to="/onboarding"><ArrowLeft size={14} className="mr-1" /> Voltar</Link></Button>
      </ModulePage>
    );
  }

  const { aula, blocos, exercicios, decisoes } = data;
  const concluida = !!meuProgresso?.concluida;

  const toggleChecklist = (key: string, value: boolean) => {
    const next = { ...checklist, [key]: value };
    setChecklist(next);
    salvar.mutate({ aula_id: aula.id, checklist: next });
  };

  const concluir = () => {
    salvar.mutate({ aula_id: aula.id, concluida: true, checklist }, {
      onSuccess: () => toast.success("Aula concluída!"),
    });
  };

  return (
    <ModulePage
      title={aula.titulo}
      description={aula.resumo || "Aula do onboarding"}
      icon={GraduationCap}
      headerAction={
        <div className="flex items-center gap-2">
          {concluida && <Badge className="bg-emerald-600 hover:bg-emerald-600">concluída</Badge>}
          <Button variant="outline" asChild><Link to="/onboarding"><ArrowLeft size={14} className="mr-1" /> Trilha</Link></Button>
        </div>
      }
    >
      {aula.status === "a_validar" && (
        <div className="flex items-start gap-2 p-3 rounded-xl border border-amber-500/40 bg-amber-500/5 text-sm">
          <AlertTriangle size={16} className="text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-medium text-amber-700">Conteúdo pendente de validação</p>
            {aula.pendencias && <p className="text-muted-foreground">{aula.pendencias}</p>}
          </div>
        </div>
      )}

      <MiniFluxo
        anteriorLabel={aula.fluxo_anterior_label}
        anteriorSlug={aula.fluxo_anterior_slug}
        atual={aula.titulo}
        proximaLabel={aula.fluxo_proxima_label}
        proximaSlug={aula.fluxo_proxima_slug}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {blocos.map((b) => (
          <BlocoAula key={b.id} bloco={b} checklist={checklist} onToggleChecklist={toggleChecklist} />
        ))}
      </div>

      {decisoes.length > 0 && (
        <div className="space-y-3">
          <h2 className="font-display font-semibold">Decisões deste fluxo</h2>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {decisoes.map((d) => <DecisaoCard key={d.id} decisao={d} />)}
          </div>
        </div>
      )}

      {exercicios.length > 0 && (
        <div className="space-y-3">
          <h2 className="font-display font-semibold">Exercício de situação</h2>
          {exercicios.map((ex) => {
            const escolhida = respExercicio[ex.id];
            return (
              <Card key={ex.id}>
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <Lightbulb size={16} className="text-primary" /> {ex.enunciado}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {(ex.opcoes || []).map((op, i) => {
                    const respondido = escolhida !== undefined;
                    const correta = respondido && i === ex.correta;
                    const errada = respondido && escolhida === i && i !== ex.correta;
                    return (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setRespExercicio((r) => ({ ...r, [ex.id]: i }))}
                        className={`w-full text-left text-sm px-3 py-2 rounded-lg border ${
                          correta ? "border-emerald-500 bg-emerald-500/10"
                          : errada ? "border-destructive bg-destructive/10"
                          : "border-border hover:bg-muted/60"
                        }`}
                      >
                        {op}
                      </button>
                    );
                  })}
                  {escolhida !== undefined && ex.explicacao && (
                    <p className="text-xs text-muted-foreground border-l-2 border-primary/40 pl-2">{ex.explicacao}</p>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {ultimaDoModulo && <QuizModulo moduloId={aula.modulo_id} />}

      <div className="flex flex-wrap items-center gap-2 pt-2">
        {!concluida && (
          <Button onClick={concluir} disabled={salvar.isPending}>
            <CheckCircle2 size={16} className="mr-1" /> Marcar aula como concluída
          </Button>
        )}
        {proximaAula && (
          <Button variant="outline" asChild>
            <Link to={`/onboarding/aula/${proximaAula.slug}`}>Próxima aula: {proximaAula.titulo}</Link>
          </Button>
        )}
      </div>
    </ModulePage>
  );
}
