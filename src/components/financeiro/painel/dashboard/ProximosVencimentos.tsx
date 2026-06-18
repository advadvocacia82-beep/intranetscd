import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CalendarClock } from "lucide-react";
import { cn } from "@/lib/utils";

const BRL = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

interface Item {
  id: string;
  cliente: string;
  descricao?: string | null;
  data_vencimento: string | null;
  valor: number;
  tipo: "receita" | "despesa";
}

function fmtDate(s: string | null | undefined) {
  if (!s) return "—";
  const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}` : String(s);
}

function daysFromToday(iso: string | null) {
  if (!iso) return null;
  const d = new Date(iso + "T00:00:00");
  const today = new Date(); today.setHours(0,0,0,0);
  return Math.round((d.getTime() - today.getTime()) / 86400000);
}

export default function ProximosVencimentos({ items }: { items: Item[] }) {
  return (
    <Card className="rounded-2xl border bg-card/60 backdrop-blur h-full animate-in fade-in duration-500">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm flex items-center gap-2">
          <CalendarClock size={15} className="text-primary" />
          Próximos vencimentos
        </CardTitle>
        <p className="text-xs text-muted-foreground">Top 6 pendentes</p>
      </CardHeader>
      <CardContent className="p-0">
        {items.length === 0 ? (
          <div className="py-8 text-center text-xs text-muted-foreground">Nenhum vencimento próximo.</div>
        ) : (
          <ul className="divide-y">
            {items.slice(0, 6).map((it) => {
              const d = daysFromToday(it.data_vencimento);
              const overdue = d != null && d < 0;
              const soon = d != null && d >= 0 && d <= 3;
              return (
                <li key={it.id} className="flex items-center gap-3 px-5 py-3 hover:bg-muted/30 transition-colors">
                  <div className={cn(
                    "h-9 w-9 shrink-0 rounded-xl flex flex-col items-center justify-center text-[10px] font-bold leading-tight",
                    overdue ? "bg-destructive/15 text-destructive" :
                    soon ? "bg-amber-500/15 text-amber-600 dark:text-amber-400" :
                    "bg-primary/10 text-primary"
                  )}>
                    <span>{fmtDate(it.data_vencimento).split("/")[0]}</span>
                    <span className="text-[8px] opacity-70">{fmtDate(it.data_vencimento).split("/")[1]}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium truncate">{it.cliente}</p>
                    <p className="text-[11px] text-muted-foreground truncate">
                      {it.descricao || "—"} · {overdue ? `${Math.abs(d!)}d atrasado` : d === 0 ? "hoje" : `em ${d}d`}
                    </p>
                  </div>
                  <p className={cn("text-xs font-mono tabular-nums font-semibold", it.tipo === "receita" ? "text-success" : "text-destructive")}>
                    {it.tipo === "despesa" ? "-" : ""}{BRL(it.valor)}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
