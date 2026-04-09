import { useState, useMemo } from "react";
import { Clock, Plus, Search, Pencil, Trash2, Loader2, AlertTriangle, Globe, Database } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import PrazoFormDialog from "@/components/juridico/PrazoFormDialog";
import { usePrazos } from "@/hooks/usePrazos";
import { useProcessos } from "@/hooks/useProcessos";
import { useUserRole } from "@/hooks/useUserRole";
import { useAdvboxAllHistory } from "@/hooks/useAdvbox";
import { differenceInDays, parseISO, format } from "date-fns";
import { ptBR } from "date-fns/locale";

const statusColors: Record<string, string> = {
  pendente: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300",
  cumprido: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300",
  perdido: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300",
};

const tipoColors: Record<string, string> = {
  judicial: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300",
  administrativo: "bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300",
  interno: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300",
};

function getDaysInfo(dataPrazo: string) {
  const days = differenceInDays(parseISO(dataPrazo), new Date());
  if (days < 0) return { text: `${Math.abs(days)}d atrasado`, color: "text-red-600 dark:text-red-400", urgent: true };
  if (days === 0) return { text: "Vence hoje!", color: "text-red-600 dark:text-red-400 font-bold", urgent: true };
  if (days <= 3) return { text: `${days}d restantes`, color: "text-orange-600 dark:text-orange-400", urgent: true };
  if (days <= 7) return { text: `${days}d restantes`, color: "text-yellow-600 dark:text-yellow-400", urgent: false };
  return { text: `${days}d restantes`, color: "text-muted-foreground", urgent: false };
}

