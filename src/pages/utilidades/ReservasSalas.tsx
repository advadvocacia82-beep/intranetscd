import { useState } from "react";
import { motion } from "framer-motion";
import { format, parseISO, addDays, startOfMonth, endOfMonth, eachDayOfInterval, isSameDay, isToday } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Plus, Calendar, Clock, ChevronLeft, ChevronRight, Users, Monitor, Tv, Volume2, Presentation, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";
import { CalendarIcon } from "lucide-react";
import { useSalas, useReservas, useCreateReserva, useCancelReserva, type Reserva } from "@/hooks/useReservasSalas";
import { useAuth } from "@/hooks/useAuth";

const recursoIcon: Record<string, React.ElementType> = {
  "Projetor": Presentation,
  "TV": Tv,
  "Videoconferência": Monitor,
  "Sistema de Som": Volume2,
  "Whiteboard": Calendar,
};

function NovaReservaDialog({ open, onClose, defaultDate }: { open: boolean; onClose: () => void; defaultDate?: Date }) {
  const { data: salas = [] } = useSalas();
  const { mutate: create, isPending } = useCreateReserva();
  const [salaId, setSalaId] = useState("");
  const [date, setDate] = useState<Date | undefined>(defaultDate);
  const [horaInicio, setHoraInicio] = useState("09:00");
  const [horaFim, setHoraFim] = useState("10:00");
  const [assunto, setAssunto] = useState("");

  const handleSubmit = () => {
    if (!salaId || !date || !assunto) return;
    create({
      sala_id: salaId,
      assunto,
      data_reserva: format(date, "yyyy-MM-dd"),
      hora_inicio: horaInicio,
      hora_fim: horaFim,
      participantes: [],
    }, { onSuccess: onClose });
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Nova Reserva de Sala</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-2">
            <Label>Assunto *</Label>
            <Input value={assunto} onChange={(e) => setAssunto(e.target.value)} placeholder="Ex: Reunião de equipe" />
          </div>
          <div className="space-y-2">
            <Label>Sala *</Label>
            <Select value={salaId} onValueChange={setSalaId}>
              <SelectTrigger><SelectValue placeholder="Selecionar sala" /></SelectTrigger>
              <SelectContent>
                {salas.map((s) => (
                  <SelectItem key={s.id} value={s.id}>{s.nome} — {s.capacidade} pessoas</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Data *</Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" className={cn("w-full justify-start text-left font-normal", !date && "text-muted-foreground")}>
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {date ? format(date, "dd/MM/yyyy") : "Selecionar data"}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <CalendarComponent mode="single" selected={date} onSelect={setDate} className={cn("p-3 pointer-events-auto")} disabled={(d) => d < new Date(new Date().setHours(0,0,0,0))} locale={ptBR} />
              </PopoverContent>
            </Popover>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Hora Início *</Label>
              <Input type="time" value={horaInicio} onChange={(e) => setHoraInicio(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Hora Fim *</Label>
              <Input type="time" value={horaFim} onChange={(e) => setHoraFim(e.target.value)} />
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button onClick={handleSubmit} disabled={!salaId || !date || !assunto || isPending}>
            {isPending ? "Reservando..." : "Reservar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DetalheReservaDialog({ reserva, open, onClose }: { reserva: Reserva; open: boolean; onClose: () => void }) {
  const { mutate: cancelar, isPending } = useCancelReserva();
  const { user } = useAuth();

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-sm">
        <DialogHeader><DialogTitle>Detalhes da Reserva</DialogTitle></DialogHeader>
        <div className="space-y-3 text-sm">
          <div className="flex justify-between"><span className="text-muted-foreground">Assunto</span><span className="font-medium">{reserva.assunto}</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground">Sala</span><span>{reserva.salas_reuniao?.nome}</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground">Data</span><span>{format(parseISO(reserva.data_reserva), "dd/MM/yyyy")}</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground">Horário</span><span>{reserva.hora_inicio.slice(0,5)} – {reserva.hora_fim.slice(0,5)}</span></div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Fechar</Button>
          {reserva.user_id === user?.id && (
            <Button variant="destructive" disabled={isPending} onClick={() => cancelar(reserva.id, { onSuccess: onClose })}>
              Cancelar Reserva
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function ReservasSalas() {
  const { data: salas = [], isLoading: loadingSalas } = useSalas();
  const { data: reservas = [], isLoading: loadingReservas } = useReservas();
  const [novaOpen, setNovaOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState<Date | undefined>();
  const [selectedReserva, setSelectedReserva] = useState<Reserva | null>(null);
  const [currentMonth, setCurrentMonth] = useState(new Date());

  const daysInMonth = eachDayOfInterval({ start: startOfMonth(currentMonth), end: endOfMonth(currentMonth) });
  const firstDayOfWeek = (startOfMonth(currentMonth).getDay() + 6) % 7; // Monday start

  const getReservasForDay = (day: Date) =>
    reservas.filter((r) => isSameDay(parseISO(r.data_reserva), day));

  return (
    <div className="space-y-6 max-w-[1400px]">
      <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-2">
              <Calendar className="w-6 h-6 text-primary" /> Reservas de Salas
            </h1>
            <p className="text-sm text-muted-foreground mt-1">Agende e gerencie reservas de salas de reunião</p>
          </div>
          <Button onClick={() => setNovaOpen(true)} className="gap-2">
            <Plus className="w-4 h-4" /> Nova Reserva
          </Button>
        </div>
      </motion.div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Calendário */}
        <div className="lg:col-span-2 space-y-4">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="text-base font-display">
                  {format(currentMonth, "MMMM yyyy", { locale: ptBR })}
                </CardTitle>
                <div className="flex gap-1">
                  <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setCurrentMonth((m) => addDays(startOfMonth(m), -1))}>
                    <ChevronLeft className="w-4 h-4" />
                  </Button>
                  <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setCurrentMonth((m) => addDays(endOfMonth(m), 1))}>
                    <ChevronRight className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-7 gap-px">
                {["Seg","Ter","Qua","Qui","Sex","Sáb","Dom"].map((d) => (
                  <div key={d} className="text-center text-xs font-medium text-muted-foreground py-2">{d}</div>
                ))}
                {Array.from({ length: firstDayOfWeek }).map((_, i) => <div key={`empty-${i}`} />)}
                {daysInMonth.map((day) => {
                  const dayReservas = getReservasForDay(day);
                  return (
                    <button
                      key={day.toISOString()}
                      onClick={() => { setSelectedDate(day); setNovaOpen(true); }}
                      className={cn(
                        "min-h-[64px] p-1 rounded-lg border text-xs transition-colors text-left",
                        isToday(day) ? "border-primary bg-primary/5" : "border-border hover:bg-muted/40"
                      )}
                    >
                      <span className={cn("font-medium block mb-1", isToday(day) ? "text-primary" : "text-foreground")}>
                        {format(day, "d")}
                      </span>
                      {dayReservas.slice(0, 2).map((r) => (
                        <div
                          key={r.id}
                          className="bg-primary/15 text-primary rounded px-1 py-0.5 mb-0.5 truncate text-[10px]"
                          onClick={(e) => { e.stopPropagation(); setSelectedReserva(r); }}
                        >
                          {r.hora_inicio.slice(0,5)} {r.assunto}
                        </div>
                      ))}
                      {dayReservas.length > 2 && (
                        <span className="text-[10px] text-muted-foreground">+{dayReservas.length - 2} mais</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* Próximas reservas */}
          <Card>
            <CardHeader><CardTitle className="text-base">Próximas Reservas</CardTitle></CardHeader>
            <CardContent>
              {loadingReservas ? (
                <div className="text-center py-6 text-muted-foreground text-sm">Carregando...</div>
              ) : reservas.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <Calendar className="w-10 h-10 mx-auto mb-2 opacity-30" />
                  <p className="text-sm">Nenhuma reserva ativa.</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {reservas.slice(0, 8).map((r) => (
                    <div key={r.id} className="flex items-center gap-3 p-3 rounded-lg border hover:bg-muted/30 cursor-pointer transition-colors" onClick={() => setSelectedReserva(r)}>
                      <div className="p-2 bg-primary/10 rounded-lg shrink-0"><Calendar className="w-4 h-4 text-primary" /></div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">{r.assunto}</p>
                        <p className="text-xs text-muted-foreground">{r.salas_reuniao?.nome} · {format(parseISO(r.data_reserva), "dd/MM")} · {r.hora_inicio.slice(0,5)}–{r.hora_fim.slice(0,5)}</p>
                      </div>
                      <Badge variant="outline" className="text-xs shrink-0">Ativa</Badge>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Salas */}
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle className="text-base">Salas Disponíveis</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {loadingSalas ? <div className="text-center py-4 text-sm text-muted-foreground">Carregando...</div> :
                salas.map((sala) => (
                  <div key={sala.id} className="p-3 rounded-lg border space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-sm">{sala.nome}</span>
                      <Badge variant="secondary" className="gap-1 text-xs">
                        <Users className="w-3 h-3" /> {sala.capacidade}
                      </Badge>
                    </div>
                    {sala.localizacao && <p className="text-xs text-muted-foreground">{sala.localizacao}</p>}
                    <div className="flex flex-wrap gap-1">
                      {(sala.recursos || []).map((r) => {
                        const Icon = recursoIcon[r] || Clock;
                        return (
                          <span key={r} className="flex items-center gap-1 text-[10px] bg-muted px-2 py-0.5 rounded-full">
                            <Icon className="w-3 h-3" /> {r}
                          </span>
                        );
                      })}
                    </div>
                    <Button variant="outline" size="sm" className="w-full h-7 text-xs" onClick={() => setNovaOpen(true)}>
                      Reservar
                    </Button>
                  </div>
                ))
              }
            </CardContent>
          </Card>
        </div>
      </div>

      <NovaReservaDialog open={novaOpen} onClose={() => { setNovaOpen(false); setSelectedDate(undefined); }} defaultDate={selectedDate} />
      {selectedReserva && <DetalheReservaDialog reserva={selectedReserva} open={!!selectedReserva} onClose={() => setSelectedReserva(null)} />}
    </div>
  );
}
