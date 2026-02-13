import { useState, useMemo } from "react";
import { motion } from "framer-motion";
import { Cake, Send, Search, Filter } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Calendar } from "@/components/ui/calendar";
import { useColaboradores, useDepartamentos } from "@/hooks/useRH";
import { useEnviarMensagemAniversario } from "@/hooks/useTreinamento";
import { format, isSameMonth, isSameDay, parseISO, getMonth, getDate } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Skeleton } from "@/components/ui/skeleton";

const meses = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];

export default function Aniversarios() {
  const { data: colaboradores = [], isLoading } = useColaboradores();
  const { data: departamentos = [] } = useDepartamentos();
  const enviarMsg = useEnviarMensagemAniversario();

  const [mesFiltro, setMesFiltro] = useState<string>(String(new Date().getMonth()));
  const [depFiltro, setDepFiltro] = useState<string>("todos");
  const [busca, setBusca] = useState("");
  const [msgDialog, setMsgDialog] = useState<{ id: string; nome: string } | null>(null);
  const [mensagem, setMensagem] = useState("");
  const [calendarDate, setCalendarDate] = useState<Date>(new Date());

  const aniversariantes = useMemo(() => {
    return colaboradores
      .filter(c => c.data_nascimento && c.status === "ativo")
      .filter(c => {
        const d = parseISO(c.data_nascimento!);
        return getMonth(d) === Number(mesFiltro);
      })
      .filter(c => depFiltro === "todos" || c.departamento_id === depFiltro)
      .filter(c => !busca || c.nome.toLowerCase().includes(busca.toLowerCase()))
      .sort((a, b) => {
        const da = getDate(parseISO(a.data_nascimento!));
        const db = getDate(parseISO(b.data_nascimento!));
        return da - db;
      });
  }, [colaboradores, mesFiltro, depFiltro, busca]);

  const aniversariantesDates = useMemo(() => {
    return colaboradores
      .filter(c => c.data_nascimento && c.status === "ativo")
      .map(c => {
        const d = parseISO(c.data_nascimento!);
        const thisYear = new Date();
        return new Date(thisYear.getFullYear(), getMonth(d), getDate(d));
      });
  }, [colaboradores]);

  const hoje = new Date();
  const aniversariantesHoje = colaboradores.filter(c => {
    if (!c.data_nascimento || c.status !== "ativo") return false;
    const d = parseISO(c.data_nascimento);
    return getMonth(d) === getMonth(hoje) && getDate(d) === getDate(hoje);
  });

  const handleEnviar = () => {
    if (!msgDialog || !mensagem.trim()) return;
    enviarMsg.mutate({ destinatario_id: msgDialog.id, mensagem }, {
      onSuccess: () => { setMsgDialog(null); setMensagem(""); }
    });
  };

  const getDeptName = (id: string | null) => departamentos.find(d => d.id === id)?.nome || "—";
  const getInitials = (nome: string) => nome.split(" ").map(n => n[0]).slice(0, 2).join("").toUpperCase();

  return (
    <div className="space-y-6 max-w-[1400px]">
      <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>
        <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-2">
          <Cake className="w-6 h-6 text-primary" /> Calendário de Aniversários
        </h1>
        <p className="text-sm text-muted-foreground mt-1">Celebre os aniversariantes do escritório</p>
      </motion.div>

      {/* Aniversariantes de Hoje */}
      {aniversariantesHoje.length > 0 && (
        <Card className="border-primary/30 bg-primary/5">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-display flex items-center gap-2">
              <Cake className="w-4 h-4 text-primary" /> Aniversariantes de Hoje! 🎉
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            {aniversariantesHoje.map(c => (
              <div key={c.id} className="flex items-center gap-2 bg-background rounded-lg px-3 py-2 border">
                <Avatar className="h-8 w-8">
                  <AvatarFallback className="bg-primary text-primary-foreground text-xs">{getInitials(c.nome)}</AvatarFallback>
                </Avatar>
                <div>
                  <p className="text-sm font-medium">{c.nome}</p>
                  <p className="text-xs text-muted-foreground">{c.cargo}</p>
                </div>
                <Button size="sm" variant="ghost" onClick={() => setMsgDialog({ id: c.id, nome: c.nome })}>
                  <Send className="w-3 h-3" />
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Calendar */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-display">Calendário</CardTitle>
          </CardHeader>
          <CardContent>
            <Calendar
              mode="single"
              selected={calendarDate}
              onSelect={(d) => d && setCalendarDate(d)}
              modifiers={{ birthday: aniversariantesDates }}
              modifiersStyles={{ birthday: { backgroundColor: "hsl(var(--primary) / 0.15)", borderRadius: "50%", fontWeight: "bold" } }}
              className="pointer-events-auto"
              onMonthChange={(d) => setMesFiltro(String(d.getMonth()))}
            />
          </CardContent>
        </Card>

        {/* Lista */}
        <div className="lg:col-span-2 space-y-4">
          {/* Filters */}
          <div className="flex flex-wrap gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input placeholder="Buscar colaborador..." value={busca} onChange={e => setBusca(e.target.value)} className="pl-9" />
            </div>
            <Select value={mesFiltro} onValueChange={setMesFiltro}>
              <SelectTrigger className="w-[160px]"><Filter className="w-4 h-4 mr-2" /><SelectValue /></SelectTrigger>
              <SelectContent>
                {meses.map((m, i) => <SelectItem key={i} value={String(i)}>{m}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={depFiltro} onValueChange={setDepFiltro}>
              <SelectTrigger className="w-[180px]"><SelectValue placeholder="Departamento" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos os departamentos</SelectItem>
                {departamentos.map(d => <SelectItem key={d.id} value={d.id}>{d.nome}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-display">
                Aniversariantes de {meses[Number(mesFiltro)]} ({aniversariantes.length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="space-y-3">{[1,2,3].map(i => <Skeleton key={i} className="h-14 w-full" />)}</div>
              ) : aniversariantes.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-8">Nenhum aniversariante encontrado</p>
              ) : (
                <div className="space-y-2">
                  {aniversariantes.map(c => {
                    const d = parseISO(c.data_nascimento!);
                    const isToday = getMonth(d) === getMonth(hoje) && getDate(d) === getDate(hoje);
                    return (
                      <div key={c.id} className={`flex items-center gap-3 p-3 rounded-lg border transition-colors ${isToday ? "bg-primary/5 border-primary/30" : "hover:bg-muted/50"}`}>
                        <Avatar className="h-10 w-10">
                          <AvatarFallback className="bg-primary/10 text-primary text-sm">{getInitials(c.nome)}</AvatarFallback>
                        </Avatar>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-medium truncate">{c.nome}</p>
                            {isToday && <Badge variant="default" className="text-[10px]">Hoje! 🎂</Badge>}
                          </div>
                          <p className="text-xs text-muted-foreground">{c.cargo} • {getDeptName(c.departamento_id)}</p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-sm font-medium">{format(d, "dd 'de' MMMM", { locale: ptBR })}</p>
                        </div>
                        <Button size="sm" variant="outline" onClick={() => setMsgDialog({ id: c.id, nome: c.nome })}>
                          <Send className="w-3 h-3 mr-1" /> Mensagem
                        </Button>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Dialog de mensagem */}
      <Dialog open={!!msgDialog} onOpenChange={() => { setMsgDialog(null); setMensagem(""); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Enviar mensagem de aniversário para {msgDialog?.nome}</DialogTitle>
          </DialogHeader>
          <Textarea placeholder="Escreva sua mensagem de aniversário..." value={mensagem} onChange={e => setMensagem(e.target.value)} rows={4} />
          <DialogFooter>
            <Button variant="outline" onClick={() => { setMsgDialog(null); setMensagem(""); }}>Cancelar</Button>
            <Button onClick={handleEnviar} disabled={!mensagem.trim() || enviarMsg.isPending}>
              <Send className="w-4 h-4 mr-2" /> Enviar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
