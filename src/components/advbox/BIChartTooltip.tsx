import { TooltipProps } from "recharts";

export function BIChartTooltip({ active, payload, label, total }: TooltipProps<any, any> & { total?: number }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-card border border-border rounded-lg shadow-lg p-3 text-xs">
      {label && <div className="font-semibold text-foreground mb-1.5">{label}</div>}
      <div className="space-y-1">
        {payload.map((p, i) => {
          const value = typeof p.value === "number" ? p.value : Number(p.value);
          const pct = total && total > 0 ? `(${((value / total) * 100).toFixed(1)}%)` : "";
          return (
            <div key={i} className="flex items-center gap-2 tabular-nums">
              <span className="w-2 h-2 rounded-sm" style={{ background: p.color || p.fill }} />
              <span className="text-muted-foreground">{p.name}:</span>
              <span className="font-medium text-foreground">{value.toLocaleString("pt-BR")} {pct}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
