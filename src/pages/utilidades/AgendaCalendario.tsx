import { useState, useMemo } from "react";
import ModulePage from "@/components/layout/ModulePage";
import { CalendarDays, Plus, Trash2, MapPin, Clock } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { useAgenda } from "@/hooks/useUtilidades";
import { format, startOfMonth, endOfMonth, eachDayOfInterval, isSameMonth, isSameDay, isToday, addMonths, subMonths } from "date-fns";
import { ptBR } from "date-fns/locale";

const CORES = ["#3b82f6", "#ef4444", "#22c55e", "#f59e0b", "#8b5cf6", "#ec4899"];

export default function AgendaCalendario() {
  const { agendaQuery, createAgendaEvento, deleteAgendaEvento } = useAgenda();
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState({
    titulo: "", descricao: "", data_inicio: "", hora_inicio: "09:00", data_fim: "", hora_fim: "10:00", local: "", lembrete: "30min", cor: "#3b82f6",
  });

  const eventos = agendaQuery.data || [];

  const days = useMemo(() => {
    const start = startOfMonth(currentMonth);
    const end = endOfMonth(currentMonth);
    const allDays = eachDayOfInterval({ start, end });
    const startDay = start.getDay();
    const padding = Array.from({ length: startDay }, (_, i) => {
      const d = new Date(start);
      d.setDate(d.getDate() - (startDay - i));
      return d;
    });
    return [...padding, ...allDays];
  }, [currentMonth]);

  const getEventsForDay = (day: Date) =>
    eventos.filter((ev) => isSameDay(new Date(ev.data_inicio), day));

  const selectedEvents = selectedDate ? getEventsForDay(selectedDate) : [];

  const handleCreate = () => {
    if (!form.titulo.trim() || !form.data_inicio) return;
    const data_inicio = `${form.data_inicio}T${form.hora_inicio}:00`;
    const data_fim = form.data_fim ? `${form.data_fim}T${form.hora_fim}:00` : undefined;
    createAgendaEvento.mutate(
      { titulo: form.titulo, descricao: form.descricao || undefined, data_inicio, data_fim, local: form.local || undefined, lembrete: form.lembrete, cor: form.cor },
      { onSuccess: () => { setDialogOpen(false); setForm({ titulo: "", descricao: "", data_inicio: "", hora_inicio: "09:00", data_fim: "", hora_fim: "10:00", local: "", lembrete: "30min", cor: "#3b82f6" }); } }
    );
  };

  const exportICS = (ev: any) => {
    const dtStart = new Date(ev.data_inicio).toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
    const dtEnd = ev.data_fim ? new Date(ev.data_fim).toISOString().replace(/[-:]/g, "").split(".")[0] + "Z" : dtStart;
    const ics = `BEGIN:VCALENDAR\nVERSION:2.0\nBEGIN:VEVENT\nDTSTART:${dtStart}\nDTEND:${dtEnd}\nSUMMARY:${ev.titulo}\nDESCRIPTION:${ev.descricao || ""}\nLOCATION:${ev.local || ""}\nEND:VEVENT\nEND:VCALENDAR`;
    const blob = new Blob([ics], { type: "text/calendar" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `${ev.titulo}.ics`;
    link.click();
  };

  return (
    <ModulePage title="Agenda e Calendário" description="Compromissos e eventos internos" icon={CalendarDays}>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Calendar */}
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <Button variant="ghost" size="sm" onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}>←</Button>
            <CardTitle className="text-base">{format(currentMonth, "MMMM yyyy", { locale: ptBR })}</CardTitle>
            <Button variant="ghost" size="sm" onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}>→</Button>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-7 gap-px">
              {["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map((d) => (
                <div key={d} className="text-center text-xs font-medium text-muted-foreground py-2">{d}</div>
              ))}
              {days.map((day, i) => {
                const dayEvents = getEventsForDay(day);
                const inMonth = isSameMonth(day, currentMonth);
                const today = isToday(day);
                const selected = selectedDate && isSameDay(day, selectedDate);
                return (
                  <button
                    key={i}
                    onClick={() => setSelectedDate(day)}
                    className={`relative p-2 min-h-[60px] text-left rounded-md transition-colors text-xs
                      ${!inMonth ? "text-muted-foreground/30" : ""}
                      ${today ? "ring-1 ring-primary" : ""}
                      ${selected ? "bg-primary/10" : "hover:bg-muted/50"}
                    `}
                  >
                    <span className={`${today ? "bg-primary text-primary-foreground rounded-full w-5 h-5 flex items-center justify-center text-[10px]" : ""}`}>
                      {day.getDate()}
                    </span>
                    <div className="mt-1 space-y-0.5">
                      {dayEvents.slice(0, 2).map((ev) => (
                        <div key={ev.id} className="truncate text-[10px] px-1 rounded" style={{ backgroundColor: (ev.cor || "#3b82f6") + "20", color: ev.cor || "#3b82f6" }}>
                          {ev.titulo}
                        </div>
                      ))}
                      {dayEvents.length > 2 && <span className="text-[10px] text-muted-foreground">+{dayEvents.length - 2}</span>}
                    </div>
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>

        {/* Sidebar */}
        <div className="space-y-4">
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button className="w-full"><Plus className="mr-1 h-4 w-4" /> Novo Evento</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Agendar Evento</DialogTitle></DialogHeader>
              <div className="space-y-3 max-h-[70vh] overflow-y-auto">
                <div><Label>Título *</Label><Input value={form.titulo} onChange={(e) => setForm({ ...form, titulo: e.target.value })} /></div>
                <div><Label>Descrição</Label><Textarea value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} rows={2} /></div>
                <div className="grid grid-cols-2 gap-2">
                  <div><Label>Data Início *</Label><Input type="date" value={form.data_inicio} onChange={(e) => setForm({ ...form, data_inicio: e.target.value })} /></div>
                  <div><Label>Hora Início</Label><Input type="time" value={form.hora_inicio} onChange={(e) => setForm({ ...form, hora_inicio: e.target.value })} /></div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div><Label>Data Fim</Label><Input type="date" value={form.data_fim} onChange={(e) => setForm({ ...form, data_fim: e.target.value })} /></div>
                  <div><Label>Hora Fim</Label><Input type="time" value={form.hora_fim} onChange={(e) => setForm({ ...form, hora_fim: e.target.value })} /></div>
                </div>
                <div><Label>Local</Label><Input value={form.local} onChange={(e) => setForm({ ...form, local: e.target.value })} /></div>
                <div><Label>Lembrete</Label>
                  <Select value={form.lembrete} onValueChange={(v) => setForm({ ...form, lembrete: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="15min">15 minutos antes</SelectItem>
                      <SelectItem value="30min">30 minutos antes</SelectItem>
                      <SelectItem value="1h">1 hora antes</SelectItem>
                      <SelectItem value="1d">1 dia antes</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Cor</Label>
                  <div className="flex gap-2 mt-1">
                    {CORES.map((c) => (
                      <button key={c} onClick={() => setForm({ ...form, cor: c })} className={`w-7 h-7 rounded-full transition-transform ${form.cor === c ? "ring-2 ring-offset-2 ring-primary scale-110" : ""}`} style={{ backgroundColor: c }} />
                    ))}
                  </div>
                </div>
                <Button onClick={handleCreate} disabled={createAgendaEvento.isPending} className="w-full">
                  {createAgendaEvento.isPending ? "Agendando..." : "Agendar"}
                </Button>
              </div>
            </DialogContent>
          </Dialog>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">
                {selectedDate ? format(selectedDate, "dd 'de' MMMM", { locale: ptBR }) : "Selecione um dia"}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {selectedEvents.length === 0 ? (
                <p className="text-xs text-muted-foreground py-4 text-center">Nenhum evento</p>
              ) : (
                selectedEvents.map((ev) => (
                  <div key={ev.id} className="p-3 rounded-lg border border-border space-y-1">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="w-2 h-2 rounded-full" style={{ backgroundColor: ev.cor || "#3b82f6" }} />
                        <span className="text-sm font-medium">{ev.titulo}</span>
                      </div>
                      <div className="flex gap-1">
                        <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => exportICS(ev)} title="Exportar .ics">
                          <CalendarDays className="h-3 w-3" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-6 w-6 text-destructive" onClick={() => deleteAgendaEvento.mutate(ev.id)}>
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    </div>
                    {ev.local && <div className="flex items-center gap-1 text-xs text-muted-foreground"><MapPin className="h-3 w-3" />{ev.local}</div>}
                    <div className="flex items-center gap-1 text-xs text-muted-foreground">
                      <Clock className="h-3 w-3" />
                      {format(new Date(ev.data_inicio), "HH:mm")}
                      {ev.data_fim && ` - ${format(new Date(ev.data_fim), "HH:mm")}`}
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </ModulePage>
  );
}
