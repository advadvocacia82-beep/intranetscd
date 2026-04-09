import { motion } from "framer-motion";
import { Clock, FileText, User } from "lucide-react";
import { formatDistanceToNow, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";

interface ActivityFeedProps {
  tasks?: any[];
}

export default function ActivityFeed({ tasks = [] }: ActivityFeedProps) {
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
      {tasks.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
          <Clock size={32} className="mb-3 opacity-40" />
          <p className="text-sm">Nenhuma atividade recente.</p>
        </div>
      ) : (
        <div className="divide-y divide-border">
          {tasks.map((t: any) => (
            <div key={t.id} className="flex items-start gap-3 px-5 py-3">
              <div className="mt-0.5 rounded-full bg-primary/10 p-1.5">
                <FileText size={14} className="text-primary" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">{t.task || "Atividade"}</p>
                <p className="text-xs text-muted-foreground truncate">
                  {t.customers_display || "—"}
                  {t.responsible && ` • ${t.responsible}`}
                </p>
              </div>
              <span className="text-[11px] text-muted-foreground whitespace-nowrap shrink-0">
                {t.created_at_advbox
                  ? formatDistanceToNow(parseISO(t.created_at_advbox), { addSuffix: true, locale: ptBR })
                  : "—"}
              </span>
            </div>
          ))}
        </div>
      )}
    </motion.div>
  );
}
