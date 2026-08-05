import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { motion } from "framer-motion";
import { Cake, Send, Search, Filter, MessageCircle, Loader2, CheckCircle2, AlertTriangle } from "lucide-react";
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
  const qc = useQueryClient();

  const setores = useMemo(() => Array.from(new Set(colaboradores.map(c => c.setor).filter(Boolean) as string[])).sort(), [colaboradores]);
  const unidades = useMemo(() => Array.from(new Set(colaboradores.map(c => c.unidade).filter(Boolean) as string[])).sort(), [colaboradores]);

  const { data: logs = [] } = useQuery({
    queryKey: ["rh-aniversarios-log"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("birthday_greetings_log")
        .select("id, client_name, client_phone, sent_date, status, error_message")
        .eq("sent_type", "colaborador")
        .order("sent_date", { ascending: false })
        .limit(20);
      if (error) throw error;
      return data ?? [];
    },
  });

  const enviarWhatsapp = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke("rh-aniversarios-colaboradores", { body: {} });
      if (error) throw error;
      if (data?.ok === false) throw new Error(data.error || "Falha no envio");
      return data as { enviados: number; falhas: number; aniversariantes: number };
    },
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ["rh-aniversarios-log"] });
      toast.success(`${r.enviados} mensagem(ns) enviada(s) no WhatsApp${r.falhas ? ` · ${r.falhas} falha(s)` : ""}`);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const enviadoHoje = (nome: string) => logs.some((l: any) => l.client_name === nome && l.sent_date === new Date().toISOString().slice(0, 10) && l.status === "enviado");

  const [mesFiltro, setMesFiltro] = useState<string>(String(new Date().getMonth()));
  const [depFiltro, setDepFiltro] = useState<string>("todos");
  const [setorFiltro, setSetorFiltro] = useState<string>("todos");
  const [unidadeFiltro, setUnidadeFiltro] = useState<string>("todas");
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
      .filter(c => setorFiltro === "todos" || c.setor === setorFiltro)
      .filter(c => unidadeFiltro === "todas" || c.unidade === unidadeFiltro)
      .filter(c => !busca || c.nome.toLowerCase().includes(busca.toLowerCase()))
      .sort((a, b) => {
        const da = getDate(parseISO(a.data_nascimento!));
        const db = getDate(parseISO(b.data_nascimento!));
        return da - db;
      });
  }, [colaboradores, mesFiltro, depFiltro, setorFiltro, unidadeFiltro, busca]);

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
        <p className="text-sm text-muted-foreground mt-1">
          Celebre os aniversariantes do escritório — envio automático no WhatsApp todos os dias às 9h
        </p>
      </motion.div>

      <div className="flex flex-wrap gap-2">
        <Button onClick={() => enviarWhatsapp.mutate()} disabled={enviarWhatsapp.isPending}>
          {enviarWhatsapp.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <MessageCircle className="w-4 h-4 mr-2" />}
          Enviar parabéns de hoje agora
        </Button>
      </div>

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
            <Select value={setorFiltro} onValueChange={setSetorFiltro}>
              <SelectTrigger className="w-[160px]"><SelectValue placeholder="Setor" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos os setores</SelectItem>
                {setores.map(s2 => <SelectItem key={s2} value={s2}>{s2}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={unidadeFiltro} onValueChange={setUnidadeFiltro}>
              <SelectTrigger className="w-[160px]"><SelectValue placeholder="Unidade" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="todas">Todas as unidades</SelectItem>
                {unidades.map(u => <SelectItem key={u} value={u}>{u}</SelectItem>)}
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
                            {isToday && enviadoHoje(c.nome) && <Badge variant="secondary" className="text-[10px]">Enviado ✓</Badge>}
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

      {/* Log de envios */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-display">Últimos envios no WhatsApp</CardTitle>
        </CardHeader>
        <CardContent>
          {logs.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-6">Nenhum envio registrado ainda.</p>
          ) : (
            <div className="divide-y">
              {logs.map((l: any) => (
                <div key={l.id} className="py-2 flex items-center gap-3 text-sm">
                  {l.status === "enviado" ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <AlertTriangle className="w-4 h-4 text-amber-600" />}
                  <span className="font-medium">{l.client_name}</span>
                  <span className="text-muted-foreground">{l.client_phone || "sem telefone"}</span>
                  <span className="ml-auto text-xs text-muted-foreground">{format(new Date(`${l.sent_date}T12:00:00`), "dd/MM/yyyy")}</span>
                  {l.error_message && <span className="text-xs text-destructive max-w-48 truncate">{l.error_message}</span>}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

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
