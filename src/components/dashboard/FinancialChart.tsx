import { motion } from "framer-motion";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";

const data = [
  { month: "Set", receitas: 42000, despesas: 28000 },
  { month: "Out", receitas: 38000, despesas: 25000 },
  { month: "Nov", receitas: 51000, despesas: 30000 },
  { month: "Dez", receitas: 47000, despesas: 32000 },
  { month: "Jan", receitas: 55000, despesas: 29000 },
  { month: "Fev", receitas: 48000, despesas: 27000 },
];

export default function FinancialChart() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.5 }}
      className="bg-card border border-border rounded-xl p-5"
    >
      <h3 className="font-display font-semibold text-sm mb-4">Receitas vs Despesas</h3>
      <div className="h-[220px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} barGap={4}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(220 15% 88%)" vertical={false} />
            <XAxis dataKey="month" tick={{ fontSize: 11, fill: "hsl(220 10% 46%)" }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fontSize: 11, fill: "hsl(220 10% 46%)" }} axisLine={false} tickLine={false} tickFormatter={(v) => `${v / 1000}k`} />
            <Tooltip
              contentStyle={{
                background: "hsl(0 0% 100%)",
                border: "1px solid hsl(220 15% 88%)",
                borderRadius: "8px",
                fontSize: "12px",
              }}
              formatter={(value: number) =>
                new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value)
              }
            />
            <Bar dataKey="receitas" fill="hsl(222 60% 18%)" radius={[4, 4, 0, 0]} name="Receitas" />
            <Bar dataKey="despesas" fill="hsl(40 75% 50%)" radius={[4, 4, 0, 0]} name="Despesas" />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </motion.div>
  );
}
