import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Bot, Coins, Activity, BarChart3 } from "lucide-react";

type UsageRow = {
  id: string;
  agent_id: string | null;
  user_id: string | null;
  model: string | null;
  provider: string | null;
  tokens_in: number;
  tokens_out: number;
  cost_usd: number;
  cost_brl: number;
  created_at: string;
};

type Agent = { id: string; name: string };

const PROVIDER_LABEL: Record<string, string> = {
  anthropic: "Anthropic",
  openai: "OpenAI",
  google: "Google",
  perplexity: "Perplexity",
  lovable: "Lovable Gateway",
};

function fmtBRL(v: number) {
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 4 });
}
function fmtUSD(v: number) {
  return v.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 4 });
}
function fmtInt(v: number) {
  return v.toLocaleString("pt-BR");
}
function fmtDate(iso: string) {
  return new Date(iso).toLocaleString("pt-BR");
}

export default function AgentUsageHistoryPage() {
  const [periodo, setPeriodo] = useState<string>("mes");
  const [agentId, setAgentId] = useState<string>("__all__");
  const [modelFilter, setModelFilter] = useState<string>("__all__");

  const since = useMemo(() => {
    const d = new Date();
    if (periodo === "hoje") d.setHours(0, 0, 0, 0);
    else if (periodo === "7d") d.setDate(d.getDate() - 7);
    else if (periodo === "30d") d.setDate(d.getDate() - 30);
    else if (periodo === "mes") d.setDate(1), d.setHours(0, 0, 0, 0);
    else if (periodo === "ano") d.setMonth(0, 1), d.setHours(0, 0, 0, 0);
    else return null;
    return d.toISOString();
  }, [periodo]);

  const { data: agents = [] } = useQuery({
    queryKey: ["intranet-agents-list-min"],
    queryFn: async () => {
      const { data, error } = await supabase.from("intranet_agents").select("id,name").order("name");
      if (error) throw error;
      return data as Agent[];
    },
  });

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["agent-usage-history", since, agentId, modelFilter],
    queryFn: async () => {
      let q = (supabase.from as any)("agent_usage_history")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(500);
      if (since) q = q.gte("created_at", since);
      if (agentId !== "__all__") q = q.eq("agent_id", agentId);
      if (modelFilter !== "__all__") q = q.eq("model", modelFilter);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as UsageRow[];
    },
  });

  const agentMap = useMemo(() => {
    const m = new Map<string, string>();
    agents.forEach((a) => m.set(a.id, a.name));
    return m;
  }, [agents]);

  const availableModels = useMemo(() => {
    const s = new Set<string>();
    rows.forEach((r) => r.model && s.add(r.model));
    return Array.from(s).sort();
  }, [rows]);

  const totals = useMemo(() => {
    let tin = 0, tout = 0, usd = 0, brl = 0;
    rows.forEach((r) => {
      tin += r.tokens_in || 0;
      tout += r.tokens_out || 0;
      usd += Number(r.cost_usd) || 0;
      brl += Number(r.cost_brl) || 0;
    });
    return { tin, tout, usd, brl, count: rows.length };
  }, [rows]);

  return (
    <div className="container mx-auto p-6 space-y-6">
      <div>
        <h1 className="text-3xl font-bold flex items-center gap-2">
          <BarChart3 className="h-8 w-8 text-primary" />
          Histórico de Uso dos Agentes
        </h1>
        <p className="text-muted-foreground mt-1">
          Consumo de tokens e custo estimado por agente, modelo e período.
        </p>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-xs text-muted-foreground flex items-center gap-1"><Activity className="h-3 w-3" />Mensagens</CardTitle></CardHeader>
          <CardContent><div className="text-2xl font-bold">{fmtInt(totals.count)}</div></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-xs text-muted-foreground">Tokens entrada</CardTitle></CardHeader>
          <CardContent><div className="text-2xl font-bold">{fmtInt(totals.tin)}</div></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-xs text-muted-foreground">Tokens saída</CardTitle></CardHeader>
          <CardContent><div className="text-2xl font-bold">{fmtInt(totals.tout)}</div></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-xs text-muted-foreground flex items-center gap-1"><Coins className="h-3 w-3" />Custo total</CardTitle></CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{fmtBRL(totals.brl)}</div>
            <div className="text-[11px] text-muted-foreground">{fmtUSD(totals.usd)}</div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="pt-6 grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="space-y-1.5">
            <Label>Período</Label>
            <Select value={periodo} onValueChange={setPeriodo}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="hoje">Hoje</SelectItem>
                <SelectItem value="7d">Últimos 7 dias</SelectItem>
                <SelectItem value="30d">Últimos 30 dias</SelectItem>
                <SelectItem value="mes">Mês atual</SelectItem>
                <SelectItem value="ano">Ano atual</SelectItem>
                <SelectItem value="all">Tudo</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Agente</Label>
            <Select value={agentId} onValueChange={setAgentId}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">Todos</SelectItem>
                {agents.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}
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
        </CardContent>
      </Card>

      {/* Table */}
      <Card>
        <CardHeader><CardTitle className="text-base flex items-center gap-2"><Bot className="h-4 w-4" />Últimas {rows.length} chamadas</CardTitle></CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="text-muted-foreground text-sm">Carregando...</p>
          ) : rows.length === 0 ? (
            <p className="text-muted-foreground text-sm py-8 text-center">
              Nenhum uso registrado neste período. Converse com um agente para começar a coletar dados.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-xs text-muted-foreground">
                    <th className="text-left py-2 px-2 font-medium">Data</th>
                    <th className="text-left py-2 px-2 font-medium">Agente</th>
                    <th className="text-left py-2 px-2 font-medium">Modelo</th>
                    <th className="text-left py-2 px-2 font-medium">Provedor</th>
                    <th className="text-right py-2 px-2 font-medium">Tokens in</th>
                    <th className="text-right py-2 px-2 font-medium">Tokens out</th>
                    <th className="text-right py-2 px-2 font-medium">USD</th>
                    <th className="text-right py-2 px-2 font-medium">BRL</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className="border-b hover:bg-muted/30">
                      <td className="py-2 px-2 whitespace-nowrap text-xs">{fmtDate(r.created_at)}</td>
                      <td className="py-2 px-2">{r.agent_id ? agentMap.get(r.agent_id) ?? <span className="text-muted-foreground">—</span> : "—"}</td>
                      <td className="py-2 px-2 font-mono text-xs">{r.model ?? "—"}</td>
                      <td className="py-2 px-2"><Badge variant="outline" className="text-[10px]">{PROVIDER_LABEL[r.provider ?? ""] ?? r.provider ?? "—"}</Badge></td>
                      <td className="py-2 px-2 text-right tabular-nums">{fmtInt(r.tokens_in)}</td>
                      <td className="py-2 px-2 text-right tabular-nums">{fmtInt(r.tokens_out)}</td>
                      <td className="py-2 px-2 text-right tabular-nums text-xs">{fmtUSD(Number(r.cost_usd))}</td>
                      <td className="py-2 px-2 text-right tabular-nums text-xs font-medium">{fmtBRL(Number(r.cost_brl))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
