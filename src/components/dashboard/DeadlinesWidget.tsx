import { motion } from "framer-motion";
import { AlertTriangle, Clock, Calendar } from "lucide-react";

const deadlines = [
  { title: "Contestação - Maria Silva", date: "07/02/2026", daysLeft: 2, urgency: "critical" },
  { title: "Recurso Ordinário - João Oliveira", date: "10/02/2026", daysLeft: 5, urgency: "warning" },
  { title: "Manifestação - Ana Souza", date: "14/02/2026", daysLeft: 9, urgency: "normal" },
  { title: "Juntada de Documentos - Pedro Santos", date: "18/02/2026", daysLeft: 13, urgency: "normal" },
];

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
      <div className="divide-y divide-border">
        {deadlines.map((d, i) => (
          <div key={i} className="px-5 py-3.5 flex items-center gap-3">
            {d.urgency === "critical" ? (
              <AlertTriangle size={15} className="text-destructive shrink-0" />
            ) : d.urgency === "warning" ? (
              <Clock size={15} className="text-warning shrink-0" />
            ) : (
              <Clock size={15} className="text-muted-foreground shrink-0" />
            )}
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium text-foreground truncate">{d.title}</p>
              <p className="text-[11px] text-muted-foreground">{d.date}</p>
            </div>
            <span className={`text-[10px] font-bold px-2 py-1 rounded-full whitespace-nowrap ${
              d.urgency === "critical"
                ? "bg-destructive/10 text-destructive"
                : d.urgency === "warning"
                ? "bg-warning/10 text-warning"
                : "bg-muted text-muted-foreground"
            }`}>
              {d.daysLeft}d
            </span>
          </div>
        ))}
      </div>
    </motion.div>
  );
}
