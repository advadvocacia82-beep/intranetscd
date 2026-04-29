import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, RefreshCw, RotateCcw, CheckCircle2, AlertCircle, Clock, Database } from "lucide-react";
import { useAdvboxSyncStatus, useTriggerAdvboxSync, useResetAdvboxSync } from "@/hooks/useFinanceiroLocal";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";

export default function AdvboxFinancialSync() {
  const [months, setMonths] = useState("12");
  const { data: status, isLoading } = useAdvboxSyncStatus();
  const trigger = useTriggerAdvboxSync();
  const reset = useResetAdvboxSync();

  const isRunning = status?.status === "running" || trigger.isPending;
  const isCompleted = status?.status === "completed";
  const isError = status?.status === "error";

  return (
    <div className="space-y-6">
      <Card className="rounded-2xl">
        <CardHeader>
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Database className="w-5 h-5 text-primary" />
                Sincronização Financeira ADVBox
              </CardTitle>
              <CardDescription>
                Importa todas as receitas e despesas do ADVBox para a base local da Intranet.
                A sincronização é incremental — registros já importados são apenas atualizados quando há mudança de status, valor ou data de pagamento.
              </CardDescription>
            </div>
            {status?.status && (
              <Badge variant={isError ? "destructive" : isRunning ? "secondary" : isCompleted ? "default" : "outline"}>
                {isRunning && <Loader2 className="w-3 h-3 mr-1 animate-spin" />}
                {isCompleted && <CheckCircle2 className="w-3 h-3 mr-1" />}
                {isError && <AlertCircle className="w-3 h-3 mr-1" />}
                {status.status}
              </Badge>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-end gap-3 flex-wrap">
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Período (meses retroativos)</label>
              <Select value={months} onValueChange={setMonths} disabled={isRunning}>
                <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">Último mês</SelectItem>
                  <SelectItem value="3">Últimos 3 meses</SelectItem>
                  <SelectItem value="6">Últimos 6 meses</SelectItem>
                  <SelectItem value="12">Últimos 12 meses</SelectItem>
                  <SelectItem value="24">Últimos 24 meses</SelectItem>
                  <SelectItem value="60">Últimos 5 anos</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button
              onClick={() => trigger.mutate({ months: Number(months), force_restart: true })}
              disabled={isRunning}
              className="gap-2"
            >
              {isRunning ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
              Sincronizar agora
            </Button>
            <Button
              variant="outline"
              onClick={() => reset.mutate()}
              disabled={isRunning || reset.isPending}
              className="gap-2"
            >
              <RotateCcw className="w-4 h-4" />
              Limpar cache
            </Button>
          </div>

          {status && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-4 border-t">
              <div className="p-3 rounded-xl bg-muted/40">
                <div className="text-xs text-muted-foreground">Processados</div>
                <div className="text-2xl font-semibold">{status.total_processed || 0}</div>
              </div>
              <div className="p-3 rounded-xl bg-emerald-500/10">
                <div className="text-xs text-muted-foreground">Criados</div>
                <div className="text-2xl font-semibold text-emerald-600">{status.total_created || 0}</div>
              </div>
              <div className="p-3 rounded-xl bg-blue-500/10">
                <div className="text-xs text-muted-foreground">Atualizados</div>
                <div className="text-2xl font-semibold text-blue-600">{status.total_updated || 0}</div>
              </div>
              <div className="p-3 rounded-xl bg-amber-500/10">
                <div className="text-xs text-muted-foreground">Ignorados</div>
                <div className="text-2xl font-semibold text-amber-600">{status.total_skipped || 0}</div>
              </div>
            </div>
          )}

          {status?.last_run_at && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground pt-2">
              <Clock className="w-3 h-3" />
              Última execução: {format(parseISO(status.last_run_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}
              {status.start_date && status.end_date && (
                <>
                  {" · "}
                  Período: {format(parseISO(status.start_date), "dd/MM/yyyy")} até {format(parseISO(status.end_date), "dd/MM/yyyy")}
                </>
              )}
              {status.last_offset > 0 && status.status === "running" && (
                <span className="ml-2">· Offset atual: {status.last_offset}</span>
              )}
            </div>
          )}

          {isError && status?.error_message && (
            <div className="p-3 rounded-xl bg-destructive/10 text-destructive text-sm">
              {status.error_message}
            </div>
          )}

          {isLoading && (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="rounded-2xl">
        <CardHeader>
          <CardTitle className="text-base">Como funciona</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground space-y-2">
          <p>• Os lançamentos do ADVBox são salvos em <code className="text-foreground">fin_lancamentos</code> e ficam disponíveis em todas as telas financeiras (Visão Geral, Contas a Pagar/Receber, Fluxo de Caixa, Relatórios).</p>
          <p>• Receita ou Despesa é determinada automaticamente pela <strong>categoria</strong> da transação (honorários, custas, salários etc.).</p>
          <p>• Transferências entre contas são detectadas e <strong>ignoradas</strong> para não duplicar resultado.</p>
          <p>• A sincronização é <strong>idempotente</strong>: pode rodar várias vezes sem criar duplicatas.</p>
          <p>• Um cron automático mantém os dados atualizados de hora em hora.</p>
        </CardContent>
      </Card>
    </div>
  );
}
