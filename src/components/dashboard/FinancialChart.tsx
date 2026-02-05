import { motion } from "framer-motion";
import { DollarSign } from "lucide-react";

export default function FinancialChart() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.5 }}
      className="bg-card border border-border rounded-xl p-5"
    >
      <h3 className="font-display font-semibold text-sm mb-4">Receitas vs Despesas</h3>
      <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
        <DollarSign size={32} className="mb-3 opacity-40" />
        <p className="text-sm">Nenhum dado financeiro disponível.</p>
        <p className="text-xs mt-1">Os gráficos serão exibidos quando houver movimentações.</p>
      </div>
    </motion.div>
  );
}
