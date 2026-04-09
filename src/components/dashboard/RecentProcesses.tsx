import { useMemo } from "react";
import { motion } from "framer-motion";
import { Scale, ArrowRight, Loader2 } from "lucide-react";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";

interface RecentProcessesProps {
  lawsuits: any[];
  isLoading: boolean;
}

export default function RecentProcesses({ lawsuits, isLoading }: RecentProcessesProps) {
  const recent = useMemo(() => {
    return [...lawsuits]
      .sort((a, b) => {
        const da = a.created_at || "";
        const db = b.created_at || "";
        return db.localeCompare(da);
      })
      .slice(0, 5);
  }, [lawsuits]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.3 }}
      className="bg-card border border-border rounded-2xl shadow-sm"
    >
      <div className="flex items-center justify-between px-5 py-4 border-b border-border">
        <h3 className="font-display font-semibold text-sm">Processos Recentes (ADVBOX)</h3>
        <Link to="/advbox/processos" className="text-xs text-accent font-medium hover:underline flex items-center gap-1">
          Ver todos <ArrowRight size={12} />
        </Link>
      </div>
      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
        </div>
      ) : recent.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
          <Scale size={32} className="mb-3 opacity-40" />
          <p className="text-sm">Nenhum processo encontrado no ADVBOX.</p>
        </div>
      ) : (
        <div className="divide-y divide-border">
          {recent.map((l: any) => (
            <Link key={l.id} to={`/advbox/processos/${l.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-muted/30 transition-colors">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">
                  {l.customers?.map((c: any) => c.name).join(", ") || "Sem cliente"}
                </p>
                <p className="text-xs text-muted-foreground">
                  {l.process_number || "Sem número"} • {l.type || "—"} • {l.responsible || "—"}
                </p>
              </div>
              <Badge variant={l.status_closure ? "secondary" : "default"} className="text-[10px] shrink-0">
                {l.status_closure ? "Inativo" : "Ativo"}
              </Badge>
            </Link>
          ))}
        </div>
      )}
    </motion.div>
  );
}
