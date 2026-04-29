import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CheckCircle2, AlertTriangle, XCircle, RefreshCw, History, Clock } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

interface SyncRow {
  id: string;
  origem: string;
  trigger_type: string;
  status: string;
  tribunais_resumo: Array<{ sigla: string; status: string; novas?: number; processos?: number; erro?: string }>;
  total_inserts: number;
  total_novas: number;
  total_erros: number;
  duracao_ms: number | null;
  erro_mensagem: string | null;
  executado_em: string;
}

const statusBadge = (s: string) => {
  if (s === "success") return <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 gap-1"><CheckCircle2 className="h-3 w-3" />Sucesso</Badge>;
  if (s === "partial") return <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 gap-1"><AlertTriangle className="h-3 w-3" />Parcial</Badge>;
  return <Badge className="bg-red-500/15 text-red-700 dark:text-red-300 border border-red-500/30 gap-1"><XCircle className="h-3 w-3" />Erro</Badge>;
};

const triggerBadge = (t: string) =>
  t === "manual"
    ? <Badge variant="outline" className="text-xs">Manual</Badge>
    : <Badge variant="outline" className="text-xs gap-1"><Clock className="h-3 w-3" />Cron</Badge>;

export default function HistoricoSyncPanel() {
  const [rows, setRows] = useState<SyncRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);

  async function carregar() {
    setLoading(true);
    const { data, error } = await supabase
      .from("dje_sync_historico")
      .select("*")
      .order("executado_em", { ascending: false })
      .limit(30);
    if (!error && data) setRows(data as any);
    setLoading(false);
  }

  useEffect(() => {
    carregar();
    const ch = supabase
      .channel("dje-sync-historico")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "dje_sync_historico" }, () => carregar())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, []);

  const ultima = rows[0];

  return (
    <Card className="p-4">
      <Collapsible open={open} onOpenChange={setOpen}>
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <History className="h-5 w-5 text-primary" />
            <div>
              <div className="font-semibold">Histórico de sincronizações</div>
              <div className="text-xs text-muted-foreground">
                {ultima
                  ? <>Última: {new Date(ultima.executado_em).toLocaleString("pt-BR")} · {ultima.total_novas} novas · {ultima.total_erros} erros</>
                  : "Nenhuma execução registrada ainda"}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {ultima && statusBadge(ultima.status)}
            <Button size="sm" variant="outline" onClick={carregar} disabled={loading}>
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            </Button>
            <CollapsibleTrigger asChild>
              <Button size="sm" variant="ghost">{open ? "Ocultar" : "Ver tudo"}</Button>
            </CollapsibleTrigger>
          </div>
        </div>

        <CollapsibleContent className="mt-4 space-y-2 max-h-[500px] overflow-auto">
          {rows.length === 0 && (
            <div className="text-sm text-muted-foreground text-center py-6">
              Nenhuma execução registrada. Execute uma busca manual ou aguarde o cron (08:00 / 18:00 BRT).
            </div>
          )}
          {rows.map((r) => (
            <div key={r.id} className="border rounded-lg p-3 text-sm">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  {statusBadge(r.status)}
                  {triggerBadge(r.trigger_type)}
                  <Badge variant="secondary" className="text-xs">{r.origem}</Badge>
                  <span className="text-xs text-muted-foreground">
                    {new Date(r.executado_em).toLocaleString("pt-BR")}
                    {r.duracao_ms ? ` · ${(r.duracao_ms / 1000).toFixed(1)}s` : ""}
                  </span>
                </div>
                <div className="text-xs flex gap-3">
                  <span className="text-emerald-600 dark:text-emerald-400">+{r.total_novas} novas</span>
                  <span>{r.total_inserts} itens</span>
                  {r.total_erros > 0 && <span className="text-red-600 dark:text-red-400">{r.total_erros} erros</span>}
                </div>
              </div>

              {r.erro_mensagem && (
                <div className="mt-2 text-xs text-red-600 dark:text-red-400 bg-red-500/5 border border-red-500/20 rounded p-2">
                  {r.erro_mensagem}
                </div>
              )}

              {Array.isArray(r.tribunais_resumo) && r.tribunais_resumo.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {r.tribunais_resumo.map((t, i) => {
                    const ok = t.status === "success";
                    const warn = t.status === "warning" || t.status === "partial";
                    return (
                      <div
                        key={i}
                        title={t.erro || `${t.processos ?? 0} processos · ${t.novas ?? 0} novas`}
                        className={`text-xs px-2 py-0.5 rounded border flex items-center gap-1 ${
                          ok ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                          : warn ? "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30"
                          : "bg-red-500/10 text-red-700 dark:text-red-300 border-red-500/30"
                        }`}
                      >
                        {ok ? <CheckCircle2 className="h-3 w-3" /> : warn ? <AlertTriangle className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
                        {t.sigla}
                        {typeof t.novas === "number" && <span className="opacity-70">·{t.novas}</span>}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
}
