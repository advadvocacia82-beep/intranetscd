import { useState, useMemo } from "react";
import ModulePage from "@/components/layout/ModulePage";
import { CalendarDays, Plus, Trash2, MapPin, Clock, Edit, CheckCircle, Link2, ChevronLeft, ChevronRight, Phone, Users, Video } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  useAgendamentos,
  useCreateAgendamento,
  useDeleteAgendamento,
  useUpdateAgendamento,
  useGoogleCalendarStatus,
  useGoogleCalendarConnect,
  type Agendamento,
} from "@/hooks/useAgendamentos";
import {
  format,
  startOfMonth, endOfMonth, startOfWeek, endOfWeek,
  eachDayOfInterval, isSameMonth, isSameDay, isToday,
  addMonths, subMonths, addWeeks, subWeeks, addDays, subDays,
} from "date-fns";
import { ptBR } from "date-fns/locale";
import { isoFortaleza, dataFortaleza, horaFortaleza, dataParedeFortaleza, inicioDiaFortaleza, fimDiaFortaleza } from "@/lib/agendaTz";

const ORIGEM_COLORS: Record<string, { bg: string; text: string; label: string }> = {
  intranet: { bg: "bg-blue-100 dark:bg-blue-900/30", text: "text-blue-700 dark:text-blue-300", label: "Intranet" },
  google: { bg: "bg-green-100 dark:bg-green-900/30", text: "text-green-700 dark:text-green-300", label: "Google" },
  whatsapp: { bg: "bg-yellow-100 dark:bg-yellow-900/30", text: "text-yellow-700 dark:text-yellow-300", label: "WhatsApp" },
};

const TIPOS_ATENDIMENTO = [
  "Consulta inicial", "Audiência", "Reunião", "Prazo judicial",
  "Atendimento presencial", "Atendimento online", "Outro",
];

type ViewMode = "month" | "week" | "day";

