import { useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AlertCircle, CheckCircle2, Loader2, Play, PhoneOff, Wifi, WifiOff, RefreshCw, Clock, XCircle } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

function isBirthdayTodayRaw(raw: string | null): boolean {
  if (!raw) return false;
  const now = new Date();
  let day: number, month: number;
  if (raw.includes("/")) {
    const [d, m] = raw.split("/");
    day = parseInt(d); month = parseInt(m) - 1;
  } else {
    const d = new Date(raw);
    day = d.getDate(); month = d.getMonth();
  }
  return month === now.getMonth() && day === now.getDate();
}

const PENDING_THRESHOLD = 5;

export default function BirthdayDiagnosticsPanel() {
  const qc = useQueryClient();
  const today = new Date().toISOString().split("T")[0];

  // 1. Status da instância Z-API oficial
  const diagQ = useQuery({
    queryKey: ["birthday-diag-zapi"],
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke("zapi-diagnostics");
      if (error) throw error;
      return data as any;
    },
    refetchInterval: 60_000,
  });

  // 2. Aniversariantes esperados hoje
  const birthdaysQ = useQuery({
    queryKey: ["birthday-diag-today"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("advbox_birthdays")
        .select("advbox_id, customer_name, whatsapp, phone, birth_date, birth_date_raw");
      if (error) throw error;
      return (data || []).filter((c: any) =>
        isBirthdayTodayRaw(c.birth_date_raw || (c.birth_date ? c.birth_date.split("-").reverse().join("/") : null))
      );
    },
    refetchInterval: 60_000,
  });

  // 3. Logs de hoje (sent / failed / no_phone / skipped)
  const logsQ = useQuery({
    queryKey: ["birthday-diag-logs", today],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("birthday_greetings_log")
        .select("id, client_id, client_name, client_phone, status, error_message, sent_type, created_at")
        .eq("sent_date", today)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
    refetchInterval: 30_000,
  });

  // 4. Últimas 5 falhas (qualquer data) para diagnóstico
  const failuresQ = useQuery({
    queryKey: ["birthday-diag-failures"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("birthday_greetings_log")
        .select("id, client_name, client_phone, status, error_message, sent_type, sent_date, created_at")
        .in("status", ["failed", "no_phone"])
        .order("created_at", { ascending: false })
        .limit(10);
      if (error) throw error;
      return data || [];
    },
  });

  const runNow = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke("send-birthday-greetings");
      if (error) throw error;
      return data as any;
    },
    onSuccess: (r) => {
      toast.success(`Cron executado: ${r?.sent ?? 0} enviados, ${r?.failures ?? 0} falhas, ${r?.no_phone ?? 0} sem telefone, ${r?.skipped ?? 0} ignorados`);
      qc.invalidateQueries({ queryKey: ["birthday-diag-logs"] });
      qc.invalidateQueries({ queryKey: ["birthday-diag-failures"] });
      qc.invalidateQueries({ queryKey: ["birthday-logs"] });
      qc.invalidateQueries({ queryKey: ["birthday-history"] });
    },
    onError: (e: any) => toast.error(`Falha ao executar: ${e?.message || e}`),
  });

  const stats = useMemo(() => {
    const logs = logsQ.data || [];
    const total = birthdaysQ.data?.length || 0;
    const sent = logs.filter((l: any) => l.status === "sent").length;
    const failed = logs.filter((l: any) => l.status === "failed").length;
    const noPhone = logs.filter((l: any) => l.status === "no_phone").length;
    // Pendentes = aniversariantes de hoje com telefone que ainda não tem registro
    const processedIds = new Set(logs.map((l: any) => l.client_id));
    const pending = (birthdaysQ.data || []).filter((b: any) => {
      const hasPhone = !!(b.whatsapp || b.phone);
      return hasPhone && !processedIds.has(Number(b.advbox_id));
    }).length;
    return { total, sent, failed, noPhone, pending };
  }, [birthdaysQ.data, logsQ.data]);

  const connected = diagQ.data?.instanceStatus?.connected === true || diagQ.data?.instanceStatus?.status === "connected";
  const instanceId = diagQ.data?.instanceId;
  const hasToken = diagQ.data?.hasToken;
  const hasClientToken = diagQ.data?.hasClientToken;

  const alerts: { level: "error" | "warning"; title: string; msg: string }[] = [];
  if (!diagQ.isLoading && !connected) {
    alerts.push({
      level: "error",
      title: "Instância oficial DESCONECTADA",
      msg: `A instância ${instanceId || "(sem ID)"} do WhatsApp não está conectada. Nenhum envio automático funcionará até reconectar.`,
    });
  }
  if (!hasToken || !hasClientToken) {
    alerts.push({
      level: "error",
      title: "Credenciais Z-API ausentes",
      msg: "Faltam secrets ZAPI_TOKEN e/ou ZAPI_CLIENT_TOKEN. Configure em Backend → Secrets.",
    });
  }
  if (stats.failed > 0) {
    alerts.push({
      level: "error",
      title: `${stats.failed} envio(s) falharam hoje`,
      msg: "Veja detalhes abaixo em 'Últimas falhas' e execute manualmente se necessário.",
    });
  }
  if (stats.pending >= PENDING_THRESHOLD) {
    alerts.push({
      level: "warning",
      title: `${stats.pending} aniversariante(s) pendentes hoje`,
      msg: "O cron automático pode não ter rodado. Clique em 'Rodar agora' para processar.",
    });
  }

  return (
    <div className="space-y-4">
      {/* ALERTAS */}
      {alerts.length === 0 && !diagQ.isLoading && (
        <Alert className="border-green-500/40 bg-green-500/5">
          <CheckCircle2 className="h-4 w-4 text-green-600" />
          <AlertTitle>Tudo funcionando</AlertTitle>
          <AlertDescription>
            Instância conectada, sem falhas hoje e todos os aniversariantes processados.
          </AlertDescription>
        </Alert>
      )}
      {alerts.map((a, i) => (
        <Alert key={i} variant={a.level === "error" ? "destructive" : "default"}>
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>{a.title}</AlertTitle>
          <AlertDescription>{a.msg}</AlertDescription>
        </Alert>
      ))}

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <StatCard label="Aniversariantes hoje" value={stats.total} icon={<Clock className="w-4 h-4" />} />
        <StatCard label="Enviados" value={stats.sent} tone="success" icon={<CheckCircle2 className="w-4 h-4" />} />
        <StatCard label="Pendentes" value={stats.pending} tone={stats.pending >= PENDING_THRESHOLD ? "warning" : "muted"} icon={<Clock className="w-4 h-4" />} />
        <StatCard label="Falhas" value={stats.failed} tone={stats.failed > 0 ? "danger" : "muted"} icon={<XCircle className="w-4 h-4" />} />
        <StatCard label="Sem telefone" value={stats.noPhone} tone="muted" icon={<PhoneOff className="w-4 h-4" />} />
      </div>

      {/* Status Z-API */}
      <Card>
        <CardHeader className="pb-3 flex flex-row items-center justify-between">
          <CardTitle className="text-sm flex items-center gap-2">
            {connected ? <Wifi className="w-4 h-4 text-green-600" /> : <WifiOff className="w-4 h-4 text-destructive" />}
            Instância oficial Z-API
          </CardTitle>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => diagQ.refetch()} disabled={diagQ.isFetching}>
              <RefreshCw className={`w-3 h-3 mr-1 ${diagQ.isFetching ? "animate-spin" : ""}`} /> Recarregar
            </Button>
            <Button size="sm" onClick={() => runNow.mutate()} disabled={runNow.isPending}>
              {runNow.isPending ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <Play className="w-3 h-3 mr-1" />}
              Rodar cron agora
            </Button>
          </div>
        </CardHeader>
        <CardContent className="text-sm space-y-2">
          {diagQ.isLoading ? (
            <div className="flex items-center gap-2 text-muted-foreground"><Loader2 className="w-4 h-4 animate-spin" /> Verificando…</div>
          ) : diagQ.isError ? (
            <div className="text-destructive">Erro ao verificar: {(diagQ.error as any)?.message}</div>
          ) : (
            <div className="space-y-1 text-muted-foreground">
              <div>Instance ID: <code className="text-foreground">{instanceId || "—"}</code></div>
              <div>Token: {hasToken ? <Badge variant="secondary">configurado</Badge> : <Badge variant="destructive">ausente</Badge>}</div>
              <div>Client-Token: {hasClientToken ? <Badge variant="secondary">configurado</Badge> : <Badge variant="destructive">ausente</Badge>}</div>
              <div>Status: {connected ? <Badge className="bg-green-600">conectado</Badge> : <Badge variant="destructive">desconectado</Badge>}</div>
              {diagQ.data?.instanceStatus && (
                <pre className="text-[10px] bg-muted p-2 rounded mt-2 overflow-x-auto">{JSON.stringify(diagQ.data.instanceStatus, null, 2)}</pre>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Pendentes hoje */}
      {stats.pending > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">Aniversariantes pendentes hoje ({stats.pending})</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-1 text-sm">
              {(birthdaysQ.data || [])
                .filter((b: any) => {
                  const hasPhone = !!(b.whatsapp || b.phone);
                  const processed = new Set((logsQ.data || []).map((l: any) => l.client_id));
                  return hasPhone && !processed.has(Number(b.advbox_id));
                })
                .slice(0, 20)
                .map((b: any) => (
                  <div key={b.advbox_id} className="flex justify-between border-b py-1">
                    <span>{b.customer_name}</span>
                    <span className="text-muted-foreground">{b.whatsapp || b.phone}</span>
                  </div>
                ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Últimas falhas */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm">Últimas falhas registradas</CardTitle>
        </CardHeader>
        <CardContent>
          {failuresQ.isLoading ? (
            <div className="flex items-center gap-2 text-muted-foreground text-sm"><Loader2 className="w-4 h-4 animate-spin" /> Carregando…</div>
          ) : (failuresQ.data || []).length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhuma falha registrada.</p>
          ) : (
            <div className="space-y-2">
              {(failuresQ.data || []).map((l: any) => (
                <div key={l.id} className="border rounded-md p-2 text-xs">
                  <div className="flex justify-between mb-1">
                    <span className="font-medium">{l.client_name}</span>
                    <Badge variant={l.status === "failed" ? "destructive" : "secondary"}>{l.status}</Badge>
                  </div>
                  <div className="text-muted-foreground">
                    {l.client_phone} · {l.sent_type} · {format(new Date(l.created_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}
                  </div>
                  {l.error_message && (
                    <div className="mt-1 text-destructive break-all">{l.error_message}</div>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function StatCard({ label, value, tone = "muted", icon }: { label: string; value: number; tone?: "success" | "warning" | "danger" | "muted"; icon?: React.ReactNode }) {
  const toneCls = {
    success: "text-green-600",
    warning: "text-amber-600",
    danger: "text-destructive",
    muted: "text-foreground",
  }[tone];
  return (
    <Card>
      <CardContent className="p-3">
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">{icon}{label}</div>
        <div className={`text-2xl font-semibold mt-1 ${toneCls}`}>{value}</div>
      </CardContent>
    </Card>
  );
}
