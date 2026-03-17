import { useMemo } from "react";
import { motion } from "framer-motion";
import { DollarSign, Loader2, ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { useAdvboxTransactions } from "@/hooks/useAdvbox";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";

export default function FinancialChart() {
  const { data, isLoading } = useAdvboxTransactions();
  const transactions = data?.data || [];

  const chartData = useMemo(() => {
    if (!transactions.length) return [];
    const paid = transactions.filter((t: any) => !!t.date_payment);
    const monthMap: Record<string, { receitas: number; despesas: number }> = {};
    paid.forEach((t: any) => {
      const month = t.date_payment.substring(0, 7); // YYYY-MM
      if (!monthMap[month]) monthMap[month] = { receitas: 0, despesas: 0 };
      const amount = Number(t.amount) || 0;
      if (t.entry_type === "income") {
        monthMap[month].receitas += amount;
      } else {
        monthMap[month].despesas += amount;
      }
    });
    return Object.entries(monthMap)
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-6)
      .map(([month, vals]) => ({
        mes: month.split("-").reverse().join("/"),
        Receitas: vals.receitas,
        Despesas: vals.despesas,
      }));
  }, [transactions]);

  const paid = transactions.filter((t: any) => !!t.date_payment);
  const totalReceitas = paid
    .filter((t: any) => t.entry_type === "income")
    .reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0);
  const totalDespesas = paid
    .filter((t: any) => t.entry_type !== "income")
    .reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0);

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.5 }}
      className="bg-card border border-border rounded-2xl p-5 shadow-sm"
    >
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-display font-semibold text-sm">Receitas vs Despesas (ADVBOX)</h3>
        <Link to="/advbox/transacoes" className="text-xs text-accent font-medium hover:underline flex items-center gap-1">
          Ver tudo <ArrowRight size={12} />
        </Link>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
        </div>
      ) : chartData.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
          <DollarSign size={32} className="mb-3 opacity-40" />
          <p className="text-sm">Nenhum dado financeiro no ADVBOX.</p>
        </div>
      ) : (
        <>
          <div className="flex gap-6 mb-4 text-sm">
            <div>
              <span className="text-muted-foreground">Receitas: </span>
              <span className="font-semibold text-emerald-600">
                R$ {totalReceitas.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground">Despesas: </span>
              <span className="font-semibold text-destructive">
                R$ {totalDespesas.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
              </span>
            </div>
          </div>
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="mes" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip formatter={(v: number) => `R$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`} />
              <Legend />
              <Bar dataKey="Receitas" fill="hsl(160, 60%, 40%)" radius={[6, 6, 0, 0]} animationDuration={800} />
              <Bar dataKey="Despesas" fill="hsl(0, 72%, 51%)" radius={[6, 6, 0, 0]} animationDuration={800} />
            </BarChart>
          </ResponsiveContainer>
        </>
      )}
    </motion.div>
  );
}
