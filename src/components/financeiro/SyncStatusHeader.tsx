import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { RefreshCw, Activity, CheckCircle2, AlertTriangle, XCircle } from "lucide-react";
import { toast } from "sonner";

type Estado = {
  last_sync_at: string | null;
  last_successful_sync_at: string | null;
  last_status: string | null;
  running_run_id: string | null;
  running_since: string | null;
  consecutive_failures: number | null;
  last_error: string | null;
};

type Run = {
  id: string;
  modo: string;
  situacao: string;
  origem: string | null;
  iniciado_em: string;
  finalizado_em: string | null;
  duracao_ms: number | null;
  cobrancas_consultadas: number | null;
  cobrancas_novas: number | null;
  cobrancas_atualizadas: number | null;
  pagamentos_conciliados: number | null;
  clientes_sincronizados: number | null;
  duplicidades: number | null;
  inconsistencias_resolvidas: number | null;
  inconsistencias_abertas: number | null;
  erros: number | null;
  erro_detalhe: string | null;
};

const fmtData = (v?: string | null) =>
  v
    ? new Date(v).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
    : "—";

const fmtDur = (ms?: number | null) => (ms ? `${(ms / 1000).toFixed(0)}s` : "—");

export default function SyncStatusHeader() {
  const qc = useQueryClient();
  const [sincronizando, setSincronizando] = useState(false);
  const [aberto, setAberto] = useState(false);

  const { data: estado } = useQuery({
    queryKey: ["asaas-sync-state"],
    queryFn: async () => {
      const { data } = await supabase
        .from("fin_asaas_sync_state")
        .select(
          "last_sync_at, last_successful_sync_at, last_status, running_run_id, running_since, consecutive_failures, last_error",
        )
        .maybeSingle();
      return (data ?? null) as Estado | null;
    },
    refetchInterval: sincronizando ? 5000 : 60000,
    refetchOnWindowFocus: false,
  });

  const { data: runs } = useQuery({
    queryKey: ["asaas-sync-runs", aberto],
    enabled: aberto,
    queryFn: async () => {
      const { data } = await supabase
        .from("fin_asaas_sync_runs")
        .select("*")
        .order("iniciado_em", { ascending: false })
        .limit(20);
      return (data ?? []) as Run[];
    },
    refetchOnWindowFocus: false,
  });

  const rodando = sincronizando || !!estado?.running_run_id;
  const horasDesde = estado?.last_successful_sync_at
    ? (Date.now() - new Date(estado.last_successful_sync_at).getTime()) / 3600_000
    : 999;

  let tom: "ok" | "atencao" | "falha" | "rodando" = "ok";
  if (rodando) tom = "rodando";
  else if (estado?.last_status === "erro" || (estado?.consecutive_failures ?? 0) >= 2) tom = "falha";
  else if (horasDesde > 6 || estado?.last_status === "parcial") tom = "atencao";

  const visual = {
    ok: { label: "Sincronizado", cls: "bg-emerald-500/10 text-emerald-600 border-emerald-500/30", Icon: CheckCircle2 },
    rodando: { label: "Sincronizando…", cls: "bg-blue-500/10 text-blue-600 border-blue-500/30", Icon: Activity },
    atencao: { label: "Atenção", cls: "bg-amber-500/10 text-amber-600 border-amber-500/30", Icon: AlertTriangle },
    falha: { label: "Falha na sincronização", cls: "bg-red-500/10 text-red-600 border-red-500/30", Icon: XCircle },
  }[tom];

  async function sincronizarAgora() {
    setSincronizando(true);
    toast.info("Sincronizando com o Asaas… isso pode levar até 2 minutos.");
    try {
      const { data, error } = await supabase.functions.invoke("asaas-sync-engine", {
        body: { modo: "full", origem: "manual", forcar: true, checar_duplicidades: true },
      });
      if (error) throw error;
      const r = data as Record<string, number | string> | null;
      toast.success(
        `Sincronização concluída — ${r?.cobrancas_consultadas ?? 0} cobranças conferidas, ` +
          `${r?.cobrancas_atualizadas ?? 0} atualizadas, ${r?.pagamentos_conciliados ?? 0} pagamentos conciliados.`,
      );
    } catch (e) {
      toast.error(`Não foi possível concluir a sincronização: ${(e as Error).message}`);
    } finally {
      setSincronizando(false);
      qc.invalidateQueries({ queryKey: ["asaas-sync-state"] });
      qc.invalidateQueries({ queryKey: ["fin-lancamentos"] });
      qc.invalidateQueries({ queryKey: ["fin-inconsistencias"] });
    }
  }

  return (
    <Card className="rounded-2xl mb-3 border-border/60 shadow-sm">
      <CardContent className="p-2.5 flex flex-wrap items-center gap-2">
        <Badge variant="outline" className={`h-7 gap-1.5 px-2.5 text-xs font-medium ${visual.cls}`}>
          <visual.Icon className={`h-3.5 w-3.5 ${tom === "rodando" ? "animate-pulse" : ""}`} />
          {visual.label}
        </Badge>

        <span className="text-xs text-muted-foreground">
          Última sincronização com Asaas: <strong className="text-foreground">{fmtData(estado?.last_sync_at)}</strong>
        </span>

        {tom === "falha" && estado?.last_error && (
          <span className="text-xs text-red-600 truncate max-w-[280px]">{estado.last_error}</span>
        )}

        <div className="ml-auto flex items-center gap-2">
          <Dialog open={aberto} onOpenChange={setAberto}>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm" className="h-8 text-xs">
                Histórico
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-4xl">
              <DialogHeader>
                <DialogTitle>Monitoramento da sincronização com o Asaas</DialogTitle>
              </DialogHeader>
              <div className="max-h-[60vh] overflow-auto rounded-xl border">
                <table className="w-full text-xs">
                  <thead className="bg-muted/40 sticky top-0">
                    <tr className="[&>th]:p-2 [&>th]:text-left">
                      <th>Início</th>
                      <th>Modo</th>
                      <th>Origem</th>
                      <th>Situação</th>
                      <th>Duração</th>
                      <th>Analisadas</th>
                      <th>Novas</th>
                      <th>Atualizadas</th>
                      <th>Conciliados</th>
                      <th>Clientes</th>
                      <th>Duplicidades</th>
                      <th>Inc. corrigidas</th>
                      <th>Inc. abertas</th>
                      <th>Erros</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(runs ?? []).map((r) => (
                      <tr key={r.id} className="border-t [&>td]:p-2">
                        <td>{fmtData(r.iniciado_em)}</td>
                        <td>{r.modo}</td>
                        <td className="text-muted-foreground">{r.origem ?? "—"}</td>
                        <td>
                          <Badge
                            variant="outline"
                            className={
                              r.situacao === "sucesso"
                                ? "border-emerald-500/30 text-emerald-600"
                                : r.situacao === "erro"
                                  ? "border-red-500/30 text-red-600"
                                  : "border-amber-500/30 text-amber-600"
                            }
                          >
                            {r.situacao}
                          </Badge>
                        </td>
                        <td>{fmtDur(r.duracao_ms)}</td>
                        <td>{r.cobrancas_consultadas ?? 0}</td>
                        <td>{r.cobrancas_novas ?? 0}</td>
                        <td>{r.cobrancas_atualizadas ?? 0}</td>
                        <td>{r.pagamentos_conciliados ?? 0}</td>
                        <td>{r.clientes_sincronizados ?? 0}</td>
                        <td>{r.duplicidades ?? 0}</td>
                        <td>{r.inconsistencias_resolvidas ?? 0}</td>
                        <td>{r.inconsistencias_abertas ?? 0}</td>
                        <td className={(r.erros ?? 0) > 0 ? "text-red-600" : ""}>{r.erros ?? 0}</td>
                      </tr>
                    ))}
                    {!runs?.length && (
                      <tr>
                        <td colSpan={14} className="p-6 text-center text-muted-foreground">
                          Nenhuma execução registrada ainda.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </DialogContent>
          </Dialog>

          <Button size="sm" className="h-8 gap-1.5 text-xs" onClick={sincronizarAgora} disabled={rodando}>
            <RefreshCw className={`h-3.5 w-3.5 ${rodando ? "animate-spin" : ""}`} />
            Sincronizar com Asaas
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
