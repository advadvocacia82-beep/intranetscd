import { useMemo } from "react";
import { Link } from "react-router-dom";
import ModulePage from "@/components/layout/ModulePage";
import { Users2, Network, GraduationCap, Cake, BookOpen, CheckCircle2, ListTodo } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useColaboradores } from "@/hooks/useRH";
import { getMonth, getDate } from "date-fns";

interface TarefaRow { responsible_name: string | null; done: boolean | null; raw: any }

export default function RHEquipe() {
  const { data: colaboradores, isLoading } = useColaboradores();

  const { data: tarefas } = useQuery({
    queryKey: ["rh-equipe-tarefas"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("advbox_tasks")
        .select("responsible_name, done, raw")
        .limit(5000);
      if (error) throw error;
      return (data ?? []) as TarefaRow[];
    },
  });

  const ativos = useMemo(() => (colaboradores ?? []).filter((c) => c.status === "ativo"), [colaboradores]);

  const setores = useMemo(() => {
    const map = new Map<string, typeof ativos>();
    ativos.forEach((c) => {
      const key = c.setor?.trim() || "Sem setor";
      map.set(key, [...(map.get(key) ?? []), c]);
    });
    return Array.from(map.entries()).sort((a, b) => b[1].length - a[1].length);
  }, [ativos]);

  // Produtividade por pessoa: o ADVBOX entrega os responsáveis em raw.users[]
  // (user_id + name). Usamos o advbox_user_id como chave principal e o nome como reserva.
  const produtividade = useMemo(() => {
    const byId = new Map<number, { total: number; done: number }>();
    const byNome = new Map<string, { total: number; done: number }>();
    const bump = (map: Map<any, { total: number; done: number }>, key: any, done: boolean) => {
      const cur = map.get(key) ?? { total: 0, done: 0 };
      cur.total++;
      if (done) cur.done++;
      map.set(key, cur);
    };
    (tarefas ?? []).forEach((t) => {
      const users: any[] = Array.isArray(t.raw?.users) ? t.raw.users : [];
      const doneTask = !!t.done;
      if (users.length > 0) {
        users.forEach((u) => {
          const uid = Number(u?.user_id ?? u?.id);
          const concluida = doneTask || !!u?.completed;
          if (Number.isFinite(uid) && uid > 0) bump(byId, uid, concluida);
          const nome = String(u?.name ?? "").trim().toLowerCase();
          if (nome) bump(byNome, nome, concluida);
        });
        return;
      }
      const nome = (t.responsible_name || "").trim().toLowerCase();
      if (nome) bump(byNome, nome, doneTask);
    });
    return { byId, byNome };
  }, [tarefas]);

  const statsSetor = (membros: typeof ativos) => {
    let total = 0, done = 0;
    membros.forEach((m) => {
      const s =
        (m.advbox_user_id ? produtividade.byId.get(Number(m.advbox_user_id)) : undefined) ??
        produtividade.byNome.get(m.nome.trim().toLowerCase());
      if (s) { total += s.total; done += s.done; }
    });
    return { total, done, pct: total ? Math.round((done / total) * 100) : 0 };
  };


  const hoje = new Date();
  const aniversariantesMes = ativos.filter((c) => c.data_nascimento && getMonth(new Date(c.data_nascimento)) === getMonth(hoje));
  const emFerias = (colaboradores ?? []).filter((c) => c.status === "ferias").length;
  const geral = statsSetor(ativos);

  const kpis = [
    { icon: Users2, label: "Colaboradores ativos", value: ativos.length, to: "/rh/colaboradores" },
    { icon: Cake, label: "Aniversariantes do mês", value: aniversariantesMes.length, to: "/rh/aniversarios" },
    { icon: ListTodo, label: "Tarefas concluídas", value: `${geral.pct}%`, to: "/juridico/tarefas" },
    { icon: Network, label: "Setores", value: setores.length, to: "/rh/organograma" },
  ];

  const initials = (n: string) => n.split(" ").map((x) => x[0]).slice(0, 2).join("").toUpperCase();

  return (
    <ModulePage title="Equipe" description="Visão por setor com indicadores de produtividade" icon={Users2}>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((k) => (
          <Link key={k.label} to={k.to}>
            <Card className="hover:shadow-md transition-shadow h-full">
              <CardContent className="pt-6">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-primary/10 text-primary"><k.icon size={18} /></div>
                  <div>
                    <p className="text-xs text-muted-foreground">{k.label}</p>
                    <p className="text-2xl font-bold tabular-nums">{isLoading ? <Skeleton className="h-7 w-10" /> : k.value}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {setores.map(([setor, membros]) => {
          const s = statsSetor(membros);
          return (
            <Card key={setor}>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">{setor}</CardTitle>
                  <Badge variant="secondary" className="text-xs">{membros.length} pessoa(s)</Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-muted-foreground flex items-center gap-1"><CheckCircle2 size={12} /> Tarefas concluídas</span>
                    <span className="tabular-nums">{s.done}/{s.total} · {s.pct}%</span>
                  </div>
                  <Progress value={s.pct} />
                </div>
                <div className="flex flex-wrap gap-2">
                  {membros.map((m) => (
                    <div key={m.id} className="flex items-center gap-2 border rounded-lg px-2 py-1">
                      <Avatar className="h-6 w-6"><AvatarFallback className="bg-primary text-primary-foreground text-[10px]">{initials(m.nome)}</AvatarFallback></Avatar>
                      <span className="text-xs">{m.nome.split(" ")[0]}</span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          );
        })}
        {!isLoading && setores.length === 0 && (
          <p className="text-muted-foreground col-span-full text-center py-12">
            Sincronize os colaboradores com o ADVBOX para ver a equipe por setor.
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          { icon: BookOpen, label: "Diretório interno", to: "/rh/diretorio" },
          { icon: GraduationCap, label: "Treinamentos", to: "/rh/treinamentos" },
          { icon: Cake, label: "Férias e ausências", to: "/rh/ferias-ausencias", extra: `${emFerias} em férias` },
        ].map((l) => (
          <Link key={l.to} to={l.to}>
            <Card className="hover:shadow-md transition-shadow">
              <CardContent className="py-4 flex items-center gap-3">
                <l.icon size={18} className="text-primary" />
                <span className="text-sm font-medium">{l.label}</span>
                {l.extra && <Badge variant="outline" className="ml-auto text-xs">{l.extra}</Badge>}
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </ModulePage>
  );
}
