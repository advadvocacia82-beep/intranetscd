import { useState, useMemo } from "react";
import { ClipboardList, Loader2, Search, Plus, CheckCircle2, Circle, AlertTriangle, Star, RefreshCw, Send, Users, BarChart3, Phone, Edit2, Save, X, Filter, Download, Printer, Database } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
// useAdvboxPosts mantido só para criação (POST). Leitura agora vem do local persistido.
import { useAdvboxCreatePost, useAdvboxSettings } from "@/hooks/useAdvbox";
import { useMeuColaborador } from "@/hooks/useTarefasDados";
import { isColaboradorValido } from "@/hooks/useColaboradoresAdvbox";
import { useAdvboxTasksLocal, useAdvboxSync } from "@/hooks/useAdvboxLocal";
import { mapAdvboxTask } from "@/lib/advboxLocalAdapter";
import { usePersistedFilters } from "@/hooks/usePersistedFilters";
import { KPICard } from "@/components/advbox/KPICard";
import { ProcessoStatusBadge } from "@/components/advbox/ProcessoStatusBadge";
import { TableSkeleton, KPISkeleton } from "@/components/advbox/AdvboxSkeletons";
import { EmptyState } from "@/components/advbox/EmptyState";
import { useColaboradoresAdvbox, useSyncColaboradoresAdvbox, useUpdateColaborador } from "@/hooks/useColaboradoresAdvbox";
import { useEnviarTarefaWhatsapp } from "@/hooks/useTarefaWhatsapp";
import TarefaDetalheDrawer from "@/components/juridico/TarefaDetalheDrawer";
import { exportToCSV, exportToPDF, type ExportColumn } from "@/lib/export-utils";
import { toast } from "sonner";
import { isPastSaoPaulo } from "@/lib/dateUtils";
import { PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, CartesianGrid, ResponsiveContainer, Legend, Tooltip as RechartsTooltip } from "recharts";
import { BIChartTooltip } from "@/components/advbox/BIChartTooltip";

const exportColumns: ExportColumn[] = [
  { key: "title", label: "Tarefa", format: (v, r) => v || r.task_type_name || "Tarefa" },
  { key: "customers_display", label: "Cliente", format: (v, r) => {
    if (v) return v;
    const customers = r.customers || r.customer;
    if (Array.isArray(customers)) return customers.map((c: any) => c.name || c.customer_name || "").join(", ");
    return typeof customers === "string" ? customers : "—";
  }},
  { key: "process_number", label: "Nº Processo" },
  { key: "users", label: "Responsável(eis)", format: (v) => Array.isArray(v) ? v.map((u: any) => u.name || u.user_name).join(", ") : "—" },
  { key: "done", label: "Status", format: (v, r) => {
    if (v) return "Concluída";
    // Bug TZ corrigido: usar isPastSaoPaulo (america/sao_paulo) em vez de
    // comparação direta com new Date() (que mistura UTC com local).
    if (r.deadline && isPastSaoPaulo(r.deadline)) return "Atrasada";
    return "Pendente";
  }},
  { key: "deadline", label: "Prazo" },
  { key: "comments", label: "Observações", format: (v) => v || "—" },
];

const PIE_COLORS = ["hsl(var(--primary))", "hsl(var(--muted-foreground))", "hsl(0 84% 60%)"];

