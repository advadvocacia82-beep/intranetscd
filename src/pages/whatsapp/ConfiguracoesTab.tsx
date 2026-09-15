import React, { useState, useEffect } from "react";
import { Link2, RefreshCw, Plus, Trash2, Clock, CheckCircle, XCircle, Webhook, Wifi, WifiOff, Phone, Activity, Server, Pencil, Save, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { supabase } from "@/integrations/supabase/client";
import { useQuickResponses, useTemplates, useScheduledMessages, useConversations, useAgents, WhatsappAgent } from "@/hooks/useWhatsapp";
import { toast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { IdentificacaoColaboradorCard } from "@/components/whatsapp/IdentificacaoColaboradorCard";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";

const WEBHOOK_LABELS: Record<string, string> = {
  received: "Mensagens Recebidas",
  delivery: "Confirmação de Entrega",
  messageStatus: "Status da Mensagem",
  connected: "Conexão Estabelecida",
  disconnected: "Desconexão",
  onParticipants: "Participantes de Grupo",
  order: "Pedidos",
  statusStory: "Status/Stories",
  chatPresence: "Presença no Chat (Digitando)",
  onRevocation: "Revogação (Apagar mensagem)",
  onReaction: "Reações",
  labelChange: "Mudança de Label",
};

// ─── Painel de Status Z-API ───────────────────────────────────────────────────
function StatusPanel() {
  const { user } = useAuth();
  const [status, setStatus] = useState<any>(null);
  const [lastWebhook, setLastWebhook] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [autoChecked, setAutoChecked] = useState(false);

  const fetchLastWebhook = async () => {
    if (!user) return;
    const { data } = await supabase
      .from("whatsapp_webhook_logs" as any)
      .select("event_type, received_at, payload")
      .eq("user_id", user.id)
      .order("received_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    setLastWebhook(data);
  };

  const checkStatus = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("zapi-send-message", {
        body: { action: "check-status" },
      });
      if (error) throw error;
      setStatus(data);
    } catch {
      setStatus(null);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    if (!autoChecked) {
      setAutoChecked(true);
      checkStatus(true);
      fetchLastWebhook();
    }
  }, [user]);

  // Realtime: atualizar último webhook quando chegar novo
  useEffect(() => {
    if (!user) return;
    const ch = supabase
      .channel("webhook_logs_realtime")
      .on("postgres_changes", {
        event: "INSERT",
        schema: "public",
        table: "whatsapp_webhook_logs",
      }, () => {
        fetchLastWebhook();
      })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [user]);

  const isConnected = status?.connected === true;
  const phoneNumber = status?.phone || status?.instance?.phone || null;

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-sm flex items-center gap-2">
          <Activity size={15} />
          Status da Conexão Z-API
        </CardTitle>
        <CardDescription className="text-xs">Monitoramento em tempo real da integração WhatsApp</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Status principal */}
        <div className="flex items-center justify-between p-3 rounded-lg border border-border bg-muted/30">
          <div className="flex items-center gap-3">
            {isConnected
              ? <div className="w-8 h-8 rounded-full bg-green-500/15 flex items-center justify-center"><Wifi size={16} className="text-green-500" /></div>
              : <div className="w-8 h-8 rounded-full bg-destructive/15 flex items-center justify-center"><WifiOff size={16} className="text-destructive" /></div>
            }
            <div>
              <p className="text-sm font-medium">
                {status === null ? "Não verificado" : isConnected ? "Conectado" : "Desconectado"}
              </p>
              <p className="text-xs text-muted-foreground">
                {status === null ? "Clique em Verificar para checar" : isConnected ? "Z-API operacional" : "Verifique o celular vinculado"}
              </p>
            </div>
          </div>
          <Badge variant={isConnected ? "secondary" : "destructive"} className={isConnected ? "bg-green-500/15 text-green-700 dark:text-green-400 border-green-500/30" : ""}>
            {isConnected ? "Online" : "Offline"}
          </Badge>
        </div>

        {/* Número ativo */}
        <div className="flex items-center gap-3 px-1">
          <Phone size={14} className="text-muted-foreground shrink-0" />
          <div>
            <p className="text-xs text-muted-foreground">Número ativo</p>
            <p className="text-sm font-mono font-medium">
              {phoneNumber ? `+${phoneNumber}` : "Não disponível"}
            </p>
          </div>
        </div>

        {/* Smartphone conectado */}
        {status?.smartphoneConnected !== undefined && (
          <div className="flex items-center gap-3 px-1">
            <div className={`w-1.5 h-1.5 rounded-full shrink-0 ${status.smartphoneConnected ? "bg-green-500" : "bg-destructive"}`} />
            <p className="text-xs text-muted-foreground">
              Smartphone: <span className={status.smartphoneConnected ? "text-green-600 dark:text-green-400" : "text-destructive"}>
                {status.smartphoneConnected ? "Conectado" : "Desconectado"}
              </span>
            </p>
          </div>
        )}

        {/* Último webhook */}
        <div className="p-3 rounded-lg border border-border bg-muted/30 space-y-1">
          <p className="text-xs font-medium flex items-center gap-1.5"><Clock size={12} />Último webhook recebido</p>
          {lastWebhook ? (
            <>
              <p className="text-xs text-muted-foreground">
                {formatDistanceToNow(new Date(lastWebhook.received_at), { locale: ptBR, addSuffix: true })}
              </p>
              <Badge variant="outline" className="text-[10px] h-4 px-1.5">
                {lastWebhook.event_type}
              </Badge>
            </>
          ) : (
            <p className="text-xs text-muted-foreground">Nenhum webhook recebido ainda</p>
          )}
        </div>

        <Button size="sm" onClick={() => { checkStatus(); fetchLastWebhook(); }} disabled={loading} className="w-full">
          <RefreshCw size={13} className={loading ? "animate-spin mr-1.5" : "mr-1.5"} />
          {loading ? "Verificando..." : "Verificar agora"}
        </Button>
      </CardContent>
    </Card>
  );
}

