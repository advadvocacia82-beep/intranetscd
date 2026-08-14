import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, RefreshCw, Save, Send, CheckCircle2, XCircle, Clock, Users } from "lucide-react";

type Config = {
  id: string;
  enabled: boolean;
  group_id: string | null;
  group_name: string | null;
  frequency: "diario" | "diario_leads" | "semanal" | "mensal";
  send_time: string;
  weekday: number;
  month_day: number;
  timezone: string;
};

type Group = { group_id: string; group_name: string; participants_count: number | null };

const WEEKDAYS = [
  { v: "1", l: "Segunda-feira" },
  { v: "2", l: "Terça-feira" },
  { v: "3", l: "Quarta-feira" },
  { v: "4", l: "Quinta-feira" },
  { v: "5", l: "Sexta-feira" },
  { v: "6", l: "Sábado" },
  { v: "0", l: "Domingo" },
];

function fmtDT(iso?: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

/** próximo envio previsto conforme configuração */
function nextRun(cfg: Config | null) {
  if (!cfg?.enabled) return "—";
  const [h, m] = String(cfg.send_time || "09:00").split(":").map(Number);
  const d = new Date();
  d.setSeconds(0, 0);
  d.setHours(h || 0, m || 0);
  if (cfg.frequency === "diario" || cfg.frequency === "diario_leads") {
    if (d.getTime() <= Date.now()) d.setDate(d.getDate() + 1);
  } else if (cfg.frequency === "semanal") {
    let guard = 0;
    while ((d.getDay() !== cfg.weekday || d.getTime() <= Date.now()) && guard++ < 14) {
      d.setDate(d.getDate() + 1);
    }
  } else {
    d.setDate(cfg.month_day || 1);
    if (d.getTime() <= Date.now()) d.setMonth(d.getMonth() + 1);
  }
  return d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

export default function CrmReportConfigDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const qc = useQueryClient();
  const [local, setLocal] = useState<Config | null>(null);
  const [groups, setGroups] = useState<Group[]>([]);
  const [loadingGroups, setLoadingGroups] = useState(false);

  const { data: cfg } = useQuery({
    queryKey: ["crm-report-config"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("crm_report_config" as any)
        .select("*")
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data as unknown as Config | null;
    },
    enabled: open,
  });

  const { data: logs = [] } = useQuery({
    queryKey: ["crm-report-logs"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("crm_report_log" as any)
        .select("id, sent_at, status, group_name, frequency, error_message, leads_novos, respondidos, nao_respondidos")
        .order("sent_at", { ascending: false })
        .limit(8);
      if (error) throw error;
      return (data || []) as any[];
    },
    enabled: open,
  });

  useEffect(() => {
    if (cfg) setLocal(cfg);
  }, [cfg]);

  const loadGroups = async () => {
    setLoadingGroups(true);
    try {
      const { data, error } = await supabase.functions.invoke("zapi-list-groups", { body: {} });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      setGroups(data?.groups || []);
      if (!data?.groups?.length) toast.info("Nenhum grupo encontrado na instância do WhatsApp.");
    } catch (e: any) {
      toast.error(e.message || "Falha ao listar grupos");
    } finally {
      setLoadingGroups(false);
    }
  };

  useEffect(() => {
    if (open && groups.length === 0) loadGroups();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const save = useMutation({
    mutationFn: async () => {
      if (!local) return;
      const { error } = await supabase
        .from("crm_report_config" as any)
        .update({
          enabled: local.enabled,
          group_id: local.group_id,
          group_name: local.group_name,
          frequency: local.frequency,
          send_time: local.send_time,
          weekday: local.weekday,
          month_day: local.month_day,
        } as any)
        .eq("id", local.id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["crm-report-config"] });
      toast.success("Configuração salva");
    },
    onError: (e: any) => toast.error(e.message || "Falha ao salvar"),
  });

  const sendNow = useMutation({
    mutationFn: async () => {
      if (!local?.group_id) throw new Error("Selecione o grupo do WhatsApp primeiro");
      const { data, error } = await supabase.functions.invoke("crm-report-send", {
        body: {
          manual: true,
          groupId: local.group_id,
          groupName: local.group_name,
          frequency: local.frequency,
        },
      });
      if (error) throw error;
      if (data?.ok === false) throw new Error(data.error || "Falha no envio");
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["crm-report-logs"] });
      toast.success("Relatório enviado para o grupo");
    },
    onError: (e: any) => toast.error(e.message || "Falha no envio"),
  });

  const last = logs[0];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[88vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Relatórios automáticos do CRM</DialogTitle>
          <DialogDescription>
            Envio do relatório comercial em um grupo do WhatsApp, usando a mesma integração dos aniversariantes.
          </DialogDescription>
        </DialogHeader>

        {!local ? (
          <div className="flex items-center justify-center py-10">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-xl border border-border bg-muted/30 p-3">
              <div>
                <Label className="text-sm font-medium">Envio automático</Label>
                <p className="text-xs text-muted-foreground">Dispara conforme a frequência e horário definidos</p>
              </div>
              <Switch
                checked={local.enabled}
                onCheckedChange={(v) => setLocal({ ...local, enabled: v })}
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Grupo do WhatsApp
                </Label>
                <Button variant="ghost" size="sm" onClick={loadGroups} disabled={loadingGroups} className="h-7">
                  <RefreshCw size={13} className={`mr-1.5 ${loadingGroups ? "animate-spin" : ""}`} />
                  Atualizar lista
                </Button>
              </div>
              <Select
                value={local.group_id || "__none__"}
                onValueChange={(v) => {
                  if (v === "__none__") return setLocal({ ...local, group_id: null, group_name: null });
                  const g = groups.find((x) => x.group_id === v);
                  setLocal({ ...local, group_id: v, group_name: g?.group_name || v });
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione o grupo" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">Nenhum grupo selecionado</SelectItem>
                  {local.group_id && !groups.some((g) => g.group_id === local.group_id) && (
                    <SelectItem value={local.group_id}>{local.group_name || local.group_id}</SelectItem>
                  )}
                  {groups.map((g) => (
                    <SelectItem key={g.group_id} value={g.group_id}>
                      {g.group_name}
                      {g.participants_count ? ` · ${g.participants_count}` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Frequência
                </Label>
                <Select
                  value={local.frequency}
                  onValueChange={(v: Config["frequency"]) => setLocal({ ...local, frequency: v })}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="diario_leads">Diário — Novos leads do dia</SelectItem>
                    <SelectItem value="diario">Diário — Funil completo</SelectItem>
                    <SelectItem value="semanal">Semanal</SelectItem>
                    <SelectItem value="mensal">Mensal</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Horário
                </Label>
                <Input
                  type="time"
                  value={String(local.send_time || "09:00").slice(0, 5)}
                  onChange={(e) => setLocal({ ...local, send_time: e.target.value })}
                />
              </div>
            </div>

            {local.frequency === "semanal" && (
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Dia da semana
                </Label>
                <Select
                  value={String(local.weekday)}
                  onValueChange={(v) => setLocal({ ...local, weekday: Number(v) })}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {WEEKDAYS.map((d) => (
                      <SelectItem key={d.v} value={d.v}>{d.l}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {local.frequency === "mensal" && (
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Dia do mês
                </Label>
                <Input
                  type="number"
                  min={1}
                  max={28}
                  value={local.month_day}
                  onChange={(e) =>
                    setLocal({ ...local, month_day: Math.min(28, Math.max(1, Number(e.target.value) || 1)) })
                  }
                />
              </div>
            )}

            {/* Histórico */}
            <div className="rounded-xl border border-border p-3 space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Histórico</p>
              <div className="grid gap-1 text-sm">
                <div className="flex items-center gap-2">
                  <Clock size={13} className="text-muted-foreground" />
                  <span className="text-muted-foreground">Último envio:</span>
                  <span className="font-medium">{fmtDT(last?.sent_at)}</span>
                  {last && (
                    <Badge variant={last.status === "enviado" ? "secondary" : "destructive"} className="text-[10px]">
                      {last.status === "enviado" ? "enviado" : "erro"}
                    </Badge>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Send size={13} className="text-muted-foreground" />
                  <span className="text-muted-foreground">Próximo envio:</span>
                  <span className="font-medium">{nextRun(local)}</span>
                  {!local.enabled && <Badge variant="outline" className="text-[10px]">aguardando</Badge>}
                </div>
                <div className="flex items-center gap-2">
                  <Users size={13} className="text-muted-foreground" />
                  <span className="text-muted-foreground">Grupo:</span>
                  <span className="font-medium truncate">{local.group_name || "não definido"}</span>
                </div>
              </div>

              {logs.length > 0 && (
                <div className="divide-y border-t pt-1">
                  {logs.map((l) => (
                    <div key={l.id} className="flex items-center gap-2 py-1.5 text-xs">
                      {l.status === "enviado" ? (
                        <CheckCircle2 size={13} className="text-emerald-600 shrink-0" />
                      ) : (
                        <XCircle size={13} className="text-destructive shrink-0" />
                      )}
                      <span className="truncate">{l.group_name || "—"}</span>
                      <span className="text-muted-foreground">· {l.frequency}</span>
                      {l.leads_novos !== null && l.leads_novos !== undefined && (
                        <span className="text-muted-foreground shrink-0">
                          · {l.leads_novos} novos / {l.respondidos ?? 0} resp. / {l.nao_respondidos ?? 0} pend.
                        </span>
                      )}
                      <span className="ml-auto text-muted-foreground shrink-0">{fmtDT(l.sent_at)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        <DialogFooter className="gap-2">
          <Button
            variant="outline"
            onClick={() => sendNow.mutate()}
            disabled={sendNow.isPending || !local?.group_id}
          >
            {sendNow.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
            Enviar relatório agora
          </Button>
          <Button onClick={() => save.mutate()} disabled={save.isPending || !local}>
            {save.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
            Salvar configuração
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
