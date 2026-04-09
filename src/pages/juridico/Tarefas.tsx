import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle, Calendar, Check, CheckSquare, Clock3, FileText, Filter,
  Loader2, MessageSquare, Phone, RefreshCw, Search, Send, Settings, Timer,
  UserRound, Users, X
} from "lucide-react";
import { differenceInCalendarDays, format } from "date-fns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAdvboxAllHistory } from "@/hooks/useAdvbox";
import { useColaboradoresAdvbox, useUpdateColaborador, useSyncColaboradoresAdvbox } from "@/hooks/useColaboradoresAdvbox";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

/* ── types ── */
type AdvboxHistoryTask = {
  rowId: string;
  taskName: string;
  commentsText: string;
  customerName: string;
  processNumber: string;
  responsibleName: string;
  authorName: string;
  localName: string;
  createdAtDate: Date | null;
  startDate: Date | null;
  deadlineDate: Date | null;
  checked: boolean;
  raw: Record<string, any>;
};

/* ── helpers ── */
function getText(v: unknown) { return typeof v === "string" ? v.trim() : ""; }
function getDisplay(v: unknown, fb = "Não informado") { return getText(v) || fb; }
function normalizeAdvboxDate(v: unknown) {
  const t = getText(v); if (!t) return null;
  const d = new Date(t.includes("T") ? t : t.replace(" ", "T"));
  return Number.isNaN(d.getTime()) ? null : d;
}
function fmtDate(v: Date | null, time = true) {
  if (!v) return "—"; return format(v, time ? "dd/MM/yyyy HH:mm" : "dd/MM/yyyy");
}
function norm(v: string) { return v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim(); }

function deadlineMeta(d: Date | null) {
  if (!d) return { label: "Sem prazo", cls: "border-border bg-muted text-muted-foreground", overdue: false };
  const diff = differenceInCalendarDays(d, new Date());
  if (diff < 0) return { label: `${Math.abs(diff)}d atraso`, cls: "border-destructive/20 bg-destructive/10 text-destructive", overdue: true };
  if (diff === 0) return { label: "Vence hoje", cls: "border-primary/20 bg-primary/10 text-primary", overdue: false };
  if (diff <= 3) return { label: `${diff}d`, cls: "border-primary/20 bg-primary/10 text-primary", overdue: false };
  return { label: `${diff}d`, cls: "border-border bg-muted text-muted-foreground", overdue: false };
}

async function sendWpp(phone: string, content: string) {
  const { error } = await supabase.functions.invoke("zapi-send-message", { body: { phone, content, messageType: "text" } });
  if (error) throw error;
}

function buildMessage(t: AdvboxHistoryTask) {
  return [
    "📋 *Tarefa ADVBOX*",
    `*Tarefa:* ${getDisplay(t.taskName)}`,
    `*Cliente:* ${getDisplay(t.customerName)}`,
    `*Processo:* ${getDisplay(t.processNumber)}`,
    `*Início:* ${fmtDate(t.startDate)}`,
    `*Prazo:* ${fmtDate(t.deadlineDate)}`,
    `*Autor:* ${getDisplay(t.authorName)}`,
    `*Responsável:* ${getDisplay(t.responsibleName)}`,
    `*Local:* ${getDisplay(t.localName)}`,
    `*Observações:* ${getDisplay(t.commentsText)}`,
    "",
    "Verifique o processo e execute conforme lançado na ADVBOX.",
  ].join("\n");
}

