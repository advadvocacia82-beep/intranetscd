import { useMemo } from "react";
import { motion } from "framer-motion";
import {
  Users,
  Target,
  Briefcase,
  CheckCircle2,
  Percent,
  DollarSign,
  MessageCircle,
  Instagram,
  Globe,
  Megaphone,
  UserPlus,
  TrendingUp,
} from "lucide-react";
import {
  ResponsiveContainer,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  LineChart,
  Line,
  Area,
  AreaChart,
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
  { id: "novo_lead",           label: "Entrada",        color: "#3B82F6", from: "#60A5FA", to: "#2563EB" },
  { id: "primeiro_contato",    label: "Contato",        color: "#06B6D4", from: "#22D3EE", to: "#0891B2" },
  { id: "em_qualificacao",     label: "Qualificação",   color: "#F59E0B", from: "#FBBF24", to: "#D97706" },
  { id: "proposta_enviada",    label: "Proposta",       color: "#F97316", from: "#FB923C", to: "#EA580C" },
  { id: "agendamento_marcado", label: "Negociação",     color: "#A855F7", from: "#C084FC", to: "#7E22CE" },
  { id: "cliente_fechado",     label: "Fechado",        color: "#22C55E", from: "#4ADE80", to: "#16A34A" },
];

const STATUS_COLORS = ["#3B82F6", "#06B6D4", "#A855F7", "#F59E0B", "#F97316", "#22C55E", "#71717A"];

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

const ORIGIN_META: Record<string, { icon: any; color: string }> = {
  "WhatsApp":           { icon: MessageCircle, color: "#22C55E" },
  "Instagram":          { icon: Instagram,     color: "#E1306C" },
  "Site / Formulário":  { icon: Globe,         color: "#3B82F6" },
  "Indicação":          { icon: UserPlus,      color: "#A855F7" },
  "Tráfego Pago":       { icon: Megaphone,     color: "#F59E0B" },
  "Outros":             { icon: Users,         color: "#71717A" },
};

function inferOrigem(raw: string | null): string {
  const o = (raw || "").toLowerCase();
  if (!o) return "Outros";
  if (o.includes("whats")) return "WhatsApp";
  if (o.includes("insta")) return "Instagram";
  if (o.includes("site") || o.includes("form")) return "Site / Formulário";
  if (o.includes("indic")) return "Indicação";
  if (o.includes("ads") || o.includes("meta") || o.includes("google")) return "Tráfego Pago";
  return "Outros";
}

