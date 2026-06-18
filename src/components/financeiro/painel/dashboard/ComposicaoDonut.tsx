import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from "recharts";

const BRL = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

interface Props {
  recebido: number;
  aReceber: number;
  pagas: number;
}

export default function ComposicaoDonut({ recebido, aReceber, pagas }: Props) {
  const data = [
    { name: "Recebido",  value: recebido,  color: "hsl(var(--success))" },
    { name: "A receber", value: aReceber,  color: "hsl(var(--primary))" },
    { name: "Pago",      value: pagas,     color: "hsl(var(--destructive))" },
  ].filter((d) => d.value > 0);

  const total = data.reduce((s, d) => s + d.value, 0);

  return (
    <Card className="rounded-2xl border bg-card/60 backdrop-blur animate-in fade-in duration-500">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm">Composição do período</CardTitle>
        <p className="text-xs text-muted-foreground">Distribuição de entradas e saídas</p>
      </CardHeader>
      <CardContent className="h-[280px] relative">
        {total === 0 ? (
          <div className="h-full flex items-center justify-center text-sm text-muted-foreground">Sem dados</div>
        ) : (
          <>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Tooltip
                  contentStyle={{ background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }}
                  formatter={(v: any, n: any) => [BRL(Number(v)), n]}
                />
                <Pie data={data} dataKey="value" nameKey="name" innerRadius={64} outerRadius={96} paddingAngle={3} stroke="hsl(var(--card))" strokeWidth={2}>
                  {data.map((d, i) => <Cell key={i} fill={d.color} />)}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Total</p>
              <p className="text-lg font-mono tabular-nums font-bold">{BRL(total)}</p>
            </div>
          </>
        )}
        <div className="absolute bottom-3 left-0 right-0 flex justify-center gap-3 flex-wrap px-4">
          {data.map((d) => (
            <span key={d.name} className="inline-flex items-center gap-1.5 text-[11px]">
              <span className="h-2 w-2 rounded-full" style={{ background: d.color }} />
              <span className="text-muted-foreground">{d.name}</span>
            </span>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