/* ── main ── */
export default function JuridicoTarefas() {
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState("tarefas");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [responsibleFilter, setResponsibleFilter] = useState<string>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [checkedIds, setCheckedIds] = useState<Set<string>>(new Set());

  // Schedule dialog
  const [scheduleTask, setScheduleTask] = useState<AdvboxHistoryTask | null>(null);
  const [scheduleDate, setScheduleDate] = useState("");
  const [scheduleTime, setScheduleTime] = useState("09:00");
  const [scheduleMsg, setScheduleMsg] = useState("");

  // Collaborator edit
  const [editColab, setEditColab] = useState<{ id: string; nome: string; whatsapp: string } | null>(null);

  const { data: colaboradores = [] } = useColaboradoresAdvbox();
  const updateColab = useUpdateColaborador();
  const syncColab = useSyncColaboradoresAdvbox();

  const historyStatus = statusFilter === "pending" || statusFilter === "completed" ? statusFilter : undefined;
  const { data: allHistory = [], isLoading, isFetching } = useAdvboxAllHistory(historyStatus);

  /* ── parse tasks ── */
  const allTasks = useMemo<AdvboxHistoryTask[]>(() => {
    return (allHistory as Record<string, any>[]).map((item, i) => ({
      rowId: `${item._lawsuit_id ?? "l"}-${item.created_at ?? item.start ?? i}-${getText(item.task) || i}`,
      taskName: getText(item.task),
      commentsText: getText(item.comments),
      customerName: getText(item.customers_display) || getText(item.customers),
      processNumber: getText(item.process_number),
      responsibleName: getText(item.responsible),
      authorName: getText(item.author),
      localName: getText(item.local),
      createdAtDate: normalizeAdvboxDate(item.created_at),
      startDate: normalizeAdvboxDate(item.start),
      deadlineDate: normalizeAdvboxDate(item.date_deadline),
      checked: false,
      raw: item,
    }));
  }, [allHistory]);

  /* ── unique responsibles ── */
  const responsibleOptions = useMemo(() => {
    const set = new Set<string>();
    allTasks.forEach((t) => { const n = norm(t.responsibleName); if (n) set.add(t.responsibleName); });
    return Array.from(set).sort();
  }, [allTasks]);

  /* ── filtered tasks ── */
  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allTasks
      .filter((t) => {
        // status filter for overdue
        if (statusFilter === "overdue") {
          const dm = deadlineMeta(t.deadlineDate);
          if (!dm.overdue) return false;
        }
        // responsible filter
        if (responsibleFilter !== "all") {
          if (norm(t.responsibleName) !== norm(responsibleFilter)) return false;
        }
        // search
        if (q) {
          const s = [t.taskName, t.commentsText, t.customerName, t.processNumber, t.responsibleName, t.authorName, t.localName].join(" ").toLowerCase();
          if (!s.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const at = a.createdAtDate?.getTime() ?? a.startDate?.getTime() ?? 0;
        const bt = b.createdAtDate?.getTime() ?? b.startDate?.getTime() ?? 0;
        return bt - at;
      });
  }, [allTasks, search, statusFilter, responsibleFilter]);

  useEffect(() => {
    if (filteredTasks.length === 0) { setSelectedId(null); return; }
    setSelectedId((c) => (c && filteredTasks.some((t) => t.rowId === c) ? c : filteredTasks[0].rowId));
  }, [filteredTasks]);

  const selected = filteredTasks.find((t) => t.rowId === selectedId) ?? null;

  /* ── metrics ── */
  const totalTasks = allTasks.length;
  const pendingTasks = allTasks.filter((t) => t.deadlineDate && differenceInCalendarDays(t.deadlineDate, new Date()) >= 0).length;
  const overdueTasks = allTasks.filter((t) => deadlineMeta(t.deadlineDate).overdue).length;
  const withComments = allTasks.filter((t) => t.commentsText).length;

  /* ── actions ── */
  const handleRefresh = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["advbox", "all-history"] }),
      qc.invalidateQueries({ queryKey: ["advbox", "all-lawsuits"] }),
    ]);
    toast.success("Sincronizado com a ADVBOX");
  };

  const toggleCheck = (id: string) => {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const findColabPhone = (responsibleName: string) => {
    const n = norm(responsibleName);
    if (!n) return null;
    return colaboradores.find((c) => {
      const cn = norm(c.nome || "");
      return cn && (cn.includes(n) || n.includes(cn));
    });
  };

  const handleSend = async (task: AdvboxHistoryTask) => {
    const colab = findColabPhone(task.responsibleName);
    if (!colab?.whatsapp) { toast.error(`WhatsApp não cadastrado para ${task.responsibleName}. Cadastre em Configurações.`); return; }
    setSendingId(task.rowId);
    try {
      await sendWpp(colab.whatsapp, buildMessage(task));
      toast.success(`Enviado para ${colab.nome}`);
    } catch (e: any) { toast.error(e.message || "Erro ao enviar"); }
    finally { setSendingId(null); }
  };

  const handleSchedule = async () => {
    if (!scheduleTask || !scheduleDate || !scheduleTime) { toast.error("Preencha data e hora"); return; }
    const colab = findColabPhone(scheduleTask.responsibleName);
    if (!colab?.whatsapp) { toast.error(`WhatsApp não cadastrado para ${scheduleTask.responsibleName}.`); return; }

    const scheduledAt = new Date(`${scheduleDate}T${scheduleTime}:00`);
    const msg = scheduleMsg.trim() || buildMessage(scheduleTask);

    try {
      const { error } = await supabase.from("whatsapp_scheduled_messages" as any).insert({
        phone: colab.whatsapp,
        content: msg,
        scheduled_at: scheduledAt.toISOString(),
        status: "pending",
        contact_name: colab.nome,
      } as any);
      if (error) throw error;
      toast.success(`Agendado para ${format(scheduledAt, "dd/MM/yyyy HH:mm")}`);
      setScheduleTask(null);
      setScheduleDate("");
      setScheduleTime("09:00");
      setScheduleMsg("");
    } catch (e: any) { toast.error(e.message || "Erro ao agendar"); }
  };

  const handleSaveColab = () => {
    if (!editColab) return;
    updateColab.mutate({ id: editColab.id, whatsapp: editColab.whatsapp }, {
      onSuccess: () => setEditColab(null),
    });
  };

  return (
    <div className="space-y-6 max-w-[1600px]">
      {/* header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="flex items-center gap-3 text-2xl font-display font-bold text-foreground">
            <CheckSquare className="h-7 w-7 text-primary" />
            Tarefas ADVBOX
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Histórico real via <span className="font-medium text-foreground">/history</span>. Prazos jurídicos ficam no menu Prazos.
          </p>
        </div>
        <Button variant="outline" onClick={handleRefresh} disabled={isFetching}>
          {isFetching ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
          Sincronizar
        </Button>
      </div>

      {/* tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="tarefas" className="gap-2"><CheckSquare className="h-4 w-4" />Tarefas</TabsTrigger>
          <TabsTrigger value="config" className="gap-2"><Settings className="h-4 w-4" />Configurações</TabsTrigger>
        </TabsList>

        {/* ── TAB: TAREFAS ── */}
        <TabsContent value="tarefas" className="space-y-6 mt-4">
          {/* metrics */}
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <MetricCard label="Total" value={totalTasks} icon={<CheckSquare className="h-5 w-5 text-primary" />} />
            <MetricCard label="Pendentes" value={pendingTasks} icon={<Clock3 className="h-5 w-5 text-primary" />} />
            <MetricCard label="Atrasadas" value={overdueTasks} icon={<AlertTriangle className="h-5 w-5 text-destructive" />} />
            <MetricCard label="Com observações" value={withComments} icon={<MessageSquare className="h-5 w-5 text-primary" />} />
          </div>

          {/* filters */}
          <Card>
            <CardContent className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar tarefa, cliente, processo, responsável..." className="pl-9" />
              </div>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-full lg:w-[200px]"><SelectValue placeholder="Status" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas</SelectItem>
                  <SelectItem value="pending">Pendentes</SelectItem>
                  <SelectItem value="completed">Concluídas</SelectItem>
                  <SelectItem value="overdue">Atrasadas</SelectItem>
                </SelectContent>
              </Select>
              <Select value={responsibleFilter} onValueChange={setResponsibleFilter}>
                <SelectTrigger className="w-full lg:w-[220px]"><SelectValue placeholder="Responsável" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos os responsáveis</SelectItem>
                  {responsibleOptions.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}
                </SelectContent>
              </Select>
            </CardContent>
          </Card>

          {/* content */}
          {isLoading ? (
            <div className="flex items-center justify-center py-24"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
          ) : filteredTasks.length === 0 ? (
            <Card><CardContent className="flex flex-col items-center gap-3 py-20 text-center">
              <CheckSquare className="h-12 w-12 text-muted-foreground/40" />
              <p className="text-lg font-semibold text-foreground">Nenhuma tarefa encontrada</p>
              <p className="text-sm text-muted-foreground">Ajuste os filtros ou sincronize novamente.</p>
            </CardContent></Card>
          ) : (
            <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_400px]">
              {/* table */}
              <Card className="overflow-hidden">
                <CardHeader className="border-b border-border pb-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <CardTitle className="text-base">Histórico de tarefas ({filteredTasks.length})</CardTitle>
                      <p className="mt-1 text-sm text-muted-foreground">Dados reais da ADVBOX</p>
                    </div>
                    {overdueTasks > 0 && <Badge variant="destructive">{overdueTasks} atrasadas</Badge>}
                  </div>
                </CardHeader>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-[50px]">✓</TableHead>
                        <TableHead className="min-w-[200px]">Tarefa</TableHead>
                        <TableHead className="min-w-[200px]">Observações</TableHead>
                        <TableHead className="min-w-[180px]">Cliente / Processo</TableHead>
                        <TableHead className="min-w-[150px]">Responsável</TableHead>
                        <TableHead className="min-w-[140px]">Prazo</TableHead>
                        <TableHead className="w-[120px] text-right">Ações</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredTasks.map((task) => {
                        const dm = deadlineMeta(task.deadlineDate);
                        const isSel = selectedId === task.rowId;
                        const isDone = checkedIds.has(task.rowId);
                        return (
                          <TableRow key={task.rowId} className={`cursor-pointer align-top transition-colors ${isSel ? "bg-muted/70" : "hover:bg-muted/40"} ${isDone ? "opacity-60" : ""}`} onClick={() => setSelectedId(task.rowId)}>
                            <TableCell onClick={(e) => e.stopPropagation()}>
                              <Checkbox checked={isDone} onCheckedChange={() => toggleCheck(task.rowId)} />
                            </TableCell>
                            <TableCell>
                              <p className={`text-sm font-semibold text-foreground ${isDone ? "line-through" : ""}`}>{getDisplay(task.taskName)}</p>
                              <p className="text-xs text-muted-foreground mt-1">Criada: {fmtDate(task.createdAtDate)}</p>
                            </TableCell>
                            <TableCell>
                              <p className="line-clamp-3 text-sm text-foreground whitespace-pre-wrap">{getDisplay(task.commentsText)}</p>
                            </TableCell>
                            <TableCell>
                              <p className="text-sm font-medium text-foreground">{getDisplay(task.customerName)}</p>
                              <p className="font-mono text-xs text-muted-foreground mt-1">{getDisplay(task.processNumber)}</p>
                            </TableCell>
                            <TableCell>
                              <p className="text-sm text-foreground">{getDisplay(task.responsibleName)}</p>
                              <p className="text-xs text-muted-foreground mt-1">Autor: {getDisplay(task.authorName)}</p>
                            </TableCell>
                            <TableCell>
                              <p className="text-sm text-foreground">{fmtDate(task.deadlineDate)}</p>
                              <Badge variant="outline" className={`mt-1 ${dm.cls}`}>{dm.label}</Badge>
                            </TableCell>
                            <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                              <div className="flex items-center justify-end gap-1">
                                <Button variant="ghost" size="icon" title="Enviar agora" disabled={sendingId === task.rowId} onClick={() => handleSend(task)}>
                                  {sendingId === task.rowId ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                                </Button>
                                <Button variant="ghost" size="icon" title="Agendar envio" onClick={() => { setScheduleTask(task); setScheduleMsg(buildMessage(task)); }}>
                                  <Timer className="h-4 w-4" />
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              </Card>

              {/* detail panel */}
              <Card className="h-fit xl:sticky xl:top-6">
                <CardHeader className="border-b border-border pb-4">
                  <CardTitle className="text-base">Detalhes da tarefa</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 p-4">
                  {selected ? (
                    <>
                      <div className="rounded-2xl border border-border bg-muted/40 p-4">
                        <p className="text-[11px] font-medium uppercase tracking-widest text-muted-foreground">Tarefa</p>
                        <p className="mt-2 text-base font-semibold text-foreground">{getDisplay(selected.taskName)}</p>
                      </div>
                      <DetailBlock label="Cliente" value={getDisplay(selected.customerName)} />
                      <DetailBlock label="Processo" value={getDisplay(selected.processNumber)} />
                      <DetailBlock label="Responsável" value={getDisplay(selected.responsibleName)} />
                      <DetailBlock label="Autor" value={getDisplay(selected.authorName)} />
                      <DetailBlock label="Criação" value={fmtDate(selected.createdAtDate)} />
                      <DetailBlock label="Início" value={fmtDate(selected.startDate)} />
                      <DetailBlock label="Prazo" value={fmtDate(selected.deadlineDate)} />
                      <DetailBlock label="Local" value={getDisplay(selected.localName)} />
                      <div className="rounded-xl border border-border bg-background p-4">
                        <div className="mb-2 flex items-center gap-2 text-sm font-medium text-foreground">
                          <MessageSquare className="h-4 w-4 text-primary" />Observações
                        </div>
                        <p className="whitespace-pre-wrap break-words text-sm text-foreground">{getDisplay(selected.commentsText)}</p>
                      </div>
                      <div className="flex gap-2">
                        <Button variant="outline" className="flex-1" disabled={sendingId === selected.rowId} onClick={() => handleSend(selected)}>
                          {sendingId === selected.rowId ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}Enviar agora
                        </Button>
                        <Button variant="outline" className="flex-1" onClick={() => { setScheduleTask(selected); setScheduleMsg(buildMessage(selected)); }}>
                          <Timer className="mr-2 h-4 w-4" />Agendar
                        </Button>
                      </div>
                    </>
                  ) : (
                    <div className="flex min-h-[320px] flex-col items-center justify-center gap-3 text-center">
                      <FileText className="h-10 w-10 text-muted-foreground/40" />
                      <p className="text-sm text-muted-foreground">Selecione uma tarefa</p>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          )}
        </TabsContent>

        {/* ── TAB: CONFIGURAÇÕES ── */}
        <TabsContent value="config" className="space-y-6 mt-4">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2"><Users className="h-5 w-5 text-primary" />Colaboradores — WhatsApp</CardTitle>
                  <p className="mt-1 text-sm text-muted-foreground">Cadastre o número de WhatsApp de cada colaborador para receber tarefas.</p>
                </div>
                <Button variant="outline" onClick={() => syncColab.mutate()} disabled={syncColab.isPending}>
                  {syncColab.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
                  Sincronizar ADVBOX
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {colaboradores.length === 0 ? (
                <p className="text-sm text-muted-foreground py-8 text-center">Nenhum colaborador cadastrado. Sincronize com a ADVBOX primeiro.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Nome</TableHead>
                      <TableHead>E-mail</TableHead>
                      <TableHead>WhatsApp</TableHead>
                      <TableHead>Alertas</TableHead>
                      <TableHead className="text-right">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {colaboradores.map((c) => (
                      <TableRow key={c.id}>
                        <TableCell className="font-medium">{c.nome || "—"}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">{c.email || "—"}</TableCell>
                        <TableCell>
                          {c.whatsapp ? (
                            <Badge variant="outline" className="gap-1"><Phone className="h-3 w-3" />{c.whatsapp}</Badge>
                          ) : (
                            <Badge variant="destructive" className="gap-1"><X className="h-3 w-3" />Não cadastrado</Badge>
                          )}
                        </TableCell>
                        <TableCell>{c.receber_alertas ? <Check className="h-4 w-4 text-primary" /> : <X className="h-4 w-4 text-muted-foreground" />}</TableCell>
                        <TableCell className="text-right">
                          <Button variant="ghost" size="sm" onClick={() => setEditColab({ id: c.id, nome: c.nome || "", whatsapp: c.whatsapp || "" })}>
                            Editar
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* ── DIALOG: Agendar envio ── */}
      <Dialog open={!!scheduleTask} onOpenChange={(o) => !o && setScheduleTask(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Agendar envio por WhatsApp</DialogTitle>
            <DialogDescription>Programe o envio da tarefa para o colaborador responsável.</DialogDescription>
          </DialogHeader>
          {scheduleTask && (
            <div className="space-y-4">
              <div className="rounded-lg border border-border bg-muted/30 p-3">
                <p className="text-sm font-medium">{getDisplay(scheduleTask.taskName)}</p>
                <p className="text-xs text-muted-foreground mt-1">Responsável: {getDisplay(scheduleTask.responsibleName)}</p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Data</Label>
                  <Input type="date" value={scheduleDate} onChange={(e) => setScheduleDate(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label>Hora</Label>
                  <Input type="time" value={scheduleTime} onChange={(e) => setScheduleTime(e.target.value)} />
                </div>
              </div>
              <div className="space-y-2">
                <Label>Mensagem (editável)</Label>
                <Textarea rows={8} value={scheduleMsg} onChange={(e) => setScheduleMsg(e.target.value)} />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setScheduleTask(null)}>Cancelar</Button>
            <Button onClick={handleSchedule}><Calendar className="mr-2 h-4 w-4" />Agendar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── DIALOG: Editar colaborador ── */}
      <Dialog open={!!editColab} onOpenChange={(o) => !o && setEditColab(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Editar colaborador</DialogTitle>
            <DialogDescription>Atualize o número de WhatsApp do colaborador.</DialogDescription>
          </DialogHeader>
          {editColab && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>Nome</Label>
                <Input value={editColab.nome} disabled />
              </div>
              <div className="space-y-2">
                <Label>WhatsApp (com DDD)</Label>
                <Input placeholder="5511999999999" value={editColab.whatsapp} onChange={(e) => setEditColab({ ...editColab, whatsapp: e.target.value })} />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditColab(null)}>Cancelar</Button>
            <Button onClick={handleSaveColab} disabled={updateColab.isPending}>
              {updateColab.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* ── sub-components ── */
function DetailBlock({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-1 rounded-xl border border-border bg-background p-3">
      <p className="text-[11px] font-medium uppercase tracking-widest text-muted-foreground">{label}</p>
      <p className="text-sm text-foreground whitespace-pre-wrap break-words">{value}</p>
    </div>
  );
}

function MetricCard({ label, value, icon }: { label: string; value: number; icon: ReactNode }) {
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-4">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10">{icon}</div>
        <div>
          <p className="text-2xl font-display font-bold text-foreground">{value}</p>
          <p className="text-xs text-muted-foreground">{label}</p>
        </div>
      </CardContent>
    </Card>
  );
}