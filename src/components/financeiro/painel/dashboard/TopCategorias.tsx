import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { BarChart3 } from "lucide-react";

const BRL = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

interface Props {
  items: { categoria: string; valor: number; tipo: "receita" | "despesa" }[];
}

export default function TopCategorias({ items }: Props) {
  const max = Math.max(1, ...items.map((i) => i.valor));
  return (
    <Card className="rounded-2xl border bg-card/60 backdrop-blur h-full animate-in fade-in duration-500">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm flex items-center gap-2">
          <BarChart3 size={15} className="text-primary" />
          Top categorias
        </CardTitle>
        <p className="text-xs text-muted-foreground">Maiores movimentações do período</p>
      </CardHeader>
      <CardContent className="space-y-3">
        {items.length === 0 ? (
          <div className="py-8 text-center text-xs text-muted-foreground">Sem dados.</div>
        ) : items.slice(0, 6).map((it, idx) => {
          const pct = (it.valor / max) * 100;
          const color = it.tipo === "receita" ? "hsl(var(--success))" : "hsl(var(--destructive))";
          return (
            <div key={idx} className="space-y-1">
              <div className="flex items-baseline justify-between text-xs gap-2">
                <span className="truncate font-medium">{it.categoria}</span>
                <span className="font-mono tabular-nums shrink-0" style={{ color }}>
                  {it.tipo === "despesa" ? "-" : ""}{BRL(it.valor)}
                </span>
              </div>
              <div className="h-2 rounded-full bg-muted overflow-hidden">
                <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: color, opacity: 0.85 }} />
              </div>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
