import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Copy, ExternalLink, Users, Star, MessageSquare, ThumbsUp } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { calcularNps, contarPor, media } from "@/lib/satisfacao/opcoes";

const LINK = "https://intranetscd.lovable.app/satisfacao";
const TONS = ["hsl(var(--primary))", "hsl(var(--primary) / 0.8)", "hsl(var(--primary) / 0.65)", "hsl(var(--primary) / 0.5)", "hsl(var(--primary) / 0.38)", "hsl(var(--primary) / 0.28)", "hsl(var(--primary) / 0.2)", "hsl(var(--muted-foreground) / 0.4)"];

function Kpi({ icon, rotulo, valor, sub }: { icon: React.ReactNode; rotulo: string; valor: string; sub?: string }) {
  return (
    <Card className="rounded-2xl"><CardContent className="p-4">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">{icon}{rotulo}</div>
      <p className="mt-1 text-2xl font-bold text-foreground">{valor}</p>
      {sub && <p className="text-[11px] text-muted-foreground">{sub}</p>}
    </CardContent></Card>
  );
}

export default function AbaSatisfacao() {
  const { data = [], isLoading, error } = useQuery({
    queryKey: ["satisfacao-respostas"],
    queryFn: async () => {
      const { data, error } = await supabase.from("satisfacao_respostas").select("*").order("created_at", { ascending: false }).limit(5000);
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 5 * 60_000,
  });

  const est = useMemo(() => {
    const col = (k: "nota_atendimento" | "nota_comunicacao" | "nota_geral" | "nota_indicaria") => data.map((d) => d[k]);
    const dist = Array.from({ length: 11 }, (_, n) => ({ nota: String(n), total: data.filter((d) => d.nota_geral === n).length }));
    return {
      atend: media(col("nota_atendimento")), com: media(col("nota_comunicacao")), geral: media(col("nota_geral")),
      ind: media(col("nota_indicaria")), nps: calcularNps(col("nota_indicaria")),
      origem: contarPor(data.map((d) => d.como_conheceu)), motivos: contarPor(data.flatMap((d) => d.motivos ?? [])),
      areas: contarPor(data.map((d) => d.area_juridica)), indicadores: contarPor(data.map((d) => d.quem_indicou?.trim() ?? "")).slice(0, 8), dist,
    };
  }, [data]);

  const fmt = (n: number | null) => (n === null ? "—" : n.toLocaleString("pt-BR"));
  const copiar = () => { navigator.clipboard.writeText(LINK); toast.success("Link copiado"); };

  return (
    <div className="space-y-5">
      <Card className="rounded-2xl"><CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="font-semibold text-foreground">Link público da Pesquisa de Satisfação</p>
          <p className="truncate text-sm text-primary">{LINK}</p>
          <p className="text-xs text-muted-foreground">O cliente responde sem login. No final aparece o botão “Avaliar nosso escritório no Google” com o link das Configurações.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={copiar}><Copy className="mr-1.5 h-3.5 w-3.5" />Copiar</Button>
          <Button variant="outline" size="sm" asChild><a href="/satisfacao" target="_blank" rel="noreferrer"><ExternalLink className="mr-1.5 h-3.5 w-3.5" />Abrir</a></Button>
        </div>
      </CardContent></Card>

      {isLoading ? <Skeleton className="h-40 w-full rounded-2xl" /> : error ? (
        <Card className="rounded-2xl"><CardContent className="py-10 text-center text-sm text-muted-foreground">Somente administradores podem ver as respostas da pesquisa.</CardContent></Card>
      ) : data.length === 0 ? (
        <Card className="rounded-2xl"><CardContent className="py-10 text-center text-sm text-muted-foreground">Ainda não há respostas. Compartilhe o link acima com seus clientes.</CardContent></Card>
      ) : (<>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <Kpi icon={<Users className="h-3.5 w-3.5" />} rotulo="Respostas" valor={String(data.length)} />
          <Kpi icon={<Star className="h-3.5 w-3.5" />} rotulo="Satisfação geral" valor={fmt(est.geral)} sub="média de 0 a 10" />
          <Kpi icon={<ThumbsUp className="h-3.5 w-3.5" />} rotulo="Atendimento" valor={fmt(est.atend)} sub="média de 0 a 10" />
          <Kpi icon={<MessageSquare className="h-3.5 w-3.5" />} rotulo="Comunicação" valor={fmt(est.com)} sub="média de 0 a 10" />
          <Kpi icon={<ThumbsUp className="h-3.5 w-3.5" />} rotulo="NPS (indicaria)" valor={est.nps === null ? "—" : String(est.nps)} sub={`média ${fmt(est.ind)} · de −100 a 100`} />
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="rounded-2xl"><CardHeader className="pb-2"><CardTitle className="text-base">Origem dos clientes</CardTitle></CardHeader><CardContent>
            <div className="h-64"><ResponsiveContainer><PieChart>
              <Pie data={est.origem} dataKey="total" nameKey="nome" innerRadius={55} outerRadius={90} paddingAngle={2}>
                {est.origem.map((_, i) => <Cell key={i} fill={TONS[i % TONS.length]} />)}
              </Pie><Tooltip />
            </PieChart></ResponsiveContainer></div>
            <ul className="mt-2 space-y-1 text-sm">{est.origem.map((o, i) => (
              <li key={o.nome} className="flex items-center justify-between gap-2"><span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: TONS[i % TONS.length] }} />{o.nome}</span><span className="text-muted-foreground">{o.total} · {Math.round((o.total / data.length) * 100)}%</span></li>
            ))}</ul>
          </CardContent></Card>

          <Card className="rounded-2xl"><CardHeader className="pb-2"><CardTitle className="text-base">Distribuição da satisfação geral</CardTitle></CardHeader><CardContent>
            <div className="h-64"><ResponsiveContainer><BarChart data={est.dist}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" /><XAxis dataKey="nota" tick={{ fontSize: 12 }} /><YAxis allowDecimals={false} tick={{ fontSize: 12 }} width={28} /><Tooltip />
              <Bar dataKey="total" name="Respostas" fill="hsl(var(--primary))" radius={[6, 6, 0, 0]} />
            </BarChart></ResponsiveContainer></div>
          </CardContent></Card>

          {[["Motivos da escolha", est.motivos], ["Áreas atendidas", est.areas]].map(([t, lista]) => (
            <Card key={t as string} className="rounded-2xl"><CardHeader className="pb-2"><CardTitle className="text-base">{t as string}</CardTitle></CardHeader><CardContent>
              <div style={{ height: Math.max(160, (lista as any[]).length * 36) }}><ResponsiveContainer><BarChart data={lista as any[]} layout="vertical" margin={{ left: 8 }}>
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12 }} /><YAxis type="category" dataKey="nome" width={150} tick={{ fontSize: 11 }} /><Tooltip />
                <Bar dataKey="total" name="Respostas" fill="hsl(var(--primary))" radius={[0, 6, 6, 0]} />
              </BarChart></ResponsiveContainer></div>
            </CardContent></Card>
          ))}
        </div>

        {est.indicadores.length > 0 && (
          <Card className="rounded-2xl"><CardHeader className="pb-2"><CardTitle className="text-base">Quem mais indicou</CardTitle></CardHeader><CardContent className="flex flex-wrap gap-2">
            {est.indicadores.map((i) => <Badge key={i.nome} variant="outline">{i.nome} · {i.total}</Badge>)}
          </CardContent></Card>
        )}

        <Card className="rounded-2xl"><CardHeader className="pb-2"><CardTitle className="text-base">Respostas recentes</CardTitle></CardHeader><CardContent className="divide-y divide-border">
          {data.slice(0, 50).map((d) => (
            <div key={d.id} className="space-y-1 py-3 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-foreground">{d.nome_cliente || "Cliente não identificado"}</span>
                <span className="text-xs text-muted-foreground">{format(new Date(d.created_at), "dd/MM/yyyy HH:mm")}</span>
                <Badge variant="secondary" className="text-[10px]">Geral {d.nota_geral}</Badge>
                <Badge variant="outline" className="text-[10px]">Indicaria {d.nota_indicaria}</Badge>
              </div>
              <p className="text-xs text-muted-foreground">{d.como_conheceu}{d.quem_indicou ? ` (${d.quem_indicou})` : ""} · {d.area_juridica} · Atendimento {d.nota_atendimento} · Comunicação {d.nota_comunicacao}</p>
              {d.sugestoes && <p className="text-foreground">“{d.sugestoes}”</p>}
            </div>
          ))}
        </CardContent></Card>
      </>)}
    </div>
  );
}
