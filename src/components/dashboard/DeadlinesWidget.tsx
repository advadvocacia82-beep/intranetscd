import { motion } from "framer-motion";
import { Calendar, ArrowRight, AlertTriangle } from "lucide-react";
import { Link } from "react-router-dom";
import { usePrazos } from "@/hooks/usePrazos";
import { differenceInDays, parseISO, format } from "date-fns";
import { ptBR } from "date-fns/locale";

export default function DeadlinesWidget() {
  const { data: prazos = [] } = usePrazos();
  const pendentes = prazos
    .filter((p) => p.status === "pendente")
    .sort((a, b) => new Date(a.data_prazo).getTime() - new Date(b.data_prazo).getTime())
    .slice(0, 5);

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.4 }}
      className="bg-card border border-border rounded-xl"
    >
      <div className="flex items-center justify-between px-5 py-4 border-b border-border">
        <h3 className="font-display font-semibold text-sm">Prazos Próximos</h3>
        <Link to="/juridico/prazos" className="text-xs text-accent font-medium hover:underline flex items-center gap-1">
          Ver todos <ArrowRight size={12} />
        </Link>
      </div>
      {pendentes.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
          <Calendar size={32} className="mb-3 opacity-40" />
          <p className="text-sm">Nenhum prazo pendente.</p>
          <p className="text-xs mt-1">Os prazos aparecerão aqui quando forem criados.</p>
        </div>
      ) : (
        <div className="divide-y divide-border">
          {pendentes.map((p) => {
            const days = differenceInDays(parseISO(p.data_prazo), new Date());
            const isUrgent = days <= 3;
            return (
              <Link key={p.id} to="/juridico/prazos" className="flex items-center gap-3 px-5 py-3 hover:bg-muted/30 transition-colors">
                <div className={`flex flex-col items-center w-10 shrink-0 ${isUrgent ? "text-red-500" : "text-muted-foreground"}`}>
                  <span className="text-lg font-bold font-display">{format(parseISO(p.data_prazo), "dd")}</span>
                  <span className="text-[9px] uppercase">{format(parseISO(p.data_prazo), "MMM", { locale: ptBR })}</span>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{p.titulo}</p>
                  {p.processo && <p className="text-xs text-muted-foreground">{p.processo.numero_processo}</p>}
                </div>
                {isUrgent && <AlertTriangle className="w-4 h-4 text-red-500 shrink-0" />}
              </Link>
            );
          })}
        </div>
      )}
    </motion.div>
  );
}
