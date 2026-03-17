import { useState, useMemo } from "react";
import { Cake, Loader2, Phone, Mail, Calendar, User, Send, Check, AlertCircle, History, Settings, Play, PhoneOff, Zap, CalendarDays } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useAdvboxBirthdays } from "@/hooks/useAdvbox";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import ExportButtons from "@/components/advbox/ExportButtons";
import type { ExportColumn } from "@/lib/export-utils";
import BirthdayHistoryPanel from "@/components/advbox/BirthdayHistoryPanel";
import { maskPhone, unmask } from "@/lib/masks";
import { addDays } from "date-fns";

const meses = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"
];

const BIRTHDAY_MESSAGE_TEMPLATE = `Prezado(a) {{NOME_DO_CLIENTE}},

Hoje é um dia especial! 🎉

O escritório SCD Advocacia & Consultoria Jurídica – Dra. Sueli Pereira Dias deseja a você um feliz aniversário, com muita saúde, paz e conquistas.

Conte sempre conosco!

Atenciosamente,

SCD – Sueli Advocacia Individual`;

const TEST_MESSAGE = `Teste de envio ✅

Se você recebeu esta mensagem, a integração de aniversariantes está funcionando corretamente.

SCD – Sueli Advocacia Individual`;

const exportColumns: ExportColumn[] = [
  { key: "name", label: "Nome" },
  { key: "identification", label: "CPF/CNPJ" },
  { key: "birthdate", label: "Data Nascimento" },
  { key: "email", label: "E-mail" },
  { key: "cellphone", label: "Telefone", format: (v, r) => v || r.phone || "—" },
];

function formatPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("55") && digits.length >= 12) return digits;
  if (digits.length === 11 || digits.length === 10) return `55${digits}`;
  return digits;
}

function parseBirthdate(birthdate: string): { day: number; month: number } {
  if (birthdate.includes("/")) {
    const parts = birthdate.split("/");
    return { day: parseInt(parts[0]), month: parseInt(parts[1]) - 1 };
  }
  const d = new Date(birthdate);
  return { day: d.getDate(), month: d.getMonth() };
}

function isBirthdayToday(birthdate: string): boolean {
  const now = new Date();
  const { day, month } = parseBirthdate(birthdate);
  return month === now.getMonth() && day === now.getDate();
}

// ─── Office Phone Settings Hook ───
function useOfficePhone() {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ["system-settings", "office_alert_phone"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("system_settings")
        .select("value")
        .eq("key", "office_alert_phone")
        .maybeSingle();
      if (error) throw error;
      return data?.value || "";
    },
  });

  const mutation = useMutation({
    mutationFn: async (phone: string) => {
      const { error } = await supabase
        .from("system_settings")
        .update({ value: phone, updated_at: new Date().toISOString() })
        .eq("key", "office_alert_phone");
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["system-settings"] });
      toast.success("Número do escritório salvo!");
    },
    onError: () => toast.error("Erro ao salvar número."),
  });

  return { phone: query.data || "", isLoading: query.isLoading, save: mutation.mutate, isSaving: mutation.isPending };
}