export default function AdvboxTarefas() {
  const [activeTab, setActiveTab] = useState("tarefas");

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-3">
            <ClipboardList className="w-7 h-7 text-primary" />
            Tarefas ADVBOX
            <Badge variant="outline" className="text-[10px] gap-1 font-normal text-muted-foreground border-muted-foreground/30">
              <Database className="w-3 h-3" /> via ADVBox
            </Badge>
          </h1>
          <p className="text-sm text-muted-foreground mt-1">Gerencie tarefas, colaboradores e produtividade</p>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="tarefas" className="flex items-center gap-1"><ClipboardList className="w-4 h-4" /> Tarefas</TabsTrigger>
          <TabsTrigger value="colaboradores" className="flex items-center gap-1"><Users className="w-4 h-4" /> Colaboradores</TabsTrigger>
          <TabsTrigger value="produtividade" className="flex items-center gap-1"><BarChart3 className="w-4 h-4" /> Produtividade</TabsTrigger>
        </TabsList>

        <TabsContent value="tarefas"><TarefasTab /></TabsContent>
        <TabsContent value="colaboradores"><ColaboradoresTab /></TabsContent>
        <TabsContent value="produtividade"><ProdutividadeTab /></TabsContent>
      </Tabs>
    </div>
  );
}

/* ==================== TAREFAS TAB ==================== */
function TarefasTab() {
  // Filtros persistidos por tela (V16)
  const { filters, setFilters } = usePersistedFilters("advbox-tarefas", {
    page: 0,
    statusFilter: "all" as "all" | "done" | "pending",
    prioFilter: "all" as "all" | "urgent" | "important" | "overdue",
    searchText: "",
    colabFilter: "all",
  });
  const { page, statusFilter, prioFilter, searchText, colabFilter } = filters;
  const [showCreate, setShowCreate] = useState(false);
  const [selectedTarefa, setSelectedTarefa] = useState<any>(null);
  const { data: colabs = [] } = useColaboradoresAdvbox();
  const enviarWpp = useEnviarTarefaWhatsapp();
  const sync = useAdvboxSync();

  // Lê tarefas do banco local (sincronizado pela edge function)
  const taskParams: any = { page, pageSize: 50 };
  if (statusFilter === "done") taskParams.done = true;
  if (statusFilter === "pending") taskParams.done = false;

  const { data, isLoading, error, refetch } = useAdvboxTasksLocal(taskParams);
  const rawRows = data?.data ?? [];
  const totalCount = data?.total ?? 0;
  // Normaliza para o shape antigo (legado) usando o adapter
  const posts: any[] = useMemo(() => rawRows.map(mapAdvboxTask), [rawRows]);

  // KPIs (sobre a página corrente — paginação 50/pg, V16)
  const kpis = useMemo(() => {
    const total = posts.length;
    const concluidas = posts.filter((p) => p.done).length;
    const atrasadas = posts.filter((p) => !p.done && isPastSaoPaulo(p.deadline)).length;
    const urgentes = posts.filter((p) => p.urgent && !p.done).length;
    return { total, concluidas, atrasadas, urgentes };
  }, [posts]);

  // Lista de colaboradores observada nas tarefas atuais
  const colabNames = useMemo(() => {
    const names = new Set<string>();
    posts.forEach((p: any) => {
      if (Array.isArray(p.users)) p.users.forEach((u: any) => names.add(u.name || u.user_name || ""));
    });
    return Array.from(names).filter(Boolean).sort();
  }, [posts]);

  const filtered = posts.filter((p: any) => {
    if (searchText.trim()) {
      const text = searchText.toLowerCase();
      const users = Array.isArray(p.users) ? p.users.map((u: any) => (u.name || u.user_name || "").toLowerCase()).join(" ") : "";
      if (!(p.title || p.task_type_name || "").toLowerCase().includes(text) &&
          !(p.process_number || "").toLowerCase().includes(text) &&
          !users.includes(text)) return false;
    }
    if (colabFilter !== "all") {
      const users = Array.isArray(p.users) ? p.users : [];
      if (!users.some((u: any) => (u.name || u.user_name) === colabFilter)) return false;
    }
    if (prioFilter === "urgent" && !p.urgent) return false;
    if (prioFilter === "important" && !p.important) return false;
    if (prioFilter === "overdue" && !(p.deadline && !p.done && isPastSaoPaulo(p.deadline))) return false;
    return true;
  });

  const getColabForUser = (u: any) => colabs.find((c) => c.advbox_user_id === (u?.id || u?.user_id));

  const handleQuickWhatsapp = (tarefa: any) => {
    const users = Array.isArray(tarefa.users) ? tarefa.users : [];
    const firstWithWpp = users.map(getColabForUser).find((c) => c?.whatsapp);
    if (!firstWithWpp || !firstWithWpp.whatsapp) {
      toast.error("Nenhum responsável com WhatsApp cadastrado");
      return;
    }
    const msg = `📋 *Tarefa:* ${tarefa.title || tarefa.task_type_name || "Tarefa"}\n*Processo:* ${tarefa.process_number || "N/A"}\n*Prazo:* ${tarefa.deadline || "Sem prazo"}`;
    enviarWpp.mutate({ advboxPostId: tarefa.id, colaboradorId: firstWithWpp.id, whatsapp: firstWithWpp.whatsapp, mensagem: msg });
  };

  return (
    <>
      {/* KPIs (V16) */}
      {isLoading ? (
        <div className="mt-4"><KPISkeleton count={4} /></div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-4">
          <KPICard label="Total (página)" value={kpis.total} />
          <KPICard label="Concluídas" value={kpis.concluidas} />
          <KPICard label="Atrasadas" value={kpis.atrasadas} />
          <KPICard label="Urgentes pendentes" value={kpis.urgentes} />
        </div>
      )}

      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mt-4">
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => exportToCSV(filtered, exportColumns, "tarefas-advbox")} disabled={filtered.length === 0}>
            <Download className="w-4 h-4 mr-1.5" /> Excel
          </Button>
          <Button variant="outline" size="sm" onClick={() => exportToPDF(filtered, exportColumns, "Tarefas ADVBOX")} disabled={filtered.length === 0}>
            <Printer className="w-4 h-4 mr-1.5" /> PDF
          </Button>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => { sync.mutate("advbox-tasks-sync"); toast.info("Sincronizando tarefas com ADVBox..."); }} disabled={sync.isPending}>
            <RefreshCw className={`w-4 h-4 mr-1 ${sync.isPending ? "animate-spin" : ""}`} /> Sincronizar
          </Button>
          <Button size="sm" onClick={() => setShowCreate(true)}><Plus className="w-4 h-4 mr-1" />Nova Tarefa</Button>
        </div>
      </div>

      {/* Filters (persistidos via usePersistedFilters) */}
      <Card className="mt-3">
        <CardContent className="p-3">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input className="pl-9" placeholder="Buscar tarefa, processo ou responsável..." value={searchText} onChange={(e) => setFilters({ searchText: e.target.value })} />
            </div>
            <Select value={statusFilter} onValueChange={(v) => setFilters({ statusFilter: v as any, page: 0 })}>
              <SelectTrigger className="w-[150px]"><Filter className="w-3.5 h-3.5 mr-1.5" /><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas</SelectItem>
                <SelectItem value="pending">Pendentes</SelectItem>
                <SelectItem value="done">Concluídas</SelectItem>
              </SelectContent>
            </Select>
            <Select value={prioFilter} onValueChange={(v) => setFilters({ prioFilter: v as any })}>
              <SelectTrigger className="w-[150px]"><Star className="w-3.5 h-3.5 mr-1.5" /><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas prioridades</SelectItem>
                <SelectItem value="urgent">Urgentes</SelectItem>
                <SelectItem value="important">Importantes</SelectItem>
                <SelectItem value="overdue">Atrasadas</SelectItem>
              </SelectContent>
            </Select>
            <Select value={colabFilter} onValueChange={(v) => setFilters({ colabFilter: v })}>
              <SelectTrigger className="w-[180px]"><Users className="w-3.5 h-3.5 mr-1.5" /><SelectValue placeholder="Colaborador" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos colaboradores</SelectItem>
                {colabNames.map((name) => (
                  <SelectItem key={name} value={name}>{name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>


      <Card className="mt-4">
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-4"><TableSkeleton rows={8} cols={8} /></div>
          ) : error ? (
            <EmptyState icon={AlertTriangle} title="Erro ao carregar tarefas" subtitle={(error as Error).message} onRetry={() => refetch()} />
          ) : filtered.length === 0 ? (
            <EmptyState icon={ClipboardList} title="Nenhuma tarefa encontrada" subtitle="Ajuste os filtros ou rode uma sincronização com o ADVBox." />
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-10">Status</TableHead>
                    <TableHead>Tarefa</TableHead>
                    <TableHead>Processo</TableHead>
                    <TableHead>Responsável(eis)</TableHead>
                    <TableHead>Início</TableHead>
                    <TableHead>Prazo</TableHead>
                    <TableHead>Flags</TableHead>
                    <TableHead className="w-24">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((p: any) => {
                    const users = Array.isArray(p.users) ? p.users : [];
                    const isOverdue = p.deadline && !p.done && isPastSaoPaulo(p.deadline);
                    return (
                      <TableRow key={p.id} className={isOverdue ? "bg-destructive/5" : ""}>
                        <TableCell>
                          {p.done ? <CheckCircle2 className="w-4 h-4 text-emerald-500" /> : <Circle className="w-4 h-4 text-muted-foreground" />}
                        </TableCell>
                        <TableCell className="text-sm font-medium max-w-[200px] truncate">{p.title || p.task_type_name || "Tarefa"}</TableCell>
                        <TableCell className="font-mono text-xs">{p.process_number || "—"}</TableCell>
                        <TableCell className="text-xs">
                          <div className="flex flex-wrap gap-1">
                            {users.slice(0, 2).map((u: any, i: number) => {
                              const c = getColabForUser(u);
                              return (
                                <Badge key={i} variant={u.done ? "default" : "outline"} className="text-xs">
                                  {u.name || u.user_name}{c?.whatsapp ? " 📱" : ""}
                                </Badge>
                              );
                            })}
                            {users.length > 2 && <Badge variant="secondary" className="text-xs">+{users.length - 2}</Badge>}
                          </div>
                        </TableCell>
                        <TableCell className="text-xs whitespace-nowrap">{p.date_start || "—"}</TableCell>
                        <TableCell className={`text-xs whitespace-nowrap ${isOverdue ? "text-destructive font-semibold" : ""}`}>
                          {p.deadline || p.date_end || "—"}{isOverdue && " ⚠️"}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1.5">
                            {/* Badge de status (V16) */}
                            <ProcessoStatusBadge status={p.done ? "Concluída" : isOverdue ? "Atrasada" : "Em andamento"} />
                            {p.urgent && <AlertTriangle className="w-3.5 h-3.5 text-red-500" />}
                            {p.important && <Star className="w-3.5 h-3.5 text-amber-500" />}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex gap-1">
                            <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setSelectedTarefa(p)} title="Detalhes">
                              <Search className="w-3.5 h-3.5" />
                            </Button>
                            <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => handleQuickWhatsapp(p)} disabled={enviarWpp.isPending} title="Enviar WhatsApp">
                              <Send className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              {/* Paginação 50/pg server-side */}
              <div className="flex items-center justify-between px-4 py-3 border-t">
                <span className="text-xs text-muted-foreground">
                  {totalCount} tarefa(s) — página {page + 1} de {Math.max(1, Math.ceil(totalCount / 50))}
                </span>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" disabled={page === 0} onClick={() => setFilters({ page: Math.max(0, page - 1) })}>Anterior</Button>
                  <Button size="sm" variant="outline" disabled={(page + 1) * 50 >= totalCount} onClick={() => setFilters({ page: page + 1 })}>Próximo</Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <TarefaDetalheDrawer open={!!selectedTarefa} onClose={() => setSelectedTarefa(null)} tarefa={selectedTarefa} colaboradores={colabs} />
      <CreateTaskDialog open={showCreate} onClose={() => setShowCreate(false)} />
    </>
  );
}

/* ==================== COLABORADORES TAB ==================== */
function ColaboradoresTab() {
  const { data: colabs = [], isLoading } = useColaboradoresAdvbox();
  const syncMutation = useSyncColaboradoresAdvbox();
  const updateColab = useUpdateColaborador();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({ whatsapp: "", setor: "", cargo: "" });

  const startEdit = (c: any) => {
    setEditingId(c.id);
    setEditForm({ whatsapp: c.whatsapp || "", setor: c.setor || "", cargo: c.cargo || "" });
  };

  const saveEdit = (id: string) => {
    updateColab.mutate({ id, ...editForm }, { onSuccess: () => setEditingId(null) });
  };

  return (
    <div className="space-y-4 mt-4">
      <div className="flex justify-between items-center">
        <p className="text-sm text-muted-foreground">{colabs.length} colaborador(es) cadastrados</p>
        <Button variant="outline" size="sm" onClick={() => syncMutation.mutate()} disabled={syncMutation.isPending}>
          {syncMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <RefreshCw className="w-4 h-4 mr-1" />}
          Sincronizar com ADVBOX
        </Button>
      </div>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin" /></div>
          ) : colabs.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground text-sm">
              <Users className="w-10 h-10 mx-auto mb-2 opacity-30" />
              Nenhum colaborador. Clique em "Sincronizar com ADVBOX" para importar.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nome</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>WhatsApp</TableHead>
                  <TableHead>Setor</TableHead>
                  <TableHead>Cargo</TableHead>
                  <TableHead>Ativo</TableHead>
                  <TableHead>Alertas</TableHead>
                  <TableHead className="w-16">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {colabs.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="font-medium text-sm">{c.nome || "—"}</TableCell>
                    <TableCell className="text-xs">{c.email || "—"}</TableCell>
                    <TableCell>
                      {editingId === c.id ? (
                        <Input className="h-8 w-36" value={editForm.whatsapp} onChange={(e) => setEditForm((f) => ({ ...f, whatsapp: e.target.value }))} placeholder="5511999999999" />
                      ) : (
                        <div className="flex items-center gap-1 text-xs">
                          {c.whatsapp ? <><Phone className="w-3 h-3 text-emerald-500" />{c.whatsapp}</> : <span className="text-muted-foreground">—</span>}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      {editingId === c.id ? (
                        <Input className="h-8 w-28" value={editForm.setor} onChange={(e) => setEditForm((f) => ({ ...f, setor: e.target.value }))} />
                      ) : <span className="text-xs">{c.setor || "—"}</span>}
                    </TableCell>
                    <TableCell>
                      {editingId === c.id ? (
                        <Input className="h-8 w-28" value={editForm.cargo} onChange={(e) => setEditForm((f) => ({ ...f, cargo: e.target.value }))} />
                      ) : <span className="text-xs">{c.cargo || "—"}</span>}
                    </TableCell>
                    <TableCell>
                      <Switch checked={c.ativo} onCheckedChange={(v) => updateColab.mutate({ id: c.id, ativo: v })} />
                    </TableCell>
                    <TableCell>
                      <Switch checked={c.receber_alertas} onCheckedChange={(v) => updateColab.mutate({ id: c.id, receber_alertas: v })} />
                    </TableCell>
                    <TableCell>
                      {editingId === c.id ? (
                        <div className="flex gap-1">
                          <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => saveEdit(c.id)}><Save className="w-3.5 h-3.5" /></Button>
                          <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setEditingId(null)}><X className="w-3.5 h-3.5" /></Button>
                        </div>
                      ) : (
                        <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => startEdit(c)}><Edit2 className="w-3.5 h-3.5" /></Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

/* ==================== PRODUTIVIDADE TAB ==================== */
function ProdutividadeTab() {
  // Lê do banco local (paginação grande para amostragem)
  const { data: postsData, isLoading } = useAdvboxTasksLocal({ pageSize: 500, page: 0 });
  const rawRows = postsData?.data ?? [];
  const posts: any[] = useMemo(() => rawRows.map(mapAdvboxTask), [rawRows]);
  const { data: colabs = [] } = useColaboradoresAdvbox();

  const stats = useMemo(() => {
    const total = posts.length;
    const concluidas = posts.filter((p) => p.done).length;
    const pendentes = total - concluidas;
    const atrasadas = posts.filter((p) => !p.done && isPastSaoPaulo(p.deadline)).length;
    const pctNoPrazo = total > 0 ? Math.round(((concluidas) / total) * 100) : 0;

    // By collaborator
    const byColab: Record<string, { nome: string; total: number; done: number }> = {};
    posts.forEach((p) => {
      const users = Array.isArray(p.users) ? p.users : [];
      users.forEach((u: any) => {
        const name = u.name || u.user_name || "Desconhecido";
        if (!byColab[name]) byColab[name] = { nome: name, total: 0, done: 0 };
        byColab[name].total++;
        if (u.done || p.done) byColab[name].done++;
      });
    });

    const ranking = Object.values(byColab).sort((a, b) => b.done - a.done);

    return { total, concluidas, pendentes, atrasadas, pctNoPrazo, ranking };
  }, [posts]);

  const pieData = [
    { name: "Concluídas", value: stats.concluidas },
    { name: "Pendentes", value: stats.pendentes - stats.atrasadas },
    { name: "Atrasadas", value: stats.atrasadas },
  ].filter((d) => d.value > 0);

  const barData = stats.ranking.slice(0, 10).map((r) => ({
    name: r.nome.split(" ")[0],
    Concluídas: r.done,
    Pendentes: r.total - r.done,
  }));

  const prodExportCols: ExportColumn[] = [
    { key: "nome", label: "Colaborador" },
    { key: "total", label: "Total" },
    { key: "done", label: "Concluídas" },
    { key: "pct", label: "% Conclusão", format: (_, r) => `${r.total > 0 ? Math.round((r.done / r.total) * 100) : 0}%` },
  ];

  if (isLoading) return <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin" /></div>;

  return (
    <div className="space-y-6 mt-4">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        {[
          { label: "Total", value: stats.total, color: "text-foreground" },
          { label: "Concluídas", value: stats.concluidas, color: "text-emerald-500" },
          { label: "Pendentes", value: stats.pendentes, color: "text-amber-500" },
          { label: "Atrasadas", value: stats.atrasadas, color: "text-destructive" },
          { label: "% Conclusão", value: `${stats.pctNoPrazo}%`, color: "text-primary" },
        ].map((kpi) => (
          <Card key={kpi.label}>
            <CardContent className="p-4 text-center">
              <p className="text-xs text-muted-foreground">{kpi.label}</p>
              <p className={`text-2xl font-bold ${kpi.color}`}>{kpi.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Charts */}
      <div className="grid md:grid-cols-2 gap-6">
        <Card>
          <CardHeader><CardTitle className="text-sm">Tarefas por Status</CardTitle></CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={250}>
              <PieChart>
                <Pie data={pieData} cx="50%" cy="50%" innerRadius={50} outerRadius={90} dataKey="value" label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}>
                  {pieData.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                </Pie>
                <RechartsTooltip content={<BIChartTooltip />} />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-sm">Tarefas por Colaborador (Top 10)</CardTitle></CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={barData} layout="vertical" margin={{ left: 10 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis type="number" />
                <YAxis type="category" dataKey="name" width={80} tick={{ fontSize: 11 }} />
                <RechartsTooltip content={<BIChartTooltip />} />
                <Legend />
                <Bar dataKey="Concluídas" fill="hsl(var(--primary))" stackId="a" />
                <Bar dataKey="Pendentes" fill="hsl(var(--muted-foreground))" stackId="a" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Ranking */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-sm">Ranking de Produtividade</CardTitle>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => exportToCSV(stats.ranking.map((r) => ({ ...r, pct: "" })), prodExportCols, "produtividade-tarefas")}><Download className="w-4 h-4 mr-1" />Excel</Button>
            <Button size="sm" variant="outline" onClick={() => exportToPDF(stats.ranking.map((r) => ({ ...r, pct: "" })), prodExportCols, "Produtividade de Tarefas")}><Printer className="w-4 h-4 mr-1" />PDF</Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>#</TableHead>
                <TableHead>Colaborador</TableHead>
                <TableHead className="text-center">Total</TableHead>
                <TableHead className="text-center">Concluídas</TableHead>
                <TableHead className="text-center">Pendentes</TableHead>
                <TableHead className="text-center">% Conclusão</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {stats.ranking.map((r, i) => (
                <TableRow key={r.nome}>
                  <TableCell className="font-mono text-xs">{i + 1}</TableCell>
                  <TableCell className="font-medium text-sm">{r.nome}</TableCell>
                  <TableCell className="text-center text-sm">{r.total}</TableCell>
                  <TableCell className="text-center text-sm text-emerald-500">{r.done}</TableCell>
                  <TableCell className="text-center text-sm text-amber-500">{r.total - r.done}</TableCell>
                  <TableCell className="text-center text-sm font-semibold">{r.total > 0 ? Math.round((r.done / r.total) * 100) : 0}%</TableCell>
                </TableRow>
              ))}
              {stats.ranking.length === 0 && (
                <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-8">Sem dados</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

/* ==================== CREATE TASK DIALOG ==================== */
/** Corpo do POST /posts conforme a documentação oficial do ADVBox (nomes exatos dos campos). */
export function corpoNovaTarefa(f: {
  de: number; responsaveis: number[]; task_type_id: string; lawsuit_id: string; date_start: string; time_start?: string;
  date_end?: string; time_end?: string; deadline?: string; location?: string; notes?: string; urgent?: boolean; important?: boolean;
}) {
  return {
    from: String(f.de),
    guests: f.responsaveis,
    tasks_id: String(f.task_type_id),
    lawsuits_id: String(f.lawsuit_id).trim(),
    start_date: f.date_start,
    ...(f.time_start ? { start_time: f.time_start } : {}),
    ...(f.date_end ? { end_date: f.date_end } : {}),
    // o ADVBox ignora a hora de término sem a data de término
    ...(f.date_end && f.time_end ? { end_time: f.time_end } : {}),
    ...(f.deadline ? { date_deadline: f.deadline } : {}),
    ...(f.location?.trim() ? { local: f.location.trim() } : {}),
    ...(f.notes?.trim() ? { comments: f.notes.trim() } : {}),
    urgent: !!f.urgent,
    important: !!f.important,
  };
}

function CreateTaskDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data: settings } = useAdvboxSettings();
  const createPost = useAdvboxCreatePost();
  const { meu, colaboradores } = useMeuColaborador();
  const pessoas = colaboradores.filter((c) => isColaboradorValido(c) && c.advbox_user_id);

  const [form, setForm] = useState({
    task_type_id: "", lawsuit_id: "", date_start: "", time_start: "", date_end: "", time_end: "", deadline: "", location: "", notes: "", urgent: false, important: false,
  });
  const [responsaveis, setResponsaveis] = useState<number[] | null>(null);
  const meuId = meu?.advbox_user_id ? Number(meu.advbox_user_id) : null;
  // por padrão a tarefa é para quem está criando
  const escolhidos = responsaveis ?? (meuId ? [meuId] : []);

  const taskTypes: any[] = settings?.tasks || settings?.data?.tasks || [];

  const handleSubmit = () => {
    if (!meuId) { toast.error("Seu usuário não está vinculado a um colaborador do ADVBox (o ADVBox exige quem cria a tarefa)."); return; }
    if (!form.task_type_id) { toast.error("Selecione o tipo de tarefa"); return; }
    if (!/^\d+$/.test(form.lawsuit_id.trim())) { toast.error("Informe o ID do processo (o ADVBox só cria tarefa dentro de um processo)"); return; }
    if (!form.date_start) { toast.error("Informe a data de início"); return; }
    if (!escolhidos.length) { toast.error("Escolha ao menos um responsável"); return; }
    createPost.mutate(
      corpoNovaTarefa({ ...form, de: meuId, responsaveis: escolhidos }),
      {
        onSuccess: () => { toast.success("Tarefa criada no ADVBox!"); onClose(); },
        onError: (e) => toast.error(/already exists|duplicate/i.test(e.message)
          ? "O ADVBox recusou: já existe uma tarefa desse tipo, nesse processo, nessa data."
          : e.message),
      }
    );
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Nova Tarefa ADVBOX</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <div>
            <Label>Tipo de Tarefa *</Label>
            <Select value={form.task_type_id} onValueChange={(v) => setForm((f) => ({ ...f, task_type_id: v }))}>
              <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
              <SelectContent>
                {taskTypes.map((t: any) => <SelectItem key={t.id} value={String(t.id)}>{t.task || t.name || t.title}</SelectItem>)}
                {taskTypes.length === 0 && <SelectItem value="__loading__" disabled>Carregando...</SelectItem>}
              </SelectContent>
            </Select>
          </div>
          <div><Label>ID do Processo no ADVBox *</Label><Input placeholder="Ex: 12345" value={form.lawsuit_id} onChange={(e) => setForm((f) => ({ ...f, lawsuit_id: e.target.value }))} /></div>
          <div>
            <Label>Responsáveis *</Label>
            <div className="mt-1 grid max-h-32 grid-cols-1 gap-1 overflow-y-auto rounded-md border border-border p-2 sm:grid-cols-2">
              {pessoas.map((c) => {
                const id = Number(c.advbox_user_id);
                return (
                  <label key={c.id} className="flex items-center gap-2 text-sm">
                    <Checkbox checked={escolhidos.includes(id)} onCheckedChange={(v) => setResponsaveis(v ? [...escolhidos, id] : escolhidos.filter((x) => x !== id))} />
                    {c.nome}
                  </label>
                );
              })}
              {pessoas.length === 0 && <span className="text-xs text-muted-foreground">Nenhum colaborador vinculado ao ADVBox.</span>}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Data Início *</Label><Input type="date" value={form.date_start} onChange={(e) => setForm((f) => ({ ...f, date_start: e.target.value }))} /></div>
            <div><Label>Hora Início</Label><Input type="time" value={form.time_start} onChange={(e) => setForm((f) => ({ ...f, time_start: e.target.value }))} /></div>
            <div><Label>Data Fim</Label><Input type="date" value={form.date_end} onChange={(e) => setForm((f) => ({ ...f, date_end: e.target.value }))} /></div>
            <div><Label>Hora Fim</Label><Input type="time" value={form.time_end} onChange={(e) => setForm((f) => ({ ...f, time_end: e.target.value }))} /></div>
          </div>
          <div><Label>Prazo</Label><Input type="date" value={form.deadline} onChange={(e) => setForm((f) => ({ ...f, deadline: e.target.value }))} /></div>
          <div><Label>Local</Label><Input value={form.location} onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))} /></div>
          <div><Label>Observações</Label><Textarea value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} /></div>
          <div className="flex gap-6">
            <label className="flex items-center gap-2 text-sm"><Checkbox checked={form.urgent} onCheckedChange={(v) => setForm((f) => ({ ...f, urgent: !!v }))} />Urgente</label>
            <label className="flex items-center gap-2 text-sm"><Checkbox checked={form.important} onCheckedChange={(v) => setForm((f) => ({ ...f, important: !!v }))} />Importante</label>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>Cancelar</Button>
            <Button onClick={handleSubmit} disabled={createPost.isPending}>
              {createPost.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : null}Criar Tarefa
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