/* ─────────────────────────  Custom Funnel (premium)  ───────────────────────── */
function PremiumFunnel({
  rows,
}: {
  rows: { id: string; label: string; value: number; from: string; to: string; conversion: number | null }[];
}) {
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <div className="space-y-2">
      {rows.map((r, i) => {
        const pct = (r.value / max) * 100;
        const width = Math.max(pct, 8); // never collapse to zero
        return (
          <motion.div
            key={r.id}
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.05 * i, duration: 0.35 }}
            className="group"
          >
            <div className="flex items-center gap-3">
              {/* Label column */}
              <div className="w-32 shrink-0 text-right">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground leading-tight">
                  {r.label}
                </p>
                {r.conversion !== null && i > 0 && (
                  <p className="text-[10px] text-muted-foreground/80 mt-0.5">
                    {r.conversion.toFixed(0)}% conv.
                  </p>
                )}
              </div>

              {/* Funnel bar */}
              <div className="flex-1 relative h-12 flex items-center">
                <div
                  className="absolute left-1/2 -translate-x-1/2 h-full rounded-xl shadow-md flex items-center justify-between px-4 transition-all duration-500 group-hover:shadow-lg group-hover:scale-[1.01]"
                  style={{
                    width: `${width}%`,
                    background: `linear-gradient(135deg, ${r.from} 0%, ${r.to} 100%)`,
                  }}
                >
                  <span className="text-white text-xs font-semibold drop-shadow">
                    {r.label}
                  </span>
                  <span className="text-white font-bold text-base tabular-nums drop-shadow">
                    {r.value}
                  </span>
                </div>
              </div>

              {/* % of total */}
              <div className="w-14 shrink-0 text-right">
                <span className="text-xs font-semibold text-foreground tabular-nums">
                  {((r.value / max) * 100).toFixed(0)}%
                </span>
              </div>
            </div>
          </motion.div>
        );
      })}
    </div>
  );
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

    const qualified =
      (byStage["qualificado"] || 0) +
      (byStage["proposta_enviada"] || 0) +
      (byStage["agendamento_marcado"] || 0) +
      (byStage["cliente_fechado"] || 0);
    const opportunities = (byStage["proposta_enviada"] || 0) + (byStage["agendamento_marcado"] || 0);
    const closed = byStage["cliente_fechado"] || 0;
    const conversionRate = total > 0 ? (closed / total) * 100 : 0;

    // Funil acumulado descendente
    const funnelOrder = FUNNEL_STAGES.map((s) => s.id);
    const cumulative: Record<string, number> = {};
    let acc = 0;
    for (let i = funnelOrder.length - 1; i >= 0; i--) {
      const id = funnelOrder[i];
      acc += byStage[id] || 0;
      cumulative[id] = acc;
    }
    const funnelRows = FUNNEL_STAGES.map((s, i) => {
      const value = cumulative[s.id] || 0;
      const prev = i > 0 ? cumulative[FUNNEL_STAGES[i - 1].id] || 0 : value;
      const conversion = prev > 0 ? (value / prev) * 100 : null;
      return { id: s.id, label: s.label, value, from: s.from, to: s.to, conversion };
    });

    const statusData = Object.entries(byStage)
      .map(([k, v]) => ({ name: STATUS_LABELS[k] || k, value: v }))
      .filter((d) => d.value > 0);

    const originMap: Record<string, number> = {};
    for (const l of leads) {
      const o = inferOrigem(l.origem);
      originMap[o] = (originMap[o] || 0) + 1;
    }
    const originData = Object.entries(originMap)
      .map(([name, value]) => ({ name, value, pct: total > 0 ? (value / total) * 100 : 0 }))
      .sort((a, b) => b.value - a.value);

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

    const transitions = [
      { name: "Novo → Contato",           from: "novo_lead",        to: "primeiro_contato" },
      { name: "Contato → Qualificação",   from: "primeiro_contato", to: "em_qualificacao" },
      { name: "Qualificação → Proposta",  from: "em_qualificacao",  to: "proposta_enviada" },
      { name: "Proposta → Fechado",       from: "proposta_enviada", to: "cliente_fechado" },
    ];
    const conversionData = transitions.map((t) => {
      const fromCount = cumulative[t.from] || 0;
      const toCount = cumulative[t.to] || 0;
      const pct = fromCount > 0 ? Math.min(100, (toCount / fromCount) * 100) : 0;
      return { name: t.name, taxa: Number(pct.toFixed(1)) };
    });

    const spark = evolutionData.map((e) => e.Leads);
    const lastTrend =
      evolutionData.length >= 2
        ? evolutionData[evolutionData.length - 1].Leads - evolutionData[evolutionData.length - 2].Leads
        : 0;

    return {
      total,
      qualified,
      opportunities,
      closed,
      conversionRate,
      funnelRows,
      statusData,
      originData,
      evolutionData,
      conversionData,
      spark,
      lastTrend,
    };
  }, [leads]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-32 rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-96 rounded-2xl" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Skeleton className="h-80 rounded-2xl" />
          <Skeleton className="h-80 rounded-2xl" />
        </div>
      </div>
    );
  }

  const tooltipStyle = {
    background: "hsl(var(--popover))",
    border: "1px solid hsl(var(--border))",
    borderRadius: 12,
    fontSize: 12,
    boxShadow: "0 10px 30px -10px rgb(0 0 0 / 0.25)",
    padding: "8px 12px",
  } as const;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
      className="space-y-6"
    >
      {/* KPIs — 12-col uniform grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        <KpiCardModern icon={Users}        label="Total de Leads"     value={String(data.total)}                       tone="primary" spark={data.spark} />
        <KpiCardModern icon={Target}       label="Qualificados"        value={String(data.qualified)}                   tone="primary" spark={data.spark} />
        <KpiCardModern icon={Briefcase}    label="Oportunidades"       value={String(data.opportunities)}               tone="warning" spark={data.spark} />
        <KpiCardModern icon={CheckCircle2} label="Fechados"            value={String(data.closed)}                      tone="success" spark={data.spark} />
        <KpiCardModern icon={Percent}      label="Taxa de Conversão"   value={`${data.conversionRate.toFixed(1)}%`}     tone="success" spark={data.spark} />
        <KpiCardModern icon={DollarSign}   label="Tickets no Funil"    value={String(data.opportunities + data.closed)} tone="primary" sub="oportunidades ativas" />
      </div>

      {/* Funil premium */}
      <Card className="p-6 rounded-2xl border border-border/60 bg-card/95 backdrop-blur-sm shadow-sm">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h3 className="text-base font-semibold flex items-center gap-2">
              <TrendingUp size={16} className="text-primary" />
              Funil de Vendas
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Volume acumulado e taxa de conversão entre etapas
            </p>
          </div>
          <div className="text-right">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Conversão Total</p>
            <p className="text-xl font-bold text-success tabular-nums">{data.conversionRate.toFixed(1)}%</p>
          </div>
        </div>
        {data.funnelRows.every((r) => r.value === 0) ? (
          <p className="text-sm text-muted-foreground text-center py-12">Sem dados para exibir</p>
        ) : (
          <PremiumFunnel rows={data.funnelRows} />
        )}
      </Card>

      {/* Status donut + Origem premium */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-6 rounded-2xl border border-border/60 bg-card/95 backdrop-blur-sm shadow-sm">
          <div className="mb-4">
            <h3 className="text-base font-semibold">Status dos Leads</h3>
            <p className="text-xs text-muted-foreground">Distribuição atual por etapa</p>
          </div>
          {data.statusData.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-10">Sem dados</p>
          ) : (
            <div className="flex flex-col lg:flex-row items-center gap-6">
              <div className="relative w-[220px] h-[220px] shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data.statusData}
                      cx="50%"
                      cy="50%"
                      innerRadius={70}
                      outerRadius={100}
                      dataKey="value"
                      paddingAngle={3}
                      stroke="hsl(var(--card))"
                      strokeWidth={2}
                    >
                      {data.statusData.map((_, i) => (
                        <Cell key={i} fill={STATUS_COLORS[i % STATUS_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={tooltipStyle} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Total</span>
                  <span className="text-3xl font-bold tabular-nums">{data.total}</span>
                  <span className="text-[10px] text-muted-foreground">leads</span>
                </div>
              </div>
              <div className="flex-1 grid grid-cols-1 gap-1.5 w-full">
                {data.statusData.map((s, i) => (
                  <div key={s.name} className="flex items-center gap-2 text-xs">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ background: STATUS_COLORS[i % STATUS_COLORS.length] }}
                    />
                    <span className="flex-1 truncate text-foreground">{s.name}</span>
                    <span className="tabular-nums font-semibold text-muted-foreground">{s.value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>

        <Card className="p-6 rounded-2xl border border-border/60 bg-card/95 backdrop-blur-sm shadow-sm">
          <div className="mb-4">
            <h3 className="text-base font-semibold">Origem dos Leads</h3>
            <p className="text-xs text-muted-foreground">Canais de aquisição</p>
          </div>
          {data.originData.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-10">Sem dados</p>
          ) : (
            <div className="space-y-4">
              {data.originData.map((o, i) => {
                const meta = ORIGIN_META[o.name] || ORIGIN_META["Outros"];
                const Icon = meta.icon;
                return (
                  <div key={o.name}>
                    <div className="flex items-center justify-between text-sm mb-1.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg shrink-0"
                          style={{ background: `${meta.color}1A`, color: meta.color }}
                        >
                          <Icon size={14} />
                        </span>
                        <span className="font-medium truncate">{o.name}</span>
                      </div>
                      <div className="flex items-baseline gap-1 tabular-nums shrink-0">
                        <span className="font-bold text-foreground">{o.pct.toFixed(0)}%</span>
                        <span className="text-[10px] text-muted-foreground">({o.value})</span>
                      </div>
                    </div>
                    <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${o.pct}%` }}
                        transition={{ duration: 0.7, delay: 0.05 * i, ease: "easeOut" }}
                        className="h-full rounded-full"
                        style={{ background: `linear-gradient(90deg, ${meta.color}aa, ${meta.color})` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      {/* Evolução + Conversão por etapa */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-6 rounded-2xl border border-border/60 bg-card/95 backdrop-blur-sm shadow-sm">
          <div className="flex items-start justify-between mb-4">
            <div>
              <h3 className="text-base font-semibold">Evolução do Funil</h3>
              <p className="text-xs text-muted-foreground">Últimos 6 meses</p>
            </div>
            {data.lastTrend !== 0 && (
              <span
                className={`text-xs font-semibold tabular-nums px-2 py-1 rounded-md ${
                  data.lastTrend > 0
                    ? "bg-success/10 text-success"
                    : "bg-destructive/10 text-destructive"
                }`}
              >
                {data.lastTrend > 0 ? "▲" : "▼"} {Math.abs(data.lastTrend)} vs mês ant.
              </span>
            )}
          </div>
          <ResponsiveContainer width="100%" height={260}>
            <AreaChart data={data.evolutionData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
              <defs>
                <linearGradient id="evo-leads" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#3B82F6" stopOpacity={0.35} />
                  <stop offset="100%" stopColor="#3B82F6" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="evo-fechados" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#22C55E" stopOpacity={0.35} />
                  <stop offset="100%" stopColor="#22C55E" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.5} vertical={false} />
              <XAxis dataKey="mes" tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} allowDecimals={false} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={tooltipStyle} />
              <Area type="monotone" dataKey="Leads"    stroke="#3B82F6" strokeWidth={2.5} fill="url(#evo-leads)"    dot={{ r: 3, strokeWidth: 0 }} />
              <Area type="monotone" dataKey="Fechados" stroke="#22C55E" strokeWidth={2.5} fill="url(#evo-fechados)" dot={{ r: 3, strokeWidth: 0 }} />
            </AreaChart>
          </ResponsiveContainer>
          <div className="flex items-center gap-4 mt-2 text-xs">
            <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#3B82F6]" /> Leads criados</span>
            <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#22C55E]" /> Fechados</span>
          </div>
        </Card>

        <Card className="p-6 rounded-2xl border border-border/60 bg-card/95 backdrop-blur-sm shadow-sm">
          <div className="mb-4">
            <h3 className="text-base font-semibold">Taxa de Conversão por Etapa</h3>
            <p className="text-xs text-muted-foreground">% que avança em cada transição</p>
          </div>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={data.conversionData} layout="vertical" margin={{ top: 0, right: 20, left: 10, bottom: 0 }}>
              <defs>
                <linearGradient id="bar-conv" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#3B82F6" />
                  <stop offset="100%" stopColor="#A855F7" />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.5} horizontal={false} />
              <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} unit="%" axisLine={false} tickLine={false} />
              <YAxis dataKey="name" type="category" tick={{ fontSize: 11, fill: "hsl(var(--foreground))" }} width={170} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => `${v}%`} />
              <Bar dataKey="taxa" fill="url(#bar-conv)" radius={[0, 8, 8, 0]} barSize={22} />
            </BarChart>
          </ResponsiveContainer>
        </Card>
      </div>
    </motion.div>
  );
}
