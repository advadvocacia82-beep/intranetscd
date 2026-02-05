import { motion } from "framer-motion";
import { Calendar } from "lucide-react";

export default function DeadlinesWidget() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.4 }}
      className="bg-card border border-border rounded-xl"
    >
      <div className="flex items-center justify-between px-5 py-4 border-b border-border">
        <h3 className="font-display font-semibold text-sm">Prazos Próximos</h3>
        <Calendar size={16} className="text-muted-foreground" />
      </div>
      <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
        <Calendar size={32} className="mb-3 opacity-40" />
        <p className="text-sm">Nenhum prazo cadastrado.</p>
        <p className="text-xs mt-1">Os prazos aparecerão aqui quando forem criados.</p>
      </div>
    </motion.div>
  );
}
