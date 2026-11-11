import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Star, MousePointerClick, MessageSquare, ClipboardList } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { format, subDays, startOfDay } from "date-fns";

type Resposta = {
  id: string;
  formulario_id: string;
  nota_media: number | null;
  created_at: string;
};

const PERIODOS = [
  { v: "7", label: "Últimos 7 dias" },
  { v: "30", label: "Últimos 30 dias" },
  { v: "90", label: "Últimos 90 dias" },
  { v: "__all__", label: "Todo o período" },
];

export default function AbaPainel() {
  const [periodo, setPeriodo] = useState("30");
  const [formularioId, setFormularioId] = useState("__all__");

  const { data: formularios = [] } = useQuery({
    queryKey: ["avaliacao-formularios-lista"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("avaliacao_formularios")
        .select("id, titulo")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const desde = periodo === "__all__" ? null : startOfDay(subDays(new Date(), Number(periodo))).toISOString();

  const { data: respostas = [], isLoading } = useQuery({
    queryKey: ["avaliacao-painel-respostas", periodo, formularioId],
    queryFn: async () => {
      let q = supabase
        .from("avaliacao_respostas")
        .select("id, formulario_id, nota_media, created_at")
        .order("created_at", { ascending: true });
      if (desde) q = q.gte("created_at", desde);
      if (formularioId !== "__all__") q = q.eq("formulario_id", formularioId);
      const { data, error } = await q;
      if (error) throw error;
      return data as Resposta[];
    },
  });

  const { data: eventos = [] } = useQuery({
    queryKey: ["avaliacao-painel-eventos", periodo, formularioId],
    queryFn: async () => {
      let q = supabase.from("avaliacao_eventos").select("id, tipo, created_at");
      if (desde) q = q.gte("created_at", desde);
      if (formularioId !== "__all__") q = q.eq("formulario_id", formularioId);
      const { data, error } = await q;
      if (error) throw error;
      return data;
    },
  });

  const stats = useMemo(() => {
    const comNota = respostas.filter((r) => r.nota_media != null);
    const media = comNota.length
      ? comNota.reduce((a, r) => a + Number(r.nota_media), 0) / comNota.length
      : 0;
    const distribuicao = [1, 2, 3, 4, 5].map((n) => ({
      nota: `${n}★`,
      total: comNota.filter((r) => Math.round(Number(r.nota_media)) === n).length,
    }));
    const porDia = new Map<string, number>();
    for (const r of respostas) {
      const dia = format(new Date(r.created_at), "dd/MM");
      porDia.set(dia, (porDia.get(dia) ?? 0) + 1);
    }
    const evolucao = Array.from(porDia.entries()).map(([dia, total]) => ({ dia, total }));
    const cliquesGoogle = eventos.filter((e) => e.tipo === "google_click").length;
    return { media, distribuicao, evolucao, cliquesGoogle };
  }, [respostas, eventos]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-3">
        <Select value={periodo} onValueChange={setPeriodo}>
          <SelectTrigger className="w-[180px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PERIODOS.map((p) => (
              <SelectItem key={p.v} value={p.v}>
                {p.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={formularioId} onValueChange={setFormularioId}>
          <SelectTrigger className="w-[240px]">
            <SelectValue placeholder="Todos os formulários" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">Todos os formulários</SelectItem>
            {formularios.map((f) => (
              <SelectItem key={f.id} value={f.id}>
                {f.titulo}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="rounded-2xl">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Respostas recebidas</CardTitle>
            <ClipboardList className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{isLoading ? "…" : respostas.length}</p>
          </CardContent>
        </Card>
        <Card className="rounded-2xl">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Nota média</CardTitle>
            <Star className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{stats.media ? stats.media.toFixed(1) : "—"}</p>
          </CardContent>
        </Card>
        <Card className="rounded-2xl">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Cliques no Google</CardTitle>
            <MousePointerClick className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{stats.cliquesGoogle}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Cliques no botão, não avaliações publicadas
            </p>
          </CardContent>
        </Card>
        <Card className="rounded-2xl">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Formulários ativos</CardTitle>
            <MessageSquare className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{formularios.length}</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="rounded-2xl">
          <CardHeader>
            <CardTitle className="text-base">Distribuição das notas</CardTitle>
          </CardHeader>
          <CardContent className="h-64">
            {respostas.length === 0 ? (
              <p className="pt-16 text-center text-sm text-muted-foreground">
                Nenhuma resposta no período selecionado.
              </p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.distribuicao}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="nota" />
                  <YAxis allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="total" fill="hsl(var(--primary))" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
        <Card className="rounded-2xl">
          <CardHeader>
            <CardTitle className="text-base">Evolução das respostas</CardTitle>
          </CardHeader>
          <CardContent className="h-64">
            {stats.evolucao.length === 0 ? (
              <p className="pt-16 text-center text-sm text-muted-foreground">
                Nenhuma resposta no período selecionado.
              </p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={stats.evolucao}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="dia" />
                  <YAxis allowDecimals={false} />
                  <Tooltip />
                  <Line type="monotone" dataKey="total" stroke="hsl(var(--primary))" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
