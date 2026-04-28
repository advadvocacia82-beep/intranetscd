import { motion } from "framer-motion";
import { FileText, Brain, Calculator, UserPlus, MessageSquare, FolderPlus } from "lucide-react";
import { Link } from "react-router-dom";

const actions = [
  { label: "Assistente IA", icon: Brain, path: "/ia/assistente", color: "bg-primary/10 text-primary" },
  { label: "Pesquisa Juris.", icon: FileText, path: "/ia/pesquisa-jurisprudencial", color: "bg-accent/15 text-accent" },
  { label: "Calculadora", icon: Calculator, path: "/juridico/calculadora", color: "bg-success/15 text-success" },
  { label: "Novo Cliente", icon: UserPlus, path: "/crm/clientes", color: "bg-info/15 text-info" },
  { label: "Mensagens", icon: MessageSquare, path: "/comunicacao/mensagens", color: "bg-warning/15 text-warning" },
  { label: "Documento", icon: FolderPlus, path: "/documentos/templates", color: "bg-primary/10 text-primary" },
];

export default function QuickActions() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.2 }}
      className="bg-card border border-border rounded-xl p-5"
    >
      <h3 className="font-display font-semibold text-sm mb-4">Ações Rápidas</h3>
      <div className="grid grid-cols-3 gap-3">
        {actions.map((a, i) => {
          const Icon = a.icon;
          return (
            <Link
              key={i}
              to={a.path}
              className="flex flex-col items-center gap-2 p-3 rounded-lg hover:bg-muted/50 transition-colors group"
            >
              <div className={`p-2.5 rounded-lg ${a.color} group-hover:scale-105 transition-transform`}>
                <Icon size={18} />
              </div>
              <span className="text-[11px] font-medium text-muted-foreground">{a.label}</span>
            </Link>
          );
        })}
      </div>
    </motion.div>
  );
}
