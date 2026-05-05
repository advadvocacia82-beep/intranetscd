import { Users2, Network, GraduationCap, Cake, Award } from "lucide-react";
import { Link } from "react-router-dom";
import ModulePage from "@/components/layout/ModulePage";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { format, isThisWeek } from "date-fns";
import { ptBR } from "date-fns/locale";

// Onda 4 — Dashboard agregador do RH
export default function RHEquipe() {
  const { data, isLoading } = useQuery({
    queryKey: ["rh-equipe-overview"],
    queryFn: async () => {
      const [colab, avals, treinos] = await Promise.all([
        supabase.from("profiles").select("id,full_name,birth_date,join_date,avatar_url,approved").eq("approved", true),
        supabase.from("avaliacao_desempenho_ciclos" as any).select("id,nome,status,created_at").order("created_at", { ascending: false }).limit(5),
        supabase.from("treinamentos" as any).select("id,titulo,status").eq("status", "em_andamento").limit(10),
      ]);
      return { colab: colab.data ?? [], avals: (avals as any).data ?? [], treinos: (treinos as any).data ?? [] };
    },
  });

  const aniversariantes = (data?.colab ?? []).filter((c: any) => {
    if (!c.birth_date) return false;
    const d = new Date(c.birth_date);
    const thisYear = new Date(new Date().getFullYear(), d.getMonth(), d.getDate());
    return isThisWeek(thisYear, { weekStartsOn: 1 });
  });

  const kpis = [
    { icon: Users2, label: "Colaboradores ativos", value: data?.colab.length ?? 0, to: "/rh/colaboradores" },
    { icon: Network, label: "Organograma", value: "Ver", to: "/rh/organograma" },
    { icon: Award, label: "Ciclos de avaliação", value: data?.avals.length ?? 0, to: "/rh/avaliacao-desempenho" },
    { icon: GraduationCap, label: "Treinamentos ativos", value: data?.treinos.length ?? 0, to: "/rh/treinamentos" },
  ];

  return (
    <ModulePage title="Equipe" description="Visão consolidada de RH" icon={Users2}>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {kpis.map(k => (
          <Link key={k.label} to={k.to}>
            <Card className="hover:shadow-md transition-shadow">
              <CardContent className="p-4 flex items-center gap-3">
                <div className="p-2 rounded-lg bg-primary/10 text-primary"><k.icon size={20} /></div>
                <div><p className="text-xs text-muted-foreground">{k.label}</p><p className="text-xl font-bold">{k.value}</p></div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><Cake className="w-4 h-4" />Aniversariantes da semana</CardTitle></CardHeader>
          <CardContent>
            {isLoading ? <Skeleton className="h-32 w-full" /> : !aniversariantes.length ? (
              <p className="text-sm text-muted-foreground">Nenhum aniversário esta semana.</p>
            ) : (
              <ul className="space-y-2">
                {aniversariantes.map((a: any) => (
                  <li key={a.id} className="flex items-center justify-between text-sm">
                    <span>{a.full_name}</span>
                    <Badge variant="secondary">{format(new Date(a.birth_date), "dd/MM", { locale: ptBR })}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Últimas avaliações</CardTitle></CardHeader>
          <CardContent>
            {isLoading ? <Skeleton className="h-32 w-full" /> : !data?.avals.length ? (
              <p className="text-sm text-muted-foreground">Sem ciclos cadastrados.</p>
            ) : (
              <ul className="space-y-2">
                {data.avals.map((a: any) => (
                  <li key={a.id} className="flex items-center justify-between text-sm">
                    <span>{a.nome}</span><Badge variant="outline">{a.status}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </ModulePage>
  );
}
