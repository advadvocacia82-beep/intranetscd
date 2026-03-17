import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { TrendingUp, Loader2 } from "lucide-react";
import { useAdvboxAllTransactions } from "@/hooks/useAdvbox";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from "recharts";
import { subMonths, format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Button } from "@/components/ui/button";

type Period = "1m" | "6m" | "1y";

export default function FinancialLineChart() {
  const { data, isLoading } = useAdvboxAllTransactions();
  const transactions = data?.data || [];
  const [period, setPeriod] = useState<Period>("6m");

  const chartData = useMemo(() => {
    if (!transactions.length) return [];
    const paid = transactions.filter((t: any) => !!t.date_payment);
    const now = new Date();
    const start = period === "1m" ? subMonths(now, 1) : period === "6m" ? subMonths(now, 6) : subMonths(now, 12);

    const monthMap: Record<string, { receitas: number; despesas: number }> = {};
    paid.forEach((t: any) => {
      const d = parseISO(t.date_payment);
      if (d < start) return;
      const key = format(d, "yyyy-MM");
      if (!monthMap[key]) monthMap[key] = { receitas: 0, despesas: 0 };
      const amount = Number(t.amount) || 0;
      if (t.entry_type === "income") monthMap[key].receitas += amount;
      else monthMap[key].despesas += amount;
    });

    return Object.entries(monthMap)
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([month, v]) => ({
        mes: format(parseISO(month + "-01"), "MMM/yy", { locale: ptBR }),
        Receita: v.receitas,
        Despesa: v.despesas,
        Saldo: v.receitas - v.despesas,
      }));
  }, [transactions, period]);

  const periodButtons: { label: string; value: Period }[] = [
    { label: "1 mês", value: "1m" },
    { label: "6 meses", value: "6m" },
    { label: "1 ano", value: "1y" },
  ];

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (!active || !payload?.length) return null;
    return (
      <div className="bg-card border border-border rounded-xl p-3 shadow-lg text-xs space-y-1">
        <p className="font-semibold text-foreground">{label}</p>
        {payload.map((p: any) => (
          <p key={p.dataKey} style={{ color: p.color }}>
            {p.name}: R$ {Number(p.value).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
          </p>
        ))}
      </div>
    );
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.4 }}
      className="bg-card border border-border rounded-2xl p-5 shadow-sm"
    >
      <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
        <h3 className="font-display font-semibold text-sm flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-primary" />
          Evolução Financeira
        </h3>
        <div className="flex gap-1">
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
        <div className="flex items-center justify-center py-16">
          <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
        </div>
      ) : chartData.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
          <TrendingUp size={32} className="mb-3 opacity-40" />
          <p className="text-sm">Sem dados financeiros para o período.</p>
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={280}>
          <AreaChart data={chartData}>
            <defs>
              <linearGradient id="gradReceita" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="hsl(160, 60%, 40%)" stopOpacity={0.3} />
                <stop offset="95%" stopColor="hsl(160, 60%, 40%)" stopOpacity={0} />
              </linearGradient>
              <linearGradient id="gradDespesa" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="hsl(0, 72%, 51%)" stopOpacity={0.3} />
                <stop offset="95%" stopColor="hsl(0, 72%, 51%)" stopOpacity={0} />
              </linearGradient>
              <linearGradient id="gradSaldo" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="hsl(220, 70%, 50%)" stopOpacity={0.3} />
                <stop offset="95%" stopColor="hsl(220, 70%, 50%)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
            <XAxis dataKey="mes" tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" />
            <YAxis tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" />
            <Tooltip content={<CustomTooltip />} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Area type="monotone" dataKey="Receita" stroke="hsl(160, 60%, 40%)" fill="url(#gradReceita)" strokeWidth={2} dot={false} />
            <Area type="monotone" dataKey="Despesa" stroke="hsl(0, 72%, 51%)" fill="url(#gradDespesa)" strokeWidth={2} dot={false} />
            <Area type="monotone" dataKey="Saldo" stroke="hsl(220, 70%, 50%)" fill="url(#gradSaldo)" strokeWidth={2.5} dot={false} />
          </AreaChart>
        </ResponsiveContainer>
      )}
    </motion.div>
  );
}
