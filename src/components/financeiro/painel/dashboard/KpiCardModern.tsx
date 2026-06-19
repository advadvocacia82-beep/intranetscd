import { ResponsiveContainer, AreaChart, Area } from "recharts";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";

export type Tone = "primary" | "success" | "destructive" | "warning";

const TONE: Record<Tone, { text: string; bg: string; stroke: string; fill: string }> = {
  primary:     { text: "text-primary",     bg: "bg-primary/10",     stroke: "hsl(var(--primary))",     fill: "url(#g-primary)" },
  success:     { text: "text-success",     bg: "bg-success/10",     stroke: "hsl(var(--success))",     fill: "url(#g-success)" },
  destructive: { text: "text-destructive", bg: "bg-destructive/10", stroke: "hsl(var(--destructive))", fill: "url(#g-destructive)" },
  warning:     { text: "text-amber-600 dark:text-amber-400", bg: "bg-amber-500/10", stroke: "hsl(45 95% 50%)", fill: "url(#g-warning)" },
};

interface Props {
  icon: any;
  label: string;
  value: string;
  sub?: string;
  tone?: Tone;
  spark?: number[];
  delta?: { value: number; suffix?: string };
}

export default function KpiCardModern({ icon: Icon, label, value, sub, tone = "primary", spark, delta }: Props) {
  const t = TONE[tone];
  const data = (spark && spark.length ? spark : [0, 0]).map((v, i) => ({ i, v }));
  return (
    <Card className="relative overflow-hidden rounded-2xl border-2 border-border/60 bg-card shadow-sm transition-all hover:shadow-lg hover:border-primary/40 animate-in fade-in slide-in-from-bottom-2 duration-500">
      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className={cn("inline-flex h-9 w-9 items-center justify-center rounded-xl shadow-sm", t.bg)}>
                <Icon size={17} className={t.text} />
              </span>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
            </div>
            <div className={cn("mt-3 text-[1.6rem] leading-tight font-bold font-mono tabular-nums break-words", t.text)} title={value}>{value}</div>
            {sub && <p className="mt-1 text-xs text-muted-foreground">{sub}</p>}
            {delta && (
              <p className={cn("mt-1 text-[11px] font-medium", delta.value >= 0 ? "text-success" : "text-destructive")}>
                {delta.value >= 0 ? "▲" : "▼"} {Math.abs(delta.value).toFixed(1)}%{delta.suffix ?? ""}
              </p>
            )}
          </div>
          {spark && spark.length > 1 && (
            <div className="h-12 w-20 shrink-0 -mr-1 opacity-80">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data} margin={{ top: 2, right: 0, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="g-primary" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.45} />
                      <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="g-success" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="hsl(var(--success))" stopOpacity={0.45} />
                      <stop offset="100%" stopColor="hsl(var(--success))" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="g-destructive" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="hsl(var(--destructive))" stopOpacity={0.45} />
                      <stop offset="100%" stopColor="hsl(var(--destructive))" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="g-warning" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="hsl(45 95% 50%)" stopOpacity={0.45} />
                      <stop offset="100%" stopColor="hsl(45 95% 50%)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <Area type="monotone" dataKey="v" stroke={t.stroke} strokeWidth={1.8} fill={t.fill} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}

