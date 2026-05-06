import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { TrendingUp, Loader2, ArrowUpRight, ArrowDownRight } from "lucide-react";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts";
import { subDays, subMonths, format, parseISO, eachDayOfInterval, eachMonthOfInterval, startOfMonth, endOfMonth, startOfDay, endOfDay } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Button } from "@/components/ui/button";

type Period = "7d" | "30d" | "3m" | "6m" | "1y";

interface FinancialLineChartProps {
  transactions: any[];
  isLoading: boolean;
}

const fmtCurrency = (v: number) =>
  v >= 1000 ? `R$ ${(v / 1000).toFixed(1)}k` : `R$ ${v.toFixed(0)}`;

const fmtFull = (v: number) =>
  `R$ ${Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`;

export default function FinancialLineChart({ transactions, isLoading }: FinancialLineChartProps) {
  const [period, setPeriod] = useState<Period>("30d");

  const { chartData, totals } = useMemo(() => {
    const paid = transactions.filter((t: any) => !!t.date_payment);
    const now = new Date();
    let start: Date;
    let bucket: "day" | "month";

    switch (period) {
      case "7d": start = subDays(now, 6); bucket = "day"; break;
      case "30d": start = subDays(now, 29); bucket = "day"; break;
      case "3m": start = subMonths(now, 3); bucket = "month"; break;
      case "6m": start = subMonths(now, 6); bucket = "month"; break;
      case "1y": start = subMonths(now, 12); bucket = "month"; break;
    }

    const map: Record<string, { receitas: number; despesas: number }> = {};
    const keyFor = (d: Date) => bucket === "day" ? format(d, "yyyy-MM-dd") : format(d, "yyyy-MM");

    // Pre-popula buckets vazios para a linha "respirar"
    if (bucket === "day") {
      eachDayOfInterval({ start, end: now }).forEach(d => {
        map[keyFor(d)] = { receitas: 0, despesas: 0 };
      });
    } else {
      eachMonthOfInterval({ start: startOfMonth(start), end: endOfMonth(now) }).forEach(d => {
        map[keyFor(d)] = { receitas: 0, despesas: 0 };
      });
    }

    paid.forEach((t: any) => {
      const d = parseISO(t.date_payment);
      if (d < (bucket === "day" ? startOfDay(start) : startOfMonth(start)) || d > endOfDay(now)) return;
      const k = keyFor(d);
      if (!map[k]) map[k] = { receitas: 0, despesas: 0 };
      const a = Number(t.amount) || 0;
      if (t.entry_type === "income") map[k].receitas += a;
      else map[k].despesas += a;
    });

    let saldoAcc = 0;
    const data = Object.entries(map)
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([k, v]) => {
        const dateObj = parseISO(bucket === "day" ? k : `${k}-01`);
        saldoAcc += v.receitas - v.despesas;
        return {
          label: bucket === "day"
            ? format(dateObj, "dd/MM", { locale: ptBR })
            : format(dateObj, "MMM/yy", { locale: ptBR }),
          Receita: v.receitas,
          Despesa: v.despesas,
          Saldo: saldoAcc,
        };
      });

    const totalRec = data.reduce((s, d) => s + d.Receita, 0);
    const totalDesp = data.reduce((s, d) => s + d.Despesa, 0);

    return { chartData: data, totals: { receita: totalRec, despesa: totalDesp, saldo: totalRec - totalDesp } };
  }, [transactions, period]);

  const periodButtons: { label: string; value: Period }[] = [
    { label: "7D", value: "7d" },
    { label: "30D", value: "30d" },
    { label: "3M", value: "3m" },
    { label: "6M", value: "6m" },
    { label: "1A", value: "1y" },
  ];

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (!active || !payload?.length) return null;
    return (
      <div className="bg-card/95 backdrop-blur border border-border rounded-xl p-3 shadow-xl text-xs space-y-1.5 min-w-[160px]">
        <p className="font-semibold text-foreground border-b border-border pb-1.5 mb-1">{label}</p>
        {payload.map((p: any) => (
          <div key={p.dataKey} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full" style={{ background: p.color }} />
              {p.name}
            </span>
            <span className="font-mono font-medium" style={{ color: p.color }}>{fmtFull(p.value)}</span>
          </div>
        ))}
      </div>
    );
  };

  const hasData = chartData.some(d => d.Receita > 0 || d.Despesa > 0);

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="bg-card border border-border rounded-2xl p-5 shadow-sm"
    >
      <div className="flex items-start justify-between mb-5 flex-wrap gap-3">
        <div>
          <h3 className="font-display font-semibold text-base flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-primary" />
            Evolução Financeira
          </h3>
          <div className="flex items-center gap-4 mt-2 text-xs">
            <div className="flex items-center gap-1.5">
              <ArrowUpRight className="w-3 h-3 text-emerald-600" />
              <span className="text-muted-foreground">Receita:</span>
              <span className="font-semibold text-emerald-600">{fmtFull(totals.receita)}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <ArrowDownRight className="w-3 h-3 text-destructive" />
              <span className="text-muted-foreground">Despesa:</span>
              <span className="font-semibold text-destructive">{fmtFull(totals.despesa)}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-muted-foreground">Saldo:</span>
              <span className={`font-semibold ${totals.saldo >= 0 ? "text-primary" : "text-destructive"}`}>{fmtFull(totals.saldo)}</span>
            </div>
          </div>
        </div>
        <div className="flex gap-1 bg-muted/50 p-1 rounded-lg">
          {periodButtons.map((b) => (
            <Button
              key={b.value}
              size="sm"
              variant={period === b.value ? "default" : "ghost"}
              className="text-xs h-7 px-3"
              onClick={() => setPeriod(b.value)}
            >
              {b.label}
            </Button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
        </div>
      ) : !hasData ? (
        <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
          <TrendingUp size={32} className="mb-3 opacity-40" />
          <p className="text-sm">Sem movimentações financeiras no período.</p>
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={300}>
          <AreaChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="gradReceita" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="hsl(160, 65%, 45%)" stopOpacity={0.35} />
                <stop offset="100%" stopColor="hsl(160, 65%, 45%)" stopOpacity={0} />
              </linearGradient>
              <linearGradient id="gradDespesa" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="hsl(0, 72%, 55%)" stopOpacity={0.25} />
                <stop offset="100%" stopColor="hsl(0, 72%, 55%)" stopOpacity={0} />
              </linearGradient>
              <linearGradient id="gradSaldo" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.4} />
                <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
              tickLine={false}
              axisLine={false}
              minTickGap={20}
            />
            <YAxis
              tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
              tickLine={false}
              axisLine={false}
              tickFormatter={fmtCurrency}
              width={60}
            />
            <Tooltip content={<CustomTooltip />} cursor={{ stroke: "hsl(var(--primary))", strokeWidth: 1, strokeDasharray: "3 3" }} />
            <Area type="monotone" dataKey="Saldo" stroke="hsl(var(--primary))" fill="url(#gradSaldo)" strokeWidth={2.5} dot={false} activeDot={{ r: 5, strokeWidth: 2, stroke: "hsl(var(--background))" }} />
            <Area type="monotone" dataKey="Receita" stroke="hsl(160, 65%, 45%)" fill="url(#gradReceita)" strokeWidth={2} dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: "hsl(var(--background))" }} />
            <Area type="monotone" dataKey="Despesa" stroke="hsl(0, 72%, 55%)" fill="url(#gradDespesa)" strokeWidth={2} dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: "hsl(var(--background))" }} />
          </AreaChart>
        </ResponsiveContainer>
      )}

      <div className="flex items-center justify-center gap-5 mt-4 text-xs">
        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-primary" />Saldo acumulado</span>
        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full" style={{ background: "hsl(160, 65%, 45%)" }} />Receita</span>
        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full" style={{ background: "hsl(0, 72%, 55%)" }} />Despesa</span>
      </div>
    </motion.div>
  );
}
