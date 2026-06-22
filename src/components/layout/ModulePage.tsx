import { motion } from "framer-motion";
import { LucideIcon } from "lucide-react";

interface ModulePageProps {
  title: string;
  description: string;
  icon: LucideIcon;
  /** Ação opcional renderizada no topo direito (ex: botão "Manual desta tela"). */
  headerAction?: React.ReactNode;
  children?: React.ReactNode;
}

export default function ModulePage({ title, description, icon: Icon, headerAction, children }: ModulePageProps) {
  return (
    <div className="max-w-[1400px] space-y-6">
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-center gap-4"
      >
        <div className="p-3 rounded-xl bg-primary/10 text-primary">
          <Icon size={24} />
        </div>
        <div className="flex-1">
          <h1 className="text-2xl font-display font-bold text-foreground">{title}</h1>
          <p className="text-sm text-muted-foreground mt-0.5">{description}</p>
        </div>
        {headerAction && <div className="shrink-0">{headerAction}</div>}
      </motion.div>

      {children || (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          className="bg-card border border-border rounded-xl p-12 flex flex-col items-center justify-center text-center"
        >
          <div className="p-4 rounded-2xl bg-muted mb-4">
            <Icon size={32} className="text-muted-foreground" />
          </div>
          <h2 className="font-display font-semibold text-lg text-foreground mb-2">
            Módulo em Desenvolvimento
          </h2>
          <p className="text-sm text-muted-foreground max-w-md">
            Este módulo está sendo preparado e estará disponível em breve.
            Entre em contato com a administração para mais informações.
          </p>
        </motion.div>
      )}
    </div>
  );
}

