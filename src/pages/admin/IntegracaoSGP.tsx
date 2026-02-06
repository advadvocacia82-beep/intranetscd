import { useState } from "react";
import { Plug, Loader2, RefreshCw, CheckCircle2, XCircle, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import type { SgpConfig } from "@/types/juridico";

const SGP_OPTIONS = [
  { value: "advbox", label: "ADVBOX" },
  { value: "projuris", label: "Projuris" },
  { value: "saj", label: "SAJ" },
  { value: "astrea", label: "Astrea" },
  { value: "themis", label: "Themis" },
  { value: "gojur", label: "GOJUR" },
];

export default function IntegracaoSGP() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const { data: configs = [], isLoading } = useQuery({
    queryKey: ["sgp-config"],
    queryFn: async () => {
      const { data, error } = await supabase.from("sgp_config" as any).select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []) as unknown as SgpConfig[];
    },
    enabled: !!user,
  });

  const currentConfig = configs[0] || null;

  const [form, setForm] = useState({
    sgp_nome: currentConfig?.sgp_nome || "advbox",
    api_url: currentConfig?.api_url || "",
    api_token: currentConfig?.api_token || "",
    ativo: currentConfig?.ativo || false,
    intervalo_sincronizacao: currentConfig?.intervalo_sincronizacao || 360,
  });

  const saveConfig = useMutation({
    mutationFn: async (values: any) => {
      if (currentConfig) {
        const { error } = await supabase.from("sgp_config" as any).update(values as any).eq("id", currentConfig.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("sgp_config" as any).insert({ ...values, created_by: user?.id } as any);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["sgp-config"] });
      toast.success("Configuração salva!");
    },
    onError: (err: any) => toast.error(err.message || "Erro ao salvar"),
  });

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    saveConfig.mutate(form);
  };

  const set = (key: string, value: any) => setForm((p) => ({ ...p, [key]: value }));

  const statusIcons: Record<string, React.ReactNode> = {
    sucesso: <CheckCircle2 className="w-5 h-5 text-green-500" />,
    erro: <XCircle className="w-5 h-5 text-red-500" />,
    sincronizando: <RefreshCw className="w-5 h-5 text-blue-500 animate-spin" />,
    inativo: <AlertTriangle className="w-5 h-5 text-yellow-500" />,
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-3">
          <Plug className="w-7 h-7 text-primary" />
          Integração SGP
        </h1>
        <p className="text-sm text-muted-foreground mt-1">Configure a integração com o sistema de gestão processual</p>
      </div>

      {/* Status Card */}
      {currentConfig && (
        <Card>
          <CardContent className="p-4 flex items-center gap-4">
            {statusIcons[currentConfig.status_sincronizacao] || statusIcons.inativo}
            <div className="flex-1">
              <p className="text-sm font-medium">
                Status: <Badge variant={currentConfig.ativo ? "default" : "secondary"}>
                  {currentConfig.ativo ? "Ativo" : "Inativo"}
                </Badge>
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                {currentConfig.ultima_sincronizacao
                  ? `Última sincronização: ${new Date(currentConfig.ultima_sincronizacao).toLocaleString("pt-BR")}`
                  : "Nenhuma sincronização realizada"}
              </p>
              {currentConfig.erro_mensagem && (
                <p className="text-xs text-red-500 mt-1">Erro: {currentConfig.erro_mensagem}</p>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Config Form */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg font-display">Configuração</CardTitle>
          <CardDescription>Selecione o SGP e configure as credenciais de API</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="space-y-2">
              <Label>Sistema de Gestão Processual</Label>
              <Select value={form.sgp_nome} onValueChange={(v) => set("sgp_nome", v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {SGP_OPTIONS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>URL da API</Label>
              <Input value={form.api_url} onChange={(e) => set("api_url", e.target.value)} placeholder="https://api.advbox.com.br/v1" />
            </div>
            <div className="space-y-2">
              <Label>Token de API</Label>
              <Input type="password" value={form.api_token} onChange={(e) => set("api_token", e.target.value)} placeholder="Seu token de autenticação" />
            </div>
            <div className="space-y-2">
              <Label>Intervalo de Sincronização (minutos)</Label>
              <Select value={String(form.intervalo_sincronizacao)} onValueChange={(v) => set("intervalo_sincronizacao", Number(v))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="60">1 hora</SelectItem>
                  <SelectItem value="180">3 horas</SelectItem>
                  <SelectItem value="360">6 horas</SelectItem>
                  <SelectItem value="720">12 horas</SelectItem>
                  <SelectItem value="1440">24 horas</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-3">
              <Switch checked={form.ativo} onCheckedChange={(v) => set("ativo", v)} />
              <Label>Ativar integração</Label>
            </div>

            <div className="bg-muted/50 rounded-lg p-4 border">
              <p className="text-xs text-muted-foreground">
                <strong>Nota:</strong> A integração com o ADVBOX será ativada quando as credenciais de API forem fornecidas. 
                A sincronização importará processos do ADVBOX e enviará atualizações de status da intranet.
              </p>
            </div>

            <Button type="submit" disabled={saveConfig.isPending} className="w-full">
              {saveConfig.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Salvar Configuração
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
