import PrazosProcessuaisTab from "@/components/juridico/PrazosProcessuaisTab";
import { dataBrDeIso } from "@/lib/prazos-processuais";
import { useState, useMemo, useEffect } from "react";
import IntegradosSentencas from "@/components/sentencas/IntegradosSentencas";
import {
  Clock, Search, AlertTriangle, Filter, Send, RefreshCw, Loader2,
  User, FileText, ChevronDown, ChevronUp, MessageSquare, Download, Printer,
  Settings, Check, X
} from "lucide-react";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription
} from "@/components/ui/dialog";
import { useAdvboxAllLawsuits } from "@/hooks/useAdvbox";
import { useColaboradoresAdvbox } from "@/hooks/useColaboradoresAdvbox";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";

import { parseLawsuit, type LawsuitPrazo } from "@/lib/prazo-utils";
import { exportToCSV, exportToPDF, type ExportColumn } from "@/lib/export-utils";

const EXPORT_COLUMNS: ExportColumn[] = [
  { key: "process_number", label: "Nº Processo" },
  { key: "customers", label: "Cliente" },
  { key: "responsible", label: "Responsável" },
  { key: "statusPrazo", label: "Status", format: (v) => ({ pendente: "Pendente", atrasado: "Atrasado", a_cumprir: "A cumprir" }[v] || v) },
  { key: "stage", label: "Fase" },
  { key: "step", label: "Etapa" },
  { key: "process_date", label: "Data do Prazo", format: (v) => dataBrDeIso(v) },
];

const STATUS_LABEL: Record<string, string> = {
  all: "Todos",
  pendente: "Pendentes",
  a_cumprir: "A cumprir",
  atrasado: "Atrasados",
};

const STATUS_BADGE: Record<string, string> = {
  pendente: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300",
  a_cumprir: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300",
  atrasado: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300",
};

const PER_PAGE = 30;