// ─── Office Phone Config Dialog ───
function OfficePhoneDialog() {
  const { phone, save, isSaving } = useOfficePhone();
  const [value, setValue] = useState("");
  const [open, setOpen] = useState(false);

  const handleOpen = (o: boolean) => {
    setOpen(o);
    if (o) setValue(phone ? maskPhone(phone) : "");
  };

  return (
    <Dialog open={open} onOpenChange={handleOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="gap-1.5">
          <Settings className="w-4 h-4" />
          Alertas
          {phone && <Badge variant="default" className="ml-1 text-[10px] bg-green-600">Ativo</Badge>}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Número do Escritório para Alertas</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          Este número receberá alertas automáticos via WhatsApp quando houver falhas no envio de mensagens de aniversário.
        </p>
        <div className="space-y-2">
          <Label>WhatsApp do Escritório</Label>
          <Input
            placeholder="(99) 99999-9999"
            value={value}
            onChange={(e) => setValue(maskPhone(e.target.value))}
            maxLength={15}
          />
        </div>
        <Button onClick={() => { save(unmask(value)); setOpen(false); }} disabled={isSaving} className="w-full">
          {isSaving ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : null}
          Salvar
        </Button>
      </DialogContent>
    </Dialog>
  );
}

// ─── Test Send Dialog ───
function TestSendDialog() {
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState(TEST_MESSAGE);
  const [sending, setSending] = useState(false);

  const handleSend = async () => {
    const digits = unmask(phone);
    if (digits.length < 10) {
      toast.error("Digite um número válido com DDD.");
      return;
    }
    setSending(true);
    try {
      const formattedPhone = formatPhone(digits);
      const projectId = import.meta.env.VITE_SUPABASE_PROJECT_ID;
      const session = await supabase.auth.getSession();
      const token = session.data.session?.access_token;

      const res = await fetch(`https://${projectId}.supabase.co/functions/v1/zapi-send-message`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY },
        body: JSON.stringify({ phone: formattedPhone, content: message, messageType: "text" }),
      });

      const result = await res.json();
      if (res.ok) {
        toast.success("Mensagem de teste enviada com sucesso! ✅");
        setOpen(false);
      } else {
        toast.error(`Falha no envio: ${result.error || JSON.stringify(result)}`);
      }
    } catch (err: any) {
      toast.error(`Erro: ${err.message}`);
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="gap-1.5">
          <Zap className="w-4 h-4" />
          Testar Envio
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Testar Envio de Mensagem</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          Envie uma mensagem de teste para qualquer número para verificar se a integração está funcionando.
        </p>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>Número WhatsApp</Label>
            <Input
              placeholder="(99) 99999-9999"
              value={phone}
              onChange={(e) => setPhone(maskPhone(e.target.value))}
              maxLength={15}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Mensagem</Label>
            <Textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={4} />
          </div>
        </div>
        <Button onClick={handleSend} disabled={sending} className="w-full">
          {sending ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <Send className="w-4 h-4 mr-1" />}
          Enviar Teste
        </Button>
      </DialogContent>
    </Dialog>
  );
}

