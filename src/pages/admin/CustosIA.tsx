import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend,
} from "recharts";
import { Coins, AlertTriangle, Activity, TrendingUp, Download, Save } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

const USD_BRL = 5.5;

type UsageRow = {
  id: string;
  edge_function: string;
  model: string | null;
  provider: string | null;
  input_tokens: number;
  output_tokens: number;
  cache_read_tokens: number;
  cache_creation_tokens: number;
  cost_usd: number;
  user_id: string | null;
  agent_id: string | null;
  prompt_preview: string | null;
  status: string;
  event_type: string;
  created_at: string;
};

type BudgetSettings = {
  id: string;
  monthly_limit_usd: number;
  alert_threshold_pct: number;
  auto_block_at_limit: boolean;
  period_start_day: number;
  notification_email: string | null;
};

const fmtUSD = (v: number) => v.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 });
const fmtBRL = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2 });
const fmtInt = (v: number) => v.toLocaleString("pt-BR");
const fmtDate = (iso: string) => new Date(iso).toLocaleString("pt-BR");

function rangeFor(period: string): { start: Date; end: Date } {
  const now = new Date();
  const end = now;
  let start = new Date(now);
  if (period === "7d") start.setDate(now.getDate() - 7);
  else if (period === "30d") start.setDate(now.getDate() - 30);
  else if (period === "90d") start.setDate(now.getDate() - 90);
  else if (period === "mes") start = new Date(now.getFullYear(), now.getMonth(), 1);
  else if (period === "mes_anterior") {
    start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    return { start, end: new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59) };
  }
  return { start, end };
}

