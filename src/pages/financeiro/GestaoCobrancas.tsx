import { useState, useMemo } from "react";
import HowToUseCard from "@/components/financeiro/HowToUseCard";
import ModulePage from "@/components/layout/ModulePage";
import { DollarSign, Loader2, AlertTriangle, Send, Search, MessageSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAdvboxAllTransactions } from "@/hooks/useAdvbox";
import { format, parseISO, isAfter, isBefore } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import FinancePeriodFilter, { type PeriodType, getPeriodRange } from "@/components/financeiro/FinancePeriodFilter";

const fmt = (v: number) => `R$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`;

export default function GestaoCobrancas() {
  const { data: advboxData, isLoading } = useAdvboxAllTransactions();
  const transactions = advboxData?.data || [];

  const [period, setPeriod] = useState<PeriodType>("6_meses");
  const [customRange, setCustomRange] = useState<{ from?: Date; to?: Date }>({});
  const [statusFilter, setStatusFilter] = useState("todos");
  const [search, setSearch] = useState("");
  const [collectionDialog, setCollectionDialog] = useState<{ open: boolean; client?: any }>({ open: false });
  const [collectionMsg, setCollectionMsg] = useState("");
  const [sendingCollection, setSendingCollection] = useState(false);
  const [sendingAll, setSendingAll] = useState(false);

  const todayStr = format(new Date(), "yyyy-MM-dd");
  const today = new Date();
  const range = useMemo(() => getPeriodRange(period, customRange), [period, customRange]);

  // All income transactions filtered by period
  const allIncome = useMemo(() => {
    return transactions
      .filter((t: any) => t.entry_type === "income")
      .filter((t: any) => {
        const d = t.date_due || t.date_payment;
        if (!d) return false;
        const date = parseISO(d);
        return (isAfter(date, range.start) || date.getTime() === range.start.getTime()) &&
               (isBefore(date, range.end) || date.getTime() === range.end.getTime());
      });
  }, [transactions, range]);

  // Categorize
  const categorized = useMemo(() => {
    const paid = allIncome.filter((t: any) => !!t.date_payment);
    const overdue = allIncome.filter((t: any) => !t.date_payment && t.date_due && t.date_due < todayStr);
    const pending = allIncome.filter((t: any) => !t.date_payment && (!t.date_due || t.date_due >= todayStr));
    return { paid, overdue, pending };
  }, [allIncome, todayStr]);

  // Apply search + status filter
  const displayed = useMemo(() => {
    let list: any[];
    if (statusFilter === "pago") list = categorized.paid;
    else if (statusFilter === "vencido") list = categorized.overdue;
    else if (statusFilter === "pendente") list = categorized.pending;
    else list = allIncome;

    if (search) {
      const s = search.toLowerCase();
      list = list.filter((t: any) => (t.name || "").toLowerCase().includes(s) || (t.description || "").toLowerCase().includes(s));
    }

    return list.sort((a: any, b: any) => (a.date_due || "").localeCompare(b.date_due || ""));
  }, [allIncome, categorized, statusFilter, search]);

  const totalOverdue = categorized.overdue.reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0);
  const totalPaid = categorized.paid.reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0);
  const totalPending = categorized.pending.reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0);

  const daysOverdue = (dateStr: string) => {
    const diff = Math.floor((today.getTime() - parseISO(dateStr).getTime()) / 86400000);
    return diff > 0 ? diff : 0;
  };

  const getStatus = (t: any) => {
    if (t.date_payment) return "pago";
    if (t.date_due && t.date_due < todayStr) return "vencido";
    return "pendente";
  };

  const statusBadge = (status: string) => {
    const map: Record<string, string> = { pendente: "bg-yellow-100 text-yellow-800", pago: "bg-green-100 text-green-800", vencido: "bg-red-100 text-red-800" };
    const labels: Record<string, string> = { pendente: "Pendente", pago: "Recebido", vencido: "Vencido" };
    return <Badge className={map[status] || ""}>{labels[status] || status}</Badge>;
  };

  const openCollectionDialog = (client: any) => {
    const amt = fmt(Number(client.amount) || 0);
    const due = client.date_due ? format(parseISO(client.date_due), "dd/MM/yyyy") : "";
    const msg = `Olá, ${client.name || "Cliente"}.\n\nIdentificamos um valor em aberto de ${amt}${due ? `, com vencimento em ${due}` : ""}.\n\nPedimos, por gentileza, que verifique e realize o pagamento.\n\nQualquer dúvida, estamos à disposição.`;
    setCollectionMsg(msg);
    setCollectionDialog({ open: true, client });
  };

  const sendCollection = async () => {
    const client = collectionDialog.client;
    if (!client) return;
    setSendingCollection(true);
    try {
      const projectId = import.meta.env.VITE_SUPABASE_PROJECT_ID;
      const session = (await supabase.auth.getSession()).data.session;
      const res = await fetch(`https://${projectId}.supabase.co/functions/v1/send-collection-message`, {
        method: "POST",
        headers: { Authorization: `Bearer ${session?.access_token}`, "Content-Type": "application/json", apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY },
        body: JSON.stringify({
          phone: client.phone || client.telefone || "",
          clientName: client.name || "",
          amount: client.amount,
          dueDate: client.date_due ? format(parseISO(client.date_due), "dd/MM/yyyy") : "",
          message: collectionMsg,
          sentBy: session?.user?.email,
          sentType: "manual",
          transactionId: client.id,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) toast.success("Cobrança enviada com sucesso!");
      else toast.error("Falha ao enviar: " + (data.error || "Erro desconhecido"));
    } catch (e: any) {
      toast.error("Erro: " + e.message);
    } finally {
      setSendingCollection(false);
      setCollectionDialog({ open: false });
    }
  };

  const sendAllCollections = async () => {
    const overdue = categorized.overdue.filter((t: any) => t.phone || t.telefone);
    if (!overdue.length) { toast.error("Nenhum cliente com telefone para cobrar."); return; }
    setSendingAll(true);
    let ok = 0, fail = 0;
    const projectId = import.meta.env.VITE_SUPABASE_PROJECT_ID;
    const session = (await supabase.auth.getSession()).data.session;
    for (const client of overdue) {
      try {
        const res = await fetch(`https://${projectId}.supabase.co/functions/v1/send-collection-message`, {
          method: "POST",
          headers: { Authorization: `Bearer ${session?.access_token}`, "Content-Type": "application/json", apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY },
          body: JSON.stringify({
            phone: client.phone || client.telefone || "",
            clientName: client.name || "",
            amount: client.amount,
            dueDate: client.date_due ? format(parseISO(client.date_due), "dd/MM/yyyy") : "",
            sentBy: session?.user?.email,
            sentType: "automatic",
            transactionId: client.id,
          }),
        });
        if (res.ok) ok++; else fail++;
      } catch { fail++; }
    }
    setSendingAll(false);
    toast.success(`Cobranças enviadas: ${ok} sucesso, ${fail} falha(s)`);
  };

  return (
    <ModulePage title="Gestão de Cobranças" description="Todas as cobranças da ADVBOX com filtros por período" icon={DollarSign}>
      <HowToUseCard
        title="Como usar — Recebíveis & Inadimplência"
        bullets={[
          "Acompanhe aqui quem está devendo: títulos em aberto, a vencer e vencidos.",
          "Use o filtro de período para focar no mês, trimestre ou ano que te interessa.",
          "Cores do status: verde = em dia, amarelo = a vencer, vermelho = inadimplente.",
          "Clique no cliente para abrir o histórico de cobrança e registrar contatos.",
        ]}
      />
      {isLoading && (
        <div className="flex items-center gap-2 mb-4 text-sm text-muted-foreground">
          <Loader2 className="w-4 h-4 animate-spin" /> Sincronizando com ADVBOX...
        </div>
      )}

      <FinancePeriodFilter period={period} onPeriodChange={setPeriod} customRange={customRange} onCustomRangeChange={setCustomRange} />

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <Card className="rounded-2xl shadow-sm">
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">Total no Período</p>
            <p className="text-2xl font-bold">{allIncome.length} títulos</p>
            <p className="text-xs text-muted-foreground mt-1">{fmt(allIncome.reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0))}</p>
          </CardContent>
        </Card>
        <Card className="rounded-2xl shadow-sm">
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">Recebidos</p>
            <p className="text-2xl font-bold text-green-600">{categorized.paid.length}</p>
            <p className="text-xs text-muted-foreground mt-1">{fmt(totalPaid)}</p>
          </CardContent>
        </Card>
        <Card className="rounded-2xl shadow-sm border-yellow-200 dark:border-yellow-800">
          <CardContent className="pt-6">
            <div className="flex items-center gap-2">
              <AlertTriangle className="text-yellow-600" size={16} />
              <p className="text-sm text-muted-foreground">Em Atraso</p>
            </div>
            <p className="text-2xl font-bold text-yellow-600">{categorized.overdue.length}</p>
            <p className="text-xs text-muted-foreground mt-1">{fmt(totalOverdue)}</p>
          </CardContent>
        </Card>
        <Card className="rounded-2xl shadow-sm">
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">Pendentes</p>
            <p className="text-2xl font-bold text-primary">{categorized.pending.length}</p>
            <p className="text-xs text-muted-foreground mt-1">{fmt(totalPending)}</p>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={16} />
          <Input placeholder="Buscar cliente..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos ({allIncome.length})</SelectItem>
            <SelectItem value="pago">Recebidos ({categorized.paid.length})</SelectItem>
            <SelectItem value="vencido">Vencidos ({categorized.overdue.length})</SelectItem>
            <SelectItem value="pendente">Pendentes ({categorized.pending.length})</SelectItem>
          </SelectContent>
        </Select>
        {categorized.overdue.length > 0 && (
          <Button variant="outline" size="sm" className="gap-1" onClick={sendAllCollections} disabled={sendingAll}>
            {sendingAll ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />}
            Cobrar Todos Vencidos
          </Button>
        )}
      </div>

      {/* Main Table */}
      <Card className="rounded-2xl shadow-sm">
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Cliente</TableHead>
                <TableHead>Descrição</TableHead>
                <TableHead>Vencimento</TableHead>
                <TableHead>Pagamento</TableHead>
                <TableHead>Dias Atraso</TableHead>
                <TableHead className="text-right">Valor</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Ação</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {displayed.length === 0 ? (
                <TableRow><TableCell colSpan={8} className="text-center py-8 text-muted-foreground">Nenhuma cobrança encontrada</TableCell></TableRow>
              ) : displayed.slice(0, 100).map((t: any) => {
                const status = getStatus(t);
                return (
                  <TableRow key={t.id}>
                    <TableCell className="font-medium text-sm">{t.name || t.responsible || "—"}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{t.description || t.category || "—"}</TableCell>
                    <TableCell className="text-sm">{t.date_due ? format(parseISO(t.date_due), "dd/MM/yyyy") : "—"}</TableCell>
                    <TableCell className="text-sm">{t.date_payment ? format(parseISO(t.date_payment), "dd/MM/yyyy") : "—"}</TableCell>
                    <TableCell className="text-sm font-mono text-orange-500">
                      {status === "vencido" && t.date_due ? daysOverdue(t.date_due) + "d" : "—"}
                    </TableCell>
                    <TableCell className="text-right font-mono">{fmt(Number(t.amount) || 0)}</TableCell>
                    <TableCell>{statusBadge(status)}</TableCell>
                    <TableCell className="text-right">
                      {status === "vencido" && (
                        <Button size="sm" variant="ghost" className="gap-1 text-xs" onClick={() => openCollectionDialog(t)}>
                          <MessageSquare className="w-3 h-3" /> Cobrar
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          {displayed.length > 100 && (
            <p className="text-xs text-center text-muted-foreground py-2">Mostrando 100 de {displayed.length}</p>
          )}
        </CardContent>
      </Card>

      {/* Collection Dialog */}
      <Dialog open={collectionDialog.open} onOpenChange={(o) => setCollectionDialog({ open: o })}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Send className="w-4 h-4" /> Enviar Cobrança</DialogTitle>
            <DialogDescription>Mensagem será enviada via WhatsApp.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div><p className="text-sm font-medium mb-1">Cliente</p><p className="text-sm text-muted-foreground">{collectionDialog.client?.name || "—"}</p></div>
            <div><p className="text-sm font-medium mb-1">Telefone</p><Input value={collectionDialog.client?.phone || collectionDialog.client?.telefone || ""} readOnly className="text-sm" /></div>
            <div><p className="text-sm font-medium mb-1">Mensagem</p><Textarea rows={6} value={collectionMsg} onChange={(e) => setCollectionMsg(e.target.value)} /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCollectionDialog({ open: false })}>Cancelar</Button>
            <Button onClick={sendCollection} disabled={sendingCollection} className="gap-1">
              {sendingCollection ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />}
              Enviar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ModulePage>
  );
}
