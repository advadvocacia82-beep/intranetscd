import { useMemo } from "react";
import { motion } from "framer-motion";
import {
  Users,
  Target,
  Briefcase,
  CheckCircle2,
  Percent,
  DollarSign,
} from "lucide-react";
import {
  ResponsiveContainer,
  FunnelChart,
  Funnel,
  LabelList,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  Legend,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  LineChart,
  Line,
} from "recharts";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import KpiCardModern from "@/components/financeiro/painel/dashboard/KpiCardModern";

type LeadLite = {
  id: string;
  etapa: string | null;
  origem: string | null;
  updated_at?: string | null;
  created_at?: string | null;
};

const FUNNEL_STAGES = [
  { id: "novo_lead", label: "Novo Lead", color: "#3B82F6" },
  { id: "primeiro_contato", label: "Primeiro Contato", color: "#6366F1" },
  { id: "em_qualificacao", label: "Em Qualificação", color: "#8B5CF6" },
  { id: "qualificado", label: "Qualificado", color: "#A855F7" },
  { id: "proposta_enviada", label: "Proposta", color: "#F59E0B" },
  { id: "agendamento_marcado", label: "Negociação", color: "#F97316" },
  { id: "cliente_fechado", label: "Fechado", color: "#10B981" },
];

const STATUS_COLORS = [
  "#3B82F6", "#6366F1", "#8B5CF6", "#F59E0B", "#10B981", "#71717A",
];

const STATUS_LABELS: Record<string, string> = {
  novo_lead: "Novo Lead",
  primeiro_contato: "Primeiro Contato",
  em_qualificacao: "Em Qualificação",
  qualificado: "Qualificado",
  encaminhado_humano: "Encaminhado p/ Humano",
  em_atendimento: "Em Atendimento",
  agendamento_marcado: "Agendamento Marcado",
  proposta_enviada: "Proposta Enviada",
  cliente_fechado: "Cliente Fechado",
  perdido: "Perdido",
};

function inferOrigem(raw: string | null): string {
  const o = (raw || "").toLowerCase();
  if (!o) return "Outros";
  if (o.includes("whats")) return "WhatsApp";
  if (o.includes("insta")) return "Instagram";
  if (o.includes("site") || o.includes("form")) return "Site / Formulário";
  if (o.includes("indic")) return "Indicação";
  if (o.includes("ads") || o.includes("meta") || o.includes("google")) return "Tráfego Pago";
  return raw || "Outros";
}

