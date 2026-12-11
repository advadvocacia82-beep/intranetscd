import { createContext, memo, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  useConversations,
  useMessages,
  useSendMessage,
  useMarkAsRead,
  useToggleAiDisabled,
  useWhatsAppAIPackAgents,
  useUpdateLeadStatus,
  LEAD_STATUS_OPTIONS,
  type WConversation,
  type WMessage,
} from "@/hooks/useWhatsapp";
import { MediaMessage } from "@/components/whatsapp/MediaMessage";
import { BuscaContatos } from "@/components/whatsapp/BuscaContatos";
import { RespostasRapidasMenu, type RespostasRapidasMenuHandle } from "@/components/whatsapp/RespostasRapidasMenu";
import { RespostasRapidasConfig } from "@/components/whatsapp/RespostasRapidasConfig";
import { arquivoComoBase64, urlTemporaria, useRespostasRapidas } from "@/hooks/useRespostasRapidas";
import { preencherVariaveis, termoDaBarra, tipoDeEnvio, type RespostaRapida } from "@/lib/whatsapp/respostasRapidas";
import { useProfile } from "@/hooks/useProfile";
import { normalizarTexto } from "../../../supabase/functions/_shared/wa-contatos-core";
import { WhatsAppText } from "@/lib/whatsapp-format";
import { whatsappDisplayName, whatsappPhoneLabel } from "@/lib/whatsapp-identity";
import { useMySignature } from "@/hooks/useWhatsappSignature";
import { fortalezaTime } from "@/lib/whatsapp-signature";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Search,
  Send,
  Check,
  CheckCheck,
  Sparkles,
  Calendar as CalendarIcon,
  History,
  MessageCircle,
  Bot,
  Plug,
  RefreshCw,
  Zap,
  Loader2,
  CheckCircle2,
  XCircle,
  Plus,
  Settings,
  Activity,
  AlertTriangle,
  Clock,
  Pencil,
  Paperclip,
  Mic,
  Square,
  MoreVertical,
  ChevronLeft,
  Forward,
  Contact,
  MessageSquareText,
} from "lucide-react";
import { toast } from "@/hooks/use-toast";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";

import type { WhatsAppSetorConfig } from "@/config/whatsappSetores";
import { WA_COMERCIAL, WA_ESCRITORIO } from "@/config/whatsappSetores";

/** Configuração da conta em uso (escritório ou comercial). */
const ConfigCtx = createContext<WhatsAppSetorConfig | null>(null);
function useCfg(): WhatsAppSetorConfig {
  const cfg = useContext(ConfigCtx);
  if (!cfg) throw new Error("WhatsAppWorkspace: configuração do setor ausente");
  return cfg;
}

function useCommercialWaSettings() {
  const cfg = useCfg();
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ["wa-settings", cfg.sector],
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke(
        cfg.settingsFn!,
        {
          method: "POST",
          body: { action: "get" },
        },
      );
      if (error) throw error;
      return data as {
        settings: {
          comercial_auto_agent?: {
            enabled?: boolean;
            agent_id?: string | null;
          };
          comercial_auto_qualify?: {
            enabled?: boolean;
            agent_id?: string | null;
          };
          comercial_schedule_forwarding?: { enabled?: boolean; phone?: string };
        };
        agents: Array<{
          id: string;
          name: string;
          is_active: boolean;
          modelo?: string | null;
          purpose?: string | null;
        }>;
      };
    },
    staleTime: 10_000,
    enabled: Boolean(cfg.settingsFn),
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["wa-settings", cfg.sector] });
    qc.invalidateQueries({ queryKey: ["whatsapp_ai_agents_pack"] });
  };

  const setSetting = useMutation({
    mutationFn: async ({
      key,
      value,
    }: {
      key:
        | "comercial_auto_agent"
        | "comercial_auto_qualify"
        | "comercial_schedule_forwarding";
      value: Record<string, any>;
    }) => {
      const { data, error } = await supabase.functions.invoke(
        cfg.settingsFn!,
        {
          method: "POST",
          body: { action: "set_setting", key, value },
        },
      );
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      invalidate();
      toast({ title: "Configuração salva" });
    },
    onError: (e: any) =>
      toast({
        title: "Erro ao salvar configuração",
        description: e?.message || "Verifique a permissão do usuário.",
        variant: "destructive",
      }),
  });

  const togglePackAgent = useMutation({
    mutationFn: async ({
      agent_id,
      is_active,
    }: {
      agent_id: string;
      is_active: boolean;
    }) => {
      const { data, error } = await supabase.functions.invoke(
        cfg.settingsFn!,
        {
          method: "POST",
          body: { action: "toggle_agent", agent_id, is_active },
        },
      );
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      invalidate();
      toast({ title: "Agente atualizado" });
    },
    onError: (e: any) =>
      toast({
        title: "Erro ao alterar agente",
        description: e?.message || "Verifique a permissão do usuário.",
        variant: "destructive",
      }),
  });

  return { ...query, setSetting, togglePackAgent };
}

// ─── Auto-qualify toggle ───────────────────────────────────────────────────
function AutoQualifyToggle() {
  const cfg = useCfg();
  const { data, setSetting, togglePackAgent } = useCommercialWaSettings();
  const agents = data?.agents || [];
  const qualify = data?.settings?.comercial_auto_qualify || {
    enabled: true,
    agent_id: null,
  };
  const enabled = qualify.enabled !== false;
  const agentId = qualify.agent_id ?? null;

  return (
    <div className="flex items-center gap-3 rounded-lg border bg-card px-3 py-1.5">
      <div className="flex items-center gap-2">
        <Bot className="h-4 w-4 text-primary" />
        <Select
          value={agentId ?? "__none__"}
          onValueChange={(v) =>
            setSetting.mutate({
              key: "comercial_auto_qualify",
              value: { agent_id: v === "__none__" ? null : v, enabled: v !== "__none__" },
            })
          }
        >
          <SelectTrigger className="h-7 w-[180px] text-xs">
            <SelectValue placeholder="Agente IA" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__none__">Nenhum agente</SelectItem>
            {agents.map((a) => (
              <SelectItem key={a.id} value={a.id} disabled={!a.is_active}>
                {a.name}
                {!a.is_active ? " (inativo)" : ""}
              </SelectItem>
            ))}
            <div className="border-t mt-1 pt-1 px-2 pb-1">
              <Link
                to={cfg.agentesLink}
                className="flex items-center gap-1.5 text-[11px] text-primary hover:underline"
              >
                <Pencil className="h-3 w-3" /> Editar / gerar prompt com IA
              </Link>
            </div>
          </SelectContent>

        </Select>
      </div>
      {agentId && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 px-2 text-[11px]"
          onClick={() => {
            const agent = agents.find((a) => a.id === agentId);
            if (agent)
              togglePackAgent.mutate({
                agent_id: agent.id,
                is_active: !agent.is_active,
              });
          }}
        >
          {agents.find((a) => a.id === agentId)?.is_active === false
            ? "Ativar"
            : "Desativar"}
        </Button>
      )}
      <Button
        asChild
        type="button"
        variant="ghost"
        size="sm"
        className="h-7 px-2 text-[11px]"
      >
        <Link to={cfg.agentesLink}>
          <Plus className="h-3 w-3 mr-1" /> Criar
        </Link>
      </Button>
      <div className="h-5 w-px bg-border" />
      <div className="flex items-center gap-2">
        <Sparkles className="h-4 w-4 text-primary" />
        <Label className="text-xs font-medium cursor-pointer">
          Auto-qualificação
        </Label>
        <Switch
          checked={enabled}
          onCheckedChange={(v) =>
            setSetting.mutate({
              key: "comercial_auto_qualify",
              value: { enabled: v, agent_id: agentId },
            })
          }
        />
        <Badge
          variant={enabled ? "default" : "secondary"}
          className="text-[10px]"
        >
          {enabled ? "Ativa" : "Inativa"}
        </Badge>
      </div>
    </div>
  );
}

// ─── Auto-Agent Toggle (24/7 boas-vindas + captura de nome) ────────────────
function AutoAgentToggle() {
  const { data, setSetting } = useCommercialWaSettings();
  const agents = data?.agents || [];
  const cfg = data?.settings?.comercial_auto_agent || {
    enabled: true,
    agent_id: null,
  };
  const enabled = cfg.enabled !== false;
  const activeAgent =
    agents.find((a) => a.id === cfg.agent_id) ||
    agents.find((a) => a.purpose === "atendimento_24_7");
  return (
    <div className="flex items-center gap-2 rounded-lg border bg-card px-3 py-1.5">
      <Zap
        className={`h-4 w-4 ${enabled ? "text-green-600" : "text-muted-foreground"}`}
      />
      <Label className="text-xs font-medium cursor-pointer">Agente 24/7</Label>
      <span className="hidden xl:inline text-[11px] text-muted-foreground max-w-[150px] truncate">
        {activeAgent?.name || "Atendimento"}
      </span>
      <Switch
        checked={enabled}
        onCheckedChange={(v) =>
          setSetting.mutate({
            key: "comercial_auto_agent",
            value: { enabled: v },
          })
        }
      />
    </div>
  );
}

