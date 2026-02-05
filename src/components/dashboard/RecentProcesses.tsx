import { motion } from "framer-motion";
import { Scale, ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";

export default function RecentProcesses() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.3 }}
      className="bg-card border border-border rounded-xl"
    >
      <div className="flex items-center justify-between px-5 py-4 border-b border-border">
        <h3 className="font-display font-semibold text-sm">Processos Recentes</h3>
        <Link to="/juridico/processos" className="text-xs text-accent font-medium hover:underline flex items-center gap-1">
          Ver todos <ArrowRight size={12} />
        </Link>
      </div>
      <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
        <Scale size={32} className="mb-3 opacity-40" />
        <p className="text-sm">Nenhum processo cadastrado ainda.</p>
        <p className="text-xs mt-1">Os processos aparecerão aqui quando forem criados.</p>
      </div>
    </motion.div>
  );
}
