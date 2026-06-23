import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useUserRole } from "@/hooks/useUserRole";
import { AlertTriangle } from "lucide-react";
import { Link } from "react-router-dom";

export default function BudgetBanner() {
  const { isAdmin } = useUserRole();

  const { data } = useQuery({
    queryKey: ["ai-budget-banner"],
    enabled: isAdmin,
    refetchInterval: 5 * 60 * 1000,
    queryFn: async () => {
      const { data: cfg } = await (supabase as any)
        .from("ai_budget_settings").select("*").limit(1).maybeSingle();
      if (!cfg) return null;
      const start = new Date();
      start.setDate(Math.max(1, cfg.period_start_day ?? 1));
      start.setHours(0, 0, 0, 0);
      if (new Date() < start) start.setMonth(start.getMonth() - 1);
      const { data: rows } = await (supabase as any)
        .from("ai_usage_logs").select("cost_usd").gte("created_at", start.toISOString());
      const used = (rows ?? []).reduce((s: number, r: any) => s + (Number(r.cost_usd) || 0), 0);
      const limit = Number(cfg.monthly_limit_usd) || 0;
      const pct = limit > 0 ? (used / limit) * 100 : 0;
      return { pct, used, limit, threshold: cfg.alert_threshold_pct ?? 80 };
    },
  });

  if (!isAdmin || !data) return null;
  if (data.pct < data.threshold) return null;

  const over = data.pct >= 100;
  return (
    <div className={`px-4 py-2 text-sm flex items-center justify-between border-b ${
      over ? "bg-destructive/10 text-destructive border-destructive/30"
           : "bg-yellow-500/10 text-yellow-700 dark:text-yellow-400 border-yellow-500/30"
    }`}>
      <div className="flex items-center gap-2">
        <AlertTriangle className="h-4 w-4" />
        <span>
          {over ? "Limite mensal de IA estourado" : "Consumo de IA acima do limite de alerta"} —
          {" "}US$ {data.used.toFixed(2)} / US$ {data.limit.toFixed(2)} ({data.pct.toFixed(0)}%)
        </span>
      </div>
      <Link to="/admin/custos-ia" className="underline font-medium">Ver detalhes</Link>
    </div>
  );
}