export default function AgendaCalendario() {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [viewMode, setViewMode] = useState<ViewMode>("month");
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [detailEvent, setDetailEvent] = useState<Agendamento | null>(null);
  const [editMode, setEditMode] = useState(false);

  const [form, setForm] = useState({
    cliente_nome: "", cliente_telefone: "", tipo_atendimento: "",
    data: "", hora: "09:00", data_fim: "", hora_fim: "10:00", observacoes: "",
    local: "", participantes: "", gerar_meet: false,
  });


  // Date range for query
  const timeMin = useMemo(() => {
    if (viewMode === "month") return startOfMonth(currentDate).toISOString();
    if (viewMode === "week") return startOfWeek(currentDate, { locale: ptBR }).toISOString();
    return inicioDiaFortaleza(format(currentDate, "yyyy-MM-dd"));
  }, [currentDate, viewMode]);

  const timeMax = useMemo(() => {
    if (viewMode === "month") return endOfMonth(currentDate).toISOString();
    if (viewMode === "week") return endOfWeek(currentDate, { locale: ptBR }).toISOString();
    return fimDiaFortaleza(format(currentDate, "yyyy-MM-dd"));
  }, [currentDate, viewMode]);

  const { data: eventos = [], isLoading } = useAgendamentos(timeMin, timeMax);
  const { data: gcalStatus } = useGoogleCalendarStatus();
  const connectGoogle = useGoogleCalendarConnect();
  const createAgendamento = useCreateAgendamento();
  const deleteAgendamento = useDeleteAgendamento();
  const updateAgendamento = useUpdateAgendamento();

  const getEventsForDay = (day: Date) =>
    eventos.filter((ev) => isSameDay(dataParedeFortaleza(ev.data_hora), day));

  const navigate = (dir: number) => {
    if (viewMode === "month") setCurrentDate(dir > 0 ? addMonths(currentDate, 1) : subMonths(currentDate, 1));
    else if (viewMode === "week") setCurrentDate(dir > 0 ? addWeeks(currentDate, 1) : subWeeks(currentDate, 1));
    else setCurrentDate(dir > 0 ? addDays(currentDate, 1) : subDays(currentDate, 1));
  };

  const listaEmails = (texto: string) =>
    texto.split(/[,;\s]+/).map((e) => e.trim()).filter((e) => /.+@.+\..+/.test(e));

  const handleCreate = () => {
    if (!form.cliente_nome.trim() || !form.data) return;
    const data_hora = isoFortaleza(form.data, form.hora);
    const data_hora_fim = isoFortaleza(form.data_fim || form.data, form.hora_fim);
    createAgendamento.mutate(
      {
        cliente_nome: form.cliente_nome,
        cliente_telefone: form.cliente_telefone || undefined,
        tipo_atendimento: form.tipo_atendimento || undefined,
        data_hora,
        data_hora_fim,
        observacoes: form.observacoes || undefined,
        local: form.local || undefined,
        participantes: listaEmails(form.participantes),
        gerar_meet: form.gerar_meet,
      },
      { onSuccess: () => { setDialogOpen(false); resetForm(); } }
    );
  };

  const handleUpdate = () => {
    if (!detailEvent || detailEvent.id.startsWith("gcal_")) return;
    const data_hora = form.data ? isoFortaleza(form.data, form.hora) : undefined;
    const data_hora_fim = form.data ? isoFortaleza(form.data_fim || form.data, form.hora_fim) : undefined;
    updateAgendamento.mutate(
      {
        id: detailEvent.id,
        cliente_nome: form.cliente_nome || undefined,
        cliente_telefone: form.cliente_telefone,
        tipo_atendimento: form.tipo_atendimento,
        data_hora,
        data_hora_fim,
        observacoes: form.observacoes,
        local: form.local,
        participantes: listaEmails(form.participantes),
        gerar_meet: form.gerar_meet,
      },
      { onSuccess: () => { setDetailEvent(null); setEditMode(false); resetForm(); } }
    );
  };

  const resetForm = () => setForm({
    cliente_nome: "", cliente_telefone: "", tipo_atendimento: "", data: "", hora: "09:00",
    data_fim: "", hora_fim: "10:00", observacoes: "", local: "", participantes: "", gerar_meet: false,
  });

  const openDetail = (ev: Agendamento) => {
    setDetailEvent(ev);
    setEditMode(false);
  };

  const startEdit = () => {
    if (!detailEvent) return;
    const dt = detailEvent.data_hora;
    const dtEnd = detailEvent.data_hora_fim || null;
    setForm({
      cliente_nome: detailEvent.cliente_nome,
      cliente_telefone: detailEvent.cliente_telefone || "",
      tipo_atendimento: detailEvent.tipo_atendimento || "",
      data: dataFortaleza(dt),
      hora: horaFortaleza(dt),
      data_fim: dtEnd ? dataFortaleza(dtEnd) : "",
      hora_fim: dtEnd ? horaFortaleza(dtEnd) : "10:00",
      observacoes: detailEvent.observacoes || "",
      local: detailEvent.local || "",
      participantes: (detailEvent.participantes || []).join(", "),
      gerar_meet: !!detailEvent.gerar_meet || !!detailEvent.meet_link,
    });
    setEditMode(true);
  };


  const openNewDialog = () => {
    resetForm();
    if (selectedDate) {
      setForm(prev => ({ ...prev, data: format(selectedDate, "yyyy-MM-dd") }));
    }
    setDialogOpen(true);
  };

  // ─── Calendar header label ───
  const headerLabel = useMemo(() => {
    if (viewMode === "month") return format(currentDate, "MMMM yyyy", { locale: ptBR });
    if (viewMode === "week") {
      const ws = startOfWeek(currentDate, { locale: ptBR });
      const we = endOfWeek(currentDate, { locale: ptBR });
      return `${format(ws, "dd MMM", { locale: ptBR })} — ${format(we, "dd MMM yyyy", { locale: ptBR })}`;
    }
    return format(currentDate, "EEEE, dd 'de' MMMM yyyy", { locale: ptBR });
  }, [currentDate, viewMode]);

  // ─── Month days grid ───
  const monthDays = useMemo(() => {
    const start = startOfMonth(currentDate);
    const end = endOfMonth(currentDate);
    const allDays = eachDayOfInterval({ start, end });
    const startDay = start.getDay();
    const padding = Array.from({ length: startDay }, (_, i) => {
      const d = new Date(start);
      d.setDate(d.getDate() - (startDay - i));
      return d;
    });
    return [...padding, ...allDays];
  }, [currentDate]);

  // ─── Week days ───
  const weekDays = useMemo(() => {
    const ws = startOfWeek(currentDate, { locale: ptBR });
    return eachDayOfInterval({ start: ws, end: endOfWeek(currentDate, { locale: ptBR }) });
  }, [currentDate]);

  const hours = Array.from({ length: 12 }, (_, i) => i + 7); // 07:00 - 18:00

  const origemStyle = (origem: string) => ORIGEM_COLORS[origem] || ORIGEM_COLORS.intranet;

  return (
    <ModulePage title="Agenda e Calendário" description="Compromissos, eventos e integração Google Calendar" icon={CalendarDays}>
      {/* ─── Top Bar ─── */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2">
          {gcalStatus?.connected ? (
            <Badge variant="outline" className="border-green-500 text-green-600 dark:text-green-400 gap-1">
              <CheckCircle className="h-3 w-3" /> Google Calendar Sincronizado
            </Badge>
          ) : (
            <Button variant="outline" size="sm" onClick={() => connectGoogle.mutate()} disabled={connectGoogle.isPending}>
              <Link2 className="h-4 w-4 mr-1" /> Conectar Google Calendar
            </Button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Tabs value={viewMode} onValueChange={(v) => setViewMode(v as ViewMode)}>
            <TabsList className="h-8">
              <TabsTrigger value="month" className="text-xs px-3">Mês</TabsTrigger>
              <TabsTrigger value="week" className="text-xs px-3">Semana</TabsTrigger>
              <TabsTrigger value="day" className="text-xs px-3">Dia</TabsTrigger>
            </TabsList>
          </Tabs>
          <Button size="sm" onClick={openNewDialog}>
            <Plus className="h-4 w-4 mr-1" /> Novo Agendamento
          </Button>
        </div>
      </div>

      {/* ─── Navigation ─── */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <CardTitle className="text-base capitalize">{headerLabel}</CardTitle>
          <Button variant="ghost" size="icon" onClick={() => navigate(1)}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </CardHeader>
        <CardContent className="p-2 sm:p-4">
          {/* ─── MONTH VIEW ─── */}
          {viewMode === "month" && (
            <div className="grid grid-cols-7 gap-px">
              {["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map((d) => (
                <div key={d} className="text-center text-xs font-medium text-muted-foreground py-2">{d}</div>
              ))}
              {monthDays.map((day, i) => {
                const dayEvents = getEventsForDay(day);
                const inMonth = isSameMonth(day, currentDate);
                const today_ = isToday(day);
                const selected = selectedDate && isSameDay(day, selectedDate);
                return (
                  <button key={i} onClick={() => { setSelectedDate(day); setViewMode("day"); setCurrentDate(day); }}
                    className={`relative p-1 sm:p-2 min-h-[56px] text-left rounded-md transition-colors text-xs
                      ${!inMonth ? "text-muted-foreground/30" : ""}
                      ${today_ ? "ring-1 ring-primary" : ""}
                      ${selected ? "bg-primary/10" : "hover:bg-muted/50"}`}>
                    <span className={today_ ? "bg-primary text-primary-foreground rounded-full w-5 h-5 flex items-center justify-center text-[10px]" : ""}>
                      {day.getDate()}
                    </span>
                    <div className="mt-1 space-y-0.5">
                      {dayEvents.slice(0, 2).map((ev) => {
                        const os = origemStyle(ev.origem);
                        return (
                          <div key={ev.id} className={`truncate text-[10px] px-1 rounded ${os.bg} ${os.text}`}>
                            {ev.cliente_nome}
                          </div>
                        );
                      })}
                      {dayEvents.length > 2 && <span className="text-[10px] text-muted-foreground">+{dayEvents.length - 2}</span>}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* ─── WEEK VIEW ─── */}
          {viewMode === "week" && (
            <div className="overflow-x-auto">
              <div className="grid grid-cols-[60px_repeat(7,1fr)] min-w-[700px]">
                {/* Header */}
                <div className="border-b border-border" />
                {weekDays.map((d) => (
                  <div key={d.toISOString()} className={`text-center text-xs py-2 border-b border-border font-medium ${isToday(d) ? "bg-primary/10 text-primary" : "text-muted-foreground"}`}>
                    {format(d, "EEE dd", { locale: ptBR })}
                  </div>
                ))}

                {/* Time rows */}
                {hours.map((h) => (
                  <div key={h} className="contents">
                    <div className="text-[10px] text-muted-foreground text-right pr-2 py-3 border-r border-border">
                      {String(h).padStart(2, "0")}:00
                    </div>
                    {weekDays.map((d) => {
                      const cellEvents = getEventsForDay(d).filter(ev => {
                        const evH = dataParedeFortaleza(ev.data_hora).getHours();
                        return evH === h;
                      });
                      return (
                        <div key={d.toISOString() + h} className="border-b border-r border-border p-0.5 min-h-[48px]">
                          {cellEvents.map((ev) => {
                            const os = origemStyle(ev.origem);
                            return (
                              <button key={ev.id} onClick={() => openDetail(ev)}
                                className={`w-full text-left text-[10px] p-1 rounded mb-0.5 truncate ${os.bg} ${os.text}`}>
                                {horaFortaleza(ev.data_hora)} {ev.cliente_nome}
                              </button>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ─── DAY VIEW ─── */}
          {viewMode === "day" && (
            <div className="space-y-1">
              {hours.map((h) => {
                const hourEvents = getEventsForDay(currentDate).filter(ev => dataParedeFortaleza(ev.data_hora).getHours() === h);
                return (
                  <div key={h} className="flex gap-2 min-h-[52px]">
                    <div className="w-14 text-right text-xs text-muted-foreground pt-1 shrink-0">
                      {String(h).padStart(2, "0")}:00
                    </div>
                    <div className="flex-1 border-t border-border pt-1 space-y-1">
                      {hourEvents.map((ev) => {
                        const os = origemStyle(ev.origem);
                        return (
                          <button key={ev.id} onClick={() => openDetail(ev)}
                            className={`w-full text-left p-2 rounded-lg border border-border ${os.bg} space-y-1`}>
                            <div className="flex items-center justify-between">
                              <span className={`text-sm font-medium ${os.text}`}>{ev.cliente_nome}</span>
                              <Badge variant="secondary" className="text-[10px]">{origemStyle(ev.origem).label}</Badge>
                            </div>
                            {ev.tipo_atendimento && <p className="text-xs text-muted-foreground">{ev.tipo_atendimento}</p>}
                            <div className="flex items-center gap-1 text-xs text-muted-foreground">
                              <Clock className="h-3 w-3" />
                              {horaFortaleza(ev.data_hora)}
                              {ev.data_hora_fim && ` – ${horaFortaleza(ev.data_hora_fim)}`}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* ─── New Event Dialog ─── */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Novo Agendamento</DialogTitle></DialogHeader>
          <div className="space-y-3 max-h-[70vh] overflow-y-auto">
            <div><Label>Nome do Cliente *</Label><Input value={form.cliente_nome} onChange={(e) => setForm({ ...form, cliente_nome: e.target.value })} /></div>
            <div><Label>Telefone WhatsApp</Label><Input value={form.cliente_telefone} onChange={(e) => setForm({ ...form, cliente_telefone: e.target.value })} placeholder="(11) 99999-9999" /></div>
            <div>
              <Label>Tipo de Atendimento</Label>
              <Select value={form.tipo_atendimento} onValueChange={(v) => setForm({ ...form, tipo_atendimento: v })}>
                <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                <SelectContent>
                  {TIPOS_ATENDIMENTO.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div><Label>Data *</Label><Input type="date" value={form.data} onChange={(e) => setForm({ ...form, data: e.target.value })} /></div>
              <div><Label>Hora Início</Label><Input type="time" value={form.hora} onChange={(e) => setForm({ ...form, hora: e.target.value })} /></div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div><Label>Data Fim</Label><Input type="date" value={form.data_fim} onChange={(e) => setForm({ ...form, data_fim: e.target.value })} /></div>
              <div><Label>Hora Fim</Label><Input type="time" value={form.hora_fim} onChange={(e) => setForm({ ...form, hora_fim: e.target.value })} /></div>
            </div>
            <div><Label>Local</Label><Input value={form.local} onChange={(e) => setForm({ ...form, local: e.target.value })} placeholder="Escritório, fórum, endereço…" /></div>
            <div>
              <Label>Participantes (e-mails separados por vírgula)</Label>
              <Input value={form.participantes} onChange={(e) => setForm({ ...form, participantes: e.target.value })} placeholder="ana@escritorio.com, cliente@email.com" />
            </div>
            <label className="flex items-start gap-2 rounded-lg border border-border p-3 cursor-pointer">
              <Checkbox checked={form.gerar_meet} onCheckedChange={(v) => setForm({ ...form, gerar_meet: v === true })} />
              <span className="text-sm leading-snug">
                Gerar reunião online pelo Google Meet
                <span className="block text-xs text-muted-foreground">
                  O link é criado no Google Calendar e enviado nos convites.
                </span>
              </span>
            </label>
            <div><Label>Observações</Label><Textarea value={form.observacoes} onChange={(e) => setForm({ ...form, observacoes: e.target.value })} rows={2} /></div>

            <Button onClick={handleCreate} disabled={createAgendamento.isPending} className="w-full">
              {createAgendamento.isPending ? "Agendando..." : "Agendar"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ─── Event Detail Dialog ─── */}
      <Dialog open={!!detailEvent} onOpenChange={(open) => { if (!open) { setDetailEvent(null); setEditMode(false); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editMode ? "Editar Agendamento" : "Detalhes do Agendamento"}</DialogTitle>
          </DialogHeader>
          {detailEvent && !editMode && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Badge className={`${origemStyle(detailEvent.origem).bg} ${origemStyle(detailEvent.origem).text}`}>
                  {origemStyle(detailEvent.origem).label}
                </Badge>
                <Badge variant="outline">{detailEvent.status}</Badge>
              </div>
              <h3 className="text-lg font-semibold">{detailEvent.cliente_nome}</h3>
              {detailEvent.tipo_atendimento && <p className="text-sm text-muted-foreground">{detailEvent.tipo_atendimento}</p>}
              <div className="flex items-center gap-1 text-sm text-muted-foreground">
                <Clock className="h-4 w-4" />
                {format(dataParedeFortaleza(detailEvent.data_hora), "dd/MM/yyyy HH:mm", { locale: ptBR })}
                {detailEvent.data_hora_fim && ` – ${horaFortaleza(detailEvent.data_hora_fim)}`}
              </div>
              {detailEvent.cliente_telefone && (
                <div className="flex items-center gap-1 text-sm text-muted-foreground">
                  <Phone className="h-4 w-4" />{detailEvent.cliente_telefone}
                </div>
              )}
              {detailEvent.local && (
                <div className="flex items-center gap-1 text-sm text-muted-foreground">
                  <MapPin className="h-4 w-4" />{detailEvent.local}
                </div>
              )}
              {!!detailEvent.participantes?.length && (
                <div className="flex items-start gap-1 text-sm text-muted-foreground">
                  <Users className="h-4 w-4 mt-0.5" />
                  <span>{detailEvent.participantes.join(", ")}</span>
                </div>
              )}
              {detailEvent.meet_link && (
                <Button asChild size="sm" className="w-full gap-2">
                  <a href={detailEvent.meet_link} target="_blank" rel="noopener noreferrer">
                    <Video className="h-4 w-4" /> Entrar na reunião
                  </a>
                </Button>
              )}
              {detailEvent.observacoes && <p className="text-sm border-t border-border pt-2">{detailEvent.observacoes}</p>}

              {!detailEvent.id.startsWith("gcal_") && (
                <div className="flex gap-2 pt-2">
                  <Button variant="outline" size="sm" onClick={startEdit}><Edit className="h-4 w-4 mr-1" />Editar</Button>
                  <Button variant="destructive" size="sm" onClick={() => { deleteAgendamento.mutate(detailEvent.id); setDetailEvent(null); }}>
                    <Trash2 className="h-4 w-4 mr-1" />Cancelar
                  </Button>
                </div>
              )}
            </div>
          )}
          {detailEvent && editMode && (
            <div className="space-y-3 max-h-[70vh] overflow-y-auto">
              <div><Label>Nome do Cliente</Label><Input value={form.cliente_nome} onChange={(e) => setForm({ ...form, cliente_nome: e.target.value })} /></div>
              <div><Label>Telefone</Label><Input value={form.cliente_telefone} onChange={(e) => setForm({ ...form, cliente_telefone: e.target.value })} /></div>
              <div>
                <Label>Tipo de Atendimento</Label>
                <Select value={form.tipo_atendimento} onValueChange={(v) => setForm({ ...form, tipo_atendimento: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {TIPOS_ATENDIMENTO.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div><Label>Data</Label><Input type="date" value={form.data} onChange={(e) => setForm({ ...form, data: e.target.value })} /></div>
                <div><Label>Hora Início</Label><Input type="time" value={form.hora} onChange={(e) => setForm({ ...form, hora: e.target.value })} /></div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div><Label>Data Fim</Label><Input type="date" value={form.data_fim} onChange={(e) => setForm({ ...form, data_fim: e.target.value })} /></div>
                <div><Label>Hora Fim</Label><Input type="time" value={form.hora_fim} onChange={(e) => setForm({ ...form, hora_fim: e.target.value })} /></div>
              </div>
              <div><Label>Local</Label><Input value={form.local} onChange={(e) => setForm({ ...form, local: e.target.value })} placeholder="Escritório, fórum, endereço…" /></div>
              <div>
                <Label>Participantes (e-mails separados por vírgula)</Label>
                <Input value={form.participantes} onChange={(e) => setForm({ ...form, participantes: e.target.value })} placeholder="ana@escritorio.com, cliente@email.com" />
              </div>
              <label className="flex items-start gap-2 rounded-lg border border-border p-3 cursor-pointer">
                <Checkbox checked={form.gerar_meet} onCheckedChange={(v) => setForm({ ...form, gerar_meet: v === true })} />
                <span className="text-sm leading-snug">
                  Gerar reunião online pelo Google Meet
                  <span className="block text-xs text-muted-foreground">
                    {detailEvent?.meet_link ? "Este evento já tem link do Meet — ele será mantido." : "O link é criado no Google e enviado nos convites."}
                  </span>
                </span>
              </label>
              <div><Label>Observações</Label><Textarea value={form.observacoes} onChange={(e) => setForm({ ...form, observacoes: e.target.value })} rows={2} /></div>

              <div className="flex gap-2">
                <Button onClick={handleUpdate} disabled={updateAgendamento.isPending} className="flex-1">
                  {updateAgendamento.isPending ? "Salvando..." : "Salvar"}
                </Button>
                <Button variant="outline" onClick={() => setEditMode(false)}>Cancelar</Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </ModulePage>
  );
}
