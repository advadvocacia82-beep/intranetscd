import { motion } from "framer-motion";
import { Scale, ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { useProcessos } from "@/hooks/useProcessos";
import { TIPO_PROCESSO_LABELS, STATUS_PROCESSO_LABELS } from "@/types/juridico";

const statusColors: Record<string, string> = {
  em_andamento: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300",
  suspenso: "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-300",
  encerrado: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300",
  arquivado: "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400",
};

export default function RecentProcesses() {
  const { data: processos = [], isLoading } = useProcessos();
  const recent = processos.slice(0, 5);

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
      {recent.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
          <Scale size={32} className="mb-3 opacity-40" />
          <p className="text-sm">Nenhum processo cadastrado ainda.</p>
          <p className="text-xs mt-1">Os processos aparecerão aqui quando forem criados.</p>
        </div>
      ) : (
        <div className="divide-y divide-border">
          {recent.map((p) => (
            <Link key={p.id} to="/juridico/processos" className="flex items-center gap-3 px-5 py-3 hover:bg-muted/30 transition-colors">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">{p.titulo}</p>
                <p className="text-xs text-muted-foreground">{p.numero_processo} • {TIPO_PROCESSO_LABELS[p.tipo]}</p>
              </div>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium shrink-0 ${statusColors[p.status] || ""}`}>
                {STATUS_PROCESSO_LABELS[p.status]}
              </span>
            </Link>
          ))}
        </div>
      )}
    </motion.div>
  );
}