export default function CustosIA() {
  const { toast } = useToast();
  const [period, setPeriod] = useState("30d");
  const [modelFilter, setModelFilter] = useState("__all__");
  const [edgeFilter, setEdgeFilter] = useState("__all__");

  const range = useMemo(() => rangeFor(period), [period]);

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["ai-usage-logs", range.start.toISOString(), range.end.toISOString(), modelFilter, edgeFilter],
    queryFn: async () => {
      let q = (supabase as any).from("ai_usage_logs").select("*")
        .gte("created_at", range.start.toISOString())
        .lte("created_at", range.end.toISOString())
        .order("created_at", { ascending: false })
        .limit(5000);
      if (modelFilter !== "__all__") q = q.eq("model", modelFilter);
      if (edgeFilter !== "__all__") q = q.eq("edge_function", edgeFilter);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as UsageRow[];
    },
  });

  const { data: budget, refetch: refetchBudget } = useQuery({
    queryKey: ["ai-budget-settings"],
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("ai_budget_settings").select("*").limit(1).maybeSingle();
      if (error) throw error;
      return data as BudgetSettings | null;
    },
  });

  const [budgetForm, setBudgetForm] = useState<Partial<BudgetSettings>>({});
  const eff = { ...(budget ?? {}), ...budgetForm } as BudgetSettings;

  const kpis = useMemo(() => {
    const now = new Date();
    const startMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    const start7d = now.getTime() - 7 * 86400000;
    const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startYesterday = startToday - 86400000;
    let totalMonth = 0, total7d = 0, totalToday = 0, totalYesterday = 0;
    for (const r of rows) {
      const t = new Date(r.created_at).getTime();
      const c = Number(r.cost_usd) || 0;
      if (t >= startMonth) totalMonth += c;
      if (t >= start7d) total7d += c;
      if (t >= startToday) totalToday += c;
      else if (t >= startYesterday && t < startToday) totalYesterday += c;
    }
    return { totalMonth, total7d, totalToday, totalYesterday };
  }, [rows]);

  const series = useMemo(() => {
    const days = 30;
    const buckets: Record<string, Record<string, number>> = {};
    const labels: string[] = [];
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(); d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      labels.push(key); buckets[key] = {};
    }
    for (const r of rows) {
      const key = (r.created_at || "").slice(0, 10);
      if (!buckets[key]) continue;
      const m = r.model || "outros";
      buckets[key][m] = (buckets[key][m] ?? 0) + (Number(r.cost_usd) || 0);
    }
    const allModels = new Set<string>();
    for (const k of labels) Object.keys(buckets[k]).forEach((m) => allModels.add(m));
    return labels.map((k) => {
      const row: any = { date: k.slice(5) };
      for (const m of allModels) row[m] = +(buckets[k][m] ?? 0).toFixed(4);
      return row;
    });
  }, [rows]);

  const topEdges = useMemo(() => {
    const map: Record<string, { calls: number; cost: number; in: number; out: number; cache_hits: number; cache_total: number }> = {};
    for (const r of rows) {
      const k = r.edge_function;
      if (!map[k]) map[k] = { calls: 0, cost: 0, in: 0, out: 0, cache_hits: 0, cache_total: 0 };
      map[k].calls++;
      map[k].cost += Number(r.cost_usd) || 0;
      map[k].in += r.input_tokens || 0;
      map[k].out += r.output_tokens || 0;
      if (r.event_type === "cache_hit") map[k].cache_hits++;
      if (r.event_type === "cache_hit" || r.event_type === "cache_miss") map[k].cache_total++;
    }
    return Object.entries(map).map(([k, v]) => ({ edge: k, ...v, hit_rate: v.cache_total > 0 ? (v.cache_hits / v.cache_total) * 100 : null }))
      .sort((a, b) => b.cost - a.cost).slice(0, 10);
  }, [rows]);

  const topUsers = useMemo(() => {
    const map: Record<string, { calls: number; cost: number }> = {};
    for (const r of rows) {
      const k = r.user_id || "—";
      if (!map[k]) map[k] = { calls: 0, cost: 0 };
      map[k].calls++; map[k].cost += Number(r.cost_usd) || 0;
    }
    return Object.entries(map).map(([k, v]) => ({ user: k, ...v }))
      .sort((a, b) => b.cost - a.cost).slice(0, 10);
  }, [rows]);

  const topAgents = useMemo(() => {
    const map: Record<string, { calls: number; cost: number }> = {};
    for (const r of rows) {
      const k = r.agent_id || "—";
      if (!map[k]) map[k] = { calls: 0, cost: 0 };
      map[k].calls++; map[k].cost += Number(r.cost_usd) || 0;
    }
    return Object.entries(map).map(([k, v]) => ({ agent: k, ...v }))
      .sort((a, b) => b.cost - a.cost).slice(0, 10);
  }, [rows]);

  const topExpensive = useMemo(() =>
    [...rows].sort((a, b) => Number(b.cost_usd) - Number(a.cost_usd)).slice(0, 20), [rows]);

  const availableModels = useMemo(() => {
    const s = new Set<string>();
    rows.forEach((r) => r.model && s.add(r.model));
    return Array.from(s).sort();
  }, [rows]);

  const availableEdges = useMemo(() => {
    const s = new Set<string>();
    rows.forEach((r) => s.add(r.edge_function));
    return Array.from(s).sort();
  }, [rows]);

  const exportCsv = () => {
    const headers = ["created_at", "edge_function", "model", "provider", "input_tokens", "output_tokens", "cache_read_tokens", "cache_creation_tokens", "cost_usd", "user_id", "agent_id", "event_type", "status"];
    const lines = [headers.join(",")];
    for (const r of rows) {
      lines.push(headers.map((h) => JSON.stringify((r as any)[h] ?? "")).join(","));
    }
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = `custos-ia-${period}.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  const saveBudget = async () => {
    if (!budget) return;
    const patch: any = {
      monthly_limit_usd: eff.monthly_limit_usd,
      alert_threshold_pct: eff.alert_threshold_pct,
      auto_block_at_limit: eff.auto_block_at_limit,
    };
    const { error } = await (supabase as any).from("ai_budget_settings").update(patch).eq("id", budget.id);
    if (error) toast({ title: "Erro ao salvar", description: error.message, variant: "destructive" });
    else { toast({ title: "Orçamento atualizado" }); setBudgetForm({}); refetchBudget(); }
  };

  const pctUsed = eff.monthly_limit_usd > 0 ? (kpis.totalMonth / eff.monthly_limit_usd) * 100 : 0;

  return (
    <div className="container mx-auto p-6 space-y-6">
      <div>
        <h1 className="text-3xl font-bold flex items-center gap-2">
          <Coins className="h-8 w-8 text-primary" />
          Custos de IA
        </h1>
        <p className="text-muted-foreground mt-1">
          Consumo agregado de todas as chamadas a modelos de IA (Anthropic, OpenAI, Google, Perplexity) e gestão de orçamento.
        </p>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-xs text-muted-foreground">Mês atual</CardTitle></CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{fmtUSD(kpis.totalMonth)}</div>
            <div className="text-[11px] text-muted-foreground">{fmtBRL(kpis.totalMonth * USD_BRL)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-xs text-muted-foreground">Últimos 7 dias</CardTitle></CardHeader>
          <CardContent><div className="text-2xl font-bold">{fmtUSD(kpis.total7d)}</div></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-xs text-muted-foreground">Hoje</CardTitle></CardHeader>
          <CardContent><div className="text-2xl font-bold">{fmtUSD(kpis.totalToday)}</div></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-xs text-muted-foreground">Ontem</CardTitle></CardHeader>
          <CardContent><div className="text-2xl font-bold">{fmtUSD(kpis.totalYesterday)}</div></CardContent>
        </Card>
      </div>

      {/* Budget settings */}
      {budget && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <AlertTriangle className="h-4 w-4" />
              Orçamento mensal
              <Badge variant={pctUsed >= 100 ? "destructive" : pctUsed >= eff.alert_threshold_pct ? "secondary" : "outline"}>
                {pctUsed.toFixed(1)}% usado
              </Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
            <div className="space-y-1.5">
              <Label>Limite mensal (USD)</Label>
              <Input type="number" step="1" value={eff.monthly_limit_usd}
                onChange={(e) => setBudgetForm((p) => ({ ...p, monthly_limit_usd: Number(e.target.value) }))} />
            </div>
            <div className="space-y-1.5">
              <Label>Alerta em (%)</Label>
              <Input type="number" step="1" min={1} max={100} value={eff.alert_threshold_pct}
                onChange={(e) => setBudgetForm((p) => ({ ...p, alert_threshold_pct: Number(e.target.value) }))} />
            </div>
            <div className="space-y-1.5 flex flex-col">
              <Label>Bloquear ao atingir 100%</Label>
              <div className="flex items-center gap-2 h-10">
                <Switch checked={!!eff.auto_block_at_limit}
                  onCheckedChange={(v) => setBudgetForm((p) => ({ ...p, auto_block_at_limit: v }))} />
                <span className="text-sm text-muted-foreground">{eff.auto_block_at_limit ? "Ativado" : "Desativado"}</span>
              </div>
            </div>
            <Button onClick={saveBudget} disabled={Object.keys(budgetForm).length === 0}>
              <Save className="h-4 w-4 mr-2" />Salvar
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Filters */}
      <Card>
        <CardContent className="pt-6 grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          <div className="space-y-1.5">
            <Label>Período</Label>
            <Select value={period} onValueChange={setPeriod}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="7d">Últimos 7 dias</SelectItem>
                <SelectItem value="30d">Últimos 30 dias</SelectItem>
                <SelectItem value="90d">Últimos 90 dias</SelectItem>
                <SelectItem value="mes">Mês atual</SelectItem>
                <SelectItem value="mes_anterior">Mês anterior</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Modelo</Label>
            <Select value={modelFilter} onValueChange={setModelFilter}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">Todos</SelectItem>
                {availableModels.map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Edge function</Label>
            <Select value={edgeFilter} onValueChange={setEdgeFilter}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">Todas</SelectItem>
                {availableEdges.map((e) => <SelectItem key={e} value={e}>{e}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <Button variant="outline" onClick={exportCsv}>
            <Download className="h-4 w-4 mr-2" />Exportar CSV
          </Button>
        </CardContent>
      </Card>

      {/* Chart */}
      <Card>
        <CardHeader><CardTitle className="text-base flex items-center gap-2"><TrendingUp className="h-4 w-4" />Custo diário por modelo (USD)</CardTitle></CardHeader>
        <CardContent style={{ height: 300 }}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={series}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
              <XAxis dataKey="date" fontSize={11} />
              <YAxis fontSize={11} />
              <Tooltip />
              <Legend />
              {availableModels.map((m, i) => (
                <Line key={m} type="monotone" dataKey={m} stroke={`hsl(${(i * 73) % 360}, 60%, 50%)`} strokeWidth={2} dot={false} />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Top edges */}
      <Card>
        <CardHeader><CardTitle className="text-base flex items-center gap-2"><Activity className="h-4 w-4" />Top 10 edges por custo</CardTitle></CardHeader>
        <CardContent>
          {isLoading ? <p className="text-sm text-muted-foreground">Carregando...</p> : topEdges.length === 0 ? <p className="text-sm text-muted-foreground py-6 text-center">Sem dados no período.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b text-xs text-muted-foreground"><th className="text-left py-2 px-2">Edge</th><th className="text-right py-2 px-2">Chamadas</th><th className="text-right py-2 px-2">Tokens in</th><th className="text-right py-2 px-2">Tokens out</th><th className="text-right py-2 px-2">Cache hit</th><th className="text-right py-2 px-2">USD</th></tr></thead>
                <tbody>
                  {topEdges.map((r) => (
                    <tr key={r.edge} className="border-b hover:bg-muted/30">
                      <td className="py-2 px-2 font-mono text-xs">{r.edge}</td>
                      <td className="py-2 px-2 text-right tabular-nums">{fmtInt(r.calls)}</td>
                      <td className="py-2 px-2 text-right tabular-nums">{fmtInt(r.in)}</td>
                      <td className="py-2 px-2 text-right tabular-nums">{fmtInt(r.out)}</td>
                      <td className="py-2 px-2 text-right tabular-nums text-xs">{r.hit_rate !== null ? `${r.hit_rate.toFixed(0)}%` : "—"}</td>
                      <td className="py-2 px-2 text-right tabular-nums font-medium">{fmtUSD(r.cost)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <CardHeader><CardTitle className="text-base">Top 10 usuários por custo</CardTitle></CardHeader>
          <CardContent>
            <table className="w-full text-sm"><thead><tr className="border-b text-xs text-muted-foreground"><th className="text-left py-2 px-2">User ID</th><th className="text-right py-2 px-2">Chamadas</th><th className="text-right py-2 px-2">USD</th></tr></thead>
              <tbody>{topUsers.map((u) => (
                <tr key={u.user} className="border-b"><td className="py-2 px-2 font-mono text-xs">{u.user.slice(0, 12)}…</td><td className="py-2 px-2 text-right">{fmtInt(u.calls)}</td><td className="py-2 px-2 text-right font-medium">{fmtUSD(u.cost)}</td></tr>
              ))}</tbody>
            </table>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-base">Top 10 agentes por custo</CardTitle></CardHeader>
          <CardContent>
            <table className="w-full text-sm"><thead><tr className="border-b text-xs text-muted-foreground"><th className="text-left py-2 px-2">Agent ID</th><th className="text-right py-2 px-2">Chamadas</th><th className="text-right py-2 px-2">USD</th></tr></thead>
              <tbody>{topAgents.map((a) => (
                <tr key={a.agent} className="border-b"><td className="py-2 px-2 font-mono text-xs">{a.agent.slice(0, 12)}…</td><td className="py-2 px-2 text-right">{fmtInt(a.calls)}</td><td className="py-2 px-2 text-right font-medium">{fmtUSD(a.cost)}</td></tr>
              ))}</tbody>
            </table>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Top 20 chamadas mais caras</CardTitle></CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm"><thead><tr className="border-b text-xs text-muted-foreground"><th className="text-left py-2 px-2">Data</th><th className="text-left py-2 px-2">Edge</th><th className="text-left py-2 px-2">Modelo</th><th className="text-right py-2 px-2">In</th><th className="text-right py-2 px-2">Out</th><th className="text-right py-2 px-2">USD</th></tr></thead>
              <tbody>{topExpensive.map((r) => (
                <tr key={r.id} className="border-b hover:bg-muted/30">
                  <td className="py-2 px-2 text-xs whitespace-nowrap">{fmtDate(r.created_at)}</td>
                  <td className="py-2 px-2 font-mono text-xs">{r.edge_function}</td>
                  <td className="py-2 px-2 font-mono text-xs">{r.model ?? "—"}</td>
                  <td className="py-2 px-2 text-right tabular-nums">{fmtInt(r.input_tokens)}</td>
                  <td className="py-2 px-2 text-right tabular-nums">{fmtInt(r.output_tokens)}</td>
                  <td className="py-2 px-2 text-right font-medium">{fmtUSD(Number(r.cost_usd))}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Como ler esta tela</CardTitle></CardHeader>
        <CardContent className="text-sm space-y-2 text-muted-foreground">
          <p><strong>KPIs no topo:</strong> mostram quanto a IA já consumiu em USD (e o equivalente em R$) no mês, nos últimos 7 dias, hoje e ontem.</p>
          <p><strong>Orçamento mensal:</strong> defina o teto em dólares que você aceita gastar por mês. O sistema avisa em amarelo quando passar do % de alerta (padrão 80%) e em vermelho ao estourar 100%. Se ativar o bloqueio automático, novas chamadas de IA serão recusadas até o início do próximo período.</p>
          <p><strong>Gráfico:</strong> mostra o custo diário separado por modelo nos últimos 30 dias — útil para identificar picos.</p>
          <p><strong>Top 10 edges:</strong> mostra quais funções de IA estão gastando mais — coluna "Cache hit" indica % de aproveitamento do cache de arquivos (quanto maior, mais econômico).</p>
          <p><strong>Top usuários/agentes:</strong> mostra quem mais usa a IA e quais agentes consomem mais.</p>
          <p><strong>Exportar CSV:</strong> baixa todos os registros filtrados para análise externa (Excel, Google Sheets).</p>
        </CardContent>
      </Card>
    </div>
  );
}
