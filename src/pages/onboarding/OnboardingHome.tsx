import { useMemo } from "react";
import { Link } from "react-router-dom";
import ModulePage from "@/components/layout/ModulePage";
import { GraduationCap, PlayCircle, CheckCircle2, Lock, ArrowRight } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useObModulos, useObAulas, useObProgresso, useObTrilhas, useObTrilhaModulos, useObMinhasAtribuicoes,
} from "@/hooks/useOnboarding";

export default function OnboardingHome() {
  const { data: modulos, isLoading } = useObModulos();
  const { data: aulas } = useObAulas();
  const { data: progresso } = useObProgresso();
  const { data: trilhas } = useObTrilhas();
  const { data: trilhaModulos } = useObTrilhaModulos();
  const { data: atribuicoes } = useObMinhasAtribuicoes();

  const concluidas = useMemo(
    () => new Set((progresso || []).filter((p) => p.concluida).map((p) => p.aula_id)),
    [progresso],
  );

  const minhasTrilhas = useMemo(() => {
    if (!trilhas) return [];
    const ids = new Set((atribuicoes || []).map((a) => a.trilha_id));
    return trilhas.filter((t) => t.nucleo_comum || ids.has(t.id));
  }, [trilhas, atribuicoes]);

  const modulosDaTrilha = (trilhaId: string) => {
    const ids = (trilhaModulos || []).filter((tm) => tm.trilha_id === trilhaId).map((tm) => tm.modulo_id);
    return (modulos || []).filter((m) => ids.includes(m.id));
  };

  const aulasDoModulo = (moduloId: string) =>
    (aulas || []).filter((a) => a.modulo_id === moduloId && a.publicado);

  const todasAulasMinhas = useMemo(() => {
    const out: { slug: string; titulo: string }[] = [];
    minhasTrilhas.forEach((t) =>
      modulosDaTrilha(t.id).forEach((m) => aulasDoModulo(m.id).forEach((a) => out.push({ slug: a.slug, titulo: a.titulo }))),
    );
    return out;
  }, [minhasTrilhas, modulos, aulas, trilhaModulos]);

  const proxima = todasAulasMinhas.find((a) => {
    const aula = (aulas || []).find((x) => x.slug === a.slug);
    return aula && !concluidas.has(aula.id);
  });

  const totalAulas = todasAulasMinhas.length;
  const feitas = todasAulasMinhas.filter((a) => {
    const aula = (aulas || []).find((x) => x.slug === a.slug);
    return aula && concluidas.has(aula.id);
  }).length;
  const pct = totalAulas ? Math.round((feitas / totalAulas) * 100) : 0;

  return (
    <ModulePage
      title="Onboarding"
      description="Aprenda como o escritório funciona, setor por setor, no seu ritmo"
      icon={GraduationCap}
      headerAction={
        <Button variant="outline" asChild>
          <Link to="/onboarding/fluxos">Ver todos os fluxos <ArrowRight size={14} className="ml-1" /></Link>
        </Button>
      }
    >
      <Card className="bg-primary/5 border-primary/20">
        <CardContent className="pt-6 flex flex-col md:flex-row md:items-center gap-4">
          <div className="flex-1">
            <p className="text-sm text-muted-foreground">Seu progresso</p>
            <p className="text-2xl font-bold">{feitas} de {totalAulas} aulas concluídas</p>
            <Progress value={pct} className="mt-2 max-w-md" />
          </div>
          {proxima && (
            <Button asChild size="lg">
              <Link to={`/onboarding/aula/${proxima.slug}`}>
                <PlayCircle size={18} className="mr-2" />
                {feitas === 0 ? "Começar" : "Continuar de onde parei"}
              </Link>
            </Button>
          )}
        </CardContent>
      </Card>

      {isLoading ? (
        <div className="space-y-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-28 w-full" />)}</div>
      ) : (
        <div className="space-y-6">
          {minhasTrilhas.map((t) => (
            <div key={t.id} className="space-y-3">
              <div className="flex items-center gap-2">
                <h2 className="font-display font-semibold text-lg">{t.nome}</h2>
                {t.nucleo_comum && <Badge variant="secondary">obrigatório para todos</Badge>}
              </div>
              {t.descricao && <p className="text-sm text-muted-foreground -mt-2">{t.descricao}</p>}
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {modulosDaTrilha(t.id).map((m) => {
                  const lista = aulasDoModulo(m.id);
                  const done = lista.filter((a) => concluidas.has(a.id)).length;
                  const disponivel = m.publicado && lista.length > 0;
                  return (
                    <Card key={m.id} className={disponivel ? "" : "opacity-70"}>
                      <CardHeader className="pb-2">
                        <CardTitle className="text-sm flex items-start justify-between gap-2">
                          <span>{m.titulo}</span>
                          {!disponivel ? (
                            <Lock size={14} className="text-muted-foreground shrink-0 mt-0.5" />
                          ) : done === lista.length ? (
                            <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
                          ) : null}
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-2">
                        {m.descricao && <p className="text-xs text-muted-foreground">{m.descricao}</p>}
                        {disponivel ? (
                          <>
                            <p className="text-xs text-muted-foreground">{done}/{lista.length} aulas</p>
                            <div className="space-y-1">
                              {lista.map((a) => (
                                <Link
                                  key={a.id}
                                  to={`/onboarding/aula/${a.slug}`}
                                  className="flex items-center gap-2 text-sm px-2 py-1.5 rounded-lg hover:bg-muted"
                                >
                                  {concluidas.has(a.id) ? (
                                    <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
                                  ) : (
                                    <PlayCircle size={14} className="text-primary shrink-0" />
                                  )}
                                  <span className="truncate">{a.titulo}</span>
                                </Link>
                              ))}
                            </div>
                          </>
                        ) : (
                          <Badge variant="outline" className="text-[10px] border-amber-500 text-amber-600">
                            aguardando validação do escritório
                          </Badge>
                        )}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </ModulePage>
  );
}
