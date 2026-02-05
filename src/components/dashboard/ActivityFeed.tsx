import { motion } from "framer-motion";
import { Clock } from "lucide-react";

export default function ActivityFeed() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.6 }}
      className="bg-card border border-border rounded-xl"
    >
      <div className="px-5 py-4 border-b border-border">
        <h3 className="font-display font-semibold text-sm">Atividades Recentes</h3>
      </div>
      <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
        <Clock size={32} className="mb-3 opacity-40" />
        <p className="text-sm">Nenhuma atividade recente.</p>
        <p className="text-xs mt-1">As atividades aparecerão aqui conforme você utilizar o sistema.</p>
      </div>
    </motion.div>
  );
}
