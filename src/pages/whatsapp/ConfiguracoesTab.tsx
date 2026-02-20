import React, { useState, useEffect } from "react";
import { Link2, RefreshCw, Plus, Trash2, Clock, CheckCircle, XCircle, Webhook, Wifi, WifiOff, Phone, Activity } from "lucide-react";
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
import { useQuickResponses, useTemplates, useScheduledMessages, useConversations } from "@/hooks/useWhatsapp";
import { toast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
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
  const [connectionStatus, setConnectionStatus] = useState<any>(null);
  const [webhookResults, setWebhookResults] = useState<Record<string, any> | null>(null);
  const [loading, setLoading] = useState(false);
  const webhookUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/zapi-webhook`;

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
    setWebhookResults(null);
    try {
      const { data, error } = await supabase.functions.invoke("zapi-setup-webhook", { body: {} });
      if (error) throw error;
      const result = data as any;
      setWebhookResults(result?.results || null);
      if (result?.allOk) {
        toast({ title: "✅ Todos os webhooks configurados!", description: `${Object.keys(result.results || {}).length} webhooks ativados com sucesso.` });
      } else {
        toast({ title: "⚠️ Webhooks configurados parcialmente", description: "Alguns webhooks podem não ter sido ativados.", variant: "destructive" });
      }
    } catch (e: any) {
      toast({ title: "Erro ao configurar webhooks", description: e.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-sm flex items-center gap-2"><Webhook size={16} />URL do Webhook</CardTitle>
          <CardDescription className="text-xs">Esta URL será configurada automaticamente em todos os webhooks do Z-API</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="bg-muted rounded-md p-3 font-mono text-xs break-all">{webhookUrl}</div>
          <div className="flex gap-2 flex-wrap">
            <Button size="sm" onClick={setupWebhook} disabled={loading}>
              <Link2 size={13} className="mr-1" />
              {loading ? "Configurando..." : "Ativar Todos os Webhooks"}
            </Button>
            <Button size="sm" variant="outline" onClick={checkStatus} disabled={loading}>
              <RefreshCw size={13} className={loading ? "animate-spin mr-1" : "mr-1"} />Verificar Conexão
            </Button>
          </div>

          {connectionStatus && (
            <div className="bg-muted rounded-md p-3 text-xs">
              <p className="font-medium mb-1">Status da Conexão Z-API:</p>
              <p className={connectionStatus.connected ? "text-green-600" : "text-red-500"}>
                {connectionStatus.connected ? "✓ Conectado" : "✗ Desconectado"}
              </p>
              {connectionStatus.smartphoneConnected !== undefined && (
                <p className="text-muted-foreground">Smartphone: {connectionStatus.smartphoneConnected ? "✓ Conectado" : "✗ Desconectado"}</p>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {webhookResults && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Status dos Webhooks Configurados</CardTitle>
            <CardDescription className="text-xs">Resultado da última configuração automática</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {Object.entries(webhookResults).map(([key, result]: [string, any]) => (
                <div key={key} className="flex items-center justify-between py-1.5 border-b border-border last:border-0">
                  <div className="flex items-center gap-2">
                    {result.ok
                      ? <CheckCircle size={14} className="text-green-500 shrink-0" />
                      : <XCircle size={14} className="text-destructive shrink-0" />
                    }
                    <span className="text-xs">{WEBHOOK_LABELS[key] || result.label || key}</span>
                  </div>
                  <Badge variant={result.ok ? "secondary" : "destructive"} className="text-[10px]">
                    {result.ok ? "Ativo" : `Erro ${result.status}`}
                  </Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Eventos Monitorados</CardTitle>
          <CardDescription className="text-xs">Todos os eventos do WhatsApp que serão capturados</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-1.5">
            {Object.entries(WEBHOOK_LABELS).map(([key, label]) => (
              <div key={key} className="flex items-center gap-2 text-xs text-muted-foreground">
                <div className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" />
                {label}
              </div>
            ))}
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
  const { data: convs = [] } = useConversations();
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
    <div className="p-4">
      <h2 className="font-semibold text-lg mb-4">Configurações</h2>
      <Tabs defaultValue="status">
        <TabsList className="mb-4 flex-wrap h-auto gap-1">
          <TabsTrigger value="status"><Activity size={13} className="mr-1" />Status</TabsTrigger>
          <TabsTrigger value="webhook"><Webhook size={13} className="mr-1" />Webhook</TabsTrigger>
          <TabsTrigger value="geral">Geral</TabsTrigger>
          <TabsTrigger value="avancado">Avançado</TabsTrigger>
          <TabsTrigger value="respostas">Respostas Rápidas</TabsTrigger>
          <TabsTrigger value="templates">Templates</TabsTrigger>
          <TabsTrigger value="agendamentos">Agendamentos</TabsTrigger>
        </TabsList>
        <TabsContent value="status"><StatusPanel /></TabsContent>
        <TabsContent value="geral"><GeralTab /></TabsContent>
        <TabsContent value="avancado"><AvancadoTab /></TabsContent>
        <TabsContent value="webhook"><WebhookTab /></TabsContent>
        <TabsContent value="respostas"><RespostasRapidasTab /></TabsContent>
        <TabsContent value="templates"><TemplatesTab /></TabsContent>
        <TabsContent value="agendamentos"><AgendamentosTab /></TabsContent>
      </Tabs>
    </div>
  );
}
