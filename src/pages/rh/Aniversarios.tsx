import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  Cake,
  Send,
  Search,
  MessageCircle,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  CalendarDays,
  PartyPopper,
  Users,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { RHModuleNav } from "@/components/rh/RHModuleNav";
import { useColaboradores, useDepartamentos } from "@/hooks/useRH";
import { useEnviarMensagemAniversario } from "@/hooks/useTreinamento";
import { format, parseISO, getMonth, getDate, differenceInYears } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Skeleton } from "@/components/ui/skeleton";

const meses = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];

export default function Aniversarios() {
  const { data: colaboradores = [], isLoading } = useColaboradores();
  const { data: departamentos = [] } = useDepartamentos();
  const enviarMsg = useEnviarMensagemAniversario();
  const qc = useQueryClient();

  const setores = useMemo(
    () => Array.from(new Set(colaboradores.map((c) => c.setor).filter(Boolean) as string[])).sort(),
    [colaboradores],
  );

  const { data: logs = [] } = useQuery({
    queryKey: ["rh-aniversarios-log"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("birthday_greetings_log")
        .select("id, client_name, client_phone, sent_date, status, error_message")
        .eq("sent_type", "colaborador")
        .order("sent_date", { ascending: false })
        .limit(15);
      if (error) throw error;
      return data ?? [];
    },
  });

  const enviarWhatsapp = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke("rh-aniversarios-colaboradores", { body: {} });
      if (error) throw error;
      if (data?.ok === false) throw new Error(data.error || "Falha no envio");
      return data as { enviados: number; falhas: number };
    },
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ["rh-aniversarios-log"] });
      toast.success(`${r.enviados} mensagem(ns) enviada(s)${r.falhas ? ` · ${r.falhas} falha(s)` : ""}`);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const sincronizar = useMutation({
    mutationFn: async () => {
      // 1) atualiza a base de aniversários do ADVBOX
      await supabase.functions.invoke("sync-advbox-birthdays", { body: {} });
      // 2) sincroniza colaboradores + datas de nascimento
      const { data, error } = await supabase.functions.invoke("rh-sync-advbox", { body: {} });
      if (error) throw error;
      if (data?.ok === false) throw new Error(data.error || "Falha na sincronização");
      // 3) completa o que faltar por correspondência de nome
      const { data: rpc } = await supabase.rpc("rh_sync_nascimentos_advbox" as never);
      return { ...(data as Record<string, unknown>), rpc };
    },
    onSuccess: (r: any) => {
      qc.invalidateQueries({ queryKey: ["rh-colaboradores"] });
      qc.invalidateQueries({ queryKey: ["colaboradores"] });
      const preenchidos = (r?.nascimentos_preenchidos ?? 0) + (r?.rpc?.colaboradores_atualizados ?? 0);
      toast.success(`ADVBox sincronizado · ${preenchidos} data(s) de nascimento atualizada(s)`);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const hojeStr = new Date().toISOString().slice(0, 10);
  const enviadoHoje = (nome: string) =>
    logs.some((l: any) => l.client_name === nome && l.sent_date === hojeStr && l.status === "enviado");

  const [mesFiltro, setMesFiltro] = useState<string>(String(new Date().getMonth()));
  const [setorFiltro, setSetorFiltro] = useState<string>("todos");
  const [busca, setBusca] = useState("");
  const [msgDialog, setMsgDialog] = useState<{ id: string; nome: string } | null>(null);
  const [mensagem, setMensagem] = useState("");

  const ativos = useMemo(() => colaboradores.filter((c) => c.status === "ativo"), [colaboradores]);
  const comData = useMemo(() => ativos.filter((c) => !!c.data_nascimento), [ativos]);
  const semData = useMemo(() => ativos.filter((c) => !c.data_nascimento), [ativos]);

  const hoje = new Date();

  const aniversariantes = useMemo(() => {
    return comData
      .filter((c) => getMonth(parseISO(c.data_nascimento!)) === Number(mesFiltro))
      .filter((c) => setorFiltro === "todos" || c.setor === setorFiltro)
      .filter((c) => !busca || c.nome.toLowerCase().includes(busca.toLowerCase()))
      .sort((a, b) => getDate(parseISO(a.data_nascimento!)) - getDate(parseISO(b.data_nascimento!)));
  }, [comData, mesFiltro, setorFiltro, busca]);

  const aniversariantesHoje = comData.filter((c) => {
    const d = parseISO(c.data_nascimento!);
    return getMonth(d) === getMonth(hoje) && getDate(d) === getDate(hoje);
  });

  const doMesAtual = comData.filter((c) => getMonth(parseISO(c.data_nascimento!)) === getMonth(hoje)).length;

  const contagemPorMes = useMemo(() => {
    const arr = Array(12).fill(0);
    comData.forEach((c) => { arr[getMonth(parseISO(c.data_nascimento!))]++; });
    return arr;
  }, [comData]);

  const handleEnviar = () => {
    if (!msgDialog || !mensagem.trim()) return;
    enviarMsg.mutate(
      { destinatario_id: msgDialog.id, mensagem },
      { onSuccess: () => { setMsgDialog(null); setMensagem(""); } },
    );
  };

  const getDeptName = (id: string | null) => departamentos.find((d) => d.id === id)?.nome || "—";
  const getInitials = (nome: string) => nome.split(" ").map((n) => n[0]).slice(0, 2).join("").toUpperCase();

  const kpis = [
    { label: "Aniversariantes hoje", value: aniversariantesHoje.length, icon: PartyPopper },
    { label: `Em ${meses[getMonth(hoje)]}`, value: doMesAtual, icon: CalendarDays },
    { label: "Colaboradores ativos", value: ativos.length, icon: Users },
    { label: "Sem data cadastrada", value: semData.length, icon: AlertTriangle },
  ];

  return (
    <div className="flex min-h-[calc(100vh-4rem)]">
      <RHModuleNav />

      <div className="min-w-0 flex-1 space-y-5 px-4 py-5 sm:px-6">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-border bg-card p-5">
          <div>
            <h1 className="flex items-center gap-2 font-display text-xl font-semibold text-foreground">
              <Cake className="h-5 w-5 text-primary" /> Aniversários da equipe
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Dados vindos do ADVBox · envio automático no WhatsApp todos os dias às 9h
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => sincronizar.mutate()} disabled={sincronizar.isPending}>
              {sincronizar.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
              Sincronizar ADVBox
            </Button>
            <Button size="sm" onClick={() => enviarWhatsapp.mutate()} disabled={enviarWhatsapp.isPending}>
              {enviarWhatsapp.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <MessageCircle className="mr-2 h-4 w-4" />}
              Enviar parabéns de hoje
            </Button>
          </div>
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {kpis.map((k) => (
            <div key={k.label} className="rounded-2xl border border-border bg-card p-4">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{k.label}</p>
                <k.icon className="h-4 w-4 text-primary" />
              </div>
              <p className="mt-2 font-display text-2xl font-semibold text-foreground">
                {isLoading ? <Skeleton className="h-7 w-10" /> : k.value}
              </p>
            </div>
          ))}
        </div>

        {/* Destaque de hoje */}
        {aniversariantesHoje.length > 0 && (
          <div className="rounded-2xl border border-primary/30 bg-primary/5 p-5">
            <p className="mb-3 flex items-center gap-2 font-display text-sm font-semibold text-foreground">
              <PartyPopper className="h-4 w-4 text-primary" /> Hoje é dia de festa! 🎉
            </p>
            <div className="flex flex-wrap gap-3">
              {aniversariantesHoje.map((c) => (
                <div key={c.id} className="flex items-center gap-3 rounded-xl border border-border bg-card px-3 py-2">
                  <Avatar className="h-9 w-9">
                    {c.foto_url && <AvatarImage src={c.foto_url} alt={c.nome} />}
                    <AvatarFallback className="bg-primary text-xs text-primary-foreground">{getInitials(c.nome)}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">{c.nome}</p>
                    <p className="truncate text-xs text-muted-foreground">{c.cargo || "Cargo pendente"}</p>
                  </div>
                  {enviadoHoje(c.nome) ? (
                    <Badge variant="secondary" className="text-[10px]">Enviado ✓</Badge>
                  ) : (
                    <Button size="sm" variant="ghost" onClick={() => setMsgDialog({ id: c.id, nome: c.nome })}>
                      <Send className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Filtros */}
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-card p-3">
          <div className="relative min-w-[200px] flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input placeholder="Buscar colaborador..." value={busca} onChange={(e) => setBusca(e.target.value)} className="h-9 pl-9" />
          </div>
          <Select value={setorFiltro} onValueChange={setSetorFiltro}>
            <SelectTrigger className="h-9 w-[170px]"><SelectValue placeholder="Setor" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos os setores</SelectItem>
              {setores.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        {/* Meses */}
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {meses.map((m, i) => {
            const active = Number(mesFiltro) === i;
            return (
              <button
                key={m}
                onClick={() => setMesFiltro(String(i))}
                className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-muted-foreground hover:bg-muted"
                }`}
              >
                {m.slice(0, 3)}
                <span className={`rounded-full px-1.5 text-[10px] ${active ? "bg-primary-foreground/20" : "bg-muted"}`}>
                  {contagemPorMes[i]}
                </span>
              </button>
            );
          })}
        </div>

        {/* Lista */}
        <Card className="rounded-2xl">
          <CardHeader className="pb-3">
            <CardTitle className="font-display text-sm">
              Aniversariantes de {meses[Number(mesFiltro)]} ({aniversariantes.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="space-y-2">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-16 w-full rounded-xl" />)}</div>
            ) : aniversariantes.length === 0 ? (
              <div className="py-10 text-center">
                <Cake className="mx-auto mb-2 h-7 w-7 text-muted-foreground/50" />
                <p className="text-sm text-muted-foreground">Nenhum aniversariante em {meses[Number(mesFiltro)]}.</p>
                {semData.length > 0 && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {semData.length} colaborador(es) sem data — use “Sincronizar ADVBox”.
                  </p>
                )}
              </div>
            ) : (
              <div className="grid gap-2 md:grid-cols-2">
                {aniversariantes.map((c) => {
                  const d = parseISO(c.data_nascimento!);
                  const isToday = getMonth(d) === getMonth(hoje) && getDate(d) === getDate(hoje);
                  const idade = differenceInYears(new Date(hoje.getFullYear(), getMonth(d), getDate(d)), d);
                  return (
                    <div
                      key={c.id}
                      className={`flex items-center gap-3 rounded-xl border p-3 transition-colors ${
                        isToday ? "border-primary/40 bg-primary/5" : "border-border hover:bg-muted/50"
                      }`}
                    >
                      <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-muted">
                        <span className="font-display text-base font-semibold leading-none text-foreground">{format(d, "dd")}</span>
                        <span className="text-[10px] uppercase text-muted-foreground">{format(d, "MMM", { locale: ptBR })}</span>
                      </div>
                      <Avatar className="h-9 w-9 shrink-0">
                        {c.foto_url && <AvatarImage src={c.foto_url} alt={c.nome} />}
                        <AvatarFallback className="bg-primary/10 text-xs text-primary">{getInitials(c.nome)}</AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <p className="truncate text-sm font-medium text-foreground">{c.nome}</p>
                          {isToday && <Badge className="text-[10px]">Hoje 🎂</Badge>}
                        </div>
                        <p className="truncate text-xs text-muted-foreground">
                          {(c.cargo || "Cargo pendente")} · {c.setor || getDeptName(c.departamento_id)} · {idade} anos
                        </p>
                      </div>
                      <Button size="sm" variant="outline" onClick={() => setMsgDialog({ id: c.id, nome: c.nome })}>
                        <Send className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Pendentes */}
        {semData.length > 0 && (
          <Card className="rounded-2xl border-amber-500/30">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 font-display text-sm">
                <AlertTriangle className="h-4 w-4 text-amber-600" /> Sem data de nascimento ({semData.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              {semData.map((c) => (
                <span key={c.id} className="rounded-full border border-border bg-muted/40 px-3 py-1 text-xs text-muted-foreground">
                  {c.nome}
                </span>
              ))}
            </CardContent>
          </Card>
        )}

        {/* Log */}
        <Card className="rounded-2xl">
          <CardHeader className="pb-2">
            <CardTitle className="font-display text-sm">Últimos envios no WhatsApp</CardTitle>
          </CardHeader>
          <CardContent>
            {logs.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">Nenhum envio registrado ainda.</p>
            ) : (
              <div className="divide-y">
                {logs.map((l: any) => (
                  <div key={l.id} className="flex flex-wrap items-center gap-3 py-2 text-sm">
                    {l.status === "enviado"
                      ? <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      : <AlertTriangle className="h-4 w-4 text-amber-600" />}
                    <span className="font-medium text-foreground">{l.client_name}</span>
                    <span className="text-muted-foreground">{l.client_phone || "sem telefone"}</span>
                    <span className="ml-auto text-xs text-muted-foreground">
                      {format(new Date(`${l.sent_date}T12:00:00`), "dd/MM/yyyy")}
                    </span>
                    {l.error_message && <span className="max-w-48 truncate text-xs text-destructive">{l.error_message}</span>}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={!!msgDialog} onOpenChange={() => { setMsgDialog(null); setMensagem(""); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Mensagem de aniversário para {msgDialog?.nome}</DialogTitle>
          </DialogHeader>
          <Textarea placeholder="Escreva sua mensagem..." value={mensagem} onChange={(e) => setMensagem(e.target.value)} rows={4} />
          <DialogFooter>
            <Button variant="outline" onClick={() => { setMsgDialog(null); setMensagem(""); }}>Cancelar</Button>
            <Button onClick={handleEnviar} disabled={!mensagem.trim() || enviarMsg.isPending}>
              <Send className="mr-2 h-4 w-4" /> Enviar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