export default function AdvboxAniversariantes() {
  const currentMonth = new Date().getMonth();
  const [filterType, setFilterType] = useState<"month" | "week" | "day" | "next7" | "next30">("month");
  const [selectedMonth, setSelectedMonth] = useState(String(currentMonth));
  const [sendingIds, setSendingIds] = useState<Set<number>>(new Set());
  const [executingAuto, setExecutingAuto] = useState(false);

  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { data, isLoading, error } = useAdvboxBirthdays();
  const allBirthdays: any[] = data?.data || data || [];

  const today = new Date().toISOString().split("T")[0];

  const { data: sentLogs } = useQuery({
    queryKey: ["birthday-logs", today],
    queryFn: async () => {
      const { data } = await supabase
        .from("birthday_greetings_log")
        .select("client_id, status")
        .eq("sent_date", today);
      return data || [];
    },
  });

  const sentClientIds = useMemo(() => {
    const map = new Map<number, string>();
    sentLogs?.forEach((log: any) => {
      if (log.client_id) map.set(log.client_id, log.status);
    });
    return map;
  }, [sentLogs]);

  const filtered = useMemo(() => {
    if (!Array.isArray(allBirthdays)) return [];
    const now = new Date();
    const targetMonth = parseInt(selectedMonth);
    const thisYear = now.getFullYear();

    return allBirthdays.filter((c: any) => {
      if (!c.birthdate) return false;
      const { day, month } = parseBirthdate(c.birthdate);

      if (filterType === "month") return month === targetMonth;
      if (filterType === "day") return month === now.getMonth() && day === now.getDate();
      if (filterType === "week") {
        const startOfWeek = new Date(now);
        startOfWeek.setDate(now.getDate() - now.getDay());
        const endOfWeek = new Date(startOfWeek);
        endOfWeek.setDate(startOfWeek.getDate() + 6);
        const bday = new Date(thisYear, month, day);
        return bday >= startOfWeek && bday <= endOfWeek;
      }
      if (filterType === "next7") {
        const bday = new Date(thisYear, month, day);
        const end = addDays(now, 7);
        // Handle year boundary
        if (bday < now) bday.setFullYear(thisYear + 1);
        return bday >= now && bday <= end;
      }
      if (filterType === "next30") {
        const bday = new Date(thisYear, month, day);
        const end = addDays(now, 30);
        if (bday < now) bday.setFullYear(thisYear + 1);
        return bday >= now && bday <= end;
      }
      return true;
    });
  }, [allBirthdays, filterType, selectedMonth]);

  const todayBirthdays = useMemo(() => {
    if (!Array.isArray(allBirthdays)) return [];
    return allBirthdays.filter((c: any) => c.birthdate && isBirthdayToday(c.birthdate));
  }, [allBirthdays]);

  const handleSendGreeting = async (client: any) => {
    const phone = client.cellphone || client.phone;
    if (!phone) { toast.error("Cliente não possui telefone cadastrado."); return; }
    if (sentClientIds.has(client.id)) { toast.info("Mensagem já enviada para este cliente hoje."); return; }

    setSendingIds((prev) => new Set(prev).add(client.id));
    try {
      const formattedPhone = formatPhone(phone);
      const message = BIRTHDAY_MESSAGE_TEMPLATE.replace("{{NOME_DO_CLIENTE}}", client.name || "Cliente");
      const projectId = import.meta.env.VITE_SUPABASE_PROJECT_ID;
      const session = await supabase.auth.getSession();
      const token = session.data.session?.access_token;

      const res = await fetch(`https://${projectId}.supabase.co/functions/v1/zapi-send-message`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY },
        body: JSON.stringify({ phone: formattedPhone, content: message, messageType: "text" }),
      });

      const result = await res.json();
      const status = res.ok ? "sent" : "failed";

      await supabase.from("birthday_greetings_log").insert({
        client_name: client.name, client_phone: formattedPhone, client_id: client.id,
        sent_date: today, status, error_message: status === "failed" ? JSON.stringify(result) : null,
        sent_by: user?.id, sent_type: "manual",
      });

      queryClient.invalidateQueries({ queryKey: ["birthday-logs"] });
      queryClient.invalidateQueries({ queryKey: ["birthday-history"] });
      if (res.ok) toast.success(`Parabéns enviados para ${client.name}!`);
      else toast.error(`Erro ao enviar para ${client.name}: ${result.error || "Falha no envio"}`);
    } catch (err: any) {
      toast.error(`Erro: ${err.message}`);
    } finally {
      setSendingIds((prev) => { const next = new Set(prev); next.delete(client.id); return next; });
    }
  };

  const handleExecuteAutomatic = async () => {
    setExecutingAuto(true);
    try {
      const projectId = import.meta.env.VITE_SUPABASE_PROJECT_ID;
      const session = await supabase.auth.getSession();
      const token = session.data.session?.access_token;

      const res = await fetch(`https://${projectId}.supabase.co/functions/v1/send-birthday-greetings`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY },
      });

      const result = await res.json();
      queryClient.invalidateQueries({ queryKey: ["birthday-logs"] });
      queryClient.invalidateQueries({ queryKey: ["birthday-history"] });

      if (res.ok) {
        toast.success(`Envio automático concluído: ${result.total} aniversariantes, ${result.failures || 0} falha(s).`);
      } else {
        toast.error(`Erro: ${result.error || "Falha na execução"}`);
      }
    } catch (err: any) {
      toast.error(`Erro: ${err.message}`);
    } finally {
      setExecutingAuto(false);
    }
  };

  const renderClientCard = (c: any, showSendButton: boolean) => {
    const phone = c.cellphone || c.phone;
    const wasSent = sentClientIds.get(c.id);
    const isSending = sendingIds.has(c.id);
    const hasNoPhone = !phone;

    return (
      <Card key={c.id} className="hover:shadow-md transition-shadow">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <Cake className="w-4 h-4 text-pink-500" />
            <span className="truncate">{c.name}</span>
            {wasSent === "sent" && (
              <Badge variant="default" className="ml-auto shrink-0 text-[10px] bg-green-600">
                <Check className="w-3 h-3 mr-1" /> Enviado
              </Badge>
            )}
            {wasSent === "failed" && (
              <Badge variant="destructive" className="ml-auto shrink-0 text-[10px]">
                <AlertCircle className="w-3 h-3 mr-1" /> Falhou
              </Badge>
            )}
            {wasSent === "no_phone" && (
              <Badge variant="destructive" className="ml-auto shrink-0 text-[10px]">
                <PhoneOff className="w-3 h-3 mr-1" /> Sem telefone
              </Badge>
            )}
            {hasNoPhone && !wasSent && (
              <Badge variant="outline" className="ml-auto shrink-0 text-[10px] text-destructive border-destructive">
                <PhoneOff className="w-3 h-3 mr-1" /> Sem telefone
              </Badge>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-xs text-muted-foreground">
          <div className="flex items-center gap-2"><Calendar className="w-3 h-3" />{c.birthdate}</div>
          {c.identification && <div className="flex items-center gap-2"><User className="w-3 h-3" />{c.identification}</div>}
          {phone && <div className="flex items-center gap-2"><Phone className="w-3 h-3" />{phone}</div>}
          {c.email && <div className="flex items-center gap-2"><Mail className="w-3 h-3" />{c.email}</div>}

          {showSendButton && !wasSent && phone && (
            <Button size="sm" className="w-full mt-2" onClick={() => handleSendGreeting(c)} disabled={isSending}>
              {isSending ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <Send className="w-4 h-4 mr-1" />}
              Enviar Parabéns
            </Button>
          )}

          {showSendButton && hasNoPhone && (
            <p className="text-[10px] text-destructive mt-1 italic flex items-center gap-1">
              <AlertCircle className="w-3 h-3" /> Cadastro sem telefone — atualizar no ADVBox
            </p>
          )}
        </CardContent>
      </Card>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-3">
            <Cake className="w-7 h-7 text-primary" />
            Aniversariantes ADVBOX
          </h1>
          <p className="text-sm text-muted-foreground mt-1">Gestão de aniversários e envios automáticos</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <TestSendDialog />
          <OfficePhoneDialog />
          <Button variant="secondary" size="sm" className="gap-1.5" onClick={handleExecuteAutomatic} disabled={executingAuto}>
            {executingAuto ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            Envio Automático
          </Button>
          <ExportButtons data={filtered} columns={exportColumns} filename="aniversariantes-advbox" title="Aniversariantes ADVBOX" />
        </div>
      </div>

      <Tabs defaultValue="aniversariantes">
        <TabsList>
          <TabsTrigger value="aniversariantes" className="gap-1.5"><Cake className="w-4 h-4" /> Aniversariantes</TabsTrigger>
          <TabsTrigger value="historico" className="gap-1.5"><History className="w-4 h-4" /> Histórico</TabsTrigger>
        </TabsList>

        <TabsContent value="aniversariantes" className="space-y-4 mt-4">
          {!isLoading && todayBirthdays.length > 0 && (
            <Card className="border-primary/30 bg-primary/5">
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                  🎂 Aniversariantes de Hoje
                  <Badge variant="default" className="ml-2">{todayBirthdays.length}</Badge>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {todayBirthdays.map((c: any) => renderClientCard(c, true))}
                </div>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardContent className="p-4 flex flex-wrap gap-3 items-center">
              <CalendarDays className="w-4 h-4 text-muted-foreground" />
              <Select value={filterType} onValueChange={(v: any) => setFilterType(v)}>
                <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="day">Hoje</SelectItem>
                  <SelectItem value="week">Semana Atual</SelectItem>
                  <SelectItem value="next7">Próximos 7 dias</SelectItem>
                  <SelectItem value="next30">Próximos 30 dias</SelectItem>
                  <SelectItem value="month">Mês</SelectItem>
                </SelectContent>
              </Select>
              {filterType === "month" && (
                <Select value={selectedMonth} onValueChange={setSelectedMonth}>
                  <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {meses.map((m, i) => (<SelectItem key={i} value={String(i)}>{m}</SelectItem>))}
                  </SelectContent>
                </Select>
              )}
              <Badge variant="secondary">{filtered.length} aniversariante(s)</Badge>
            </CardContent>
          </Card>

          {isLoading ? (
            <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>
          ) : error ? (
            <div className="text-center py-12 text-destructive text-sm">{(error as Error).message}</div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filtered.length === 0 ? (
                <p className="text-muted-foreground text-sm col-span-full text-center py-8">Nenhum aniversariante encontrado para este filtro</p>
              ) : filtered.map((c: any) => renderClientCard(c, filterType === "day"))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="historico" className="mt-4">
          <BirthdayHistoryPanel />
        </TabsContent>
      </Tabs>
    </div>
  );
}