export default function JuridicoPrazos() {
  const { data: lawsuitsRaw, isLoading, refetch, isFetching } = useAdvboxAllLawsuits();
  const { data: colaboradores = [] } = useColaboradoresAdvbox();
  const { user } = useAuth();

  // Aba inicial: os prazos processuais de verdade (antes a tela só mostrava processos do ADVBox).
  const [tab, setTab] = useState("processuais");
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [filterResponsavel, setFilterResponsavel] = useState("all");
  const [filterCliente, setFilterCliente] = useState("");
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [whatsappDialog, setWhatsappDialog] = useState<LawsuitPrazo | null>(null);
  const [sending, setSending] = useState(false);

  // Weekly report state
  const [groups, setGroups] = useState<{ id: string; name: string }[]>([]);
  const [loadingGroups, setLoadingGroups] = useState(false);
  const [reportGroupId, setReportGroupId] = useState("");
  const [reportGroupName, setReportGroupName] = useState("");
  const [reportEnabled, setReportEnabled] = useState(false);
  const [reportConfigId, setReportConfigId] = useState<string | null>(null);
  const [sendingReport, setSendingReport] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [reportLogs, setReportLogs] = useState<any[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  // Load existing report config
  useEffect(() => {
    if (!user?.id) return;
    supabase
      .from("weekly_prazos_report_config" as any)
      .select("*")
      .eq("user_id", user.id)
      .limit(1)
      .then(({ data }) => {
        if (data && data.length > 0) {
          const cfg = data[0] as any;
          setReportConfigId(cfg.id);
          setReportGroupId(cfg.group_id || "");
          setReportGroupName(cfg.group_name || "");
          setReportEnabled(cfg.enabled ?? false);
        }
      });
  }, [user?.id]);

  const fetchReportLogs = async () => {
    setLoadingLogs(true);
    try {
      const { data } = await supabase
        .from("weekly_prazos_report_logs" as any)
        .select("*")
        .order("sent_at", { ascending: false })
        .limit(20);
      setReportLogs(data || []);
    } catch { /* ignore */ }
    finally { setLoadingLogs(false); }
  };

  useEffect(() => { if (tab === "config") fetchReportLogs(); }, [tab]);

  // Parse lawsuits
  const prazos = useMemo(() => {
    const raw = lawsuitsRaw?.data || [];
    return raw.map(parseLawsuit);
  }, [lawsuitsRaw]);

  // Unique responsáveis
  // Somente colaboradores ativos no ADVBox
  const normNome = (v: string) => v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toUpperCase();
  const responsaveis = useMemo(() => {
    const set = new Set<string>();
    colaboradores.forEach((c) => { if (c.ativo && c.advbox_ativo && c.nome && !/SUPORTE/i.test(c.nome) && !/@suporteadvbox/i.test(c.email || "")) set.add(c.nome.trim()); });
    return Array.from(set).sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [colaboradores]);

  // Filter
  const filtered = useMemo(() => {
    return prazos.filter((p) => {
      if (filterStatus !== "all" && p.statusPrazo !== filterStatus) return false;
      if (filterResponsavel !== "all" && !(p.responsible || "").split(/[,;/]+/).some((r) => normNome(r) === normNome(filterResponsavel))) return false;
      if (filterCliente && !p.customers.toLowerCase().includes(filterCliente.toLowerCase())) return false;
      if (search) {
        const q = search.toLowerCase();
        const haystack = `${p.process_number} ${p.folder} ${p.customers} ${p.responsible} ${p.stage} ${p.step} ${p.notes}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [prazos, filterStatus, filterResponsavel, filterCliente, search]);

  // Metrics
  const totalPendentes = useMemo(() => filtered.filter((p) => p.statusPrazo === "pendente").length, [filtered]);
  const totalAtrasados = useMemo(() => filtered.filter((p) => p.statusPrazo === "atrasado").length, [filtered]);
  const totalACumprir = useMemo(() => filtered.filter((p) => p.statusPrazo === "a_cumprir").length, [filtered]);

  // Pagination
  const totalPages = Math.ceil(filtered.length / PER_PAGE);
  const paginated = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE);

  // WhatsApp send
  async function handleSendWhatsapp(prazo: LawsuitPrazo) {
    const colab = colaboradores.find((c) =>
      c.ativo && c.whatsapp && prazo.responsible.toLowerCase().includes((c.nome || "").toLowerCase())
    );
    if (!colab?.whatsapp) {
      toast.error("Colaborador sem WhatsApp cadastrado. Configure em Configurações > Tarefas.");
      return;
    }

    setSending(true);
    try {
      const phone = colab.whatsapp.replace(/\D/g, "");
      const msg = [
        `⚖️ *PRAZO PROCESSUAL*`,
        ``,
        `📋 *Processo:* ${prazo.process_number || "N/A"}`,
        `👤 *Cliente:* ${prazo.customers || "N/A"}`,
        `👨‍💼 *Responsável:* ${prazo.responsible || "N/A"}`,
        `📌 *Fase:* ${prazo.stage || "N/A"}`,
        `📍 *Etapa:* ${prazo.step || "N/A"}`,
        `📅 *Data:* ${prazo.process_date ? dataBrDeIso(prazo.process_date) : "N/A"}`,
        `🔔 *Status:* ${STATUS_LABEL[prazo.statusPrazo] || prazo.statusPrazo}`,
        prazo.notes ? `\n📝 *Obs:* ${prazo.notes}` : "",
      ].filter(Boolean).join("\n");

      const { error } = await supabase.functions.invoke("zapi-send-message", {
        body: { phone, content: msg, messageType: "text" },
      });
      if (error) throw error;
      toast.success(`Prazo enviado para ${colab.nome} via WhatsApp`);
      setWhatsappDialog(null);
    } catch (err: any) {
      toast.error(err.message || "Erro ao enviar WhatsApp");
    } finally {
      setSending(false);
    }
  }

  // Weekly report helpers
  const fetchGroups = async () => {
    setLoadingGroups(true);
    try {
      const { data, error } = await supabase.functions.invoke("zapi-send-message", { body: { action: "list-groups" } });
      if (error) throw error;
      setGroups(Array.isArray(data) ? data : []);
      if (Array.isArray(data) && data.length === 0) toast.info("Nenhum grupo encontrado");
    } catch (e: any) {
      toast.error(e.message || "Erro ao buscar grupos");
    } finally {
      setLoadingGroups(false);
    }
  };

  const saveReportConfig = async () => {
    if (!user?.id) return;
    if (!reportGroupId) { toast.error("Selecione um grupo"); return; }
    setSavingConfig(true);
    try {
      if (reportConfigId) {
        const { error } = await supabase.from("weekly_prazos_report_config" as any)
          .update({ group_id: reportGroupId, group_name: reportGroupName, enabled: reportEnabled } as any)
          .eq("id", reportConfigId);
        if (error) throw error;
      } else {
        const { data, error } = await supabase.from("weekly_prazos_report_config" as any)
          .insert({ user_id: user.id, group_id: reportGroupId, group_name: reportGroupName, enabled: reportEnabled } as any)
          .select()
          .single();
        if (error) throw error;
        if (data) setReportConfigId((data as any).id);
      }
      toast.success("Configuração salva!");
    } catch (e: any) {
      toast.error(e.message || "Erro ao salvar");
    } finally {
      setSavingConfig(false);
    }
  };

  const sendReportNow = async () => {
    if (!reportGroupId) { toast.error("Selecione um grupo primeiro"); return; }
    setSendingReport(true);
    try {
      const { data, error } = await supabase.functions.invoke("send-weekly-prazos-report", {
        body: { manual: true, groupId: reportGroupId, groupName: reportGroupName },
      });
      if (error) throw error;
      const res = data as any;
      if (res?.sent > 0) {
        toast.success(`Relatório enviado! ${res.total_atrasados} atrasados, ${res.total_pendentes} pendentes`);
      } else if (res?.failed > 0) {
        toast.error("Falha ao enviar relatório. Verifique os logs.");
      } else {
        toast.info("Nenhum prazo para reportar.");
      }
      fetchReportLogs();
    } catch (e: any) {
      toast.error(e.message || "Erro ao enviar");
    } finally {
      setSendingReport(false);
    }
  };

  return (
    <div className="space-y-5 max-w-[1400px]">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-3">
            <Clock className="w-7 h-7 text-primary" />
            Prazos Processuais
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Prazos jurídicos reais dos processos da ADVBOX
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => exportToCSV(filtered, EXPORT_COLUMNS, "prazos-processuais")}>
            <Download className="w-4 h-4 mr-2" />
            Excel
          </Button>
          <Button variant="outline" size="sm" onClick={() => exportToPDF(filtered, EXPORT_COLUMNS, "Prazos Processuais")}>
            <Printer className="w-4 h-4 mr-2" />
            PDF
          </Button>
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={`w-4 h-4 mr-2 ${isFetching ? "animate-spin" : ""}`} />
            Atualizar
          </Button>
        </div>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="h-9">
          <TabsTrigger value="processuais" className="gap-1.5 text-xs"><Clock className="h-3.5 w-3.5" />Prazos processuais</TabsTrigger>
          <TabsTrigger value="prazos" className="gap-1.5 text-xs">Processos (ADVBox)</TabsTrigger>
          <TabsTrigger value="sentencas">Sentenças</TabsTrigger>
          <TabsTrigger value="config" className="gap-1.5 text-xs"><Settings className="h-3.5 w-3.5" />Configurações</TabsTrigger>
        </TabsList>

        {/* ── PRAZOS TAB ── */}
        <TabsContent value="processuais" className="mt-3"><PrazosProcessuaisTab /></TabsContent>
        <TabsContent value="sentencas"><IntegradosSentencas tipo="prazos" /></TabsContent>
        <TabsContent value="prazos" className="space-y-4 mt-3">
          {/* Metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <Card><CardContent className="p-3 flex items-center gap-3">
              <div className="p-2 rounded-lg bg-primary/10"><FileText className="w-4 h-4 text-primary" /></div>
              <div><p className="text-xl font-bold font-display">{filtered.length}</p><p className="text-[11px] text-muted-foreground">Total</p></div>
            </CardContent></Card>
            <Card><CardContent className="p-3 flex items-center gap-3">
              <div className="p-2 rounded-lg bg-yellow-100 dark:bg-yellow-900/30"><Clock className="w-4 h-4 text-yellow-600" /></div>
              <div><p className="text-xl font-bold font-display">{totalPendentes}</p><p className="text-[11px] text-muted-foreground">Pendentes</p></div>
            </CardContent></Card>
            <Card><CardContent className="p-3 flex items-center gap-3">
              <div className="p-2 rounded-lg bg-red-100 dark:bg-red-900/30"><AlertTriangle className="w-4 h-4 text-red-600" /></div>
              <div><p className="text-xl font-bold font-display">{totalAtrasados}</p><p className="text-[11px] text-muted-foreground">Atrasados</p></div>
            </CardContent></Card>
            <Card><CardContent className="p-3 flex items-center gap-3">
              <div className="p-2 rounded-lg bg-green-100 dark:bg-green-900/30"><Clock className="w-4 h-4 text-green-600" /></div>
              <div><p className="text-xl font-bold font-display">{totalACumprir}</p><p className="text-[11px] text-muted-foreground">A cumprir</p></div>
            </CardContent></Card>
          </div>

          {/* Filters */}
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Buscar por nº processo, cliente, responsável..." className="pl-9" />
            </div>
            <Select value={filterStatus} onValueChange={(v) => { setFilterStatus(v); setPage(1); }}>
              <SelectTrigger className="w-[160px]"><Filter className="w-3.5 h-3.5 mr-1.5" /><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                <SelectItem value="pendente">Pendentes</SelectItem>
                <SelectItem value="a_cumprir">A cumprir</SelectItem>
                <SelectItem value="atrasado">Atrasados</SelectItem>
              </SelectContent>
            </Select>
            <Select value={filterResponsavel} onValueChange={(v) => { setFilterResponsavel(v); setPage(1); }}>
              <SelectTrigger className="w-[200px]"><User className="w-3.5 h-3.5 mr-1.5" /><SelectValue placeholder="Responsável" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos responsáveis</SelectItem>
                {responsaveis.map((r) => (
                  <SelectItem key={r} value={r}>{r}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input
              value={filterCliente}
              onChange={(e) => { setFilterCliente(e.target.value); setPage(1); }}
              placeholder="Filtrar por cliente..."
              className="w-[200px]"
            />
          </div>

          {/* List */}
          {isLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-16 w-full rounded-lg" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
              <Clock size={48} className="mb-4 opacity-30" />
              <p className="text-lg font-medium">Nenhum prazo encontrado</p>
              <p className="text-sm mt-1">Ajuste os filtros ou atualize os dados.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {paginated.map((p) => {
                const isExpanded = expanded === p.id;
                return (
                  <Card
                    key={p.id}
                    className={`transition-all ${p.statusPrazo === "atrasado" ? "border-red-200 dark:border-red-800" : ""}`}
                  >
                    <CardContent className="p-0">
                      <div
                        className="flex items-center gap-3 px-4 py-3 cursor-pointer hover:bg-muted/30 transition-colors"
                        onClick={() => setExpanded(isExpanded ? null : p.id)}
                      >
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-medium text-sm font-mono">{p.process_number || `Pasta ${p.folder || p.id}`}</span>
                            <Badge variant="outline" className={`text-[10px] ${STATUS_BADGE[p.statusPrazo]}`}>
                              {STATUS_LABEL[p.statusPrazo]}
                            </Badge>
                            {p.stage && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground">{p.stage}</span>
                            )}
                          </div>
                          <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                            {p.customers && <span>👤 {p.customers}</span>}
                            {p.responsible && <span>👨‍💼 {p.responsible}</span>}
                            {p.process_date && (
                              <span>📅 {dataBrDeIso(p.process_date)}</span>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-green-600"
                            onClick={(e) => { e.stopPropagation(); setWhatsappDialog(p); }}
                            title="Enviar via WhatsApp"
                          >
                            <MessageSquare className="w-4 h-4" />
                          </Button>
                          {isExpanded ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
                        </div>
                      </div>
                      {isExpanded && (
                        <div className="px-4 pb-3 pt-1 border-t border-border text-sm space-y-1">
                          <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-xs">
                            <div><span className="text-muted-foreground">Nº Processo:</span> <span className="font-mono">{p.process_number || "—"}</span></div>
                            <div><span className="text-muted-foreground">Protocolo:</span> {p.protocol_number || "—"}</div>
                            <div><span className="text-muted-foreground">Pasta:</span> {p.folder || "—"}</div>
                            <div><span className="text-muted-foreground">Fase:</span> {p.stage || "—"}</div>
                            <div><span className="text-muted-foreground">Etapa:</span> {p.step || "—"}</div>
                            <div><span className="text-muted-foreground">Responsável:</span> {p.responsible || "—"}</div>
                            <div><span className="text-muted-foreground">Cliente:</span> {p.customers || "—"}</div>
                            <div><span className="text-muted-foreground">Data processo:</span> {dataBrDeIso(p.process_date)}</div>
                          </div>
                          {p.notes && (
                            <div className="mt-2 text-xs">
                              <span className="text-muted-foreground">Observações:</span>
                              <p className="mt-0.5">{p.notes}</p>
                            </div>
                          )}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2">
              <span className="text-xs text-muted-foreground">{filtered.length} prazos encontrados</span>
              <div className="flex gap-1">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Anterior</Button>
                <span className="flex items-center text-xs px-3">{page} / {totalPages}</span>
                <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Próxima</Button>
              </div>
            </div>
          )}
        </TabsContent>

        {/* ── CONFIG TAB ── */}
        <TabsContent value="config" className="mt-3 space-y-4">
          {/* Relatório Semanal */}
          <Card>
            <CardContent className="p-4 space-y-4">
              <div>
                <p className="font-semibold text-foreground flex items-center gap-2"><MessageSquare className="h-4 w-4 text-primary" />Relatório Semanal de Prazos via WhatsApp</p>
                <p className="text-xs text-muted-foreground mt-0.5">Envie automaticamente um resumo de prazos atrasados e pendentes para um grupo toda segunda-feira às 10:00</p>
              </div>

              {/* Group selector */}
              <div className="space-y-2">
                <Label className="text-sm">Grupo do WhatsApp</Label>
                <div className="flex gap-2">
                  <Select value={reportGroupId} onValueChange={(v) => {
                    setReportGroupId(v);
                    const g = groups.find((g) => g.id === v);
                    setReportGroupName(g?.name || v);
                  }}>
                    <SelectTrigger className="flex-1 h-9 text-sm">
                      <SelectValue placeholder={reportGroupName || "Selecione um grupo"} />
                    </SelectTrigger>
                    <SelectContent>
                      {groups.map((g) => (
                        <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button variant="outline" size="sm" onClick={fetchGroups} disabled={loadingGroups}>
                    {loadingGroups ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                  </Button>
                </div>
                {reportGroupName && reportGroupId && (
                  <p className="text-xs text-muted-foreground">Grupo selecionado: <span className="font-medium text-foreground">{reportGroupName}</span></p>
                )}
              </div>

              {/* Toggle + actions */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Switch checked={reportEnabled} onCheckedChange={setReportEnabled} />
                  <Label className="text-sm">Envio automático toda segunda-feira às 10:00</Label>
                </div>
              </div>

              <div className="flex gap-2">
                <Button size="sm" onClick={saveReportConfig} disabled={savingConfig || !reportGroupId}>
                  {savingConfig ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Check className="mr-1.5 h-3.5 w-3.5" />}
                  Salvar configuração
                </Button>
                <Button variant="outline" size="sm" onClick={sendReportNow} disabled={sendingReport || !reportGroupId}>
                  {sendingReport ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Send className="mr-1.5 h-3.5 w-3.5" />}
                  Enviar agora
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Logs de Envio */}
          <Card>
            <CardContent className="p-4 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-semibold text-foreground flex items-center gap-2"><Clock className="h-4 w-4 text-primary" />Logs de Envio</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Histórico dos relatórios de prazos enviados</p>
                </div>
                <Button variant="outline" size="sm" onClick={fetchReportLogs} disabled={loadingLogs}>
                  {loadingLogs ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                </Button>
              </div>
              {reportLogs.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">Nenhum envio registrado</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="text-xs">
                      <TableHead>Data</TableHead>
                      <TableHead>Grupo</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Atrasados</TableHead>
                      <TableHead>Pendentes</TableHead>
                      <TableHead>Erro</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {reportLogs.map((log: any) => (
                      <TableRow key={log.id} className="text-sm">
                        <TableCell className="text-xs">{log.sent_at ? format(new Date(log.sent_at), "dd/MM/yy HH:mm") : "—"}</TableCell>
                        <TableCell>{log.group_name || "—"}</TableCell>
                        <TableCell>
                          <Badge variant={log.status === "sent" ? "default" : "destructive"} className="text-xs">
                            {log.status === "sent" ? "Enviado" : "Falha"}
                          </Badge>
                        </TableCell>
                        <TableCell>{log.prazos_atrasados ?? 0}</TableCell>
                        <TableCell>{log.prazos_pendentes ?? 0}</TableCell>
                        <TableCell className="text-xs text-destructive max-w-[200px] truncate">{log.error_message || "—"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* WhatsApp Dialog */}
      <Dialog open={!!whatsappDialog} onOpenChange={() => setWhatsappDialog(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display">Enviar Prazo via WhatsApp</DialogTitle>
            <DialogDescription>
              Notificar o colaborador responsável sobre este prazo processual.
            </DialogDescription>
          </DialogHeader>
          {whatsappDialog && (
            <div className="space-y-3 text-sm">
              <div className="rounded-lg bg-muted p-3 space-y-1 text-xs">
                <p><strong>Processo:</strong> {whatsappDialog.process_number || "N/A"}</p>
                <p><strong>Cliente:</strong> {whatsappDialog.customers || "N/A"}</p>
                <p><strong>Responsável:</strong> {whatsappDialog.responsible || "N/A"}</p>
                <p><strong>Fase:</strong> {whatsappDialog.stage || "N/A"}</p>
                <p><strong>Etapa:</strong> {whatsappDialog.step || "N/A"}</p>
              </div>
              {(() => {
                const colab = colaboradores.find((c) =>
                  c.ativo && c.whatsapp && whatsappDialog.responsible.toLowerCase().includes((c.nome || "").toLowerCase())
                );
                return colab ? (
                  <p className="text-xs text-green-600">✅ Será enviado para {colab.nome} ({colab.whatsapp})</p>
                ) : (
                  <p className="text-xs text-red-600">⚠️ Nenhum colaborador com WhatsApp cadastrado para "{whatsappDialog.responsible}"</p>
                );
              })()}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setWhatsappDialog(null)}>Cancelar</Button>
            <Button onClick={() => whatsappDialog && handleSendWhatsapp(whatsappDialog)} disabled={sending}>
              {sending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Send className="w-4 h-4 mr-2" />}
              Enviar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
