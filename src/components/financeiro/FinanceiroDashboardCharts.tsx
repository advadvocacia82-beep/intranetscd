// Gráficos enriquecidos para o Dashboard Financeiro.
// 4 widgets: Receitas por Subtipo (pizza), Despesas por Categoria (barras),
// Top 10 Clientes (barras horizontais), Comparativo Mensal (linha 12 meses).

import { useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PieChart as PieIcon, BarChart3, Users, TrendingUp } from "lucide-react";
import {
  ResponsiveContainer, PieChart, Pie, Cell,
  BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend,
  LineChart, Line,
} from "recharts";
import { format, subMonths, startOfMonth, endOfMonth } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  type FinLancamento,
  SUBTIPO_RECEITA_LABELS,
  SUBTIPO_DESPESA_LABELS,
} from "@/hooks/useFinanceiroLocal";

const COLORS_RECEITA = [
  "hsl(160, 60%, 45%)", "hsl(170, 60%, 50%)", "hsl(180, 60%, 45%)",
  "hsl(150, 55%, 50%)", "hsl(190, 60%, 50%)", "hsl(140, 55%, 45%)",
  "hsl(200, 60%, 50%)", "hsl(130, 55%, 50%)", "hsl(210, 60%, 50%)",
];

const COLORS_DESPESA = [
  "hsl(0, 72%, 55%)", "hsl(15, 75%, 55%)", "hsl(30, 80%, 55%)",
  "hsl(345, 70%, 55%)", "hsl(45, 80%, 55%)", "hsl(330, 65%, 55%)",
  "hsl(60, 70%, 50%)", "hsl(315, 60%, 55%)", "hsl(75, 65%, 50%)",
];

