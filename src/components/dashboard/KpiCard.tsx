import { motion } from "framer-motion";
import { LucideIcon, TrendingUp, TrendingDown } from "lucide-react";

interface KpiCardProps {
  title: string;
  value: string;
  subtitle?: string;
  icon: LucideIcon;
  trend?: { value: string; positive: boolean };
  delay?: number;
  variant?: "default" | "gold" | "navy";
}

export default function KpiCard({ title, value, subtitle, icon: Icon, trend, delay = 0, variant = "default" }: KpiCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay }}
      className={`rounded-xl p-5 border transition-shadow hover:shadow-md ${
        variant === "gold"
          ? "bg-accent/10 border-accent/20"
          : variant === "navy"
          ? "bg-primary/5 border-primary/10"
          : "bg-card border-border"
      }`}
    >
      <div className="flex items-start justify-between">
        <div className="space-y-3">
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{title}</p>
          <p className="text-2xl font-bold font-display text-foreground">{value}</p>
          {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
          {trend && (
            <div className={`flex items-center gap-1 text-xs font-medium ${trend.positive ? "text-success" : "text-destructive"}`}>
              {trend.positive ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
              <span>{trend.value}</span>
            </div>
          )}
        </div>
        <div className={`p-2.5 rounded-lg ${
          variant === "gold" ? "bg-accent/15 text-accent" : variant === "navy" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
        }`}>
          <Icon size={20} />
        </div>
      </div>
    </motion.div>
  );
}
