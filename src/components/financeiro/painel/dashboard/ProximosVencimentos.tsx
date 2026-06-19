import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CalendarClock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const BRL = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

interface Item {
  id: string;
  cliente: string;
  descricao?: string | null;
  data_vencimento: string | null;
  valor: number;
  tipo: "receita" | "despesa";
  status?: string | null;
}

function fmtDate(s: string | null | undefined) {
  if (!s) return "—";
  const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}` : String(s);
}

function daysFromToday(iso: string | null) {
  if (!iso) return null;
  const d = new Date(iso + "T00:00:00");
  const today = new Date(); today.setHours(0, 0, 0, 0);
  return Math.round((d.getTime() - today.getTime()) / 86400000);
}

/** Extrai "3/5" ou "Parcela 3 de 5" da descrição, se existir. */
function extractParcela(desc: string | null | undefined): string | null {
  if (!desc) return null;
  const m1 = desc.match(/\b(\d{1,3})\s*\/\s*(\d{1,3})\b/);
  if (m1) return `Parcela ${m1[1]}/${m1[2]}`;
  const m2 = desc.match(/parcela\s*(\d{1,3})\s*(?:de|\/)\s*(\d{1,3})/i);
  if (m2) return `Parcela ${m2[1]}/${m2[2]}`;
  return null;
}

export default function ProximosVencimentos({ items }: { items: Item[] }) {
  return (
    <Card className="rounded-2xl border-2 border-border/60 bg-card shadow-sm h-full animate-in fade-in duration-500">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm flex items-center gap-2">
          <CalendarClock size={16} className="text-primary" />
          Próximos vencimentos
        </CardTitle>
        <p className="text-xs text-muted-foreground">Top 6 pendentes — cliente, parcela e vencimento</p>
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
              const parcela = extractParcela(it.descricao);
              const statusLabel =
                overdue ? `${Math.abs(d!)} dias atrasado`
                : d === 0 ? "Vence hoje"
                : `Vence em ${d} dia${d === 1 ? "" : "s"}`;
              return (
                <li key={it.id} className="flex items-center gap-3 px-5 py-3 hover:bg-muted/40 transition-colors">
                  <div className={cn(
                    "h-11 w-11 shrink-0 rounded-xl flex flex-col items-center justify-center text-[11px] font-bold leading-tight shadow-sm",
                    overdue ? "bg-destructive/15 text-destructive" :
                    soon ? "bg-amber-500/15 text-amber-700 dark:text-amber-400" :
                    "bg-primary/10 text-primary"
                  )}>
                    <span>{fmtDate(it.data_vencimento).split("/")[0]}</span>
                    <span className="text-[9px] opacity-70">{fmtDate(it.data_vencimento).split("/")[1]}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold leading-snug truncate" title={it.cliente}>{it.cliente}</p>
                    <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                      {parcela && (
                        <Badge variant="outline" className="h-4 px-1.5 text-[10px] font-normal">{parcela}</Badge>
                      )}
                      <span className={cn(
                        "text-[11px] font-medium",
                        overdue ? "text-destructive" : soon ? "text-amber-700 dark:text-amber-400" : "text-muted-foreground"
                      )}>{statusLabel}</span>
                    </div>
                  </div>
                  <p className={cn("text-sm font-mono tabular-nums font-bold shrink-0", it.tipo === "receita" ? "text-success" : "text-destructive")}>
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