function formatBRL(v: number) {
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

interface Props {
  lancamentos: FinLancamento[];
  isLoading?: boolean;
}

export function FinanceiroDashboardCharts({ lancamentos, isLoading }: Props) {
  // Receitas por subtipo
  const receitasPorSubtipo = useMemo(() => {
    const map = new Map<string, number>();
    for (const l of lancamentos) {
      if (l.tipo !== "receita") continue;
      if (l.status === "cancelado") continue;
      const key = l.subtipo_receita || "outros";
      map.set(key, (map.get(key) || 0) + Number(l.valor || 0));
    }
    return Array.from(map.entries())
      .map(([k, v]) => ({ name: SUBTIPO_RECEITA_LABELS[k as keyof typeof SUBTIPO_RECEITA_LABELS] || "Outros", value: v }))
      .sort((a, b) => b.value - a.value);
  }, [lancamentos]);

  // Despesas por subtipo
  const despesasPorSubtipo = useMemo(() => {
    const map = new Map<string, number>();
    for (const l of lancamentos) {
      if (l.tipo !== "despesa") continue;
      if (l.status === "cancelado") continue;
      // Não incluir sigilosos no gráfico se usuário não tem permissão de ver
      // (o RLS já filtra na query — se chegou aqui, ele pode ver)
      const key = l.subtipo_despesa || "operacional";
      map.set(key, (map.get(key) || 0) + Number(l.valor || 0));
    }
    return Array.from(map.entries())
      .map(([k, v]) => ({ name: SUBTIPO_DESPESA_LABELS[k as keyof typeof SUBTIPO_DESPESA_LABELS] || "Outros", value: v }))
      .sort((a, b) => b.value - a.value);
  }, [lancamentos]);

  // Top 10 clientes (somatório de receitas)
  const topClientes = useMemo(() => {
    const map = new Map<string, number>();
    for (const l of lancamentos) {
      if (l.tipo !== "receita") continue;
      if (!l.cliente_nome) continue;
      const key = l.cliente_nome.toUpperCase().trim();
      map.set(key, (map.get(key) || 0) + Number(l.valor || 0));
    }
    return Array.from(map.entries())
      .map(([k, v]) => ({ name: k.length > 30 ? k.slice(0, 28) + "…" : k, value: v }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 10);
  }, [lancamentos]);

  // Comparativo mensal — últimos 12 meses
  const comparativoMensal = useMemo(() => {
    const buckets: Record<string, { mes: string; receitas: number; despesas: number; saldo: number }> = {};
    const hoje = new Date();
    for (let i = 11; i >= 0; i--) {
      const d = subMonths(hoje, i);
      const key = format(d, "yyyy-MM");
      buckets[key] = {
        mes: format(d, "MMM/yy", { locale: ptBR }),
        receitas: 0,
        despesas: 0,
        saldo: 0,
      };
    }
    for (const l of lancamentos) {
      const dataRef = l.data_pagamento || l.data_vencimento;
      if (!dataRef) continue;
      const key = dataRef.slice(0, 7);
      if (!buckets[key]) continue;
      if (l.status === "cancelado") continue;
      const v = Number(l.valor || 0);
      if (l.tipo === "receita") buckets[key].receitas += v;
      else buckets[key].despesas += v;
      buckets[key].saldo = buckets[key].receitas - buckets[key].despesas;
    }
    return Object.values(buckets);
  }, [lancamentos]);

  // KPIs por subtipo de receita (cards)
  const kpisPorSubtipo = useMemo(() => {
    const out: { label: string; valor: number; key: string }[] = [];
    for (const [k, label] of Object.entries(SUBTIPO_RECEITA_LABELS)) {
      const valor = lancamentos
        .filter((l) => l.tipo === "receita" && l.subtipo_receita === k && l.status !== "cancelado")
        .reduce((s, l) => s + Number(l.valor || 0), 0);
      if (valor > 0) out.push({ label, valor, key: k });
    }
    return out.sort((a, b) => b.valor - a.valor);
  }, [lancamentos]);

  if (isLoading) {
    return <div className="text-sm text-muted-foreground">Carregando gráficos…</div>;
  }

  return (
    <div className="space-y-4">
      {/* KPIs por subtipo de receita */}
      {kpisPorSubtipo.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold mb-2 flex items-center gap-2 text-muted-foreground">
            <TrendingUp className="w-4 h-4" />
            Receitas por Tipo no Período
          </h3>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-2">
            {kpisPorSubtipo.map((k) => (
              <Card key={k.key}>
                <CardContent className="p-3">
                  <div className="text-xs text-muted-foreground">{k.label}</div>
                  <div className="text-base font-semibold text-emerald-600 dark:text-emerald-400">
                    {formatBRL(k.valor)}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Receitas por subtipo (pizza) */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <PieIcon className="w-4 h-4" />
              Receitas por Tipo
            </CardTitle>
          </CardHeader>
          <CardContent>
            {receitasPorSubtipo.length === 0 ? (
              <div className="h-[260px] flex items-center justify-center text-sm text-muted-foreground">
                Sem receitas no período
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={260}>
                <PieChart>
                  <Pie
                    data={receitasPorSubtipo}
                    cx="50%"
                    cy="50%"
                    outerRadius={80}
                    dataKey="value"
                    label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                    labelLine={false}
                  >
                    {receitasPorSubtipo.map((_, i) => (
                      <Cell key={i} fill={COLORS_RECEITA[i % COLORS_RECEITA.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v: number) => formatBRL(v)} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Despesas por subtipo (barras horizontais) */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <BarChart3 className="w-4 h-4" />
              Despesas por Tipo
            </CardTitle>
          </CardHeader>
          <CardContent>
            {despesasPorSubtipo.length === 0 ? (
              <div className="h-[260px] flex items-center justify-center text-sm text-muted-foreground">
                Sem despesas no período
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={despesasPorSubtipo} layout="vertical" margin={{ left: 80, right: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                  <XAxis type="number" tickFormatter={(v) => `R$ ${(v / 1000).toFixed(0)}k`} />
                  <YAxis type="category" dataKey="name" width={120} fontSize={11} />
                  <Tooltip formatter={(v: number) => formatBRL(v)} />
                  <Bar dataKey="value" radius={[0, 6, 6, 0]}>
                    {despesasPorSubtipo.map((_, i) => (
                      <Cell key={i} fill={COLORS_DESPESA[i % COLORS_DESPESA.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Top 10 clientes */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <Users className="w-4 h-4" />
              Top 10 Clientes (Receitas)
            </CardTitle>
          </CardHeader>
          <CardContent>
            {topClientes.length === 0 ? (
              <div className="h-[280px] flex items-center justify-center text-sm text-muted-foreground">
                Sem receitas atribuídas a clientes no período
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={topClientes} layout="vertical" margin={{ left: 100, right: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                  <XAxis type="number" tickFormatter={(v) => `R$ ${(v / 1000).toFixed(0)}k`} />
                  <YAxis type="category" dataKey="name" width={140} fontSize={10} />
                  <Tooltip formatter={(v: number) => formatBRL(v)} />
                  <Bar dataKey="value" fill="hsl(160, 60%, 45%)" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Comparativo mensal — últimos 12 meses */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <TrendingUp className="w-4 h-4" />
              Comparativo Mensal — 12 meses
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={280}>
              <LineChart data={comparativoMensal} margin={{ left: 8, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                <XAxis dataKey="mes" fontSize={11} />
                <YAxis tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`} fontSize={11} />
                <Tooltip formatter={(v: number) => formatBRL(v)} />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                <Line type="monotone" dataKey="receitas" name="Receitas" stroke="hsl(160, 60%, 45%)" strokeWidth={2} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="despesas" name="Despesas" stroke="hsl(0, 72%, 55%)" strokeWidth={2} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="saldo" name="Saldo" stroke="hsl(220, 70%, 55%)" strokeWidth={2} strokeDasharray="5 5" dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