export default function CrmAnalyticsDashboard({
  leads,
  loading,
}: {
  leads: LeadLite[];
  loading?: boolean;
}) {
  const data = useMemo(() => {
    const total = leads.length;
    const byStage: Record<string, number> = {};
    for (const l of leads) {
      const k = l.etapa || "novo_lead";
      byStage[k] = (byStage[k] || 0) + 1;
    }

    const qualified = (byStage["qualificado"] || 0)
      + (byStage["proposta_enviada"] || 0)
      + (byStage["agendamento_marcado"] || 0)
      + (byStage["cliente_fechado"] || 0);
    const opportunities = (byStage["proposta_enviada"] || 0)
      + (byStage["agendamento_marcado"] || 0);
    const closed = byStage["cliente_fechado"] || 0;
    const conversionRate = total > 0 ? (closed / total) * 100 : 0;

    // Funnel (descending). Treat each stage as cumulative reach upwards.
    const funnelOrder = FUNNEL_STAGES.map((s) => s.id);
    const cumulative: Record<string, number> = {};
    let acc = 0;
    for (let i = funnelOrder.length - 1; i >= 0; i--) {
      const id = funnelOrder[i];
      acc += byStage[id] || 0;
      cumulative[id] = acc;
    }
    const funnelData = FUNNEL_STAGES.map((s) => ({
      name: s.label,
      value: cumulative[s.id] || 0,
      fill: s.color,
    }));

    // Status donut (all stages)
    const statusData = Object.entries(byStage)
      .map(([k, v]) => ({ name: STATUS_LABELS[k] || k, value: v }))
      .filter((d) => d.value > 0);

    // Origin
    const originMap: Record<string, number> = {};
    for (const l of leads) {
      const o = inferOrigem(l.origem);
      originMap[o] = (originMap[o] || 0) + 1;
    }
    const originData = Object.entries(originMap)
      .map(([name, value]) => ({ name, value, pct: total > 0 ? (value / total) * 100 : 0 }))
      .sort((a, b) => b.value - a.value);

    // Evolution by month (last 6 months) — based on updated_at
    const months: { key: string; label: string }[] = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push({
        key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`,
        label: d.toLocaleDateString("pt-BR", { month: "short" }),
      });
    }
    const evolMap: Record<string, { criados: number; fechados: number }> = Object.fromEntries(
      months.map((m) => [m.key, { criados: 0, fechados: 0 }]),
    );
    for (const l of leads) {
      const ts = l.created_at || l.updated_at;
      if (!ts) continue;
      const d = new Date(ts);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      if (evolMap[key]) {
        evolMap[key].criados += 1;
        if (l.etapa === "cliente_fechado") evolMap[key].fechados += 1;
      }
    }
    const evolutionData = months.map((m) => ({
      mes: m.label,
      Leads: evolMap[m.key].criados,
      Fechados: evolMap[m.key].fechados,
    }));

    // Conversion rate per stage transition
    const transitions = [
      { name: "Novo → Contato", from: "novo_lead", to: "primeiro_contato" },
      { name: "Contato → Qualificação", from: "primeiro_contato", to: "em_qualificacao" },
      { name: "Qualificação → Proposta", from: "em_qualificacao", to: "proposta_enviada" },
      { name: "Proposta → Fechado", from: "proposta_enviada", to: "cliente_fechado" },
    ];
    const conversionData = transitions.map((t) => {
      const fromCount = cumulative[t.from] || 0;
      const toCount = cumulative[t.to] || 0;
      const pct = fromCount > 0 ? Math.min(100, (toCount / fromCount) * 100) : 0;
      return { name: t.name, taxa: Number(pct.toFixed(1)) };
    });

    // Sparklines (last 6m of leads created)
    const spark = evolutionData.map((e) => e.Leads);

    return {
      total,
      qualified,
      opportunities,
      closed,
      conversionRate,
      funnelData,
      statusData,
      originData,
      evolutionData,
      conversionData,
      spark,
    };
  }, [leads]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-32 rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-80 rounded-2xl" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Skeleton className="h-72 rounded-2xl" />
          <Skeleton className="h-72 rounded-2xl" />
        </div>
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="space-y-6"
    >
      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <KpiCardModern icon={Users} label="Total de Leads" value={String(data.total)} tone="primary" spark={data.spark} />
        <KpiCardModern icon={Target} label="Qualificados" value={String(data.qualified)} tone="primary" spark={data.spark} />
        <KpiCardModern icon={Briefcase} label="Oportunidades" value={String(data.opportunities)} tone="warning" spark={data.spark} />
        <KpiCardModern icon={CheckCircle2} label="Clientes Fechados" value={String(data.closed)} tone="success" spark={data.spark} />
        <KpiCardModern icon={Percent} label="Taxa de Conversão" value={`${data.conversionRate.toFixed(1)}%`} tone="success" />
        <KpiCardModern icon={DollarSign} label="Tickets no Funil" value={String(data.opportunities + data.closed)} tone="primary" sub="oportunidades ativas" />
      </div>

      {/* Funil principal */}
      <Card className="p-5 rounded-2xl">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-base font-semibold">Funil de Vendas</h3>
            <p className="text-xs text-muted-foreground">Volume acumulado por etapa</p>
          </div>
        </div>
        {data.funnelData.every((d) => d.value === 0) ? (
          <p className="text-sm text-muted-foreground text-center py-10">Sem dados para exibir</p>
        ) : (
          <ResponsiveContainer width="100%" height={340}>
            <FunnelChart>
              <Tooltip />
              <Funnel dataKey="value" data={data.funnelData} isAnimationActive>
                <LabelList position="right" fill="hsl(var(--foreground))" stroke="none" dataKey="name" />
                <LabelList position="center" fill="#fff" stroke="none" dataKey="value" className="font-bold" />
              </Funnel>
            </FunnelChart>
          </ResponsiveContainer>
        )}
      </Card>

      {/* Status + Origem */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-5 rounded-2xl">
          <h3 className="text-base font-semibold mb-1">Status dos Leads</h3>
          <p className="text-xs text-muted-foreground mb-4">Distribuição por etapa</p>
          {data.statusData.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-10">Sem dados</p>
          ) : (
            <ResponsiveContainer width="100%" height={260}>
              <PieChart>
                <Pie data={data.statusData} cx="50%" cy="50%" innerRadius={60} outerRadius={95} dataKey="value" paddingAngle={2}>
                  {data.statusData.map((_, i) => (
                    <Cell key={i} fill={STATUS_COLORS[i % STATUS_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          )}
        </Card>

        <Card className="p-5 rounded-2xl">
          <h3 className="text-base font-semibold mb-1">Origem dos Leads</h3>
          <p className="text-xs text-muted-foreground mb-4">Canais de aquisição</p>
          {data.originData.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-10">Sem dados</p>
          ) : (
            <div className="space-y-3">
              {data.originData.map((o, i) => (
                <div key={o.name}>
                  <div className="flex items-center justify-between text-sm mb-1">
                    <span className="font-medium">{o.name}</span>
                    <span className="text-muted-foreground tabular-nums">
                      {o.value} <span className="text-xs">({o.pct.toFixed(0)}%)</span>
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${o.pct}%`,
                        backgroundColor: STATUS_COLORS[i % STATUS_COLORS.length],
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Evolução + Conversão por etapa */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-5 rounded-2xl">
          <h3 className="text-base font-semibold mb-1">Evolução do Funil</h3>
          <p className="text-xs text-muted-foreground mb-4">Últimos 6 meses</p>
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={data.evolutionData}>
              <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
              <XAxis dataKey="mes" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} allowDecimals={false} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Line type="monotone" dataKey="Leads" stroke="#3B82F6" strokeWidth={2.5} dot={{ r: 3 }} />
              <Line type="monotone" dataKey="Fechados" stroke="#10B981" strokeWidth={2.5} dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        </Card>

        <Card className="p-5 rounded-2xl">
          <h3 className="text-base font-semibold mb-1">Taxa de Conversão por Etapa</h3>
          <p className="text-xs text-muted-foreground mb-4">% que avança em cada transição</p>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={data.conversionData} layout="vertical" margin={{ left: 20 }}>
              <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
              <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 12 }} unit="%" />
              <YAxis dataKey="name" type="category" tick={{ fontSize: 11 }} width={170} />
              <Tooltip formatter={(v: number) => `${v}%`} />
              <Bar dataKey="taxa" fill="#3B82F6" radius={[0, 8, 8, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </Card>
      </div>
    </motion.div>
  );
}