export default function JuridicoPrazos() {
  const { data: prazos = [], isLoading, createPrazo, updatePrazo, deletePrazo } = usePrazos();
  const { data: processos = [] } = useProcessos();
  const { isAdmin } = useUserRole();
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [activeTab, setActiveTab] = useState("advbox");

  // ADVBOX history-based deadlines
  const { data: allHistory = [], isLoading: advboxLoading } = useAdvboxAllHistory();

  const advboxPrazos = useMemo(() => {
    return (allHistory as any[])
      .filter((h: any) => h.date_deadline)
      .sort((a: any, b: any) => (a.date_deadline || "").localeCompare(b.date_deadline || ""))
      .filter((h: any) => {
        if (!search) return true;
        const text = search.toLowerCase();
        return (h.task || "").toLowerCase().includes(text) ||
               (h.process_number || "").toLowerCase().includes(text) ||
               (h.responsible || "").toLowerCase().includes(text) ||
               (Array.isArray(h.customers) ? h.customers.map((c: any) => c.name || "").join(" ") : "").toLowerCase().includes(text);
      });
  }, [allHistory, search]);

  const filtered = useMemo(() => {
    return prazos.filter((p) => {
      const matchSearch = !search || p.titulo.toLowerCase().includes(search.toLowerCase());
      const matchStatus = filterStatus === "all" || p.status === filterStatus;
      return matchSearch && matchStatus;
    });
  }, [prazos, search, filterStatus]);

  const pendentes = prazos.filter((p) => p.status === "pendente").length;
  const urgentes = prazos.filter((p) => p.status === "pendente" && differenceInDays(parseISO(p.data_prazo), new Date()) <= 3).length;
  const advboxUrgentes = advboxPrazos.filter((p: any) => {
    const days = differenceInDays(parseISO(p.date_deadline), new Date());
    return days <= 3;
  }).length;

  const handleCreate = (values: any) => {
    createPrazo.mutate(values, { onSuccess: () => setFormOpen(false) });
  };

  const handleUpdate = (values: any) => {
    if (!editing) return;
    updatePrazo.mutate({ ...values, id: editing.id }, { onSuccess: () => setEditing(null) });
  };

  const getCustomerNames = (customers: any) => {
    if (!Array.isArray(customers)) return "—";
    return customers.map((c: any) => c.name || c.nome || "").filter(Boolean).join(", ") || "—";
  };

  return (
    <div className="space-y-6 max-w-[1400px]">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-3">
            <Clock className="w-7 h-7 text-primary" />
            Controle de Prazos
          </h1>
          <p className="text-sm text-muted-foreground mt-1">Prazos processuais e alertas automatizados</p>
        </div>
        <Button onClick={() => setFormOpen(true)}>
          <Plus className="w-4 h-4 mr-2" /> Novo Prazo
        </Button>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card><CardContent className="p-4 flex items-center gap-3">
          <div className="p-2 rounded-lg bg-primary/10"><Globe className="w-5 h-5 text-primary" /></div>
          <div><p className="text-2xl font-bold font-display">{advboxPrazos.length}</p><p className="text-xs text-muted-foreground">Prazos ADVBOX</p></div>
        </CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-3">
          <div className="p-2 rounded-lg bg-yellow-100 dark:bg-yellow-900/30"><Clock className="w-5 h-5 text-yellow-600" /></div>
          <div><p className="text-2xl font-bold font-display">{pendentes}</p><p className="text-xs text-muted-foreground">Prazos Locais Pendentes</p></div>
        </CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-3">
          <div className="p-2 rounded-lg bg-red-100 dark:bg-red-900/30"><AlertTriangle className="w-5 h-5 text-red-600" /></div>
          <div><p className="text-2xl font-bold font-display">{urgentes + advboxUrgentes}</p><p className="text-xs text-muted-foreground">Urgentes (≤ 3 dias)</p></div>
        </CardContent></Card>
      </div>

      {/* Search */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar prazos..." className="pl-9" />
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="advbox" className="flex items-center gap-1"><Globe className="w-4 h-4" /> ADVBOX ({advboxPrazos.length})</TabsTrigger>
          <TabsTrigger value="local" className="flex items-center gap-1"><Database className="w-4 h-4" /> Locais ({prazos.length})</TabsTrigger>
        </TabsList>

        {/* ADVBOX Tab */}
        <TabsContent value="advbox">
          {advboxLoading ? (
            <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>
          ) : advboxPrazos.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
              <Clock size={48} className="mb-4 opacity-30" />
              <p className="text-lg font-medium">Nenhum prazo encontrado no ADVBOX</p>
            </div>
          ) : (
            <Card className="mt-4">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Prazo</TableHead>
                    <TableHead>Tarefa</TableHead>
                    <TableHead>Processo</TableHead>
                    <TableHead>Responsável</TableHead>
                    <TableHead>Cliente</TableHead>
                    <TableHead>Observações</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {advboxPrazos.map((p: any, idx: number) => {
                    const days = differenceInDays(parseISO(p.date_deadline), new Date());
                    const isOverdue = days < 0;
                    const isUrgent = days >= 0 && days <= 3;
                    return (
                      <TableRow key={`${p._lawsuit_id}-${p.id || idx}`} className={isOverdue ? "bg-destructive/5" : isUrgent ? "bg-yellow-50 dark:bg-yellow-900/10" : ""}>
                        <TableCell className="font-mono text-sm whitespace-nowrap">
                          <div className="flex flex-col">
                            <span className={isOverdue ? "text-destructive font-bold" : isUrgent ? "text-orange-600 font-semibold" : ""}>
                              {format(parseISO(p.date_deadline), "dd/MM/yyyy")}
                            </span>
                            <span className={`text-xs ${isOverdue ? "text-destructive" : isUrgent ? "text-orange-500" : "text-muted-foreground"}`}>
                              {isOverdue ? `${Math.abs(days)}d atrasado` : days === 0 ? "Vence hoje!" : `${days}d restantes`}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="text-sm font-medium max-w-[250px] truncate">{p.task || "Tarefa"}</TableCell>
                        <TableCell className="font-mono text-xs">{p.process_number || "—"}</TableCell>
                        <TableCell className="text-xs">{p.responsible || "—"}</TableCell>
                        <TableCell className="text-xs">{getCustomerNames(p.customers)}</TableCell>
                        <TableCell className="text-xs max-w-[200px] truncate">{p.comments || "—"}</TableCell>
                        <TableCell>
                          {isOverdue ? (
                            <Badge variant="destructive" className="text-xs">Atrasado</Badge>
                          ) : isUrgent ? (
                            <Badge className="bg-orange-100 text-orange-800 text-xs">Urgente</Badge>
                          ) : (
                            <Badge variant="secondary" className="text-xs">No prazo</Badge>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </Card>
          )}
        </TabsContent>

        {/* Local Tab */}
        <TabsContent value="local">
          <div className="flex gap-3 mb-4 mt-4">
            <Select value={filterStatus} onValueChange={setFilterStatus}>
              <SelectTrigger className="w-[170px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                <SelectItem value="pendente">Pendentes</SelectItem>
                <SelectItem value="cumprido">Cumpridos</SelectItem>
                <SelectItem value="perdido">Perdidos</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {isLoading ? (
            <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
              <Clock size={48} className="mb-4 opacity-30" />
              <p className="text-lg font-medium">Nenhum prazo encontrado</p>
            </div>
          ) : (
            <div className="space-y-2">
              {filtered.map((p) => {
                const daysInfo = p.status === "pendente" ? getDaysInfo(p.data_prazo) : null;
                return (
                  <Card key={p.id} className={`transition-all ${p.status === "cumprido" ? "opacity-60" : ""} ${daysInfo?.urgent ? "border-red-200 dark:border-red-800" : ""}`}>
                    <CardContent className="p-4 flex items-center gap-4">
                      <div className="flex flex-col items-center shrink-0 w-14">
                        <span className="text-2xl font-bold font-display">{format(parseISO(p.data_prazo), "dd")}</span>
                        <span className="text-[10px] uppercase text-muted-foreground">{format(parseISO(p.data_prazo), "MMM", { locale: ptBR })}</span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-medium text-sm">{p.titulo}</span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${statusColors[p.status]}`}>{p.status === "pendente" ? "Pendente" : p.status === "cumprido" ? "Cumprido" : "Perdido"}</span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${tipoColors[p.tipo_prazo]}`}>{p.tipo_prazo === "judicial" ? "Judicial" : p.tipo_prazo === "administrativo" ? "Administrativo" : "Interno"}</span>
                        </div>
                        <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                          {p.processo && <span>📁 {p.processo.numero_processo}</span>}
                          {daysInfo && <span className={daysInfo.color}>{daysInfo.text}</span>}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setEditing(p)}><Pencil className="w-4 h-4" /></Button>
                        {isAdmin && (
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive"><Trash2 className="w-4 h-4" /></Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>Excluir Prazo</AlertDialogTitle>
                                <AlertDialogDescription>Deseja excluir "{p.titulo}"?</AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                                <AlertDialogAction onClick={() => deletePrazo.mutate(p.id)} className="bg-destructive text-destructive-foreground">Excluir</AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>

      <PrazoFormDialog open={formOpen} onOpenChange={setFormOpen} onSubmit={handleCreate} isLoading={createPrazo.isPending} processos={processos} />
      {editing && <PrazoFormDialog open={!!editing} onOpenChange={() => setEditing(null)} onSubmit={handleUpdate} isLoading={updatePrazo.isPending} initialData={editing} processos={processos} />}
    </div>
  );
}
