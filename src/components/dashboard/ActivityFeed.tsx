import { motion } from "framer-motion";
import { FileText, MessageSquare, DollarSign, Scale, UserCheck } from "lucide-react";

const activities = [
  { icon: Scale, text: "Sentença favorável no processo de Maria Silva", time: "Há 2h", color: "text-success" },
  { icon: FileText, text: "Petição inicial gerada por IA para Pedro Santos", time: "Há 3h", color: "text-accent" },
  { icon: DollarSign, text: "Pagamento de honorários recebido - R$ 3.500", time: "Há 5h", color: "text-primary" },
  { icon: MessageSquare, text: "Nova mensagem de João Oliveira via WhatsApp", time: "Há 6h", color: "text-info" },
  { icon: UserCheck, text: "Novo cliente cadastrado: Fernanda Costa", time: "Ontem", color: "text-muted-foreground" },
];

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
      <div className="divide-y divide-border">
        {activities.map((a, i) => {
          const Icon = a.icon;
          return (
            <div key={i} className="px-5 py-3.5 flex items-start gap-3">
              <Icon size={15} className={`${a.color} mt-0.5 shrink-0`} />
              <div className="flex-1 min-w-0">
                <p className="text-xs text-foreground leading-relaxed">{a.text}</p>
                <p className="text-[10px] text-muted-foreground mt-1">{a.time}</p>
              </div>
            </div>
          );
        })}
      </div>
    </motion.div>
  );
}
