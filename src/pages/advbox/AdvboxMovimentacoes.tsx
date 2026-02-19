import { Loader2, Activity } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { useAdvboxLastMovements } from "@/hooks/useAdvbox";

export default function AdvboxMovimentacoes() {
  const { data, isLoading, error } = useAdvboxLastMovements();
  const movements: any[] = data?.data || data || [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-3">
          <Activity className="w-7 h-7 text-primary" />
          Últimas Movimentações ADVBOX
        </h1>
        <p className="text-sm text-muted-foreground mt-1">Movimentações processuais recentes do escritório</p>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>
      ) : error ? (
        <div className="text-center py-12 text-destructive text-sm">{(error as Error).message}</div>
      ) : (
        <div className="space-y-3">
          {(!Array.isArray(movements) || movements.length === 0) ? (
            <p className="text-center text-muted-foreground py-8 text-sm">Nenhuma movimentação encontrada</p>
          ) : movements.map((m: any, i: number) => (
            <Card key={i} className="hover:shadow-sm transition-shadow">
              <CardContent className="p-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium">{m.title || m.description || m.text || "Movimentação"}</p>
                    {m.content && <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{m.content}</p>}
                    {m.process_number && <p className="text-xs font-mono text-muted-foreground mt-1">Processo: {m.process_number}</p>}
                  </div>
                  <div className="text-right shrink-0">
                    {m.date && <p className="text-xs text-muted-foreground">{m.date}</p>}
                    {m.created_at && <p className="text-xs text-muted-foreground">{m.created_at}</p>}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
