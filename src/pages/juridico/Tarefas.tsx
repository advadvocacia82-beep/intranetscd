import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CheckSquare, Clock3, FileText, Loader2, MapPin, MessageSquare, RefreshCw, Search, Send, UserRound } from "lucide-react";
import { differenceInCalendarDays, format } from "date-fns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAdvboxAllHistory } from "@/hooks/useAdvbox";
import { useColaboradoresAdvbox } from "@/hooks/useColaboradoresAdvbox";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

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
  raw: Record<string, any>;
};

function getText(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function getDisplayValue(value: unknown, fallback = "Não informado pela ADVBOX") {
  const text = getText(value);
  return text || fallback;
}

function normalizeAdvboxDate(value: unknown) {
  const text = getText(value);
  if (!text) return null;

  const normalized = text.includes("T") ? text : text.replace(" ", "T");
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function formatAdvboxDate(value: Date | null, withTime = true) {
  if (!value) return "Não informado pela ADVBOX";
  return format(value, withTime ? "dd/MM/yyyy HH:mm" : "dd/MM/yyyy");
}

function normalizeText(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

function getDeadlineBadge(deadlineDate: Date | null) {
  if (!deadlineDate) {
    return { label: "Sem prazo informado", className: "border-border bg-muted text-muted-foreground" };
  }

  const days = differenceInCalendarDays(deadlineDate, new Date());

  if (days < 0) {
    return { label: `${Math.abs(days)}d em atraso`, className: "border-destructive/20 bg-destructive/10 text-destructive" };
  }

  if (days === 0) {
    return { label: "Vence hoje", className: "border-primary/20 bg-primary/10 text-primary" };
  }

  if (days <= 3) {
    return { label: `${days}d restantes`, className: "border-primary/20 bg-primary/10 text-primary" };
  }

  return { label: `${days}d restantes`, className: "border-border bg-muted text-muted-foreground" };
}

async function sendTaskNotification(phone: string, content: string) {
  const { error } = await supabase.functions.invoke("zapi-send-message", {
    body: {
      phone,
      content,
      messageType: "text",
    },
  });

  if (error) throw error;
}

function DetailBlock({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-1 rounded-xl border border-border bg-background p-4">
      <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">{label}</p>
      <p className="text-sm text-foreground whitespace-pre-wrap break-words">{value}</p>
    </div>
  );
}

export default function JuridicoTarefas() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [sendingTaskId, setSendingTaskId] = useState<string | null>(null);

  const { data: colaboradores = [] } = useColaboradoresAdvbox();
  const historyStatus = statusFilter === "pending" || statusFilter === "completed" ? statusFilter : undefined;
  const { data: allHistory = [], isLoading, isFetching } = useAdvboxAllHistory(historyStatus);

  const historyTasks = useMemo<AdvboxHistoryTask[]>(() => {
    const query = search.trim().toLowerCase();

    return (allHistory as Record<string, any>[])
      .map((item, index) => {
        const taskName = getText(item.task);
        const commentsText = getText(item.comments);
        const customerName = getText(item.customers_display) || getText(item.customers);
        const processNumber = getText(item.process_number);
        const responsibleName = getText(item.responsible);
        const authorName = getText(item.author);
        const localName = getText(item.local);
        const createdAtDate = normalizeAdvboxDate(item.created_at);
        const startDate = normalizeAdvboxDate(item.start);
        const deadlineDate = normalizeAdvboxDate(item.date_deadline);

        return {
          rowId: `${item._lawsuit_id ?? "lawsuit"}-${item.created_at ?? item.start ?? item.date_deadline ?? index}-${taskName || "task"}`,
          taskName,
          commentsText,
          customerName,
          processNumber,
          responsibleName,
          authorName,
          localName,
          createdAtDate,
          startDate,
          deadlineDate,
          raw: item,
        };
      })
      .filter((item) => {
        if (!query) return true;

        const searchable = [
          item.taskName,
          item.commentsText,
          item.customerName,
          item.processNumber,
          item.responsibleName,
          item.authorName,
          item.localName,
        ]
          .join(" ")
          .toLowerCase();

        return searchable.includes(query);
      })
      .sort((a, b) => {
        const aTime = a.createdAtDate?.getTime() ?? a.startDate?.getTime() ?? a.deadlineDate?.getTime() ?? 0;
        const bTime = b.createdAtDate?.getTime() ?? b.startDate?.getTime() ?? b.deadlineDate?.getTime() ?? 0;
        return bTime - aTime;
      });
  }, [allHistory, search]);

  useEffect(() => {
    if (historyTasks.length === 0) {
      setSelectedTaskId(null);
      return;
    }

    setSelectedTaskId((current) => {
      if (current && historyTasks.some((task) => task.rowId === current)) {
        return current;
      }
      return historyTasks[0].rowId;
    });
  }, [historyTasks]);

  const selectedTask = historyTasks.find((task) => task.rowId === selectedTaskId) ?? null;
  const tasksWithDeadline = historyTasks.filter((task) => task.deadlineDate).length;
  const overdueTasks = historyTasks.filter((task) => task.deadlineDate && differenceInCalendarDays(task.deadlineDate, new Date()) < 0).length;
  const tasksWithComments = historyTasks.filter((task) => task.commentsText).length;
  const uniqueResponsibles = new Set(historyTasks.map((task) => normalizeText(task.responsibleName)).filter(Boolean)).size;

  const handleRefresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["advbox", "all-history"] }),
      queryClient.invalidateQueries({ queryKey: ["advbox", "all-lawsuits"] }),
    ]);

    toast.success("Histórico de tarefas sincronizado com a ADVBOX");
  };

  const handleNotifyResponsible = async (task: AdvboxHistoryTask) => {
    const normalizedResponsible = normalizeText(task.responsibleName);

    if (!normalizedResponsible) {
      toast.error("A tarefa não possui responsável informado na ADVBOX.");
      return;
    }

    const collaborator = colaboradores.find((item) => {
      const currentName = normalizeText(item.nome || "");
      return currentName && (currentName.includes(normalizedResponsible) || normalizedResponsible.includes(currentName));
    });

    if (!collaborator?.whatsapp) {
      toast.error(`Não encontrei WhatsApp cadastrado para ${task.responsibleName}.`);
      return;
    }

    const message = [
      "📋 *Tarefa ADVBOX*",
      `*Tarefa:* ${getDisplayValue(task.taskName)}`,
      `*Cliente:* ${getDisplayValue(task.customerName)}`,
      `*Processo:* ${getDisplayValue(task.processNumber)}`,
      `*Início:* ${formatAdvboxDate(task.startDate)}`,
      `*Prazo:* ${formatAdvboxDate(task.deadlineDate)}`,
      `*Autor:* ${getDisplayValue(task.authorName)}`,
      `*Responsável:* ${getDisplayValue(task.responsibleName)}`,
      `*Local:* ${getDisplayValue(task.localName)}`,
      `*Observações:* ${getDisplayValue(task.commentsText)}`,
      "",
      "Verifique o processo e execute exatamente o que foi lançado na ADVBOX.",
    ].join("\n");

    setSendingTaskId(task.rowId);
    try {
      await sendTaskNotification(collaborator.whatsapp, message);
      toast.success(`Resumo enviado para ${collaborator.nome}.`);
    } catch (error: any) {
      toast.error(error.message || "Não foi possível enviar a mensagem.");
    } finally {
      setSendingTaskId(null);
    }
  };

  return (
    <div className="space-y-6 max-w-[1600px]">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="flex items-center gap-3 text-2xl font-display font-bold text-foreground">
            <CheckSquare className="h-7 w-7 text-primary" />
            Tarefas ADVBOX
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Histórico real do endpoint <span className="font-medium text-foreground">/history/{"{lawsuit_id}"}</span>. O menu Prazos continua exclusivo para prazo jurídico/processual.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={handleRefresh} disabled={isFetching}>
            {isFetching ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
            Sincronizar ADVBOX
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Tarefas carregadas" value={historyTasks.length} icon={<CheckSquare className="h-5 w-5 text-primary" />} />
        <MetricCard label="Com prazo real" value={tasksWithDeadline} icon={<Clock3 className="h-5 w-5 text-primary" />} />
        <MetricCard label="Com comentários" value={tasksWithComments} icon={<MessageSquare className="h-5 w-5 text-primary" />} />
        <MetricCard label="Responsáveis" value={uniqueResponsibles} icon={<UserRound className="h-5 w-5 text-primary" />} />
      </div>

      <Card>
        <CardContent className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar por tarefa, comentário, cliente, processo, responsável ou autor..."
              className="pl-9"
            />
          </div>

          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-full lg:w-[220px]">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas as tarefas</SelectItem>
              <SelectItem value="pending">Somente pendentes</SelectItem>
              <SelectItem value="completed">Somente concluídas</SelectItem>
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      {isLoading ? (
        <div className="flex items-center justify-center py-24">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : historyTasks.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center gap-3 py-20 text-center">
            <CheckSquare className="h-12 w-12 text-muted-foreground/40" />
            <div>
              <p className="text-lg font-semibold text-foreground">Nenhuma tarefa retornou da ADVBOX</p>
              <p className="text-sm text-muted-foreground">A consulta foi feita no histórico real dos processos. Ajuste o filtro ou sincronize novamente.</p>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_380px]">
          <Card className="overflow-hidden">
            <CardHeader className="border-b border-border pb-4">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <CardTitle className="text-base">Histórico completo das tarefas</CardTitle>
                  <p className="mt-1 text-sm text-muted-foreground">Campos carregados da ADVBOX: task, start, date_deadline, comments, local, created_at, author, responsible, customers e process_number.</p>
                </div>
                <Badge variant="outline" className="w-fit">{overdueTasks} em atraso</Badge>
              </div>
            </CardHeader>

            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="min-w-[220px]">Tarefa</TableHead>
                    <TableHead className="min-w-[240px]">Observações</TableHead>
                    <TableHead className="min-w-[220px]">Cliente / Processo</TableHead>
                    <TableHead className="min-w-[170px]">Responsável / Autor</TableHead>
                    <TableHead className="min-w-[200px]">Histórico</TableHead>
                    <TableHead className="min-w-[170px]">Prazo</TableHead>
                    <TableHead className="w-[90px] text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {historyTasks.map((task) => {
                    const deadlineBadge = getDeadlineBadge(task.deadlineDate);
                    const isSelected = selectedTaskId === task.rowId;

                    return (
                      <TableRow
                        key={task.rowId}
                        className={`cursor-pointer align-top transition-colors ${isSelected ? "bg-muted/70" : "hover:bg-muted/40"}`}
                        onClick={() => setSelectedTaskId(task.rowId)}
                      >
                        <TableCell>
                          <div className="space-y-2">
                            <p className="text-sm font-semibold text-foreground">{getDisplayValue(task.taskName)}</p>
                            <p className="text-xs text-muted-foreground">Criada em {formatAdvboxDate(task.createdAtDate)}</p>
                          </div>
                        </TableCell>

                        <TableCell>
                          <p className="line-clamp-4 text-sm text-foreground whitespace-pre-wrap break-words">
                            {getDisplayValue(task.commentsText)}
                          </p>
                        </TableCell>

                        <TableCell>
                          <div className="space-y-2">
                            <p className="text-sm font-medium text-foreground">{getDisplayValue(task.customerName)}</p>
                            <p className="font-mono text-xs text-muted-foreground">{getDisplayValue(task.processNumber)}</p>
                          </div>
                        </TableCell>

                        <TableCell>
                          <div className="space-y-2">
                            <p className="text-sm text-foreground">{getDisplayValue(task.responsibleName)}</p>
                            <p className="text-xs text-muted-foreground">Autor: {getDisplayValue(task.authorName)}</p>
                          </div>
                        </TableCell>

                        <TableCell>
                          <div className="space-y-2 text-sm text-foreground">
                            <p>Início: {formatAdvboxDate(task.startDate)}</p>
                            <p className="text-muted-foreground">Local: {getDisplayValue(task.localName)}</p>
                          </div>
                        </TableCell>

                        <TableCell>
                          <div className="space-y-2">
                            <p className="text-sm text-foreground">{formatAdvboxDate(task.deadlineDate)}</p>
                            <Badge variant="outline" className={deadlineBadge.className}>{deadlineBadge.label}</Badge>
                          </div>
                        </TableCell>

                        <TableCell className="text-right">
                          <Button
                            variant="ghost"
                            size="icon"
                            disabled={sendingTaskId === task.rowId}
                            onClick={(event) => {
                              event.stopPropagation();
                              handleNotifyResponsible(task);
                            }}
                          >
                            {sendingTaskId === task.rowId ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </Card>

          <Card className="h-fit xl:sticky xl:top-6">
            <CardHeader className="border-b border-border pb-4">
              <CardTitle className="text-base">Detalhes completos da tarefa</CardTitle>
              <p className="text-sm text-muted-foreground">Visualização fiel do histórico lançado na ADVBOX.</p>
            </CardHeader>

            <CardContent className="space-y-4 p-4">
              {selectedTask ? (
                <>
                  <div className="rounded-2xl border border-border bg-muted/40 p-4">
                    <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">Tarefa</p>
                    <p className="mt-2 text-base font-semibold text-foreground">{getDisplayValue(selectedTask.taskName)}</p>
                  </div>

                  <DetailBlock label="Cliente" value={getDisplayValue(selectedTask.customerName)} />
                  <DetailBlock label="Número do processo" value={getDisplayValue(selectedTask.processNumber)} />
                  <DetailBlock label="Responsável" value={getDisplayValue(selectedTask.responsibleName)} />
                  <DetailBlock label="Autor" value={getDisplayValue(selectedTask.authorName)} />
                  <DetailBlock label="Data de criação" value={formatAdvboxDate(selectedTask.createdAtDate)} />
                  <DetailBlock label="Data de início" value={formatAdvboxDate(selectedTask.startDate)} />
                  <DetailBlock label="Prazo" value={formatAdvboxDate(selectedTask.deadlineDate)} />
                  <DetailBlock label="Local" value={getDisplayValue(selectedTask.localName)} />

                  <div className="rounded-xl border border-border bg-background p-4">
                    <div className="mb-3 flex items-center gap-2 text-sm font-medium text-foreground">
                      <MessageSquare className="h-4 w-4 text-primary" />
                      Comentário / observação real da tarefa
                    </div>
                    <p className="whitespace-pre-wrap break-words text-sm text-foreground">
                      {getDisplayValue(selectedTask.commentsText)}
                    </p>
                  </div>

                  <Button
                    variant="outline"
                    className="w-full"
                    disabled={sendingTaskId === selectedTask.rowId}
                    onClick={() => handleNotifyResponsible(selectedTask)}
                  >
                    {sendingTaskId === selectedTask.rowId ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
                    Enviar resumo ao responsável
                  </Button>
                </>
              ) : (
                <div className="flex min-h-[320px] flex-col items-center justify-center gap-3 text-center">
                  <FileText className="h-10 w-10 text-muted-foreground/40" />
                  <p className="text-sm text-muted-foreground">Selecione uma tarefa para visualizar o histórico completo.</p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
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