function ScheduleForwardingButton() {
  const { data, setSetting } = useCommercialWaSettings();
  const cfg = data?.settings?.comercial_schedule_forwarding || {
    enabled: true,
    phone: "",
  };
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState(cfg.phone || "");

  useEffect(() => setPhone(cfg.phone || ""), [cfg.phone]);

  const save = () => {
    const digits = phone.replace(/\D/g, "");
    setSetting.mutate({
      key: "comercial_schedule_forwarding",
      value: {
        enabled: digits.length >= 10 ? cfg.enabled !== false : false,
        phone: digits,
      },
    });
    setOpen(false);
  };

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={() => setOpen(true)}
        className="h-8 gap-1.5"
      >
        <CalendarIcon className="h-3.5 w-3.5" />
        <span className="text-xs">Agendamento</span>
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Encaminhar pedidos de agendamento</DialogTitle>
            <DialogDescription>
              Quando o lead pedir para agendar, o sistema envia nome, número e
              mensagem para este funcionário.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="flex items-center justify-between rounded-md border p-3">
              <div>
                <Label className="text-sm">Encaminhamento automático</Label>
                <p className="text-xs text-muted-foreground">
                  Ativo por padrão.
                </p>
              </div>
              <Switch
                checked={cfg.enabled !== false}
                onCheckedChange={(v) => {
                  const digits = phone.replace(/\D/g, "");
                  setSetting.mutate({
                    key: "comercial_schedule_forwarding",
                    value: { enabled: v && digits.length >= 10, phone: digits },
                  });
                }}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Número do funcionário</Label>
              <Input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Ex.: 5598999999999"
              />
              <p className="text-xs text-muted-foreground">
                Use DDI + DDD + número, somente dígitos.
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button size="sm" onClick={save} disabled={setSetting.isPending}>
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

// ─── Sync messages button + status panel ───────────────────────────────────
function SyncMessagesButton({
  conversationId,
}: {
  conversationId: string | null;
}) {
  const cfg = useCfg();
  const qc = useQueryClient();
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [report, setReport] = useState<any>(null);
  const run = async () => {
    setLoading(true);
    try {
      // Sincroniza em lotes curtos (as conversas mais recentes primeiro) para nunca
      // estourar o tempo limite do servidor.
      let desde = 0;
      const total = { messagesImported: 0, conversationsTouched: 0, lidsPendentes: 0, errors: [] as any[] };
      let data: any = null;
      for (let lote = 0; lote < 40; lote++) {
        const res = await supabase.functions.invoke(cfg.syncMessagesFn, {
          body: {
            sector: cfg.sector,
            desde,
            limite: 25,
            ...(conversationId ? { conversation_id: conversationId } : {}),
          },
          method: "POST",
        });
        if (res.error) {
          let detalhe = res.error.message;
          try { detalhe = (await (res.error as any).context?.json())?.error || detalhe; } catch { /* ignore */ }
          throw new Error(detalhe);
        }
        data = res.data;
        total.messagesImported += data?.messagesImported ?? 0;
        total.conversationsTouched += data?.conversationsTouched ?? 0;
        total.lidsPendentes += data?.lidsPendentes ?? 0;
        total.errors.push(...(data?.errors ?? []));
        qc.invalidateQueries({ queryKey: ["whatsapp_conversations"] });
        if (!data?.temMais || !(data?.proximoDesde > desde)) break;
        desde = data.proximoDesde;
      }
      data = { ...data, ...total, ok: total.errors.length === 0 };
      setReport(data);
      setOpen(true);
      toast({
        title: "Sincronização concluída",
        description: `${data?.messagesImported ?? 0} mensagem(ns) novas em ${data?.conversationsTouched ?? 0} conversa(s).`,
      });
      qc.invalidateQueries({ queryKey: ["whatsapp_conversations"] });
      if (conversationId)
        qc.invalidateQueries({
          queryKey: ["whatsapp_messages", conversationId],
        });
    } catch (e: any) {
      setReport({ error: e?.message || String(e), ranAt: new Date().toISOString() });
      setOpen(true);
      toast({
        title: "Falha ao sincronizar",
        description: e?.message || String(e),
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const rows = Array.isArray(report?.report) ? report.report : [];
  const withErrors = rows.filter((r: any) => r.error);
  const zeroOutgoing = rows.filter((r: any) => r.inserted > 0 && r.inserted_outgoing === 0);
  const fmt = (iso: string | null) =>
    iso ? new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—";

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={run}
        disabled={loading}
        className="h-8 gap-1.5"
      >
        {loading ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <RefreshCw className="h-3.5 w-3.5" />
        )}
        <span className="text-xs">Sincronizar</span>
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-hidden flex flex-col">
          <DialogHeader>
            <DialogTitle>Status da sincronização</DialogTitle>
          </DialogHeader>
          {report?.error && !rows.length ? (
            <div className="p-4 rounded-md bg-destructive/10 text-destructive text-sm">
              {report.error}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
                <div className="p-2 rounded-md bg-muted">
                  <div className="text-muted-foreground">Executado</div>
                  <div className="font-semibold">{fmt(report?.ranAt)}</div>
                </div>
                <div className="p-2 rounded-md bg-muted">
                  <div className="text-muted-foreground">Conversas alvo</div>
                  <div className="font-semibold">{report?.targets ?? 0}</div>
                </div>
                <div className="p-2 rounded-md bg-muted">
                  <div className="text-muted-foreground">Mensagens novas</div>
                  <div className="font-semibold">{report?.messagesImported ?? 0}</div>
                </div>
                <div className="p-2 rounded-md bg-muted">
                  <div className="text-muted-foreground">Chats novos</div>
                  <div className="font-semibold">{report?.chatsImported ?? 0}</div>
                </div>
              </div>
              {(withErrors.length > 0 || zeroOutgoing.length > 0) && (
                <div className="text-xs space-y-1">
                  {withErrors.length > 0 && (
                    <div className="text-destructive">
                      {withErrors.length} conversa(s) com erro na Z-API.
                    </div>
                  )}
                  {zeroOutgoing.length > 0 && (
                    <div className="text-amber-600">
                      {zeroOutgoing.length} conversa(s) só receberam mensagens do contato — nenhuma
                      resposta sua foi retornada pela Z-API neste histórico.
                    </div>
                  )}
                </div>
              )}
              <div className="overflow-auto border rounded-md">
                <table className="w-full text-xs">
                  <thead className="bg-muted/60 sticky top-0">
                    <tr className="text-left">
                      <th className="p-2">Telefone</th>
                      <th className="p-2 text-right">Retornadas</th>
                      <th className="p-2 text-right">Novas</th>
                      <th className="p-2 text-right">Suas</th>
                      <th className="p-2 text-right">Lead</th>
                      <th className="p-2 text-right">Duplicadas</th>
                      <th className="p-2 text-right">Sem conteúdo</th>
                      <th className="p-2">Primeira</th>
                      <th className="p-2">Última</th>
                      <th className="p-2">Erro</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.length === 0 && (
                      <tr>
                        <td colSpan={10} className="p-4 text-center text-muted-foreground">
                          Nenhuma conversa processada.
                        </td>
                      </tr>
                    )}
                    {rows.map((r: any) => (
                      <tr key={r.conversation_id} className="border-t">
                        <td className="p-2 font-mono">{r.phone}</td>
                        <td className="p-2 text-right">{r.fetched}</td>
                        <td className="p-2 text-right font-semibold">{r.inserted}</td>
                        <td className="p-2 text-right">{r.inserted_outgoing}</td>
                        <td className="p-2 text-right">{r.inserted_incoming}</td>
                        <td className="p-2 text-right text-muted-foreground">{r.skipped_duplicate}</td>
                        <td className="p-2 text-right text-muted-foreground">{r.skipped_no_content}</td>
                        <td className="p-2 whitespace-nowrap">{fmt(r.first_ts)}</td>
                        <td className="p-2 whitespace-nowrap">{fmt(r.last_ts)}</td>
                        <td className="p-2 text-destructive max-w-[200px] truncate" title={r.error || ""}>
                          {r.error || "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

// ─── Diagnóstico e logs do WhatsApp Comercial ───────────────────────────────
function DiagnosticsButton() {
  const cfg = useCfg();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);

  const load = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke(
        cfg.diagnosticsFn!,
        {
          method: "POST",
          body: {},
        },
      );
      if (error) throw error;
      setResult(data);
    } catch (e: any) {
      setResult({ ok: false, error: e?.message || String(e) });
    } finally {
      setLoading(false);
    }
  };

  const openAndLoad = () => {
    setOpen(true);
    load();
  };

  const kpis = result?.kpis || {};
  const logs = result?.logs || {};
  const settings = result?.settings || {};

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={openAndLoad}
        className="h-8 gap-1.5"
      >
        <Activity className="h-3.5 w-3.5" />
        <span className="text-xs">Diagnóstico</span>
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-5xl max-h-[88vh] overflow-hidden flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Activity className="h-5 w-5 text-primary" /> Diagnóstico — {cfg.titulo}
            </DialogTitle>
          </DialogHeader>

          {loading ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin mx-auto mb-2" />{" "}
              Carregando logs...
            </div>
          ) : result?.error ? (
            <div className="rounded border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
              {result.error}
            </div>
          ) : (
            <div className="min-h-0 flex-1 space-y-4">
              <div className="grid gap-3 md:grid-cols-5">
                <div className="rounded-lg border p-3">
                  <div className="text-[10px] uppercase text-muted-foreground">
                    Webhooks 24h
                  </div>
                  <div className="text-xl font-semibold">
                    {kpis.webhooks24h ?? 0}
                  </div>
                </div>
                <div className="rounded-lg border p-3">
                  <div className="text-[10px] uppercase text-muted-foreground">
                    Recebidas DB 24h
                  </div>
                  <div className="text-xl font-semibold">
                    {kpis.inboundMessages24h ?? 0}
                  </div>
                </div>
                <div className="rounded-lg border p-3">
                  <div className="text-[10px] uppercase text-muted-foreground">
                    Enviadas DB 24h
                  </div>
                  <div className="text-xl font-semibold">
                    {kpis.outboundMessages24h ?? 0}
                  </div>
                </div>
                <div className="rounded-lg border p-3">
                  <div className="text-[10px] uppercase text-muted-foreground">
                    Falhas envio 24h
                  </div>
                  <div className="text-xl font-semibold">
                    {kpis.failedOutbound24h ?? 0}
                  </div>
                </div>
                <div className="rounded-lg border p-3">
                  <div className="text-[10px] uppercase text-muted-foreground">
                    Ações IA 24h
                  </div>
                  <div className="text-xl font-semibold">
                    {kpis.aiActions24h ?? 0}
                  </div>
                </div>
              </div>

              {result?.diagnosis?.length > 0 && (
                <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">
                  <div className="font-medium flex items-center gap-2 mb-1">
                    <AlertTriangle className="h-4 w-4" /> Achados principais
                  </div>
                  <ul className="list-disc pl-5 space-y-1">
                    {result.diagnosis.map((d: string) => (
                      <li key={d}>{d}</li>
                    ))}
                  </ul>
                </div>
              )}

              <Tabs defaultValue="webhooks" className="min-h-0">
                <TabsList>
                  <TabsTrigger value="webhooks">Recebidas/webhook</TabsTrigger>
                  <TabsTrigger value="messages">Mensagens DB</TabsTrigger>
                  <TabsTrigger value="send">Envios</TabsTrigger>
                  <TabsTrigger value="ai">Agente IA</TabsTrigger>
                  <TabsTrigger value="config">Config</TabsTrigger>
                </TabsList>
                <ScrollArea className="h-[380px] rounded-md border mt-3">
                  <TabsContent value="webhooks" className="m-0 p-3 space-y-2">
                    {(logs.webhooks || []).map((l: any) => (
                      <div key={l.id} className="rounded border p-2 text-xs">
                        <div className="flex justify-between gap-3">
                          <b>{l.event_type}</b>
                          <span>{fmtTime(l.received_at)}</span>
                        </div>
                        <div className="text-muted-foreground">
                          {l.phone || "sem telefone"} ·{" "}
                          {l.senderName || "sem nome"}
                        </div>
                        <div className="mt-1 whitespace-pre-wrap break-words">
                          {l.preview || "sem conteúdo textual"}
                        </div>
                      </div>
                    ))}
                  </TabsContent>
                  <TabsContent value="messages" className="m-0 p-3 space-y-2">
                    {(logs.messages || []).map((m: any) => (
                      <div key={m.id} className="rounded border p-2 text-xs">
                        <div className="flex justify-between">
                          <b>
                            {m.is_from_contact
                              ? "Lead"
                              : m.is_ai_response
                                ? "IA"
                                : "Atendente"}
                          </b>
                          <span>{fmtTime(m.created_at)}</span>
                        </div>
                        <div className="text-muted-foreground">
                          {whatsappDisplayName(m.contact_name, m.contact_phone)} · {m.status}
                        </div>
                        <div className="mt-1 whitespace-pre-wrap break-words">
                          {m.content}
                        </div>
                      </div>
                    ))}
                  </TabsContent>
                  <TabsContent value="send" className="m-0 p-3 space-y-2">
                    {(logs.sendAttempts || []).map((s: any) => (
                      <div
                        key={s.id}
                        className="rounded border p-2 text-xs bg-muted/30"
                      >
                        <div className="flex justify-between">
                          <b>Tentativa Z-API</b>
                          <Badge
                            variant={
                              Number(s.status_http) >= 400
                                ? "destructive"
                                : "secondary"
                            }
                          >
                            HTTP {s.status_http || "—"}
                          </Badge>
                        </div>
                        <div className="text-muted-foreground">
                          {s.phone_to || "sem telefone"} ·{" "}
                          {fmtTime(s.attempted_at)} · {s.latency_ms ?? "—"}ms
                        </div>
                        {s.error_text && (
                          <div className="mt-1 text-destructive whitespace-pre-wrap break-words">
                            {s.error_text}
                          </div>
                        )}
                        <details className="mt-1">
                          <summary className="cursor-pointer text-muted-foreground">
                            Ver payload/resposta
                          </summary>
                          <pre className="mt-1 whitespace-pre-wrap break-words text-[10px]">
                            {JSON.stringify(
                              { payload: s.payload, response: s.zapi_response },
                              null,
                              2,
                            )}
                          </pre>
                        </details>
                      </div>
                    ))}
                    {(logs.outbound || []).map((m: any) => (
                      <div key={m.id} className="rounded border p-2 text-xs">
                        <div className="flex justify-between">
                          <b>
                            {m.is_ai_response ? "Resposta IA" : "Envio manual"}
                          </b>
                          <Badge
                            variant={
                              m.status === "failed"
                                ? "destructive"
                                : "secondary"
                            }
                          >
                            {m.status}
                          </Badge>
                        </div>
                        <div className="text-muted-foreground">
                          {whatsappDisplayName(m.contact_name, m.contact_phone)} ·{" "}
                          {fmtTime(m.created_at)}
                        </div>
                        <div className="mt-1 whitespace-pre-wrap break-words">
                          {m.content}
                        </div>
                      </div>
                    ))}
                  </TabsContent>
                  <TabsContent value="ai" className="m-0 p-3 space-y-2">
                    {(logs.ai || []).map((a: any) => (
                      <div key={a.id} className="rounded border p-2 text-xs">
                        <div className="flex justify-between">
                          <b>{a.event_type}</b>
                          <span>{fmtTime(a.created_at)}</span>
                        </div>
                        <div className="text-muted-foreground">
                          {a.contact_phone || "sem telefone"}
                        </div>
                        <pre className="mt-1 whitespace-pre-wrap break-words text-[10px]">
                          {JSON.stringify(a.metadata || {}, null, 2)}
                        </pre>
                      </div>
                    ))}
                  </TabsContent>
                  <TabsContent
                    value="config"
                    className="m-0 p-3 space-y-3 text-sm"
                  >
                    <div className="grid gap-3 md:grid-cols-3">
                      <div className="rounded border p-3">
                        <div className="text-[10px] uppercase text-muted-foreground">
                          Webhook
                        </div>
                        <div className="font-medium">
                          {settings.webhookConfigured
                            ? "Configurado"
                            : "Verificar"}
                        </div>
                      </div>
                      <div className="rounded border p-3">
                        <div className="text-[10px] uppercase text-muted-foreground">
                          Agente 24/7
                        </div>
                        <div className="font-medium">
                          {settings.autoAgentEnabled ? "Ativo" : "Inativo"}
                        </div>
                      </div>
                      <div className="rounded border p-3">
                        <div className="text-[10px] uppercase text-muted-foreground">
                          Auto-qualificação
                        </div>
                        <div className="font-medium">
                          {settings.autoQualifyEnabled ? "Ativa" : "Inativa"}
                        </div>
                      </div>
                    </div>
                    <pre className="rounded border bg-muted p-3 text-xs whitespace-pre-wrap">
                      {JSON.stringify(result?.settings || {}, null, 2)}
                    </pre>
                  </TabsContent>
                </ScrollArea>
              </Tabs>
            </div>
          )}

          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              onClick={load}
              disabled={loading}
            >
              Atualizar
            </Button>
            <Button size="sm" onClick={() => setOpen(false)}>
              Fechar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

// ─── Z-API Test Connection Button ──────────────────────────────────────────
function ZapiTestConnectionButton() {
  const cfg = useCfg();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);

  const runTest = async () => {
    setLoading(true);
    setResult(null);
    setOpen(true);
    try {
      const { data, error } = await supabase.functions.invoke(
        `zapi-test-connection?sector=${cfg.sector}`,
        {
          body: {},
          method: "POST",
        },
      );
      if (error) {
        setResult({
          ok: false,
          stage: "invoke",
          error: error.message || String(error),
        });
      } else {
        setResult(data);
      }
    } catch (e: any) {
      setResult({ ok: false, stage: "client", error: e?.message || String(e) });
    } finally {
      setLoading(false);
    }
  };

  // GET via query param fallback (functions.invoke wraps POST; we just call POST)
  return (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={runTest}
        className="h-8 gap-1.5"
      >
        <Plug className="h-3.5 w-3.5" />
        <span className="text-xs">Testar conexão</span>
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {loading ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" /> Testando Z-API…
                </>
              ) : result?.ok ? (
                <>
                  <CheckCircle2 className="h-5 w-5 text-green-600" /> Conexão OK
                </>
              ) : (
                <>
                  <XCircle className="h-5 w-5 text-red-600" /> Falha na conexão
                </>
              )}
            </DialogTitle>
          </DialogHeader>

          {!loading && result && (
            <div className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded border p-2">
                  <div className="text-[10px] uppercase text-muted-foreground">
                    Setor
                  </div>
                  <div className="font-medium">
                    {result.sector || cfg.sector}
                  </div>
                </div>
                <div className="rounded border p-2">
                  <div className="text-[10px] uppercase text-muted-foreground">
                    Estágio
                  </div>
                  <div className="font-medium">{result.stage || "—"}</div>
                </div>
                {result.httpStatus != null && (
                  <div className="rounded border p-2">
                    <div className="text-[10px] uppercase text-muted-foreground">
                      HTTP
                    </div>
                    <div className="font-medium">{result.httpStatus}</div>
                  </div>
                )}
                {result.latencyMs != null && (
                  <div className="rounded border p-2">
                    <div className="text-[10px] uppercase text-muted-foreground">
                      Latência
                    </div>
                    <div className="font-medium">{result.latencyMs} ms</div>
                  </div>
                )}
                {result.instanceId && (
                  <div className="rounded border p-2 col-span-2">
                    <div className="text-[10px] uppercase text-muted-foreground">
                      Instance ID
                    </div>
                    <div className="font-mono text-xs truncate">
                      {result.instanceId}
                    </div>
                  </div>
                )}
              </div>

              {result.error && (
                <div className="rounded border border-red-300 bg-red-50 dark:bg-red-950/30 p-3">
                  <div className="text-[10px] uppercase text-red-700 dark:text-red-300 font-semibold mb-1">
                    Detalhes do erro
                  </div>
                  <div className="text-xs text-red-900 dark:text-red-200 whitespace-pre-wrap break-words">
                    {result.error}
                  </div>
                  {Array.isArray(result.missing) &&
                    result.missing.length > 0 && (
                      <div className="mt-2 text-xs">
                        Configure os secrets ausentes em <b>Lovable Cloud</b>:
                        <ul className="list-disc ml-5 mt-1">
                          {result.missing.map((m: string) => (
                            <li key={m}>
                              <code>{m}</code>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                </div>
              )}

              {result.status && (
                <details className="rounded border p-2">
                  <summary className="text-xs cursor-pointer text-muted-foreground">
                    Resposta bruta da Z-API
                  </summary>
                  <pre className="mt-2 text-[10px] overflow-x-auto whitespace-pre-wrap">
                    {JSON.stringify(result.status, null, 2)}
                  </pre>
                </details>
              )}
            </div>
          )}

          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              onClick={runTest}
              disabled={loading}
            >
              Testar novamente
            </Button>
            <Button size="sm" onClick={() => setOpen(false)}>
              Fechar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

// ─── Conectar WhatsApp Comercial via QR Code ───────────────────────────────
function ConectarWhatsAppButton() {
  const cfg = useCfg();
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<"disconnected" | "waiting_scan" | "connected">("disconnected");
  const [phone, setPhone] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pollRef = useRef<number | null>(null);
  const qrTimerRef = useRef<number | null>(null);
  const [qrSecondsLeft, setQrSecondsLeft] = useState(20);

  const fetchStatus = async () => {
    const { data, error } = await supabase.functions.invoke(cfg.qrFn!, {
      body: { action: "status", sector: cfg.sector },
    });
    if (error) { setError(error.message); return null; }
    // Enquanto o QR está na tela, o status "disconnected" é esperado — não
    // derruba o QR nem para a contagem de renovação.
    if (data?.status === "connected") {
      setStatus("connected");
      setPhone(data?.phone || null);
    } else {
      setStatus((s) => (s === "waiting_scan" ? s : "disconnected"));
    }
    return data;
  };

  const fetchQr = async () => {
    setLoading(true); setError(null);
    const { data, error } = await supabase.functions.invoke(cfg.qrFn!, {
      body: { action: "qr", sector: cfg.sector },
    });
    setLoading(false);
    if (error) { setError(error.message); return; }
    if (data?.status === "connected") {
      setStatus("connected");
      setPhone(data?.phone || null);
      setQr(null);
      return;
    }
    setQr(data?.qrCodeBase64 || null);
    setStatus(data?.qrCodeBase64 ? "waiting_scan" : "disconnected");
    setQrSecondsLeft(20);
    if (!data?.qrCodeBase64) setError(data?.error || "Não foi possível gerar o QR Code");
  };

  const disconnect = async () => {
    if (!confirm(`Desconectar o ${cfg.titulo}?`)) return;
    setLoading(true);
    await supabase.functions.invoke(cfg.qrFn!, {
      body: { action: "disconnect", sector: cfg.sector },
    });
    setLoading(false);
    setStatus("disconnected"); setPhone(null); setQr(null);
    toast({ title: `${cfg.titulo} desconectado` });
  };

  // Polling status a cada 3s enquanto modal aberto e não conectado
  useEffect(() => {
    if (!open) {
      if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
      if (qrTimerRef.current) { clearInterval(qrTimerRef.current); qrTimerRef.current = null; }
      return;
    }
    // Ao abrir: consulta o status e, se desconectado, já gera o QR Code.
    fetchStatus().then((d) => { if (d && d.status !== "connected") fetchQr(); });
    pollRef.current = window.setInterval(async () => {
      const d = await fetchStatus();
      if (d?.status === "connected") {
        setQr(null);
        if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
        if (qrTimerRef.current) { clearInterval(qrTimerRef.current); qrTimerRef.current = null; }
        toast({ title: `${cfg.titulo} conectado!`, description: d?.phone || "" });
      }
    }, 3000);
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
      if (qrTimerRef.current) clearInterval(qrTimerRef.current);
    };
  }, [open]);

  // Countdown / auto-refresh QR a cada 60s
  useEffect(() => {
    if (!qr || status !== "waiting_scan") return;
    setQrSecondsLeft(20);
    qrTimerRef.current = window.setInterval(() => {
      setQrSecondsLeft((s) => {
        if (s <= 1) { fetchQr(); return 20; }
        return s - 1;
      });
    }, 1000);
    return () => { if (qrTimerRef.current) clearInterval(qrTimerRef.current); };
  }, [qr, status]);

  const statusBadge = status === "connected"
    ? <Badge className="bg-green-600 hover:bg-green-600">🟢 Conectado</Badge>
    : status === "waiting_scan"
    ? <Badge className="bg-yellow-500 hover:bg-yellow-500 text-black">🟡 Aguardando QR Code</Badge>
    : <Badge variant="destructive">🔴 Desconectado</Badge>;

  return (
    <>
      <Button
        variant="default"
        size="sm"
        onClick={() => setOpen(true)}
        className="h-8 gap-1.5"
      >
        <Plug className="h-3.5 w-3.5" />
        <span className="text-xs">{cfg.conectarLabel || `Conectar ${cfg.titulo}`}</span>
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{cfg.conectarLabel || `Conectar ${cfg.titulo}`}</DialogTitle>
            <DialogDescription>
              Escaneie o QR Code no WhatsApp para conectar o {cfg.titulo}.
            </DialogDescription>
          </DialogHeader>

          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">Status da instância</span>
            {statusBadge}
          </div>

          <div className="flex flex-col items-center justify-center gap-3 py-4 min-h-[280px]">
            {status === "connected" ? (
              <div className="text-center space-y-2">
                <CheckCircle2 className="h-16 w-16 text-green-600 mx-auto" />
                <div className="text-sm font-medium">{cfg.titulo} conectado</div>
                {phone && <div className="text-xs text-muted-foreground font-mono">{phone}</div>}
              </div>
            ) : loading ? (
              <Loader2 className="h-12 w-12 animate-spin text-muted-foreground" />
            ) : qr ? (
              <>
                <img src={qr} alt="QR Code" className="w-64 h-64 rounded border bg-white p-2" />
                <div className="text-xs text-muted-foreground">
                  Expira em <b>{qrSecondsLeft}s</b> · atualiza automaticamente
                </div>
              </>
            ) : (
              <div className="text-center space-y-3">
                <XCircle className="h-12 w-12 text-muted-foreground mx-auto" />
                <div className="text-sm text-muted-foreground">
                  {error || "Clique em Gerar QR Code para iniciar"}
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="flex-row gap-2 justify-between sm:justify-between">
            {status === "connected" ? (
              <Button variant="destructive" size="sm" onClick={disconnect} disabled={loading}>
                Desconectar
              </Button>
            ) : (
              <Button variant="default" size="sm" onClick={fetchQr} disabled={loading}>
                <RefreshCw className="h-3.5 w-3.5 mr-1" />
                {qr ? "Atualizar QR Code" : "Gerar QR Code"}
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={() => setOpen(false)}>Fechar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

// ─── Configurar webhook Z-API Comercial ────────────────────────────────────

function SetupWebhookButton() {
  const cfg = useCfg();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);

  const run = async () => {
    setLoading(true);
    setResult(null);
    setOpen(true);
    try {
      const { data, error } = await supabase.functions.invoke(
        "zapi-setup-webhook",
        {
          body: { sector: cfg.sector },
        },
      );
      if (error) setResult({ error: error.message || String(error) });
      else setResult(data);
    } catch (e: any) {
      setResult({ error: e?.message || String(e) });
    } finally {
      setLoading(false);
    }
  };

  const allOk = result?.all_persisted === true;

  return (
    <>
      <Button variant="outline" size="sm" onClick={run} className="h-8 gap-1.5">
        <Zap className="h-3.5 w-3.5" />
        <span className="text-xs">Configurar webhook</span>
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {loading ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" /> Configurando…
                </>
              ) : allOk ? (
                <>
                  <CheckCircle2 className="h-5 w-5 text-green-600" /> Webhook
                  configurado
                </>
              ) : (
                <>
                  <XCircle className="h-5 w-5 text-red-600" /> Configuração
                  incompleta
                </>
              )}
            </DialogTitle>
          </DialogHeader>
          {!loading && result && (
            <div className="space-y-3 text-sm">
              <div className="rounded border p-2">
                <div className="text-[10px] uppercase text-muted-foreground">
                  Persistidos na Z-API
                </div>
                <div className="font-medium">
                  {result.persisted_count ?? 0} / {result.total_endpoints ?? 7}
                </div>
              </div>
              {result.webhook_url_configured && (
                <div className="rounded border p-2">
                  <div className="text-[10px] uppercase text-muted-foreground">
                    URL
                  </div>
                  <div className="font-mono text-[10px] break-all">
                    {result.webhook_url_configured}
                  </div>
                </div>
              )}
              {result.error && (
                <div className="rounded border border-red-300 bg-red-50 dark:bg-red-950/30 p-3 text-xs text-red-900 dark:text-red-200 whitespace-pre-wrap">
                  {result.error}
                </div>
              )}
              <details className="rounded border p-2">
                <summary className="text-xs cursor-pointer text-muted-foreground">
                  Detalhes
                </summary>
                <pre className="mt-2 text-[10px] overflow-x-auto whitespace-pre-wrap">
                  {JSON.stringify(result, null, 2)}
                </pre>
              </details>
            </div>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              onClick={run}
              disabled={loading}
            >
              Rodar de novo
            </Button>
            <Button size="sm" onClick={() => setOpen(false)}>
              Fechar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

// ─── Helpers ───────────────────────────────────────────────────────────────
function initials(name: string | null | undefined, phone: string) {
  // Nunca usa LID/ID de grupo como iniciais: sem nome real, mostra só um traço.
  const base = String(name || "").trim() || whatsappPhoneLabel(phone);
  if (!base) return "—";
  return (
    base
      .split(" ")
      .map((p) => p[0])
      .filter((c) => /[A-Za-zÀ-ÿ0-9]/.test(c || ""))
      .slice(0, 2)
      .join("")
      .toUpperCase() || "—"
  );
}
const TZ_FORT = "America/Fortaleza";
const diaFort = (d: Date) => d.toLocaleDateString("sv-SE", { timeZone: TZ_FORT });
const horaFort = (d: Date) => d.toLocaleTimeString("pt-BR", { timeZone: TZ_FORT, hour: "2-digit", minute: "2-digit" });
const diaMesFort = (d: Date) => d.toLocaleDateString("pt-BR", { timeZone: TZ_FORT, day: "2-digit", month: "2-digit" });
/** Lista de conversas: hora se for hoje, senão dd/mm — sempre no fuso de Fortaleza. */
function fmtTime(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  if (diaFort(d) === diaFort(new Date())) return horaFort(d);
  return diaMesFort(d);
}
/** Balão de mensagem: sempre mostra a hora; em outros dias mostra também a data. */
function fmtMsgTime(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const hora = horaFort(d);
  return diaFort(d) === diaFort(new Date()) ? hora : `${diaMesFort(d)} ${hora}`;
}
function leadColor(status: string) {
  return (
    LEAD_STATUS_OPTIONS.find((o) => o.value === status)?.color || "bg-gray-500"
  );
}
function leadLabel(status: string) {
  return LEAD_STATUS_OPTIONS.find((o) => o.value === status)?.label || status;
}

// ─── Conv List ─────────────────────────────────────────────────────────────
function ConvRow({
  c,
  active,
  onClick,
}: {
  c: WConversation & { sector?: string | null };
  active: boolean;
  onClick: () => void;
}) {
  // Sem nome salvo no WhatsApp: mostra o telefone real (inclusive o que foi
  // descoberto para conversas gravadas apenas com código interno).
  const displayName =
    whatsappDisplayName(c.contact_name, c.contact_phone, c.is_group) ||
    whatsappDisplayName(null, (c as any).canonical_chat_id, c.is_group);
  return (
    <button
      onClick={onClick}
      className={`w-full flex items-center gap-3 px-3 py-2.5 border-b text-left hover:bg-muted/50 transition-colors ${
        active ? "bg-muted" : ""
      }`}
      style={{ height: 72 }}
    >
      <Avatar className="h-11 w-11 shrink-0">
        {c.profile_picture_url && <AvatarImage src={c.profile_picture_url} />}
        <AvatarFallback className="text-xs">
          {initials(displayName, c.contact_phone)}
        </AvatarFallback>
      </Avatar>
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <span className="font-medium text-sm truncate">
            {displayName}
          </span>
          <span className="text-[10px] text-muted-foreground shrink-0">
            {fmtTime(c.last_message_at)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2 mt-0.5">
          <span className="text-xs text-muted-foreground truncate">
            {c.last_message || whatsappPhoneLabel(c.contact_phone, c.is_group)}
          </span>
          <div className="flex items-center gap-1 shrink-0">
            <span
              className={`h-1.5 w-1.5 rounded-full ${leadColor(c.lead_status)}`}
            />
            {c.unread_count > 0 && (
              <Badge className="h-4 min-w-[16px] px-1 text-[10px]">
                {c.unread_count}
              </Badge>
            )}
          </div>
        </div>
      </div>
    </button>
  );
}

// ─── Contato compartilhado ────
function ContactCard({ text, mine }: { text: string | null; mine: boolean }) {
  const [nome, ...fones] = String(text || "").replace(/^👤\s*/, "").split("\n");
  return (
    <div className="flex items-center gap-2 min-w-[180px]">
      <div className={`flex h-9 w-9 items-center justify-center rounded-full ${mine ? "bg-white/20" : "bg-muted"}`}>
        <Contact className="h-4 w-4" />
      </div>
      <div className="min-w-0">
        <div className="font-semibold truncate">{nome || "Contato"}</div>
        {fones.filter(Boolean).map((f) => (
          <div key={f} className="text-xs opacity-80">{f}</div>
        ))}
      </div>
    </div>
  );
}

// ─── Encaminhar ────
function ForwardDialog({ message, onClose }: { message: WMessage | null; onClose: () => void }) {
  const cfg = useCfg();
  const qc = useQueryClient();
  const { data: convs = [] } = useConversations(cfg.sector);
  const [q, setQ] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const lista = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (convs as WConversation[])
      .filter((c) => c.id !== message?.conversation_id)
      .filter((c) => !t || `${c.contact_name || ""} ${c.contact_phone || ""}`.toLowerCase().includes(t))
      .slice(0, 60);
  }, [convs, q, message]);
  const enviar = async (c: WConversation) => {
    if (!message) return;
    setBusyId(c.id);
    try {
      const { data, error } = await supabase.functions.invoke("zapi-send-message", {
        body: {
          action: "forward",
          sourceMessageId: message.id,
          conversationId: c.id,
          phone: c.is_group ? (c as any).group_id : c.contact_phone,
          lid: (c as any).contact_lid,
          userId: (await supabase.auth.getUser()).data.user?.id,
          sector: cfg.sector,
        },
      });
      if (error) {
        const ctx: any = (error as any).context;
        const det = ctx?.json ? await ctx.json().catch(() => null) : null;
        throw new Error(det?.error || error.message);
      }
      if ((data as any)?.error) throw new Error((data as any).error);
      toast({ title: "Mensagem encaminhada", description: whatsappDisplayName(c.contact_name, c.contact_phone, Boolean(c.is_group)) });
      qc.invalidateQueries({ queryKey: ["whatsapp_messages", c.id] });
      qc.invalidateQueries({ queryKey: ["whatsapp_conversations", cfg.sector] });
      onClose();
    } catch (e: any) {
      toast({ title: "Falha ao encaminhar", description: e?.message || String(e), variant: "destructive" });
    } finally {
      setBusyId(null);
    }
  };
  return (
    <Dialog open={Boolean(message)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Encaminhar mensagem</DialogTitle>
          <DialogDescription>Escolha a conversa que vai receber.</DialogDescription>
        </DialogHeader>
        <Input placeholder="Buscar nome ou telefone" value={q} onChange={(e) => setQ(e.target.value)} />
        <ScrollArea className="h-80">
          <div className="space-y-1 pr-2">
            {lista.length === 0 && <div className="py-6 text-center text-sm text-muted-foreground">Nenhuma conversa encontrada.</div>}
            {lista.map((c) => (
              <button key={c.id} type="button" disabled={Boolean(busyId)} onClick={() => enviar(c)}
                className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left hover:bg-muted disabled:opacity-50">
                <Avatar className="h-8 w-8">
                  <AvatarImage src={(c as any).profile_picture_url || undefined} />
                  <AvatarFallback>{(whatsappDisplayName(c.contact_name, c.contact_phone, Boolean(c.is_group)) || "?").slice(0, 1)}</AvatarFallback>
                </Avatar>
                <span className="flex-1 truncate text-sm">{whatsappDisplayName(c.contact_name, c.contact_phone, Boolean(c.is_group))}</span>
                {busyId === c.id && <Loader2 className="h-4 w-4 animate-spin" />}
              </button>
            ))}
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}

// ─── Enviar contato ────
function SendContactButton({ conversation, disabled }: { conversation: WConversation; disabled?: boolean }) {
  const cfg = useCfg();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [nome, setNome] = useState("");
  const [fone, setFone] = useState("");
  const [busy, setBusy] = useState(false);
  const digitos = fone.replace(/\D/g, "");
  const enviar = async () => {
    setBusy(true);
    try {
      const telefone = digitos.length <= 11 ? `55${digitos}` : digitos;
      const { data, error } = await supabase.functions.invoke("zapi-send-message", {
        body: {
          conversationId: conversation.id,
          phone: conversation.is_group ? (conversation as any).group_id : conversation.contact_phone,
          lid: (conversation as any).contact_lid,
          messageType: "contact",
          contactName: nome.trim(),
          contactPhone: telefone,
          content: `👤 ${nome.trim()}\n${telefone}`,
          userId: (await supabase.auth.getUser()).data.user?.id,
          sector: cfg.sector,
        },
      });
      if (error) {
        const ctx: any = (error as any).context;
        const det = ctx?.json ? await ctx.json().catch(() => null) : null;
        throw new Error(det?.error || error.message);
      }
      if ((data as any)?.error) throw new Error((data as any).error);
      toast({ title: "Contato enviado" });
      qc.invalidateQueries({ queryKey: ["whatsapp_messages", conversation.id] });
      setOpen(false); setNome(""); setFone("");
    } catch (e: any) {
      toast({ title: "Falha ao enviar contato", description: e?.message || String(e), variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Button type="button" variant="ghost" size="icon" className="h-9 w-9 shrink-0" disabled={disabled}
        onClick={() => setOpen(true)} title="Enviar contato">
        <Contact className="h-4 w-4" />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Enviar contato</DialogTitle>
            <DialogDescription>O cliente recebe um cartão de contato no WhatsApp.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div><Label>Nome</Label><Input value={nome} onChange={(e) => setNome(e.target.value)} /></div>
            <div><Label>Telefone com DDD</Label><Input value={fone} placeholder="(98) 99999-9999" onChange={(e) => setFone(e.target.value)} /></div>
          </div>
          <DialogFooter>
            <Button onClick={enviar} disabled={busy || !nome.trim() || digitos.length < 10}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Enviar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

// ─── Bubble ────────────────────────────────────────────────────────────────
function participantColor(value: string | null | undefined) {
  const palette = ["text-primary", "text-emerald-600", "text-amber-700", "text-sky-700", "text-rose-700"];
  const seed = String(value || "participante").split("").reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return palette[seed % palette.length];
}

const Bubble = memo(BubbleInner);
function BubbleInner({ m, showAvatar, isGroup, onForward }: { m: WMessage; showAvatar: boolean; isGroup: boolean; onForward: (m: WMessage) => void }) {
  const cfg = useCfg();
  const mine = !m.is_from_contact;
  const canForward = Boolean((m as any).zapi_message_id);
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(m.content || "");
  const [busy, setBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const isText = !m.message_type || m.message_type === "text";
  const isEdited = Boolean((m as any).edited_at);

  const saveEdit = async () => {
    const next = draft.trim();
    if (!next || next === (m.content || "").trim()) {
      setEditing(false);
      return;
    }
    setBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke("zapi-send-message", {
        body: {
          action: "edit",
          messageDbId: m.id,
          conversationId: m.conversation_id,
          content: next,
          userId: (await supabase.auth.getUser()).data.user?.id,
          sector: cfg.sector,
        },
      });
      if (error) {
        const ctx: any = (error as any).context;
        const det = ctx?.json ? await ctx.json().catch(() => null) : null;
        throw new Error(det?.error || error.message);
      }
      if ((data as any)?.error) throw new Error((data as any).error);
      qc.invalidateQueries({ queryKey: ["whatsapp_messages", m.conversation_id] });
      toast({ title: "Mensagem editada no WhatsApp" });
      setEditing(false);
    } catch (e: any) {
      toast({ title: "Falha ao editar", description: e?.message || String(e), variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!confirm("Apagar esta mensagem para todos no WhatsApp? A ação não pode ser desfeita.")) return;
    setBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke("zapi-send-message", {
        body: {
          action: "delete",
          messageDbId: m.id,
          conversationId: m.conversation_id,
          content: "",
          userId: (await supabase.auth.getUser()).data.user?.id,
          sector: cfg.sector,
        },
      });
      if (error) {
        const ctx: any = (error as any).context;
        const det = ctx?.json ? await ctx.json().catch(() => null) : null;
        throw new Error(det?.error || error.message);
      }
      if ((data as any)?.error) throw new Error((data as any).error);
      qc.invalidateQueries({ queryKey: ["whatsapp_messages", m.conversation_id] });
      toast({ title: "Mensagem apagada no WhatsApp" });
    } catch (e: any) {
      toast({ title: "Falha ao excluir", description: e?.message || String(e), variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const actions = (
    <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="icon" disabled={busy} title="Opções da mensagem"
          className="h-7 w-7 shrink-0 self-center opacity-60 md:opacity-0 md:group-hover:opacity-100 data-[state=open]:opacity-100 transition-opacity">
          <MoreVertical className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align={mine ? "end" : "start"} className="w-44">
        <DropdownMenuItem disabled={!canForward} onSelect={() => onForward(m)}>
          <Forward className="h-4 w-4 mr-2" /> Encaminhar
        </DropdownMenuItem>
        {mine && isText && canForward && (
          (Date.now() - new Date(m.created_at).getTime() <= 14 * 60 * 1000) ? (
            <DropdownMenuItem onSelect={() => { setDraft(m.content || ""); setEditing(true); }}>
              <Pencil className="h-4 w-4 mr-2" /> Editar
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem disabled title="O WhatsApp só permite editar até 15 minutos após o envio">
              <Pencil className="h-4 w-4 mr-2" /> Editar (só até 15 min)
            </DropdownMenuItem>
          )
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={remove}>
          <XCircle className="h-4 w-4 mr-2" /> Apagar
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <div className={`group flex gap-2 ${mine ? "justify-end" : "justify-start"} mb-1`}>
      {mine && actions}
      <div
        onDoubleClick={() => !editing && setMenuOpen(true)}
        className={`max-w-[70%] rounded-lg px-3 py-2 text-sm shadow-sm ${
          mine ? "bg-[hsl(142,71%,45%)] text-white" : "bg-card border"
        }`}
      >
        {!mine && isGroup && (
          <div className={`mb-1 text-xs font-semibold ${participantColor(m.group_sender_phone || m.group_sender_name)}`}>
            {m.group_sender_name || m.group_sender_phone || "Participante não identificado"}
          </div>
        )}
        {/* Quem do escritório enviou — nome, setor e horário de Fortaleza. */}
        {mine && (m as any).sender_name && (
          <div className="mb-1 text-[11px] font-semibold text-white/90">
            {(m as any).sender_name}
            {(m as any).sender_cargo ? ` · ${(m as any).sender_cargo}` : ""}
            {" · "}
            {fortalezaTime((m as any).sent_at || m.created_at)}
          </div>
        )}
        {editing ? (
          <div className="space-y-2 min-w-[240px]">
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              rows={3}
              className="w-full rounded-md border p-2 text-sm text-foreground bg-background"
            />
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setEditing(false)} disabled={busy}>
                Cancelar
              </Button>
              <Button size="sm" className="h-7 text-xs" onClick={saveEdit} disabled={busy}>
                {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : "Salvar"}
              </Button>
            </div>
          </div>
        ) : m.message_type === "contact" ? (
          <ContactCard text={m.content} mine={mine} />
        ) : m.message_type && m.message_type !== "text" ? (
          <MediaMessage
            type={m.message_type}
            url={(m as any).media_url}
            mime={(m as any).media_mime}
            caption={m.content}
            mine={mine}
          />
        ) : (
          <div className="break-words"><WhatsAppText text={m.content} /></div>
        )}
        <div
          className={`flex items-center justify-end gap-1 mt-0.5 text-[10px] ${
            mine ? "text-white/80" : "text-muted-foreground"
          }`}
        >
          {isEdited && <span className="italic opacity-80">editada</span>}
          <span>{fmtMsgTime(m.created_at)}</span>
          {mine &&
            (m.status === "failed" ? (
              <span className="flex items-center gap-0.5 font-medium text-red-200" title="Falhou ao enviar">
                <AlertTriangle className="h-3 w-3" /> Falhou
              </span>
            ) : m.status === "sending" ? (
              <Clock className="h-3 w-3 opacity-70" />
            ) : m.read_at ? (
              <CheckCheck className="h-3 w-3" />
            ) : m.delivered_at ? (
              <CheckCheck className="h-3 w-3 opacity-70" />
            ) : (
              <Check className="h-3 w-3 opacity-70" />
            ))}
        </div>
      </div>
      {!mine && actions}
    </div>
  );
}

// ─── Lead Panel ────────────────────────────────────────────────────────────
function LeadPanel({
  conv,
}: {
  conv: (WConversation & { sector?: string | null }) | null;
}) {
  const cfg = useCfg();
  const updateStatus = useUpdateLeadStatus();
  const [historyOpen, setHistoryOpen] = useState(false);
  const { data: history = [] } = useMessages(
    historyOpen ? (conv?.id ?? null) : null,
  );

  if (!conv) {
    return (
      <div className="h-full flex items-center justify-center text-center p-6 text-sm text-muted-foreground">
        Selecione uma conversa para ver os dados do lead.
      </div>
    );
  }

  const displayName = whatsappDisplayName(conv.contact_name, conv.contact_phone, conv.is_group);

  return (
    <div className="h-full flex flex-col overflow-y-auto">
      <div className="p-4 border-b flex flex-col items-center text-center">
        <Avatar className="h-20 w-20 mb-3">
          {conv.profile_picture_url && (
            <AvatarImage src={conv.profile_picture_url} />
          )}
          <AvatarFallback>
            {initials(displayName, conv.contact_phone)}
          </AvatarFallback>
        </Avatar>
        <div className="font-semibold">{displayName}</div>
        <div className="text-xs text-muted-foreground">
          {whatsappPhoneLabel(conv.contact_phone, conv.is_group)}
        </div>
        <Badge className={`mt-2 ${leadColor(conv.lead_status)} text-white`}>
          {leadLabel(conv.lead_status)}
        </Badge>
      </div>

      <div className="p-4 space-y-3">
        <div>
          <Label className="text-xs text-muted-foreground">
            Qualificar lead
          </Label>
          <Select
            value={conv.lead_status}
            onValueChange={(v) =>
              updateStatus.mutate({
                conversationId: conv.id,
                lead_status: v,
                contactName: conv.contact_name,
                contactPhone: conv.contact_phone,
              })
            }
          >
            <SelectTrigger className="mt-1 h-9">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {LEAD_STATUS_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <Button
          asChild
          variant="outline"
          className="w-full justify-start"
          size="sm"
        >
          <Link to={cfg.agendaLink(conv.contact_phone)}>
            <CalendarIcon className="h-4 w-4 mr-2" />
            Criar agendamento
          </Link>
        </Button>
        <Button
          variant="outline"
          className="w-full justify-start"
          size="sm"
          onClick={() => setHistoryOpen(true)}
        >
          <History className="h-4 w-4 mr-2" />
          Ver histórico
        </Button>
      </div>

      <Sheet open={historyOpen} onOpenChange={setHistoryOpen}>
        <SheetContent side="right" className="w-[420px] sm:max-w-[420px]">
          <SheetHeader>
            <SheetTitle>
              Histórico — {displayName}
            </SheetTitle>
          </SheetHeader>
          <div className="mt-4 space-y-2 overflow-y-auto max-h-[calc(100vh-8rem)] pr-2">
            {history.length === 0 ? (
              <div className="text-xs text-muted-foreground text-center py-6">
                Sem mensagens.
              </div>
            ) : (
              history.map((m) => (
                <div key={m.id} className="text-xs border-b pb-2">
                  <div className="flex justify-between text-[10px] text-muted-foreground mb-0.5">
                    <span>{m.is_from_contact ? "Lead" : "Atendente"}</span>
                    <span>{fmtTime(m.created_at)}</span>
                  </div>
                  <div className="break-words"><WhatsAppText text={m.content} /></div>
                </div>
              ))
            )}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

// ─── Main Page ─────────────────────────────────────────────────────────────
function Workspace({ extras }: { extras?: ReactNode }) {
  const cfg = useCfg();
  const { data: allConvs = [] } = useConversations(cfg.sector);
  const { data: chatAgents = [] } = useWhatsAppAIPackAgents(cfg.sector);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  // Rascunho guardado no navegador: se a tela recarregar ou travar, o texto não se perde.
  // O rascunho é POR CONVERSA: o texto digitado para um cliente nunca vai para outro ao trocar de conversa.
  const draftsKey = `wa_drafts_${cfg.sector}`;
  const [drafts, setDrafts] = useState<Record<string, string>>(() => {
    try { return JSON.parse(sessionStorage.getItem(draftsKey) || "{}") || {}; } catch { return {}; }
  });
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        Object.keys(drafts).length ? sessionStorage.setItem(draftsKey, JSON.stringify(drafts)) : sessionStorage.removeItem(draftsKey);
      } catch { /* ignore */ }
    }, 300);
    return () => clearTimeout(t);
  }, [drafts, draftsKey]);
  const draft = activeId ? drafts[activeId] ?? "" : "";
  const setDraft = (v: string) => {
    if (!activeId) return;
    setDrafts((d) => {
      const n = { ...d };
      if (v) n[activeId] = v; else delete n[activeId];
      return n;
    });
  };
  /** Limpa o rascunho da conversa só se o texto ainda for o que foi enviado (não apaga o que o usuário digitou depois). */
  const clearDraftIf = (convId: string, sentText: string) =>
    setDrafts((d) => {
      if (d[convId] === undefined || d[convId].trim() !== sentText.trim()) return d;
      const n = { ...d };
      delete n[convId];
      return n;
    });
  const send = useSendMessage();
  const [forwarding, setForwarding] = useState<WMessage | null>(null);
  // Conversas lidas no celular deixam de aparecer como não lidas aqui.
  useEffect(() => {
    const run = () =>
      supabase.functions
        .invoke("zapi-send-message", { body: { action: "sync-unread", sector: cfg.sector } })
        .then((r) => {
          if ((r.data as any)?.cleared > 0)
            qc.invalidateQueries({ queryKey: ["whatsapp_conversations", cfg.sector] });
        })
        .catch(() => null);
    run();
    const t = setInterval(run, 60_000);
    return () => clearInterval(t);
  }, [cfg.sector]);
  const { signature: mySignature } = useMySignature(cfg.sector);
  const markAsRead = useMarkAsRead();
  const toggleAi = useToggleAiDisabled();
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastOpenedConversationRef = useRef<string | null>(null);

  // filter to comercial sector (cast for sector field not yet typed)
  const convs = useMemo(() => {
    const list = allConvs as Array<WConversation & { sector?: string | null }>;
    const q = normalizarTexto(search);
    const qDigits = q.replace(/\D/g, "");
    if (!q) return list;
    return list.filter(
      (c) =>
        normalizarTexto(c.contact_name).includes(q) ||
        (c.contact_phone || "").toLowerCase().includes(q) ||
        String((c as any).canonical_chat_id || "").toLowerCase().includes(q) ||
        (qDigits.length >= 3 && String(c.contact_phone || "").replace(/\D/g, "").includes(qDigits)),
    );
  }, [allConvs, search]);

  // A conversa aberta NÃO depende do filtro da busca (digitar na busca não pode "fechar" a conversa).
  const active = useMemo(
    () => (allConvs as WConversation[]).find((c) => c.id === activeId) || null,
    [allConvs, activeId],
  );

  const { data: messages = [] } = useMessages(activeId);
  const qc = useQueryClient();

  const setConversationAgent = useMutation({
    mutationFn: async ({
      conversationId,
      agentId,
    }: {
      conversationId: string;
      agentId: string | null;
    }) => {
      const { error } = await supabase
        .from("whatsapp_conversations")
        .update({ agent_id: agentId, updated_at: new Date().toISOString() })
        .eq("id", conversationId);
      if (error) throw error;
    },
    onMutate: ({ conversationId, agentId }) => {
      qc.setQueriesData({ queryKey: ["whatsapp_conversations"] }, (old: any) =>
        Array.isArray(old)
          ? old.map((c) =>
              c.id === conversationId ? { ...c, agent_id: agentId } : c,
            )
          : old,
      );
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["whatsapp_conversations"] });
      toast({ title: "Agente da conversa atualizado" });
    },
    onError: (e: any) =>
      toast({
        title: "Erro ao selecionar agente",
        description: e?.message || String(e),
        variant: "destructive",
      }),
  });

  // Voltar para a lista libera a conversa: reabrir a mesma conversa volta a marcar como lida.
  useEffect(() => {
    if (!activeId) lastOpenedConversationRef.current = null;
  }, [activeId]);

  // Ao abrir conversa: zera badge instantâneo + busca mensagens/perfil novos sem reload.
  useEffect(() => {
    if (!activeId) return;
    if (lastOpenedConversationRef.current === activeId) return;
    lastOpenedConversationRef.current = activeId;
    markAsRead.mutate(activeId);
    // Reflete a leitura também no celular (WhatsApp).
    const opened = allConvs.find((c) => c.id === activeId);
    if (opened) {
      supabase.functions
        .invoke("zapi-send-message", {
          body: {
            action: "read",
            conversationId: activeId,
            phone: opened.is_group ? (opened as any).group_id : opened.contact_phone,
            lid: (opened as any).contact_lid,
            sector: cfg.sector,
          },
        })
        .catch(() => null);
    }

    if (cfg.syncProfileFn) {
      supabase.functions
        .invoke(cfg.syncProfileFn, {
          body: { conversation_id: activeId },
          method: "POST",
        })
        .then(() =>
          qc.invalidateQueries({ queryKey: ["whatsapp_conversations", cfg.sector] }),
        )
        .catch(() => null);
    }
  }, [activeId, cfg.sector, cfg.syncProfileFn, markAsRead, qc]);

  const [repairingGroups, setRepairingGroups] = useState(false);
  const repairGroups = async () => {
    setRepairingGroups(true);
    try {
      const { data, error } = await supabase.functions.invoke("zapi-list-groups", {
        method: "POST",
        body: { sector: cfg.sector, repair: true },
      });
      if (error) throw error;
      await qc.invalidateQueries({ queryKey: ["whatsapp_conversations", cfg.sector] });
      toast({
        title: "Identificação dos grupos revisada",
        description: `${data?.repaired || 0} corrigido(s), ${data?.pending || 0} pendente(s).`,
      });
    } catch (error: any) {
      toast({ title: "Não foi possível revisar os grupos", description: error?.message || String(error), variant: "destructive" });
    } finally {
      setRepairingGroups(false);
    }
  };

  const [repairingContacts, setRepairingContacts] = useState(false);
  const repairContacts = async () => {
    setRepairingContacts(true);
    const total = { nomes: 0, unidas: 0, lids: 0, pendentes: 0, fotos: 0 };
    try {
      // 1) Identificação interna do WhatsApp e conversas duplicadas.
      for (const etapa of ["lids", "nomes"] as const) {
        let desde: number | null = 0;
        for (let volta = 0; volta < 30 && desde !== null; volta++) {
          const { data, error } = await supabase.functions.invoke("zapi-repair-contacts", {
            method: "POST",
            body: { sector: cfg.sector, etapa, desde, lote: 120 },
          });
          if (error) throw error;
          total.nomes += data?.nomesPreenchidos || 0;
          total.unidas += data?.conversasUnidas || 0;
          total.lids += data?.conversasLidResolvidas || 0;
          total.pendentes += data?.conversasLidPendentes || 0;
          desde = data?.proximoDesde ?? null;
        }
      }

      // 2) Nome e foto direto do WhatsApp, em lote (mesma regra do Comercial).
      // Avança pela lista: quem não tem foto no WhatsApp não trava o restante.
      let desdePerfil = 0;
      for (let volta = 0; volta < 60; volta++) {
        const { data, error } = await supabase.functions.invoke("zapi-sync-profile", {
          method: "POST",
          body: { action: "backfill", sector: cfg.sector, limite: 20, desde: desdePerfil },
        });
        if (error) throw error;
        total.nomes += data?.comNome || 0;
        total.fotos += data?.comFoto || 0;
        desdePerfil = data?.proximoDesde ?? desdePerfil + 20;
        if (!data?.temMais) break;
      }

      await qc.invalidateQueries({ queryKey: ["whatsapp_conversations", cfg.sector] });
      toast({
        title: "Contatos revisados",
        description: `${total.nomes} nome(s), ${total.fotos} foto(s), ${total.lids} identificado(s), ${total.unidas} conversa(s) unida(s), ${total.pendentes} sem identificação ainda.`,
      });
    } catch (error: any) {
      toast({
        title: "Não foi possível revisar os contatos",
        description: error?.message || String(error),
        variant: "destructive",
      });
    } finally {
      setRepairingContacts(false);
    }
  };



  // scroll to bottom on new messages / conv switch
  useEffect(() => {
    if (scrollRef.current)
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages.length, activeId]);

  const handleSend = () => {
    if (!active || !draft.trim() || send.isPending) return;
    const convId = active.id;
    const sent = draft.trim();
    send.mutate(
      {
        conversationId: active.id,
        phone: active.contact_phone,
        lid: active.contact_lid,
        content: draft.trim(),
        sector: cfg.sector,
      },
      {
        onSuccess: () => clearDraftIf(convId, sent),
      },
    );
  };

  // ─── Anexar arquivo / áudio ──────────────────────────────────────────────
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const [recording, setRecording] = useState(false);
  const recordingConvIdRef = useRef<string | null>(null);

  // ─── Respostas rápidas ("/") ─────────────────────────────────────────────
  const respostasRapidas = useRespostasRapidas(cfg.sector);
  const { profile: meuPerfil } = useProfile();
  const menuRespostasRef = useRef<RespostasRapidasMenuHandle>(null);
  const [barraFechadaPara, setBarraFechadaPara] = useState<string | null>(null);
  const [gerenciarRespostas, setGerenciarRespostas] = useState(false);
  const [midiaPendente, setMidiaPendente] = useState<{ resposta: RespostaRapida; convId: string; url: string | null } | null>(null);
  const [enviandoMidia, setEnviandoMidia] = useState(false);
  const termoBarra = termoDaBarra(draft);
  const variaveisResposta = {
    nome: active && !active.is_group ? active.contact_name : null,
    atendente: (meuPerfil as any)?.full_name || null,
  };
  const marcarUso = (id: string) => {
    (supabase.rpc as any)("wa_resposta_rapida_usada", { p_id: id }).then(() => null, () => null);
  };
  const escolherResposta = (r: RespostaRapida) => {
    if (!active) return;
    setBarraFechadaPara(null);
    if (r.tipo === "texto") {
      setDraft(preencherVariaveis(r.conteudo, variaveisResposta));
      marcarUso(r.id);
      return;
    }
    // Áudio/arquivo: prepara o envio e pede confirmação (nada sai sem clicar em Enviar).
    setDraft("");
    setMidiaPendente({ resposta: r, convId: active.id, url: null });
    if (r.arquivo_path) {
      urlTemporaria(r.arquivo_path).then((url) =>
        setMidiaPendente((m) => (m && m.resposta.id === r.id ? { ...m, url } : m)));
    }
  };
  const enviarMidiaPendente = async () => {
    if (!midiaPendente || !active || midiaPendente.convId !== active.id) return;
    const r = midiaPendente.resposta;
    if (!r.arquivo_path) return;
    setEnviandoMidia(true);
    try {
      const { base64 } = await arquivoComoBase64(r.arquivo_path);
      const tipo = tipoDeEnvio(r);
      await send.mutateAsync({
        conversationId: active.id,
        phone: active.contact_phone,
        lid: active.contact_lid,
        content: tipo === "audio" ? "" : preencherVariaveis(r.conteudo || "", variaveisResposta),
        messageType: tipo === "text" ? "document" : tipo,
        fileBase64: base64,
        fileName: r.arquivo_nome || undefined,
        sector: cfg.sector,
      } as any);
      marcarUso(r.id);
      setMidiaPendente(null);
    } catch (e: any) {
      toast({ title: "Não foi possível enviar", description: e?.message || String(e), variant: "destructive" });
    } finally {
      setEnviandoMidia(false);
    }
  };
  const discardRecordingRef = useRef(false);

  const blobToBase64 = (blob: Blob) =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });

  const MAX_FILES = 30;
  const [uploadProgress, setUploadProgress] = useState<{ done: number; total: number } | null>(null);
  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    let files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length || !active) return;
    if (files.length > MAX_FILES) {
      toast({ title: `Máximo de ${MAX_FILES} arquivos por vez`, description: `Serão enviados os primeiros ${MAX_FILES}.`, variant: "destructive" });
      files = files.slice(0, MAX_FILES);
    }
    const big = files.filter((f) => f.size > 16 * 1024 * 1024);
    if (big.length) {
      toast({ title: "Arquivo muito grande", description: `${big.map((f) => f.name).join(", ")} passa de 16MB e não será enviado.`, variant: "destructive" });
      files = files.filter((f) => f.size <= 16 * 1024 * 1024);
    }
    if (!files.length) return;
    const caption = draft.trim();
    let failed = 0;
    setUploadProgress({ done: 0, total: files.length });
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      try {
        const base64 = await blobToBase64(file);
        let messageType: "image" | "video" | "audio" | "document" = "document";
        if (file.type.startsWith("image/")) messageType = "image";
        else if (file.type.startsWith("video/")) messageType = "video";
        else if (file.type.startsWith("audio/")) messageType = "audio";
        await send.mutateAsync({
          conversationId: active.id,
          phone: active.contact_phone,
          lid: active.contact_lid,
          content: i === 0 ? caption : "",
          messageType,
          fileBase64: base64,
          fileName: file.name,
          sector: cfg.sector,
        });
        if (i === 0 && caption) clearDraftIf(active.id, caption);
      } catch {
        failed++;
      }
      setUploadProgress({ done: i + 1, total: files.length });
    }
    setUploadProgress(null);
    if (files.length > 1) {
      toast(failed
        ? { title: `${files.length - failed} de ${files.length} arquivos enviados`, description: `${failed} falharam; tente reenviar.`, variant: "destructive" }
        : { title: `${files.length} arquivos enviados` });
    }
  };

  const startRecording = async () => {
    if (!active) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      audioChunksRef.current = [];
      discardRecordingRef.current = false;
      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      const convDoAudio = active;
      recordingConvIdRef.current = convDoAudio.id;
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        if (discardRecordingRef.current) { discardRecordingRef.current = false; return; }
        const blob = new Blob(audioChunksRef.current, { type: mr.mimeType || "audio/webm" });
        if (blob.size < 1024) {
          toast({ title: "Áudio vazio", description: "Grave novamente.", variant: "destructive" });
          return;
        }
        const base64 = await blobToBase64(blob);
        send.mutate({
          conversationId: convDoAudio.id,
          phone: convDoAudio.contact_phone,
          lid: convDoAudio.contact_lid,
          content: "",
          messageType: "audio",
          fileBase64: base64,
          sector: cfg.sector,
        });
      };
      mediaRecorderRef.current = mr;
      mr.start();
      setRecording(true);
    } catch {
      toast({ title: "Microfone indisponível", description: "Permita o acesso ao microfone.", variant: "destructive" });
    }
  };

  const stopRecording = () => {
    mediaRecorderRef.current?.stop();
    mediaRecorderRef.current = null;
    recordingConvIdRef.current = null;
    setRecording(false);
  };
  // Trocar de conversa (ou sair da tela) durante a gravação descarta o áudio e libera o microfone.
  useEffect(() => {
    if (recording && recordingConvIdRef.current && recordingConvIdRef.current !== activeId) {
      discardRecordingRef.current = true;
      stopRecording();
      toast({ title: "Gravação cancelada", description: "Você trocou de conversa durante a gravação." });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId]);
  useEffect(() => () => {
    discardRecordingRef.current = true;
    try { mediaRecorderRef.current?.stream.getTracks().forEach((t) => t.stop()); } catch { /* ignore */ }
  }, []);


  // Status leve para o cabeçalho premium
  const { data: waStatus } = useQuery({
    queryKey: ["wa-header-status", cfg.sector],
    queryFn: async () => {
      if (cfg.qrFn) {
        const { data } = await supabase.functions.invoke(cfg.qrFn, {
          body: { action: "status", sector: cfg.sector },
        });
        return (data?.status as "connected" | "waiting_scan" | "disconnected") ?? "disconnected";
      }
      // Contas sem QR próprio: usamos o teste de conexão da instância do setor.
      const { data } = await supabase.functions.invoke(
        `zapi-test-connection?sector=${cfg.sector}`,
        { body: {} },
      );
      return data?.ok ? ("connected" as const) : ("disconnected" as const);
    },
    refetchInterval: 60_000,
    staleTime: 30_000,
  });
  const isOnline = waStatus === "connected";

  return (
    <div className="h-[calc(100vh-4rem)] flex flex-col bg-background">
      <ForwardDialog message={forwarding} onClose={() => setForwarding(null)} />
      <Sheet open={gerenciarRespostas} onOpenChange={setGerenciarRespostas}>
        <SheetContent side="right" className="w-full sm:max-w-[560px] overflow-y-auto">
          <SheetHeader><SheetTitle>Respostas rápidas</SheetTitle></SheetHeader>
          <div className="mt-4"><RespostasRapidasConfig setor={cfg.sector} /></div>
        </SheetContent>
      </Sheet>
      {/* Header premium — compacto, apenas título + status + Sincronizar + ⋮ */}
      <div className="flex items-center justify-between gap-4 px-4 py-2.5 border-b bg-card shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-9 w-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <MessageCircle className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-semibold leading-tight truncate">
              {cfg.titulo}
            </h1>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  isOnline ? "bg-emerald-500 animate-pulse" : "bg-muted-foreground/40"
                }`}
              />
              <span className="text-[11px] text-muted-foreground leading-tight">
                {isOnline ? "Online" : waStatus === "waiting_scan" ? "Aguardando QR" : "Offline"}
              </span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <SyncMessagesButton conversationId={activeId} />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                aria-label="Mais ações"
              >
                <MoreVertical className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64 p-2">
              <DropdownMenuLabel className="text-[11px] uppercase tracking-wide text-muted-foreground">
                Conexão
              </DropdownMenuLabel>
              <div className="flex flex-col gap-1 py-1 [&_button]:w-full [&_button]:justify-start [&_a]:w-full">
                {cfg.qrFn && <ConectarWhatsAppButton />}
                <ZapiTestConnectionButton />
                {cfg.diagnosticsFn && <DiagnosticsButton />}
                {cfg.qrFn && <SetupWebhookButton />}
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 gap-2"
                  onClick={repairGroups}
                  disabled={repairingGroups}
                >
                  {repairingGroups ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                  <span className="text-xs">Reparar identificação dos grupos</span>
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 gap-2"
                  onClick={repairContacts}
                  disabled={repairingContacts}
                >
                  {repairingContacts ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                  <span className="text-xs">Reparar nomes e conversas duplicadas</span>
                </Button>

              </div>
              <DropdownMenuSeparator />
              <DropdownMenuLabel className="text-[11px] uppercase tracking-wide text-muted-foreground">
                Atendimento
              </DropdownMenuLabel>
              <div className="flex flex-col gap-1 py-1 [&_button]:w-full [&_button]:justify-start [&_a]:w-full">
                {cfg.configuracoesLink && (
                  <Link to={cfg.configuracoesLink}>
                    <Button variant="ghost" size="sm" className="h-8 gap-2 justify-start w-full">
                      <Settings className="h-3.5 w-3.5" />
                      <span className="text-xs">Atendente humano</span>
                    </Button>
                  </Link>
                )}
                {cfg.settingsFn && <ScheduleForwardingButton />}
                <Button variant="ghost" size="sm" className="h-8 gap-2 justify-start w-full" onClick={() => setGerenciarRespostas(true)}>
                  <MessageSquareText className="h-3.5 w-3.5" />
                  <span className="text-xs">Respostas rápidas</span>
                </Button>
                <Link to={cfg.agentesLink}>
                  <Button variant="ghost" size="sm" className="h-8 gap-2 justify-start w-full">
                    <Bot className="h-3.5 w-3.5" />
                    <span className="text-xs">Agentes de IA</span>
                  </Button>
                </Link>
                {cfg.configuracoesLink && (
                  <Link to={cfg.configuracoesLink}>
                    <Button variant="ghost" size="sm" className="h-8 gap-2 justify-start w-full">
                      <Settings className="h-3.5 w-3.5" />
                      <span className="text-xs">Configurações da instância</span>
                    </Button>
                  </Link>
                )}
                {extras}
              </div>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Lista + conversa — no celular mostra uma coluna por vez */}
      <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-[320px_1fr]">
        {/* ── Esquerda: lista de conversas ── */}
        <div
          className={`border-r flex-col min-h-0 bg-card md:flex ${
            active ? "hidden" : "flex"
          }`}
        >
          <div className="p-3 border-b shrink-0">
            <div className="relative">
              <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar contato..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8 h-9"
              />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto">
            {convs.length === 0 ? (
              <div className="p-6 text-center text-xs text-muted-foreground">
                {search.trim() ? "Nenhuma conversa com esse nome." : cfg.vazio}
              </div>
            ) : (
              convs.map((c) => (
                <ConvRow
                  key={c.id}
                  c={c}
                  active={c.id === activeId}
                  onClick={() => {
                    setActiveId(c.id);
                    qc.setQueriesData(
                      { queryKey: ["whatsapp_conversations"] },
                      (old: any) =>
                        Array.isArray(old)
                          ? old.map((x) =>
                              x.id === c.id
                                ? {
                                    ...x,
                                    unread_count: 0,
                                    is_new_contact: false,
                                  }
                                : x,
                            )
                          : old,
                    );
                  }}
                />
              ))
            )}
            {search.trim() && (
              <BuscaContatos
                sector={cfg.sector}
                termo={search}
                conversas={allConvs as Array<{ contact_phone?: string | null }>}
                onAberta={async (id) => {
                  await qc.refetchQueries({ queryKey: ["whatsapp_conversations", cfg.sector] });
                  setSearch("");
                  setActiveId(id);
                }}
              />
            )}
          </div>
        </div>

        {/* ── Centro: conversa ── */}
        <div
          className={`flex-col min-h-0 bg-muted/20 md:flex ${
            active ? "flex" : "hidden"
          }`}
        >
          {!active ? (
            <div className="flex-1 flex items-center justify-center text-sm text-muted-foreground">
              Selecione uma conversa para começar.
            </div>
          ) : (
            <>
              {/* Chat header */}
              <div className="px-4 py-3 border-b bg-card flex items-center gap-3 shrink-0 flex-wrap">
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 shrink-0 md:hidden"
                  aria-label="Voltar para a lista de conversas"
                  onClick={() => setActiveId(null)}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Avatar className="h-10 w-10">
                  {active.profile_picture_url && (
                    <AvatarImage src={active.profile_picture_url} />
                  )}
                  <AvatarFallback>
                    {initials(whatsappDisplayName(active.contact_name, active.contact_phone, active.is_group), active.contact_phone)}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-sm truncate">
                    {whatsappDisplayName(active.contact_name, active.contact_phone, active.is_group)}
                  </div>
                  <div className="text-xs text-muted-foreground truncate">
                    {whatsappPhoneLabel(active.contact_phone, active.is_group)}
                  </div>
                </div>
                <Badge
                  className={`${leadColor(active.lead_status)} text-white`}
                >
                  {leadLabel(active.lead_status)}
                </Badge>
                {(() => {
                  // Escritório: a IA só responde depois de LIGADA nesta conversa (opt-in explícito).
                  // Comercial: comportamento legado (ligada enquanto !ai_disabled).
                  const isOffice = cfg.sector === "atendimento";
                  const aiOn = isOffice
                    ? (active as any).conversation_state?.ai_opt_in === true && !active.ai_disabled
                    : !active.ai_disabled;
                  return (
                    <div
                      className="flex items-center gap-2 rounded-md border px-2 py-1"
                      title={
                        isOffice
                          ? "A IA só responde nesta conversa depois de ligada aqui. Desligada, ninguém é respondido automaticamente."
                          : undefined
                      }
                    >
                      <Bot
                        className={`h-3.5 w-3.5 ${aiOn ? "text-green-600" : "text-muted-foreground"}`}
                      />
                      <Label className="text-[11px] cursor-pointer">
                        {isOffice
                          ? aiOn
                            ? "IA ligada nesta conversa"
                            : "IA desligada (ligue para responder)"
                          : "IA conversa"}
                      </Label>
                      <Switch
                        checked={aiOn}
                        onCheckedChange={(v) =>
                          toggleAi.mutate({
                            id: active.id,
                            ai_disabled: !v,
                            sector: cfg.sector,
                            currentState: (active as any).conversation_state ?? null,
                          })
                        }
                      />
                    </div>
                  );
                })()}
                <Select
                  value={active.agent_id || "__global__"}
                  onValueChange={(v) =>
                    setConversationAgent.mutate({
                      conversationId: active.id,
                      agentId: v === "__global__" ? null : v,
                    })
                  }
                >
                  <SelectTrigger className="h-8 w-[220px] text-xs hidden md:flex">
                    <SelectValue placeholder="Agente da conversa" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__global__">Agente global</SelectItem>
                    {chatAgents.map((a) => (
                      <SelectItem
                        key={a.id}
                        value={a.id}
                        disabled={!a.is_active}
                      >
                        {a.name}
                        {!a.is_active ? " (inativo)" : ""}
                      </SelectItem>
                    ))}
                    <div className="border-t mt-1 pt-1 px-2 pb-1">
                      <Link
                        to={cfg.agentesLink}
                        className="flex items-center gap-1.5 text-[11px] text-primary hover:underline"
                      >
                        <Pencil className="h-3 w-3" /> Editar / gerar prompt com IA
                      </Link>
                    </div>
                  </SelectContent>

                </Select>
                <Button
                  asChild
                  variant="outline"
                  size="sm"
                  className="h-8 gap-1.5 hidden md:inline-flex"
                >
                  <Link to={cfg.agentesLink}>
                    <Settings className="h-3.5 w-3.5" /> Agentes
                  </Link>
                </Button>
              </div>

              {/* Messages scroll */}
              <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-3">
                {messages.length === 0 ? (
                  <div className="text-center text-xs text-muted-foreground py-8">
                    Sem mensagens.
                  </div>
                ) : (
                  messages.map((m, i) => (
                    <Bubble
                      key={m.id}
                      m={m}
                      isGroup={Boolean(active.is_group)}
                      onForward={setForwarding}
                      showAvatar={
                        i === 0 ||
                        messages[i - 1].is_from_contact !== m.is_from_contact
                      }
                    />
                  ))
                )}
              </div>

              {/* Prévia da identificação — exatamente como o cliente receberá */}
              {mySignature && (
                <div className="border-t bg-muted/40 px-3 pt-2 text-[11px] text-muted-foreground shrink-0">
                  O cliente verá:{" "}
                  <WhatsAppText className="text-foreground" text={mySignature} />{" "}
                  antes da sua mensagem
                </div>
              )}

              {/* Composer — fixed bottom */}
              {uploadProgress && (
                <div className="border-t bg-muted/50 px-3 py-1 text-xs text-muted-foreground flex items-center gap-2">
                  <Loader2 className="h-3 w-3 animate-spin" /> Enviando arquivos {uploadProgress.done}/{uploadProgress.total}...
                </div>
              )}
              {midiaPendente && midiaPendente.convId === active.id && (
                <div className="border-t bg-primary/5 px-3 py-2 flex flex-wrap items-center gap-2 shrink-0">
                  <span className="text-xs font-mono font-semibold">/{midiaPendente.resposta.codigo}</span>
                  <span className="text-xs text-muted-foreground truncate max-w-[220px]">
                    {midiaPendente.resposta.tipo === "audio" ? "🎤 Áudio" : midiaPendente.resposta.tipo === "imagem" ? "🖼️ Imagem" : "📎 Arquivo"}
                    {" · "}{midiaPendente.resposta.arquivo_nome}
                  </span>
                  {midiaPendente.url && midiaPendente.resposta.tipo === "audio" && (
                    <audio controls src={midiaPendente.url} className="h-8 max-w-[240px]" />
                  )}
                  <div className="ml-auto flex gap-1.5">
                    <Button size="sm" variant="ghost" className="h-8" onClick={() => setMidiaPendente(null)} disabled={enviandoMidia}>Cancelar</Button>
                    <Button size="sm" className="h-8" onClick={enviarMidiaPendente} disabled={enviandoMidia || send.isPending}>
                      {enviandoMidia ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                      <span className="ml-1">Enviar</span>
                    </Button>
                  </div>
                </div>
              )}
              <div className="relative border-t bg-card px-3 py-2 flex items-end gap-2 shrink-0">
                {termoBarra !== null && barraFechadaPara !== draft && !recording && (
                  <RespostasRapidasMenu
                    ref={menuRespostasRef}
                    termo={termoBarra}
                    etapas={respostasRapidas.etapas}
                    respostas={respostasRapidas.respostas}
                    variaveis={variaveisResposta}
                    carregando={respostasRapidas.isLoading}
                    onEscolher={escolherResposta}
                    onFechar={() => setBarraFechadaPara(draft)}
                    onGerenciar={() => { setBarraFechadaPara(draft); setGerenciarRespostas(true); }}
                  />
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="image/*,video/*,audio/*,application/pdf,.doc,.docx,.xls,.xlsx"
                  className="hidden"
                  onChange={handleFilePick}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-9 w-9 shrink-0"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={send.isPending || recording}
                  title="Anexar arquivo"
                >
                  <Paperclip className="h-4 w-4" />
                </Button>
                <SendContactButton conversation={active} disabled={send.isPending || recording} />
                <textarea
                  ref={(el) => {
                    if (!el) return;
                    el.style.height = "auto";
                    el.style.height = Math.min(el.scrollHeight, 200) + "px";
                  }}
                  value={draft}
                  onChange={(e) => {
                    setDraft(e.target.value);
                    const el = e.currentTarget;
                    el.style.height = "auto";
                    el.style.height = Math.min(el.scrollHeight, 200) + "px";
                  }}
                  onKeyDown={(e) => {
                    // Com a lista "/" aberta, as setas, Enter, Tab e Esc são dela.
                    if (termoBarra !== null && barraFechadaPara !== draft && menuRespostasRef.current?.tecla(e)) return;
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleSend();
                    }
                  }}
                  onPaste={(e) => {
                    const item = Array.from(e.clipboardData?.items || []).find(
                      (it) => it.type.startsWith("image/"),
                    );
                    const file = item?.getAsFile();
                    if (!file || !active) return;
                    e.preventDefault();
                    (async () => {
                      const base64 = await blobToBase64(file);
                      send.mutate({
                        conversationId: active.id,
                        phone: active.contact_phone,
                        lid: active.contact_lid,
                        content: draft.trim(),
                        messageType: "image",
                        fileBase64: base64,
                        fileName: file.name || "imagem.png",
                        sector: cfg.sector,
                      }, { onSuccess: () => clearDraftIf(active.id, draft) });
                    })();
                  }}
                  placeholder={recording ? "Gravando áudio..." : "Digite uma mensagem... ( / para respostas rápidas)"}
                  rows={1}
                  disabled={recording}
                  className="flex-1 resize-none rounded-md border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-ring min-h-9 max-h-[200px] overflow-y-auto leading-5 whitespace-pre-wrap break-words"
                />

                {draft.trim() ? (
                  <Button
                    onClick={handleSend}
                    disabled={send.isPending}
                    size="icon"
                    className="h-9 w-9 shrink-0"
                  >
                    <Send className="h-4 w-4" />
                  </Button>
                ) : (
                  <Button
                    type="button"
                    onClick={recording ? stopRecording : startRecording}
                    size="icon"
                    variant={recording ? "destructive" : "default"}
                    className="h-9 w-9 shrink-0"
                    title={recording ? "Parar e enviar" : "Gravar áudio"}
                  >
                    {recording ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                  </Button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Área de atendimento do WhatsApp — visual único usado pelo WhatsApp do
 * escritório e pelo WhatsApp Comercial. Cada tela passa sua própria
 * configuração, mantendo contas, conversas e históricos totalmente separados.
 */
export default function WhatsAppWorkspace({
  config,
  extras,
}: {
  config: WhatsAppSetorConfig;
  extras?: ReactNode;
}) {
  return (
    <ConfigCtx.Provider value={config}>
      <Workspace extras={extras} />
    </ConfigCtx.Provider>
  );
}

/** Botão "Conectar WhatsApp Comercial" (QR Code) reutilizável fora do workspace. */
export function ConectarWhatsAppComercial() {
  return (
    <ConfigCtx.Provider value={WA_COMERCIAL}>
      <ConectarWhatsAppButton />
    </ConfigCtx.Provider>
  );
}

export function ConectarWhatsAppEscritorio() {
  return (
    <ConfigCtx.Provider value={WA_ESCRITORIO}>
      <ConectarWhatsAppButton />
    </ConfigCtx.Provider>
  );
}
