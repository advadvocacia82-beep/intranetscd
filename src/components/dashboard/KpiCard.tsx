import { motion } from "framer-motion";
import { LucideIcon } from "lucide-react";

interface KpiCardProps {
  title: string;
  value: string;
  subtitle?: string;
  icon: LucideIcon;
  delay?: number;
  variant?: "default" | "gold" | "navy";
}

export default function KpiCard({ title, value, subtitle, icon: Icon, delay = 0, variant = "default" }: KpiCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay }}
      whileHover={{ y: -2 }}
      className={`rounded-xl p-3 border transition-all duration-200 shadow-sm hover:shadow-md ${
        variant === "gold"
          ? "bg-accent/10 border-accent/20"
          : variant === "navy"
          ? "bg-primary/5 border-primary/10"
          : "bg-card border-border"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="space-y-1 min-w-0">
          <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider truncate">{title}</p>
          <p className="text-xl font-bold font-display text-foreground leading-none">{value}</p>
          {subtitle && <p className="text-[10px] text-muted-foreground leading-tight line-clamp-2">{subtitle}</p>}
        </div>
        <div className={`p-1.5 rounded-lg shrink-0 ${
          variant === "gold" ? "bg-accent/15 text-accent" : variant === "navy" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
        }`}>
          <Icon size={14} />
        </div>
      </div>
    </motion.div>
  );
}