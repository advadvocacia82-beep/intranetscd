import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";
import { BIRTHDAY_SECTOR } from "../../../supabase/functions/_shared/birthday-routing";
import {
  Clock,
  Users,
  RefreshCw,
  Send,
  CheckCircle2,
  XCircle,
  Loader2,
  Save,
} from "lucide-react";

type Settings = {
  id: string;
  auto_enabled: boolean;
  send_time: string;
  timezone: string;
  max_retries: number;
  retry_interval_minutes: number;
  report_enabled: boolean;
  report_when_empty: boolean;
  include_sent: boolean;
  include_no_phone: boolean;
  include_failures: boolean;
};

type Group = {
  id: string;
  group_id: string;
  group_name: string | null;
  participants_count: number | null;
  active: boolean;
};

export function BirthdayAutomationPanel() {
  const qc = useQueryClient();
  const [local, setLocal] = useState<Settings | null>(null);
  const [loadingGroups, setLoadingGroups] = useState(false);
  const [availableGroups, setAvailableGroups] = useState<
    { group_id: string; group_name: string; participants_count: number | null }[]
  >([]);

  const { data: settings } = useQuery({
    queryKey: ["birthday-automation-settings"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("birthday_automation_settings" as any)
        .select("*")
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data as unknown as Settings | null;
    },
  });

  const { data: savedGroups = [] } = useQuery({
    queryKey: ["birthday-report-groups"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("birthday_report_groups" as any)
        .select("*")
        .order("selected_at", { ascending: false });
      if (error) throw error;
      return (data || []) as unknown as Group[];
    },
  });

  const { data: lastRun } = useQuery({
    queryKey: ["birthday-last-run"],
    queryFn: async () => {
      const { data } = await supabase
        .from("birthday_daily_runs" as any)
        .select("*")
        .order("started_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      return data as any;
    },
    refetchInterval: 30000,
  });

  useEffect(() => {
    if (settings) setLocal(settings);
  }, [settings]);

  const saveSettings = useMutation({
    mutationFn: async (patch: Partial<Settings>) => {
      if (!local) return;
      const { error } = await supabase
        .from("birthday_automation_settings" as any)
        .update(patch)
        .eq("id", local.id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["birthday-automation-settings"] });
      toast.success("Configuração salva");
    },
    onError: (e: any) => toast.error(e.message),
  });

  const toggleGroup = useMutation({
    mutationFn: async (g: {
      group_id: string;
      group_name: string | null;
      participants_count: number | null;
      selected: boolean;
    }) => {
      if (g.selected) {
        const { error } = await supabase.from("birthday_report_groups" as any).upsert(
          {
            group_id: g.group_id,
            group_name: g.group_name,
            participants_count: g.participants_count,
            active: true,
          },
          { onConflict: "group_id" },
        );
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("birthday_report_groups" as any)
          .delete()
          .eq("group_id", g.group_id);
        if (error) throw error;
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["birthday-report-groups"] }),
    onError: (e: any) => toast.error(e.message),
  });

  const loadGroups = async () => {
    setLoadingGroups(true);
    try {
      // Grupos da mesma conta que envia os parabéns.
      const { data, error } = await supabase.functions.invoke("zapi-list-groups", {
        body: { sector: BIRTHDAY_SECTOR },
      });
      if (error) throw error;
      if (!data?.connected) {
        setAvailableGroups([]);
        toast.error("WhatsApp Escritório desconectado. Conecte pelo QR Code no topo da página e busque os grupos de novo.");
        return;
      }
      setAvailableGroups(data?.groups || []);
      toast.success(`${data?.groups?.length || 0} grupo(s) do WhatsApp Escritório encontrado(s)`);
    } catch (e: any) {
      toast.error(e.message || "Falha ao listar grupos");
    } finally {
      setLoadingGroups(false);
    }
  };

  const runNow = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke("send-birthday-greetings", {
        body: { triggered_by: "manual" },
      });
      if (error) throw error;
      return data;
    },
    onSuccess: (data: any) => {
      qc.invalidateQueries({ queryKey: ["birthday-last-run"] });
      toast.success(
        `Rotina executada: ${data.sent} enviado(s), ${data.failures} falha(s), relatório em ${data.report_group_count} grupo(s).`,
      );
    },
    onError: (e: any) => toast.error(e.message),
  });

  const testReport = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke("send-birthday-greetings", {
        body: { test_report: true },
      });
      if (error) throw error;
      if (data?.ok === false) throw new Error(data?.error || "Falha no envio de teste");
      return data;
    },
    onSuccess: (data: any) => {
      const okCount = (data?.groups || []).filter((g: any) => g.ok).length;
      const total = (data?.groups || []).length;
      toast.success(`Teste enviado para ${okCount}/${total} grupo(s).`);
    },
    onError: (e: any) => toast.error(e.message),
  });

  if (!local) {
    return (
      <Card>
        <CardContent className="py-6 text-sm text-muted-foreground">Carregando configurações...</CardContent>
      </Card>
    );
  }

  const savedIds = new Set(savedGroups.map((g) => g.group_id));

  return (
    <div className="space-y-6">
      {/* Automação */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm flex items-center gap-2">
            <Clock className="w-4 h-4 text-primary" /> Envio automático diário
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <Label className="text-sm">Ativar envio automático</Label>
              <p className="text-xs text-muted-foreground">
                Roda todos os dias no horário abaixo.
              </p>
            </div>
            <Switch
              checked={local.auto_enabled}
              onCheckedChange={(v) => setLocal({ ...local, auto_enabled: v })}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">Horário (HH:MM)</Label>
              <Input
                type="time"
                value={local.send_time}
                onChange={(e) => setLocal({ ...local, send_time: e.target.value })}
              />
            </div>
            <div>
              <Label className="text-xs">Fuso horário</Label>
              <Input
                value={local.timezone}
                onChange={(e) => setLocal({ ...local, timezone: e.target.value })}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">Tentativas</Label>
              <Input
                type="number"
                min={1}
                max={5}
                value={local.max_retries}
                onChange={(e) =>
                  setLocal({ ...local, max_retries: parseInt(e.target.value || "3") })
                }
              />
            </div>
            <div>
              <Label className="text-xs">Intervalo entre tentativas (min)</Label>
              <Input
                type="number"
                min={1}
                max={60}
                value={local.retry_interval_minutes}
                onChange={(e) =>
                  setLocal({ ...local, retry_interval_minutes: parseInt(e.target.value || "5") })
                }
              />
            </div>
          </div>

          <div className="rounded-md border p-3 space-y-3 bg-muted/30">
            <div className="flex items-center justify-between">
              <div>
                <Label className="text-sm font-medium">Relatório diário nos grupos</Label>
                <p className="text-xs text-muted-foreground">
                  Envia um resumo ao final da rotina para os grupos selecionados abaixo.
                </p>
              </div>
              <Switch
                checked={local.report_enabled}
                onCheckedChange={(v) => setLocal({ ...local, report_enabled: v })}
              />
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <label className="flex items-center gap-2">
                <Checkbox
                  checked={local.report_when_empty}
                  onCheckedChange={(v) =>
                    setLocal({ ...local, report_when_empty: Boolean(v) })
                  }
                />
                Enviar mesmo sem aniversariantes
              </label>
              <label className="flex items-center gap-2">
                <Checkbox
                  checked={local.include_sent}
                  onCheckedChange={(v) => setLocal({ ...local, include_sent: Boolean(v) })}
                />
                Incluir enviados
              </label>
              <label className="flex items-center gap-2">
                <Checkbox
                  checked={local.include_no_phone}
                  onCheckedChange={(v) =>
                    setLocal({ ...local, include_no_phone: Boolean(v) })
                  }
                />
                Incluir sem telefone
              </label>
              <label className="flex items-center gap-2">
                <Checkbox
                  checked={local.include_failures}
                  onCheckedChange={(v) => setLocal({ ...local, include_failures: Boolean(v) })}
                />
                Incluir falhas
              </label>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              onClick={() => saveSettings.mutate(local)}
              disabled={saveSettings.isPending}
            >
              {saveSettings.isPending ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Save className="w-4 h-4 mr-2" />
              )}
              Salvar configurações
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => runNow.mutate()}
              disabled={runNow.isPending}
            >
              {runNow.isPending ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Send className="w-4 h-4 mr-2" />
              )}
              Executar agora
            </Button>
          </div>

          {lastRun && (
            <div className="text-xs text-muted-foreground border-t pt-3">
              Última execução:{" "}
              <strong>{new Date(lastRun.started_at).toLocaleString("pt-BR")}</strong> ·{" "}
              {lastRun.total_sent}/{lastRun.total_found} enviados · {lastRun.total_failed}{" "}
              falha(s) ·{" "}
              {lastRun.status === "completed" ? (
                <Badge variant="secondary" className="gap-1">
                  <CheckCircle2 className="w-3 h-3" /> ok
                </Badge>
              ) : lastRun.status === "failed" ? (
                <Badge variant="destructive" className="gap-1">
                  <XCircle className="w-3 h-3" /> falha
                </Badge>
              ) : (
                <Badge variant="outline">{lastRun.status}</Badge>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Grupos */}
      <Card>
        <CardHeader className="pb-3 flex flex-row items-center justify-between gap-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <Users className="w-4 h-4 text-primary" /> Grupos para o relatório diário
          </CardTitle>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" onClick={loadGroups} disabled={loadingGroups}>
              {loadingGroups ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4 mr-2" />
              )}
              Buscar grupos
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => testReport.mutate()}
              disabled={testReport.isPending || savedGroups.length === 0}
              className="gap-1.5"
              title={savedGroups.length === 0 ? "Selecione ao menos 1 grupo" : "Envia uma mensagem de teste aos grupos selecionados"}
            >
              {testReport.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              Envio de teste
            </Button>
            <Button
              size="sm"
              onClick={async () => {
                await qc.invalidateQueries({ queryKey: ["birthday-report-groups"] });
                toast.success(
                  savedGroups.length > 0
                    ? `${savedGroups.length} grupo(s) salvos para o relatório diário`
                    : "Nenhum grupo selecionado — o relatório não será enviado",
                );
              }}
              disabled={toggleGroup.isPending}
              className="gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4" /> Salvar seleção
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {savedGroups.length > 0 && (
            <div className="space-y-1">
              <p className="text-xs font-medium text-muted-foreground">Selecionados</p>
              <div className="flex flex-wrap gap-2">
                {savedGroups.map((g) => (
                  <Badge key={g.id} variant="secondary" className="gap-2 py-1 pl-2 pr-1">
                    {g.group_name || g.group_id}
                    <button
                      onClick={() =>
                        toggleGroup.mutate({
                          group_id: g.group_id,
                          group_name: g.group_name,
                          participants_count: g.participants_count,
                          selected: false,
                        })
                      }
                      className="hover:bg-destructive/20 rounded p-0.5"
                      title="Remover"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                    </button>
                  </Badge>
                ))}
              </div>
            </div>
          )}

          {availableGroups.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              Clique em "Buscar grupos" para carregar a lista da instância oficial.
            </p>
          ) : (
            <div className="max-h-64 overflow-y-auto border rounded-md divide-y">
              {availableGroups.map((g) => {
                const checked = savedIds.has(g.group_id);
                return (
                  <label
                    key={g.group_id}
                    className="flex items-center gap-3 p-2 text-sm hover:bg-muted/50 cursor-pointer"
                  >
                    <Checkbox
                      checked={checked}
                      onCheckedChange={(v) =>
                        toggleGroup.mutate({
                          group_id: g.group_id,
                          group_name: g.group_name,
                          participants_count: g.participants_count,
                          selected: Boolean(v),
                        })
                      }
                    />
                    <div className="flex-1 min-w-0">
                      <p className="truncate font-medium">{g.group_name || g.group_id}</p>
                      <p className="text-xs text-muted-foreground truncate">
                        {g.group_id}
                        {g.participants_count ? ` · ${g.participants_count} participantes` : ""}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
