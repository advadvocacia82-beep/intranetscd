import { motion } from "framer-motion";
import { Clock, ArrowRight } from "lucide-react";

const processes = [
  { id: "0012345-67.2024.5.01.0001", client: "Maria Silva", type: "Trabalhista", status: "Em andamento", statusColor: "bg-info" },
  { id: "0098765-43.2024.8.19.0001", client: "João Oliveira", type: "Previdenciário", status: "Aguardando prazo", statusColor: "bg-warning" },
  { id: "0054321-12.2024.8.19.0001", client: "Ana Souza", type: "Bancário", status: "Sentença favorável", statusColor: "bg-success" },
  { id: "0011223-44.2024.5.01.0002", client: "Pedro Santos", type: "Direitos Autistas", status: "Petição inicial", statusColor: "bg-accent" },
  { id: "0033445-55.2024.8.19.0003", client: "Carla Lima", type: "Previdenciário", status: "Recurso", statusColor: "bg-primary" },
];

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
        <button className="text-xs text-accent font-medium hover:underline flex items-center gap-1">
          Ver todos <ArrowRight size={12} />
        </button>
      </div>
      <div className="divide-y divide-border">
        {processes.map((p, i) => (
          <div key={i} className="px-5 py-3.5 flex items-center gap-4 hover:bg-muted/30 transition-colors cursor-pointer">
            <div className={`w-2 h-2 rounded-full shrink-0 ${p.statusColor}`} />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-foreground truncate">{p.client}</p>
              <p className="text-[11px] text-muted-foreground truncate">{p.id}</p>
            </div>
            <span className="text-[10px] font-medium text-muted-foreground bg-muted px-2 py-1 rounded-full whitespace-nowrap">
              {p.type}
            </span>
            <span className="text-[10px] text-muted-foreground whitespace-nowrap">{p.status}</span>
          </div>
        ))}
      </div>
    </motion.div>
  );
}
