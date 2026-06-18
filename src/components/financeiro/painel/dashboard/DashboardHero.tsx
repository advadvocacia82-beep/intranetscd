import { Wallet, TrendingUp, TrendingDown } from "lucide-react";
import { Card } from "@/components/ui/card";
import { ResponsiveContainer, AreaChart, Area, Tooltip } from "recharts";
import { cn } from "@/lib/utils";

const BRL = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

interface Props {
  saldo: number;
  recebido: number;
  pagas: number;
  spark: { mes: string; saldo: number }[];
  deltaPct?: number | null;
}

export default function DashboardHero({ saldo, recebido, pagas, spark, deltaPct }: Props) {
  const positive = saldo >= 0;
  return (
    <Card className="relative overflow-hidden rounded-2xl border-0 bg-gradient-to-br from-primary/10 via-card to-card shadow-md animate-in fade-in slide-in-from-top-2 duration-500">
      <div className="absolute inset-0 bg-grid-white/[0.02] pointer-events-none" />
      <div className="relative grid gap-6 p-6 md:grid-cols-[1.2fr_1fr] md:p-7">
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-primary/15 text-primary">
              <Wallet size={16} />
            </span>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Saldo do período
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <h2 className={cn("text-4xl md:text-5xl font-bold font-mono tabular-nums leading-none", positive ? "text-success" : "text-destructive")}>
              {BRL(saldo)}
            </h2>
            {deltaPct != null && Number.isFinite(deltaPct) && (
              <span className={cn(
                "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold",
                deltaPct >= 0 ? "bg-success/15 text-success" : "bg-destructive/15 text-destructive",
              )}>
                {deltaPct >= 0 ? <TrendingUp size={12}/> : <TrendingDown size={12}/>}
                {Math.abs(deltaPct).toFixed(1)}%
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3 pt-3 max-w-md">
            <div className="rounded-xl border bg-background/40 p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Recebido</p>
              <p className="mt-1 text-lg font-mono tabular-nums font-semibold text-success">{BRL(recebido)}</p>
            </div>
            <div className="rounded-xl border bg-background/40 p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Pago</p>
              <p className="mt-1 text-lg font-mono tabular-nums font-semibold text-destructive">- {BRL(pagas)}</p>
            </div>
          </div>
        </div>
        <div className="min-h-[140px]">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={spark} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="hero-grad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.5} />
                  <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                </linearGradient>
              </defs>
              <Tooltip
                cursor={{ stroke: "hsl(var(--primary))", strokeWidth: 1 }}
                contentStyle={{ background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }}
                formatter={(v: any) => BRL(Number(v))}
              />
              <Area type="monotone" dataKey="saldo" stroke="hsl(var(--primary))" strokeWidth={2.2} fill="url(#hero-grad)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </Card>
  );
}
