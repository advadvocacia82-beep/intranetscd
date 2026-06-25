import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { BarChart3, TrendingUp, Users, DollarSign, Target, Clock } from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";
import { format, subMonths, startOfMonth, endOfMonth } from "date-fns";
import { ptBR } from "date-fns/locale";

const STAGE_ORDER = ["prospeccao", "qualificacao", "proposta_enviada", "negociacao", "ganha", "perdida"];
const STAGE_LABEL: Record<string, string> = {
  prospeccao: "Novo",
  qualificacao: "Qualificado",
  proposta_enviada: "Proposta",
  negociacao: "Negociação",
  ganha: "Ganho",
  perdida: "Perdido",
};
const PIE_COLORS = ["#3b82f6", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#6b7280"];

export default function DashboardPage() {
  const monthStart = startOfMonth(new Date()).toISOString();

  const { data: ops = [] } = useQuery({
    queryKey: ["comercial-dash-ops"],
    queryFn: async () => {
      const { data } = await supabase
        .from("crm_oportunidades")
        .select("id,status,valor_estimado,responsavel_id,created_at,updated_at,data_fechamento_esperada");
      return data || [];
    },
  });

  const { data: leads = [] } = useQuery({
    queryKey: ["comercial-dash-leads"],
    queryFn: async () => {
      const { data } = await supabase.from("crm_leads").select("id,status,origem,created_at,responsavel_id");
      return data || [];
    },
  });

  const { data: profiles = [] } = useQuery({
    queryKey: ["comercial-dash-profiles"],
    queryFn: async () => {
      const { data } = await supabase.from("profiles").select("user_id,full_name");
      return data || [];
    },
  });
  const nameMap = useMemo(
    () => Object.fromEntries(profiles.map((p: any) => [p.user_id, p.full_name])),
    [profiles],
  );

  const kpis = useMemo(() => {
    const leadsMes = leads.filter((l: any) => l.created_at >= monthStart).length;
    const ganhas = ops.filter((o: any) => o.status === "ganha");
    const fechadas = ops.filter((o: any) => o.status === "ganha" || o.status === "perdida");
    const conv = fechadas.length ? (ganhas.length / fechadas.length) * 100 : 0;
    const ticket = ganhas.length
      ? ganhas.reduce((s: number, o: any) => s + (o.valor_estimado || 0), 0) / ganhas.length
      : 0;
    const tempoFech = ganhas.length
      ? ganhas.reduce((s: number, o: any) => {
          const d = (new Date(o.updated_at).getTime() - new Date(o.created_at).getTime()) / 86400000;
          return s + d;
        }, 0) / ganhas.length
      : 0;
    const previsao = ops
      .filter((o: any) => o.status === "proposta_enviada" || o.status === "negociacao")
      .reduce((s: number, o: any) => s + (o.valor_estimado || 0) * 0.5, 0);
    return { leadsMes, conv, ticket, tempoFech, previsao };
  }, [ops, leads, monthStart]);

  const funil = useMemo(() => {
    return STAGE_ORDER.filter((s) => s !== "perdida").map((s) => ({
      stage: STAGE_LABEL[s],
      count: ops.filter((o: any) => o.status === s).length,
    }));
  }, [ops]);

  const origens = useMemo(() => {
    const counts: Record<string, number> = {};
    leads.forEach((l: any) => {
      const key = l.origem || "Outro";
      counts[key] = (counts[key] || 0) + 1;
    });
    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  }, [leads]);

  const ranking = useMemo(() => {
    const map: Record<string, { count: number; valor: number }> = {};
    ops
      .filter((o: any) => o.status === "ganha")
      .forEach((o: any) => {
        const uid = o.responsavel_id || "—";
        map[uid] = map[uid] || { count: 0, valor: 0 };
        map[uid].count += 1;
        map[uid].valor += o.valor_estimado || 0;
      });
    return Object.entries(map)
      .map(([uid, v]) => ({ nome: nameMap[uid] || "Sem responsável", ...v }))
      .sort((a, b) => b.valor - a.valor)
      .slice(0, 5);
  }, [ops, nameMap]);

  const receitaMensal = useMemo(() => {
    const arr: { mes: string; valor: number }[] = [];
    for (let i = 11; i >= 0; i--) {
      const d = subMonths(new Date(), i);
      const start = startOfMonth(d).toISOString();
      const end = endOfMonth(d).toISOString();
      const total = ops
        .filter((o: any) => o.status === "ganha" && o.updated_at >= start && o.updated_at <= end)
        .reduce((s: number, o: any) => s + (o.valor_estimado || 0), 0);
      arr.push({ mes: format(d, "MMM/yy", { locale: ptBR }), valor: total });
    }
    return arr;
  }, [ops]);

  return (
    <div className="p-6 space-y-6 max-w-[1400px]">
      <div className="flex items-center gap-3">
        <div className="p-2 rounded-lg bg-primary/10 text-primary">
          <BarChart3 size={22} />
        </div>
        <div>
          <h1 className="text-xl font-bold">Dashboard Comercial</h1>
          <p className="text-xs text-muted-foreground">Visão unificada de leads, oportunidades e performance</p>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <KpiCard icon={Users} label="Leads no mês" value={kpis.leadsMes} color="text-blue-600" />
        <KpiCard icon={Target} label="Conversão" value={`${kpis.conv.toFixed(1)}%`} color="text-purple-600" />
        <KpiCard
          icon={DollarSign}
          label="Ticket médio"
          value={`R$ ${kpis.ticket.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}`}
          color="text-green-600"
        />
        <KpiCard icon={Clock} label="Tempo médio fech." value={`${kpis.tempoFech.toFixed(0)}d`} color="text-orange-600" />
        <KpiCard
          icon={TrendingUp}
          label="Previsão (50%)"
          value={`R$ ${kpis.previsao.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}`}
          color="text-emerald-600"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-4">
          <h3 className="text-sm font-semibold mb-3">Funil de oportunidades</h3>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={funil}>
              <XAxis dataKey="stage" fontSize={11} />
              <YAxis fontSize={11} />
              <Tooltip />
              <Bar dataKey="count" fill="hsl(var(--primary))" radius={[8, 8, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </Card>

        <Card className="p-4">
          <h3 className="text-sm font-semibold mb-3">Origem dos leads</h3>
          <ResponsiveContainer width="100%" height={240}>
            <PieChart>
              <Pie data={origens} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} label>
                {origens.map((_, i) => (
                  <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </Card>
      </div>

      <Card className="p-4">
        <h3 className="text-sm font-semibold mb-3">Receita realizada (últimos 12 meses)</h3>
        <ResponsiveContainer width="100%" height={240}>
          <BarChart data={receitaMensal}>
            <XAxis dataKey="mes" fontSize={11} />
            <YAxis fontSize={11} tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`} />
            <Tooltip formatter={(v: number) => `R$ ${v.toLocaleString("pt-BR")}`} />
            <Bar dataKey="valor" fill="hsl(var(--primary))" radius={[8, 8, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </Card>

      <Card className="p-4">
        <h3 className="text-sm font-semibold mb-3">Ranking de vendedores (oportunidades ganhas)</h3>
        {ranking.length === 0 ? (
          <p className="text-xs text-muted-foreground text-center py-6">Sem dados ainda</p>
        ) : (
          <div className="space-y-2">
            {ranking.map((r, i) => (
              <div key={i} className="flex items-center justify-between p-2 rounded bg-muted/30">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-primary/10 text-primary flex items-center justify-center text-xs font-bold">
                    {i + 1}
                  </span>
                  <span className="text-sm">{r.nome}</span>
                </div>
                <div className="text-right">
                  <p className="text-sm font-semibold">R$ {r.valor.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</p>
                  <p className="text-xs text-muted-foreground">{r.count} fechada{r.count > 1 ? "s" : ""}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

function KpiCard({ icon: Icon, label, value, color }: any) {
  return (
    <Card className="p-3 flex items-center gap-3">
      <div className={`p-2 rounded-lg bg-muted ${color}`}>
        <Icon size={18} />
      </div>
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground truncate">{label}</p>
        <p className="text-base font-bold truncate">{value}</p>
      </div>
    </Card>
  );
}