function WebhookTab() {
  const { user } = useAuth();
  const [connectionStatus, setConnectionStatus] = useState<any>(null);
  const [setupResult, setSetupResult] = useState<any>(null);
  const [webhookLogs, setWebhookLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [testingWebhook, setTestingWebhook] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  // Webhook único das duas contas: a conta é identificada pelo instanceId
  // acrescentado no registro feito pelo servidor (o ID nunca aparece na tela).
  const webhookUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/zapi-multi-webhook`;

  const fetchLogs = async () => {
    if (!user) return;
    setLoadingLogs(true);
    const { data } = await supabase
      .from("whatsapp_webhook_logs" as any)
      .select("*")
      .order("received_at", { ascending: false })
      .limit(20);
    setWebhookLogs(data || []);
    setLoadingLogs(false);
  };

  const checkStatus = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("zapi-send-message", {
        body: { action: "check-status" },
      });
      if (error) throw error;
      setConnectionStatus(data);
    } catch (e: any) {
      toast({ title: "Erro ao verificar status", description: e.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const setupWebhook = async () => {
    setLoading(true);
    setSetupResult(null);
    setTestResult(null);
    try {
      const { data, error } = await supabase.functions.invoke("zapi-setup-webhook", { body: {} });
      if (error) throw error;
      const result = data as any;
      setSetupResult(result);
      if (result?.allOk) {
        toast({ title: "✅ Webhooks configurados!", description: `URL: ${result.webhookUrl}` });
      } else {
        toast({ title: "⚠️ Webhooks parcialmente configurados", variant: "destructive" });
      }
      setTimeout(fetchLogs, 2000);
    } catch (e: any) {
      toast({ title: "Erro ao configurar webhooks", description: e.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  // Confere se o WhatsApp está realmente enviando eventos para o sistema.
  // Não injeta evento falso: lê o último evento recebido de verdade.
  const testWebhookNow = async () => {
    if (!user) return;
    setTestingWebhook(true);
    setTestResult(null);
    try {
      const { data, error } = await supabase
        .from("whatsapp_webhook_logs" as any)
        .select("received_at, event_type")
        .order("received_at", { ascending: false })
        .limit(1);
      if (error) throw error;
      const ultimo = (data as any[])?.[0];
      if (!ultimo) {
        setTestResult({
          ok: false,
          message: "Nenhum evento recebido ainda. Registre os webhooks e envie uma mensagem para o número.",
        });
      } else {
        const quando = new Date(ultimo.received_at).toLocaleString("pt-BR", {
          timeZone: "America/Fortaleza",
        });
        setTestResult({
          ok: true,
          message: `Último evento recebido em ${quando} (${ultimo.event_type || "evento"}).`,
        });
      }
      await fetchLogs();
    } catch (e: any) {
      setTestResult({ ok: false, message: `Não foi possível consultar os eventos: ${e.message}` });
    } finally {
      setTestingWebhook(false);
    }
  };

  useEffect(() => {
    checkStatus();
    fetchLogs();
  }, [user]);

  // Realtime para novos logs
  useEffect(() => {
    if (!user) return;
    const ch = supabase
      .channel("webhook_logs_tab")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "whatsapp_webhook_logs" }, () => {
        fetchLogs();
      })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [user]);

  return (
    <div className="space-y-4">
      {/* Painel de diagnóstico principal */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2"><Server size={15} />Diagnóstico Completo Z-API</CardTitle>
          <CardDescription className="text-xs">Verifique se a instância está corretamente configurada e recebendo eventos</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">

          {/* Instance ID em uso */}
          <div className="p-3 rounded-lg border border-border bg-muted/30 text-xs space-y-1">
            <p className="text-muted-foreground font-medium">Instance ID configurado nos secrets</p>
            <p className="font-mono font-semibold text-sm break-all">
              {setupResult?.instanceId || "Clique em 'Reconfigurar' para exibir"}
            </p>
            <p className="text-muted-foreground text-[10px]">Compare com o ID exibido no painel app.z-api.io</p>
          </div>

          {/* Status da instância */}
          {connectionStatus && (
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-2.5 rounded-lg border border-border bg-muted/30">
                <p className="text-muted-foreground mb-0.5">Conexão WhatsApp</p>
                <p className={`font-medium ${connectionStatus.connected ? "text-green-600 dark:text-green-400" : "text-destructive"}`}>
                  {connectionStatus.connected ? "✓ Conectado" : "✗ Desconectado"}
                </p>
              </div>
              <div className="p-2.5 rounded-lg border border-border bg-muted/30">
                <p className="text-muted-foreground mb-0.5">Smartphone</p>
                <p className={`font-medium ${connectionStatus.smartphoneConnected ? "text-green-600 dark:text-green-400" : "text-destructive"}`}>
                  {connectionStatus.smartphoneConnected ? "✓ Vinculado" : "✗ Desvinculado"}
                </p>
              </div>
            </div>
          )}

          {/* URL do Webhook */}
          <div className="p-2.5 rounded-lg border border-border bg-muted/30 text-xs">
            <p className="text-muted-foreground mb-0.5">URL do Webhook ativa</p>
            <p className="font-mono break-all text-[10px]">{webhookUrl}</p>
          </div>

          {/* Botões de ação */}
          <div className="flex gap-2 flex-wrap">
            <Button size="sm" onClick={setupWebhook} disabled={loading || testingWebhook}>
              <Link2 size={13} className="mr-1.5" />
              {loading ? "Configurando..." : "Reconfigurar Webhooks"}
            </Button>
            <Button size="sm" variant="outline" onClick={testWebhookNow} disabled={loading || testingWebhook}>
              <Activity size={13} className={testingWebhook ? "animate-pulse mr-1.5" : "mr-1.5"} />
              {testingWebhook ? "Verificando..." : "Verificar recebimento"}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => { checkStatus(); fetchLogs(); }} disabled={loading}>
              <RefreshCw size={13} className={loading ? "animate-spin mr-1.5" : "mr-1.5"} />Atualizar
            </Button>
          </div>

          {/* Resultado do teste */}
          {testResult && (
            <div className={`p-2.5 rounded-lg border text-xs ${testResult.ok ? "border-green-500/30 bg-green-500/10 text-green-700 dark:text-green-400" : "border-destructive/30 bg-destructive/10 text-destructive"}`}>
              {testResult.message}
            </div>
          )}

          {/* Resultado da configuração */}
          {setupResult?.results && (
            <div className="space-y-1.5 pt-1">
              <p className="text-xs font-medium">Resultado da configuração:</p>
              {Object.entries(setupResult.results).map(([key, r]: [string, any]) => (
                <div key={key} className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">{key}</span>
                  <Badge variant={r.ok ? "secondary" : "destructive"} className={`text-[10px] ${r.ok ? "bg-green-500/15 text-green-700 dark:text-green-400" : ""}`}>
                    {r.ok ? "✓ OK" : `Erro ${r.status}`}
                  </Badge>
                </div>
              ))}
            </div>
          )}

          {/* Verificação pós-configuração */}
          {setupResult?.verification && (
            <div className="space-y-1 pt-1">
              <p className="text-xs font-medium text-muted-foreground">Verificação pós-configuração:</p>
              {Object.entries(setupResult.verification).map(([key, v]: [string, any]) => (
                <div key={key} className="text-[10px] font-mono text-muted-foreground bg-muted/50 rounded p-1.5 break-all">
                  <span className="font-semibold">{key}:</span> {JSON.stringify(v)}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Logs de Webhooks em Tempo Real */}
      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-sm flex items-center gap-2">
                <Activity size={15} />
                Logs de Webhooks em Tempo Real
                <span className="ml-1 w-2 h-2 rounded-full bg-green-500 animate-pulse" />
              </CardTitle>
              <CardDescription className="text-xs">Últimos 20 eventos — atualização automática via realtime</CardDescription>
            </div>
            <Button size="sm" variant="ghost" onClick={fetchLogs} disabled={loadingLogs}>
              <RefreshCw size={12} className={loadingLogs ? "animate-spin" : ""} />
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {webhookLogs.length === 0 ? (
            <div className="text-center py-8 space-y-3">
              <div className="w-12 h-12 rounded-full bg-destructive/10 flex items-center justify-center mx-auto">
                <WifiOff size={20} className="text-destructive" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-medium">Nenhum webhook recebido</p>
                <p className="text-xs text-muted-foreground">O Z-API não está enviando eventos para esta URL.</p>
                <p className="text-xs text-muted-foreground">Use "Testar Webhook Agora" para verificar se o sistema está funcionando.</p>
              </div>
            </div>
          ) : (
            <ScrollArea className="h-[300px]">
              <div className="space-y-2">
                {webhookLogs.map((log: any) => (
                  <div key={log.id} className="p-2.5 rounded-lg border border-border bg-muted/30 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <Badge variant="outline" className="text-[10px]">{log.event_type}</Badge>
                      <span className="text-muted-foreground text-[10px]">
                        {log.received_at ? formatDistanceToNow(new Date(log.received_at), { locale: ptBR, addSuffix: true }) : ""}
                      </span>
                    </div>
                    {log.payload && (
                      <p className="font-mono text-[10px] text-muted-foreground break-all line-clamp-2">
                        {typeof log.payload === "string" ? log.payload.slice(0, 200) : JSON.stringify(log.payload).slice(0, 200)}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </ScrollArea>
          )}
        </CardContent>
      </Card>

      {/* Instruções visuais */}
      <Card className="border-amber-500/30 bg-amber-500/5">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm text-amber-700 dark:text-amber-400">📋 Guia de Verificação</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-xs text-muted-foreground">
          <div className="space-y-2">
            <p className="font-medium text-foreground">Se as mensagens não estão aparecendo:</p>
            <ol className="space-y-1.5 list-decimal list-inside">
              <li>Clique em <strong>"Testar Webhook Agora"</strong> — se aparecer nos logs, o sistema funciona</li>
              <li>Clique em <strong>"Reconfigurar Webhooks"</strong> e confirme que retornou ✓ OK</li>
              <li>Anote o <strong>Instance ID</strong> exibido acima e compare com o painel <strong>app.z-api.io</strong></li>
              <li>No painel Z-API, vá até a instância correta e clique em <strong>"Desconectar"</strong></li>
              <li>Reconecte escaneando o <strong>QR Code</strong> novamente com o celular</li>
              <li>Após reconectar, clique em <strong>"Reconfigurar Webhooks"</strong> novamente</li>
              <li>Envie uma mensagem no WhatsApp — ela deve aparecer nos logs em segundos</li>
            </ol>
          </div>
          <div className="p-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10">
            <p className="text-amber-700 dark:text-amber-400 font-medium">⚠️ Causa mais comum de falha</p>
            <p className="text-amber-700/80 dark:text-amber-400/80 mt-1">
              O Instance ID nos secrets não corresponde à instância conectada no Z-API, ou o telefone foi reconectado sem reconfigurar o webhook. 
              A reconexão via QR Code "reseta" as configurações de webhook da sessão anterior.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function RespostasRapidasTab() {
  const { data: qrs = [], upsertQR, deleteQR } = useQuickResponses();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ shortcut: "", content: "" });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-sm">Respostas Rápidas ({qrs.length})</h3>
        <Button size="sm" onClick={() => setOpen(true)}><Plus size={14} className="mr-1" />Adicionar</Button>
      </div>
      <ScrollArea className="h-[400px]">
        <div className="space-y-2">
          {qrs.map((qr) => (
            <div key={qr.id} className="flex items-start gap-3 p-3 rounded-lg border border-border bg-card">
              <div className="flex-1">
                <Badge variant="secondary" className="font-mono text-xs mb-1">{qr.shortcut}</Badge>
                <p className="text-sm text-muted-foreground">{qr.content}</p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => deleteQR.mutate(qr.id)}>
                <Trash2 size={14} className="text-destructive" />
              </Button>
            </div>
          ))}
          {qrs.length === 0 && <p className="text-center text-sm text-muted-foreground py-8">Nenhuma resposta rápida</p>}
        </div>
      </ScrollArea>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Nova Resposta Rápida</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Atalho (ex: /oi)</Label>
              <Input value={form.shortcut} onChange={(e) => setForm({ ...form, shortcut: e.target.value })} placeholder="/oi" />
            </div>
            <div>
              <Label>Conteúdo</Label>
              <Textarea value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button onClick={async () => { await upsertQR.mutateAsync(form); setForm({ shortcut: "", content: "" }); setOpen(false); }} disabled={!form.shortcut || !form.content}>Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function TemplatesTab() {
  const { data: templates = [], upsertTemplate, deleteTemplate } = useTemplates();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", content: "", category: "geral", file_type: "text" });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-sm">Templates ({templates.length})</h3>
        <Button size="sm" onClick={() => setOpen(true)}><Plus size={14} className="mr-1" />Adicionar</Button>
      </div>
      <ScrollArea className="h-[400px]">
        <div className="space-y-2">
          {templates.map((t) => (
            <div key={t.id} className="flex items-start gap-3 p-3 rounded-lg border border-border bg-card">
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <p className="font-medium text-sm">{t.name}</p>
                  <Badge variant="outline" className="text-[10px]">{t.category}</Badge>
                </div>
                <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{t.content}</p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => deleteTemplate.mutate(t.id)}>
                <Trash2 size={14} className="text-destructive" />
              </Button>
            </div>
          ))}
          {templates.length === 0 && <p className="text-center text-sm text-muted-foreground py-8">Nenhum template</p>}
        </div>
      </ScrollArea>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Novo Template</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Nome</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div>
              <Label>Conteúdo</Label>
              <Textarea rows={4} value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} />
            </div>
            <div>
              <Label>Categoria</Label>
              <Input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} placeholder="geral" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button onClick={async () => { await upsertTemplate.mutateAsync(form); setForm({ name: "", content: "", category: "geral", file_type: "text" }); setOpen(false); }} disabled={!form.name}>Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function AgendamentosTab() {
  const { data: scheduled = [], createScheduled, cancelScheduled } = useScheduledMessages();
  const { data: convs = [] } = useConversations("atendimento");
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ conversation_id: "", content: "", scheduled_at: "" });

  const statusIcon = (status: string) => {
    if (status === "sent") return <CheckCircle size={14} className="text-green-500" />;
    if (status === "failed") return <XCircle size={14} className="text-destructive" />;
    if (status === "cancelled") return <XCircle size={14} className="text-muted-foreground" />;
    return <Clock size={14} className="text-yellow-500" />;
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-sm">Agendamentos ({scheduled.length})</h3>
        <Button size="sm" onClick={() => setOpen(true)}><Plus size={14} className="mr-1" />Agendar</Button>
      </div>
      <ScrollArea className="h-[400px]">
        <div className="space-y-2">
          {scheduled.map((s) => (
            <div key={s.id} className="flex items-start gap-3 p-3 rounded-lg border border-border bg-card">
              {statusIcon(s.status)}
              <div className="flex-1">
                <p className="text-sm line-clamp-2">{s.content}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  {new Date(s.scheduled_at).toLocaleString("pt-BR")}
                </p>
              </div>
              {s.status === "pending" && (
                <Button variant="ghost" size="sm" onClick={() => cancelScheduled.mutate(s.id)}>
                  <XCircle size={14} className="text-muted-foreground" />
                </Button>
              )}
            </div>
          ))}
          {scheduled.length === 0 && <p className="text-center text-sm text-muted-foreground py-8">Nenhum agendamento</p>}
        </div>
      </ScrollArea>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Agendar Mensagem</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Conversa</Label>
              <select
                className="w-full border border-input rounded-md px-3 py-2 text-sm bg-background"
                value={form.conversation_id}
                onChange={(e) => setForm({ ...form, conversation_id: e.target.value })}
              >
                <option value="">Selecionar...</option>
                {convs.map((c) => (
                  <option key={c.id} value={c.id}>{c.contact_name || c.contact_phone}</option>
                ))}
              </select>
            </div>
            <div>
              <Label>Mensagem</Label>
              <Textarea value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} />
            </div>
            <div>
              <Label>Data e Hora</Label>
              <Input type="datetime-local" value={form.scheduled_at} onChange={(e) => setForm({ ...form, scheduled_at: e.target.value })} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button onClick={async () => {
              await createScheduled.mutateAsync({
                conversation_id: form.conversation_id,
                content: form.content,
                scheduled_at: new Date(form.scheduled_at).toISOString(),
              });
              setForm({ conversation_id: "", content: "", scheduled_at: "" });
              setOpen(false);
            }} disabled={!form.conversation_id || !form.content || !form.scheduled_at}>Agendar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function InstanciasTab() {
  const { data: agents = [], createAgent, updateAgent, deleteAgent } = useAgents();
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [setupLoading, setSetupLoading] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: "",
    description: "",
    phone_number: "",
    zapi_instance_id: "",
    zapi_token: "",
    zapi_client_token: "",
    is_default: false,
  });

  const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;

  const openCreate = () => {
    setEditingId(null);
    setForm({ name: "", description: "", phone_number: "", zapi_instance_id: "", zapi_token: "", zapi_client_token: "", is_default: false });
    setOpen(true);
  };

  const openEdit = (agent: WhatsappAgent) => {
    setEditingId(agent.id);
    setForm({
      name: agent.name,
      description: agent.description || "",
      phone_number: agent.phone_number || "",
      zapi_instance_id: agent.zapi_instance_id || "",
      zapi_token: agent.zapi_token || "",
      zapi_client_token: agent.zapi_client_token || "",
      is_default: agent.is_default,
    });
    setOpen(true);
  };

  const handleSave = async () => {
    if (editingId) {
      await updateAgent.mutateAsync({ id: editingId, ...form });
    } else {
      await createAgent.mutateAsync({ ...form });
    }
    setOpen(false);
  };

  const handleSetupWebhook = async (agent: WhatsappAgent) => {
    if (!agent.zapi_instance_id || !agent.zapi_token || !agent.zapi_client_token) {
      toast({ title: "Credenciais incompletas", description: "Preencha Instance ID, Token e Client Token antes de configurar o webhook.", variant: "destructive" });
      return;
    }
    setSetupLoading(agent.id);
    try {
      const { data, error } = await supabase.functions.invoke("zapi-agent-setup", {
        body: {
          agentId: agent.id,
          instanceId: agent.zapi_instance_id,
          token: agent.zapi_token,
          clientToken: agent.zapi_client_token,
        },
      });
      if (error) throw error;
      const result = data as any;
      if (result?.allOk) {
        toast({ title: "✅ Webhook configurado!", description: `URL: ${result.webhookUrl}` });
      } else {
        toast({ title: "⚠️ Configuração parcial", description: "Alguns endpoints podem não ter sido configurados.", variant: "destructive" });
      }
    } catch (e: any) {
      toast({ title: "Erro ao configurar webhook", description: e.message, variant: "destructive" });
    } finally {
      setSetupLoading(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-semibold text-sm">Instâncias Z-API ({agents.length})</h3>
          <p className="text-xs text-muted-foreground mt-0.5">Gerencie múltiplos números WhatsApp com instâncias independentes</p>
        </div>
        <Button size="sm" onClick={openCreate}><Plus size={14} className="mr-1" />Nova Instância</Button>
      </div>

      {/* URL do multi-webhook */}
      <Card>
        <CardContent className="pt-4">
          <p className="text-xs font-medium text-muted-foreground mb-1">URL do webhook multi-instância:</p>
          <div className="bg-muted rounded-md p-2 font-mono text-xs break-all">
            {SUPABASE_URL}/functions/v1/zapi-multi-webhook?instanceId=<span className="text-primary">SEU_INSTANCE_ID</span>
          </div>
          <p className="text-xs text-muted-foreground mt-1">Use o botão "Configurar Webhook" em cada instância para ativá-la automaticamente.</p>
        </CardContent>
      </Card>

      <div className="space-y-3">
        {agents.length === 0 && (
          <div className="text-center py-10 text-muted-foreground text-sm">
            <Server size={32} className="mx-auto mb-3 opacity-30" />
            <p>Nenhuma instância cadastrada</p>
            <p className="text-xs mt-1">Clique em "Nova Instância" para adicionar seu primeiro número WhatsApp</p>
          </div>
        )}
        {agents.map((agent) => (
          <Card key={agent.id} className={agent.is_default ? "border-primary/40 bg-primary/5" : ""}>
            <CardContent className="pt-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-medium text-sm">{agent.name}</p>
                    {agent.is_default && <Badge variant="secondary" className="text-[10px]">Padrão</Badge>}
                    {agent.is_active !== false ? (
                      <Badge variant="outline" className="text-[10px] text-green-600 dark:text-green-400 border-green-500/30">Ativo</Badge>
                    ) : (
                      <Badge variant="outline" className="text-[10px] text-muted-foreground">Inativo</Badge>
                    )}
                    {agent.webhook_configured && (
                      <Badge variant="outline" className="text-[10px] text-blue-600 dark:text-blue-400 border-blue-500/30">
                        <CheckCircle size={10} className="mr-1" />Webhook OK
                      </Badge>
                    )}
                  </div>
                  {agent.description && <p className="text-xs text-muted-foreground mt-0.5">{agent.description}</p>}
                  <div className="mt-2 space-y-1">
                    {agent.phone_number && (
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Phone size={11} /><span className="font-mono">{agent.phone_number}</span>
                      </div>
                    )}
                    {agent.zapi_instance_id && (
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Server size={11} /><span className="font-mono truncate max-w-[200px]">Instance: {agent.zapi_instance_id}</span>
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleSetupWebhook(agent)}
                    disabled={setupLoading === agent.id}
                    title="Configurar Webhook"
                  >
                    <Webhook size={13} className={setupLoading === agent.id ? "animate-pulse mr-1" : "mr-1"} />
                    {setupLoading === agent.id ? "..." : "Webhook"}
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => openEdit(agent)} title="Editar">
                    <Pencil size={13} />
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => deleteAgent.mutate(agent.id)} title="Excluir">
                    <Trash2 size={13} className="text-destructive" />
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editingId ? "Editar Instância" : "Nova Instância Z-API"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Nome da Instância *</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ex: Atendimento Principal" />
            </div>
            <div>
              <Label>Número de Telefone</Label>
              <Input value={form.phone_number} onChange={(e) => setForm({ ...form, phone_number: e.target.value })} placeholder="+55 11 99999-9999" />
            </div>
            <div>
              <Label>Instance ID (Z-API) *</Label>
              <Input value={form.zapi_instance_id} onChange={(e) => setForm({ ...form, zapi_instance_id: e.target.value })} placeholder="Ex: 3XXXXXXXXXXXXXXX" className="font-mono text-xs" />
            </div>
            <div>
              <Label>Token (Z-API) *</Label>
              <Input value={form.zapi_token} onChange={(e) => setForm({ ...form, zapi_token: e.target.value })} placeholder="Token da instância" className="font-mono text-xs" type="password" />
            </div>
            <div>
              <Label>Client Token (Z-API) *</Label>
              <Input value={form.zapi_client_token} onChange={(e) => setForm({ ...form, zapi_client_token: e.target.value })} placeholder="F......" className="font-mono text-xs" type="password" />
              <p className="text-xs text-muted-foreground mt-1">Encontrado no painel Z-API → Segurança → Client Token</p>
            </div>
            <div>
              <Label>Descrição</Label>
              <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Descrição opcional" rows={2} />
            </div>
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="is_default"
                checked={form.is_default}
                onChange={(e) => setForm({ ...form, is_default: e.target.checked })}
                className="rounded"
              />
              <Label htmlFor="is_default" className="cursor-pointer">Definir como instância padrão</Label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}><X size={14} className="mr-1" />Cancelar</Button>
            <Button onClick={handleSave} disabled={!form.name || createAgent.isPending || updateAgent.isPending}>
              <Save size={14} className="mr-1" />{editingId ? "Salvar" : "Criar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function GeralTab() {
  const [form, setForm] = useState({ company_name: "", timezone: "America/Sao_Paulo", logo_url: "" });
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader><CardTitle className="text-sm">Informações Gerais</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div>
            <Label>Nome da Empresa</Label>
            <Input value={form.company_name} onChange={(e) => setForm({ ...form, company_name: e.target.value })} placeholder="Minha Empresa" />
          </div>
          <div>
            <Label>Fuso Horário</Label>
            <select
              className="w-full border border-input rounded-md px-3 py-2 text-sm bg-background"
              value={form.timezone}
              onChange={(e) => setForm({ ...form, timezone: e.target.value })}
            >
              <option value="America/Sao_Paulo">Brasília (GMT-3)</option>
              <option value="America/Manaus">Manaus (GMT-4)</option>
              <option value="America/Belem">Belém (GMT-3)</option>
              <option value="America/Fortaleza">Fortaleza (GMT-3)</option>
            </select>
          </div>
          <div>
            <Label>URL do Logotipo</Label>
            <Input value={form.logo_url} onChange={(e) => setForm({ ...form, logo_url: e.target.value })} placeholder="https://..." />
          </div>
          <Button size="sm">Salvar</Button>
        </CardContent>
      </Card>
    </div>
  );
}

function AvancadoTab() {
  const [form, setForm] = useState({
    max_conversations: 100,
    message_limit_per_day: 1000,
    auto_close_hours: 48,
    webhook_timeout_seconds: 30,
  });
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Limites e Timeouts</CardTitle>
          <CardDescription className="text-xs">Configurações avançadas do sistema</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Máx. Conversas Simultâneas</Label>
              <Input type="number" value={form.max_conversations} onChange={(e) => setForm({ ...form, max_conversations: Number(e.target.value) })} />
            </div>
            <div>
              <Label>Limite Mensagens/Dia</Label>
              <Input type="number" value={form.message_limit_per_day} onChange={(e) => setForm({ ...form, message_limit_per_day: Number(e.target.value) })} />
            </div>
            <div>
              <Label>Auto-fechar após (horas)</Label>
              <Input type="number" value={form.auto_close_hours} onChange={(e) => setForm({ ...form, auto_close_hours: Number(e.target.value) })} />
            </div>
            <div>
              <Label>Timeout Webhook (seg)</Label>
              <Input type="number" value={form.webhook_timeout_seconds} onChange={(e) => setForm({ ...form, webhook_timeout_seconds: Number(e.target.value) })} />
            </div>
          </div>
          <Button size="sm">Salvar</Button>
        </CardContent>
      </Card>
    </div>
  );
}

export default function ConfiguracoesTab() {
  return (
    <div className="p-4 text-[hsl(var(--wa-text-primary))] overflow-y-auto h-full">
      <h2 className="font-semibold text-lg mb-4" style={{ fontFamily: "'Syne', sans-serif" }}>Configurações</h2>
      <Tabs defaultValue="instancias">
        <TabsList className="mb-4 flex-wrap h-auto gap-1">
          <TabsTrigger value="instancias"><Server size={13} className="mr-1" />Instâncias</TabsTrigger>
          <TabsTrigger value="status"><Activity size={13} className="mr-1" />Status</TabsTrigger>
          <TabsTrigger value="webhook"><Webhook size={13} className="mr-1" />Webhook</TabsTrigger>
          <TabsTrigger value="geral">Geral</TabsTrigger>
          <TabsTrigger value="identificacao">Identificação</TabsTrigger>
          <TabsTrigger value="avancado">Avançado</TabsTrigger>
          <TabsTrigger value="respostas">Respostas Rápidas</TabsTrigger>
          <TabsTrigger value="templates">Templates</TabsTrigger>
          <TabsTrigger value="agendamentos">Agendamentos</TabsTrigger>
        </TabsList>
        <TabsContent value="instancias"><InstanciasTab /></TabsContent>
        <TabsContent value="status"><StatusPanel /></TabsContent>
        <TabsContent value="geral"><GeralTab /></TabsContent>
        <TabsContent value="identificacao"><IdentificacaoColaboradorCard sector="atendimento" /></TabsContent>
        <TabsContent value="avancado"><AvancadoTab /></TabsContent>
        <TabsContent value="webhook"><WebhookTab /></TabsContent>
        <TabsContent value="respostas"><RespostasRapidasTab /></TabsContent>
        <TabsContent value="templates"><TemplatesTab /></TabsContent>
        <TabsContent value="agendamentos"><AgendamentosTab /></TabsContent>
      </Tabs>
    </div>
  );
}
