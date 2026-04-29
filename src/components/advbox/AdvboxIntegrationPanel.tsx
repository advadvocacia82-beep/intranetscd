import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Activity, CheckCircle2, XCircle, RefreshCw, Database, Users, FileText, Briefcase, History, Loader2, Zap } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAdvboxDashboardCache, useAdvboxSyncRuns, useAdvboxSync } from "@/hooks/useAdvboxLocal";
import { formatRelativeTime } from "@/lib/dateUtils";
import { useToast } from "@/hooks/use-toast";

interface HealthResult { ok: boolean; status?: number; latency_ms?: number; total_lawsuits?: number; error?: string }

export function AdvboxIntegrationPanel() {
  const { toast } = useToast();
  const cache = useAdvboxDashboardCache();
  const runs = useAdvboxSyncRuns(10);
  const sync = useAdvboxSync();
  const [health, setHealth] = useState<HealthResult | null>(null);
  const [healthLoading, setHealthLoading] = useState(false);

  const testConnection = async () => {
    setHealthLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("advbox-health-check", { body: {} });
      if (error) throw error;
      setHealth(data);
      toast({
        title: data.ok ? "Conexão ADVBox OK" : "Falha na conexão",
        description: data.ok ? `${data.total_lawsuits} processos · ${data.latency_ms}ms` : data.error || `HTTP ${data.status}`,
        variant: data.ok ? "default" : "destructive",
      });
    } catch (e) {
      setHealth({ ok: false, error: (e as Error).message });
      toast({ title: "Erro", description: (e as Error).message, variant: "destructive" });
    } finally {
      setHealthLoading(false);
    }
  };

  const runSync = async (fn: any, label: string) => {
    try {
      const result = await sync.mutateAsync(fn);
      toast({
        title: `${label} concluído`,
        description: `${result?.totalSynced ?? 0} registros sincronizados em ${Math.round((result?.durationMs ?? 0) / 1000)}s`,
      });
    } catch (e) {
      toast({ title: `Erro em ${label}`, description: (e as Error).message, variant: "destructive" });
    }
  };

  const c = cache.data;

  return (
    <div className="space-y-6">
      {/* Cabeçalho + Health */}
      <Card>
        <CardHeader>
          <div className="flex items-start justify-between flex-wrap gap-3">
            <div>
              <CardTitle className="flex items-center gap-2"><Activity className="w-5 h-5 text-primary" /> Integração ADVBox</CardTitle>
              <CardDescription>Status, sincronizações e auditoria da integração.</CardDescription>
            </div>
            <Button onClick={testConnection} disabled={healthLoading}>
              {healthLoading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Zap className="w-4 h-4 mr-2" />}
              Testar Conexão
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {health && (
            <div className={`p-4 rounded-lg border flex items-center gap-3 ${health.ok ? "border-emerald-300 bg-emerald-50 dark:bg-emerald-950/20" : "border-red-300 bg-red-50 dark:bg-red-950/20"}`}>
              {health.ok ? <CheckCircle2 className="w-5 h-5 text-emerald-600" /> : <XCircle className="w-5 h-5 text-red-600" />}
              <div className="text-sm">
                <div className="font-semibold">{health.ok ? "Conectado" : "Falha"}</div>
                <div className="text-muted-foreground">
                  {health.ok ? `${health.total_lawsuits} processos · ${health.latency_ms}ms` : health.error || `HTTP ${health.status}`}
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Snapshot do cache */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: "Processos", value: c?.lawsuits_count ?? 0, icon: Briefcase },
          { label: "Movimentações", value: c?.movements_count ?? 0, icon: History },
          { label: "Tarefas", value: c?.tasks_count ?? 0, icon: FileText },
          { label: "Clientes", value: c?.clients_count ?? 0, icon: Users },
        ].map(({ label, value, icon: Icon }) => (
          <Card key={label}><CardContent className="p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs uppercase tracking-wide text-muted-foreground">{label}</span>
              <Icon className="w-4 h-4 text-muted-foreground" />
            </div>
            <div className="text-2xl font-semibold tabular-nums">{value.toLocaleString("pt-BR")}</div>
          </CardContent></Card>
        ))}
      </div>
      {c?.last_full_sync_at && (
        <p className="text-xs text-muted-foreground -mt-2">Última sincronização completa: {formatRelativeTime(c.last_full_sync_at)}</p>
      )}

      {/* Ações de sync manual */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Sincronizar Agora</CardTitle>
          <CardDescription>Dispara manualmente cada sincronização. Cada uma roda em segundo plano.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2">
            {[
              ["advbox-lawsuits-sync", "Processos", Briefcase],
              ["advbox-movements-sync", "Movimentações", History],
              ["advbox-tasks-sync", "Tarefas", FileText],
              ["advbox-clients-sync", "Clientes", Users],
              ["advbox-backfill-movements", "Backfill (1 janela)", Database],
            ].map(([fn, label, Icon]: any) => (
              <Button key={fn} variant="outline" size="sm" onClick={() => runSync(fn, label)} disabled={sync.isPending}>
                <Icon className="w-3.5 h-3.5 mr-2" /> {label}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Histórico */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-base">Últimas Execuções</CardTitle>
            <Button size="sm" variant="ghost" onClick={() => runs.refetch()}><RefreshCw className="w-3.5 h-3.5" /></Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="divide-y">
            {(runs.data ?? []).length === 0 && <p className="text-sm text-muted-foreground py-4 text-center">Sem execuções registradas ainda.</p>}
            {(runs.data ?? []).map((r: any) => (
              <div key={r.id} className="py-3 flex items-center justify-between gap-3 text-sm">
                <div className="flex items-center gap-3 min-w-0">
                  <Badge variant={r.status === "success" ? "default" : r.status === "error" ? "destructive" : r.status === "partial" ? "secondary" : "outline"} className="text-[10px]">
                    {r.status}
                  </Badge>
                  <span className="font-mono text-xs truncate">{r.function_name}</span>
                </div>
                <div className="flex items-center gap-4 text-xs text-muted-foreground tabular-nums">
                  <span>{r.records_synced} reg.</span>
                  <span>{formatRelativeTime(r.started_at)}</span>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Cron info */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Agendamento Automático</CardTitle>
          <CardDescription>
            Configure no painel Supabase → Edge Functions → <code className="text-xs">advbox-orchestrator-tick</code> →
            Schedule, com cron <code className="text-xs">*/15 * * * *</code> (a cada 15 minutos).
            Veja o README para detalhes.
          </CardDescription>
        </CardHeader>
      </Card>
    </div>
  );
}
