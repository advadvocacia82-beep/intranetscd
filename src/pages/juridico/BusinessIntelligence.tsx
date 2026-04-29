import { useMemo, useState } from "react";
import { BarChart3, Database, Filter, RefreshCw, ExternalLink, Briefcase, Clock, DollarSign, TrendingUp, Award } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import {
  ResponsiveContainer,
  BarChart, Bar,
  PieChart, Pie, Cell,
  LineChart, Line,
  XAxis, YAxis, CartesianGrid, Legend, Tooltip as RechartsTooltip,
} from "recharts";
import { useAdvboxBI, useAdvboxSync } from "@/hooks/useAdvboxLocal";
import { usePersistedFilters } from "@/hooks/usePersistedFilters";
import { KPICard } from "@/components/advbox/KPICard";
import { DrillDownModal } from "@/components/advbox/DrillDownModal";
import { BIChartTooltip } from "@/components/advbox/BIChartTooltip";
import { KPISkeleton, ChartSkeleton } from "@/components/advbox/AdvboxSkeletons";
import { EmptyState } from "@/components/advbox/EmptyState";
import { isPastSaoPaulo } from "@/lib/dateUtils";
import { toast } from "sonner";

// Paleta monotônica fintech (V16) — uma cor primária e tons frios neutros
const COLORS = ["hsl(var(--primary))", "hsl(var(--muted-foreground))", "hsl(217 91% 60%)", "hsl(160 60% 45%)", "hsl(43 96% 56%)", "hsl(0 84% 60%)"];

// Link externo para o ADVBox (drill-down)
const ADVBOX_BASE = "https://app.advbox.com.br";
function lawsuitLink(id: number | string) {
  return `${ADVBOX_BASE}/processos/${id}`;
}

interface DrillState {
  open: boolean;
  title: string;
  items: any[];
  searchKeys: string[];
  columns: Array<{ key: string; label: string; render?: (i: any) => any }>;
  exportFilename?: string;
}

const emptyDrill: DrillState = { open: false, title: "", items: [], searchKeys: [], columns: [] };

export default function BusinessIntelligence() {
  // Filtros globais persistidos
  const { filters, setFilters, reset } = usePersistedFilters("juridico-bi", {
    dateStart: "",
    dateEnd: "",
    area: "",
    responsibleName: "",
    phase: "",
  });

  const { data, isLoading, error, refetch } = useAdvboxBI({
    dateStart: filters.dateStart || undefined,
    dateEnd: filters.dateEnd || undefined,
    area: filters.area || undefined,
    responsibleName: filters.responsibleName || undefined,
    phase: filters.phase || undefined,
  });
  const sync = useAdvboxSync();

  const [drill, setDrill] = useState<DrillState>(emptyDrill);
  const closeDrill = () => setDrill(emptyDrill);

  // Listas únicas para filtros — calculadas a partir do que já temos
  const opts = useMemo(() => {
    const areas = new Set<string>();
    const phases = new Set<string>();
    const resp = new Set<string>();
    (data?.lawsuits ?? []).forEach((l: any) => {
      if (l.area) areas.add(l.area);
      if (l.phase) phases.add(l.phase);
      if (l.responsible_name) resp.add(l.responsible_name);
    });
    return {
      areas: Array.from(areas).sort(),
      phases: Array.from(phases).sort(),
      resp: Array.from(resp).sort(),
    };
  }, [data]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-3">
            <BarChart3 className="w-7 h-7 text-primary" />
            Business Intelligence
            <Badge variant="outline" className="text-[10px] gap-1 font-normal text-muted-foreground border-muted-foreground/30">
              <Database className="w-3 h-3" /> via ADVBox
            </Badge>
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            5 ângulos de análise — Produtividade, Estoque & Prospecção, Tempo & Honorários, Custos, Safra & Qualidade.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => { sync.mutate("advbox-orchestrator-tick"); toast.info("Disparando ciclo de sincronização ADVBox..."); }} disabled={sync.isPending}>
            <RefreshCw className={`w-4 h-4 mr-1 ${sync.isPending ? "animate-spin" : ""}`} /> Sincronizar
          </Button>
        </div>
      </div>

      {/* Filtros globais (persistidos) */}
      <Card>
        <CardContent className="p-3">
          <div className="flex flex-wrap items-end gap-2">
            <div className="flex flex-col">
              <label className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Data início</label>
              <Input type="date" className="h-9 w-[140px]" value={filters.dateStart} onChange={(e) => setFilters({ dateStart: e.target.value })} />
            </div>
            <div className="flex flex-col">
              <label className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Data fim</label>
              <Input type="date" className="h-9 w-[140px]" value={filters.dateEnd} onChange={(e) => setFilters({ dateEnd: e.target.value })} />
            </div>
            <div className="flex flex-col">
              <label className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Área</label>
              <Select value={filters.area || "__all__"} onValueChange={(v) => setFilters({ area: v === "__all__" ? "" : v })}>
                <SelectTrigger className="h-9 w-[180px]"><SelectValue placeholder="Todas" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">Todas as áreas</SelectItem>
                  {opts.areas.map((a) => <SelectItem key={a} value={a}>{a}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col">
              <label className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Fase</label>
              <Select value={filters.phase || "__all__"} onValueChange={(v) => setFilters({ phase: v === "__all__" ? "" : v })}>
                <SelectTrigger className="h-9 w-[180px]"><SelectValue placeholder="Todas" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">Todas as fases</SelectItem>
                  {opts.phases.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col">
              <label className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Responsável</label>
              <Select value={filters.responsibleName || "__all__"} onValueChange={(v) => setFilters({ responsibleName: v === "__all__" ? "" : v })}>
                <SelectTrigger className="h-9 w-[200px]"><SelectValue placeholder="Todos" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">Todos os responsáveis</SelectItem>
                  {opts.resp.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <Button size="sm" variant="ghost" onClick={reset}>
              <Filter className="w-3.5 h-3.5 mr-1" /> Limpar
            </Button>
          </div>
        </CardContent>
      </Card>

      {error ? (
        <EmptyState icon={Database} title="Erro ao carregar BI" subtitle={(error as Error).message} onRetry={() => refetch()} />
      ) : (
        <Tabs defaultValue="produtividade">
          <TabsList className="grid grid-cols-2 md:grid-cols-5 w-full">
            <TabsTrigger value="produtividade" className="gap-1.5"><Award className="w-4 h-4" /> Produtividade</TabsTrigger>
            <TabsTrigger value="estoque" className="gap-1.5"><Briefcase className="w-4 h-4" /> Estoque & Prospecção</TabsTrigger>
            <TabsTrigger value="tempo" className="gap-1.5"><Clock className="w-4 h-4" /> Tempo & Honorários</TabsTrigger>
            <TabsTrigger value="custos" className="gap-1.5"><DollarSign className="w-4 h-4" /> Custos</TabsTrigger>
            <TabsTrigger value="safra" className="gap-1.5"><TrendingUp className="w-4 h-4" /> Safra & Qualidade</TabsTrigger>
          </TabsList>

          <TabsContent value="produtividade" className="mt-4">
            <ProdutividadeTabBI data={data} isLoading={isLoading} setDrill={setDrill} />
          </TabsContent>
          <TabsContent value="estoque" className="mt-4">
            <EstoqueTabBI data={data} isLoading={isLoading} setDrill={setDrill} />
          </TabsContent>
          <TabsContent value="tempo" className="mt-4">
            <TempoTabBI data={data} isLoading={isLoading} setDrill={setDrill} />
          </TabsContent>
          <TabsContent value="custos" className="mt-4">
            <CustosTabBI data={data} isLoading={isLoading} setDrill={setDrill} />
          </TabsContent>
          <TabsContent value="safra" className="mt-4">
            <SafraTabBI data={data} isLoading={isLoading} setDrill={setDrill} />
          </TabsContent>
        </Tabs>
      )}

      <DrillDownModal
        open={drill.open}
        onOpenChange={(v) => !v && closeDrill()}
        title={drill.title}
        items={drill.items}
        columns={drill.columns}
        searchKeys={drill.searchKeys}
        exportFilename={drill.exportFilename || "drilldown-bi"}
      />
    </div>
  );
}

/* ============================================================
 * TAB 1 — Produtividade (tarefas)
 * ============================================================ */
function ProdutividadeTabBI({ data, isLoading, setDrill }: any) {
  const tasks: any[] = data?.tasks ?? [];

  const stats = useMemo(() => {
    const total = tasks.length;
    const concluidas = tasks.filter((t) => t.done).length;
    const atrasadas = tasks.filter((t) => !t.done && isPastSaoPaulo(t.date_deadline)).length;
    const pct = total > 0 ? Math.round((concluidas / total) * 100) : 0;
    const byColab: Record<string, { nome: string; total: number; concluidas: number }> = {};
    tasks.forEach((t) => {
      const nome = t.responsible_name || "—";
      if (!byColab[nome]) byColab[nome] = { nome, total: 0, concluidas: 0 };
      byColab[nome].total++;
      if (t.done) byColab[nome].concluidas++;
    });
    const ranking = Object.values(byColab).sort((a, b) => b.concluidas - a.concluidas).slice(0, 10);
    return { total, concluidas, atrasadas, pct, ranking };
  }, [tasks]);

  if (isLoading) return <><KPISkeleton count={4} /><div className="mt-4 grid md:grid-cols-2 gap-4"><ChartSkeleton /><ChartSkeleton /></div></>;

  const taskColumns = [
    { key: "title", label: "Tarefa" },
    { key: "responsible_name", label: "Responsável" },
    { key: "date_deadline", label: "Prazo" },
    { key: "done", label: "Status", render: (t: any) => t.done ? "Concluída" : (isPastSaoPaulo(t.date_deadline) ? "Atrasada" : "Pendente") },
    { key: "advbox_id", label: "ADVBox", render: (t: any) => <a href={`${ADVBOX_BASE}/tarefas/${t.advbox_id}`} target="_blank" rel="noreferrer" className="text-primary inline-flex items-center gap-1"><ExternalLink className="w-3 h-3" />ver</a> },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <KPICard label="Total de tarefas" value={stats.total} onClick={() => setDrill({ open: true, title: "Todas as tarefas", items: tasks, searchKeys: ["title", "responsible_name"], columns: taskColumns, exportFilename: "tarefas-bi" })} />
        <KPICard label="Concluídas" value={stats.concluidas} onClick={() => setDrill({ open: true, title: "Tarefas concluídas", items: tasks.filter((t) => t.done), searchKeys: ["title", "responsible_name"], columns: taskColumns, exportFilename: "tarefas-concluidas" })} />
        <KPICard label="Atrasadas" value={stats.atrasadas} onClick={() => setDrill({ open: true, title: "Tarefas atrasadas", items: tasks.filter((t) => !t.done && isPastSaoPaulo(t.date_deadline)), searchKeys: ["title", "responsible_name"], columns: taskColumns, exportFilename: "tarefas-atrasadas" })} />
        <KPICard label="% Conclusão" value={`${stats.pct}%`} />
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <Card>
          <CardHeader><CardTitle className="text-sm">Top 10 colaboradores (concluídas)</CardTitle></CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={stats.ranking.map((r) => ({ nome: r.nome.split(" ")[0], Concluídas: r.concluidas, Pendentes: r.total - r.concluidas }))} layout="vertical" margin={{ left: 10 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis type="number" />
                <YAxis type="category" dataKey="nome" width={80} tick={{ fontSize: 11 }} />
                <RechartsTooltip content={<BIChartTooltip />} />
                <Legend />
                <Bar dataKey="Concluídas" stackId="a" fill={COLORS[0]} />
                <Bar dataKey="Pendentes" stackId="a" fill={COLORS[1]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-sm">Distribuição por status</CardTitle></CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie
                  data={[
                    { name: "Concluídas", value: stats.concluidas },
                    { name: "Pendentes", value: stats.total - stats.concluidas - stats.atrasadas },
                    { name: "Atrasadas", value: stats.atrasadas },
                  ].filter((d) => d.value > 0)}
                  cx="50%" cy="50%" innerRadius={60} outerRadius={100} dataKey="value"
                  label={({ name, percent }) => `${name} ${((percent ?? 0) * 100).toFixed(0)}%`}
                >
                  {[0, 1, 2].map((i) => <Cell key={i} fill={COLORS[i]} />)}
                </Pie>
                <RechartsTooltip content={<BIChartTooltip total={stats.total} />} />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

/* ============================================================
 * TAB 2 — Estoque & Prospecção (processos)
 * ============================================================ */
function EstoqueTabBI({ data, isLoading, setDrill }: any) {
  const lawsuits: any[] = data?.lawsuits ?? [];

  const stats = useMemo(() => {
    const ativos = lawsuits.filter((l) => !l.encerrado_at);
    const encerrados = lawsuits.filter((l) => !!l.encerrado_at);
    const byArea: Record<string, number> = {};
    const byPhase: Record<string, number> = {};
    lawsuits.forEach((l) => {
      const a = l.area || "—";
      byArea[a] = (byArea[a] || 0) + 1;
      const p = l.phase || "—";
      byPhase[p] = (byPhase[p] || 0) + 1;
    });
    return {
      total: lawsuits.length,
      ativos: ativos.length,
      encerrados: encerrados.length,
      byArea: Object.entries(byArea).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 10),
      byPhase: Object.entries(byPhase).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value),
      ativosArr: ativos,
      encerradosArr: encerrados,
    };
  }, [lawsuits]);

  const lawsuitsColumns = [
    { key: "number", label: "Número" },
    { key: "name", label: "Nome" },
    { key: "customer_name", label: "Cliente" },
    { key: "area", label: "Área" },
    { key: "phase", label: "Fase" },
    { key: "responsible_name", label: "Responsável" },
    { key: "advbox_id", label: "ADVBox", render: (l: any) => <a href={lawsuitLink(l.advbox_id)} target="_blank" rel="noreferrer" className="text-primary inline-flex items-center gap-1"><ExternalLink className="w-3 h-3" />ver</a> },
  ];

  if (isLoading) return <><KPISkeleton count={3} /><div className="mt-4 grid md:grid-cols-2 gap-4"><ChartSkeleton /><ChartSkeleton /></div></>;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <KPICard label="Estoque total" value={stats.total} onClick={() => setDrill({ open: true, title: "Todos os processos", items: lawsuits, searchKeys: ["number", "name", "customer_name"], columns: lawsuitsColumns, exportFilename: "processos-bi" })} />
        <KPICard label="Ativos" value={stats.ativos} onClick={() => setDrill({ open: true, title: "Processos ativos", items: stats.ativosArr, searchKeys: ["number", "name", "customer_name"], columns: lawsuitsColumns, exportFilename: "processos-ativos" })} />
        <KPICard label="Encerrados" value={stats.encerrados} onClick={() => setDrill({ open: true, title: "Processos encerrados", items: stats.encerradosArr, searchKeys: ["number", "name", "customer_name"], columns: lawsuitsColumns, exportFilename: "processos-encerrados" })} />
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <Card>
          <CardHeader><CardTitle className="text-sm">Top 10 áreas (volume)</CardTitle></CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={stats.byArea} layout="vertical" margin={{ left: 10 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis type="number" />
                <YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 11 }} />
                <RechartsTooltip content={<BIChartTooltip total={stats.total} />} />
                <Bar dataKey="value" fill={COLORS[0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-sm">Distribuição por fase</CardTitle></CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie data={stats.byPhase} cx="50%" cy="50%" innerRadius={60} outerRadius={110} dataKey="value" label={({ name }) => name}>
                  {stats.byPhase.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Pie>
                <RechartsTooltip content={<BIChartTooltip total={stats.total} />} />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

/* ============================================================
 * TAB 3 — Tempo & Honorários
 * ============================================================ */
function TempoTabBI({ data, isLoading, setDrill }: any) {
  const lawsuits: any[] = data?.lawsuits ?? [];
  const fin: any[] = data?.financeiro ?? [];

  const stats = useMemo(() => {
    // Honorários a partir de fin_lancamentos do tipo receita / categoria honorários (heurística)
    const receitas = fin.filter((f) => (f.tipo === "receita" || f.tipo === "RECEITA"));
    const totalHon = receitas.reduce((acc, f) => acc + (Number(f.valor) || 0), 0);

    // Tempo médio de tramitação (dias) entre distribuicao_at e encerrado_at
    const encerrados = lawsuits.filter((l) => l.distribuicao_at && l.encerrado_at);
    const dias = encerrados.map((l) => {
      const a = new Date(l.distribuicao_at).getTime();
      const b = new Date(l.encerrado_at).getTime();
      return Math.max(0, (b - a) / (1000 * 60 * 60 * 24));
    });
    const tempoMedio = dias.length ? Math.round(dias.reduce((a, b) => a + b, 0) / dias.length) : 0;

    // Honorários por mês (recebidos)
    const byMonth: Record<string, number> = {};
    receitas.forEach((f) => {
      const d = f.data_pagamento || f.data_vencimento;
      if (!d) return;
      const key = String(d).slice(0, 7); // yyyy-mm
      byMonth[key] = (byMonth[key] || 0) + (Number(f.valor) || 0);
    });
    const serie = Object.entries(byMonth).sort(([a], [b]) => a.localeCompare(b)).map(([mes, valor]) => ({ mes, valor }));

    return { totalHon, tempoMedio, encerrados: encerrados.length, serie, receitas };
  }, [lawsuits, fin]);

  const finColumns = [
    { key: "data_vencimento", label: "Vencimento" },
    { key: "data_pagamento", label: "Pagamento" },
    { key: "cliente_nome", label: "Cliente" },
    { key: "categoria", label: "Categoria" },
    { key: "valor", label: "Valor", render: (f: any) => `R$ ${Number(f.valor || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}` },
    { key: "status", label: "Status" },
  ];

  if (isLoading) return <><KPISkeleton count={3} /><div className="mt-4"><ChartSkeleton /></div></>;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <KPICard label="Honorários (receitas)" value={`R$ ${stats.totalHon.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`} onClick={() => setDrill({ open: true, title: "Receitas / Honorários", items: stats.receitas, searchKeys: ["cliente_nome", "categoria"], columns: finColumns, exportFilename: "honorarios-bi" })} />
        <KPICard label="Tempo médio de tramitação" value={`${stats.tempoMedio} dias`} />
        <KPICard label="Processos encerrados (com datas)" value={stats.encerrados} />
      </div>

      <Card>
        <CardHeader><CardTitle className="text-sm">Honorários recebidos por mês</CardTitle></CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={stats.serie}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="mes" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <RechartsTooltip content={<BIChartTooltip />} />
              <Line type="monotone" dataKey="valor" stroke={COLORS[0]} strokeWidth={2} dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
    </div>
  );
}

/* ============================================================
 * TAB 4 — Custos
 * ============================================================ */
function CustosTabBI({ data, isLoading, setDrill }: any) {
  const fin: any[] = data?.financeiro ?? [];

  const stats = useMemo(() => {
    const despesas = fin.filter((f) => (f.tipo === "despesa" || f.tipo === "DESPESA"));
    const total = despesas.reduce((acc, f) => acc + (Number(f.valor) || 0), 0);
    const byCat: Record<string, number> = {};
    despesas.forEach((f) => {
      const c = f.categoria || "—";
      byCat[c] = (byCat[c] || 0) + (Number(f.valor) || 0);
    });
    const cats = Object.entries(byCat).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 10);
    const pagas = despesas.filter((f) => f.status === "pago" || f.data_pagamento).length;
    const pendentes = despesas.length - pagas;
    return { total, cats, qt: despesas.length, pagas, pendentes, despesas };
  }, [fin]);

  const finColumns = [
    { key: "data_vencimento", label: "Vencimento" },
    { key: "categoria", label: "Categoria" },
    { key: "descricao", label: "Descrição" },
    { key: "valor", label: "Valor", render: (f: any) => `R$ ${Number(f.valor || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}` },
    { key: "status", label: "Status" },
  ];

  if (isLoading) return <><KPISkeleton count={3} /><div className="mt-4"><ChartSkeleton /></div></>;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <KPICard label="Custos totais" value={`R$ ${stats.total.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`} onClick={() => setDrill({ open: true, title: "Despesas", items: stats.despesas, searchKeys: ["categoria", "descricao"], columns: finColumns, exportFilename: "despesas-bi" })} />
        <KPICard label="Pagas" value={stats.pagas} />
        <KPICard label="Pendentes" value={stats.pendentes} />
      </div>

      <Card>
        <CardHeader><CardTitle className="text-sm">Top categorias de despesa</CardTitle></CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={320}>
            <BarChart data={stats.cats} layout="vertical" margin={{ left: 10 }}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis type="number" />
              <YAxis type="category" dataKey="name" width={140} tick={{ fontSize: 11 }} />
              <RechartsTooltip content={<BIChartTooltip total={stats.total} />} />
              <Bar dataKey="value" fill={COLORS[0]} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
    </div>
  );
}

/* ============================================================
 * TAB 5 — Safra & Qualidade (entrada x saída de processos por mês)
 * ============================================================ */
function SafraTabBI({ data, isLoading, setDrill }: any) {
  const lawsuits: any[] = data?.lawsuits ?? [];

  const stats = useMemo(() => {
    const inMonth: Record<string, number> = {};
    const outMonth: Record<string, number> = {};
    lawsuits.forEach((l) => {
      if (l.distribuicao_at) {
        const k = String(l.distribuicao_at).slice(0, 7);
        inMonth[k] = (inMonth[k] || 0) + 1;
      }
      if (l.encerrado_at) {
        const k = String(l.encerrado_at).slice(0, 7);
        outMonth[k] = (outMonth[k] || 0) + 1;
      }
    });
    const meses = Array.from(new Set([...Object.keys(inMonth), ...Object.keys(outMonth)])).sort();
    const serie = meses.map((m) => ({ mes: m, Entrada: inMonth[m] || 0, Encerramento: outMonth[m] || 0 }));

    // Qualidade: % de encerrados com status favorável (heurística usando raw.status_closure)
    const encerrados = lawsuits.filter((l) => !!l.encerrado_at);
    const favoraveis = encerrados.filter((l) => {
      const s = String(l.raw?.status_closure || "").toLowerCase();
      return s.includes("favor") || s.includes("ganho") || s.includes("provid") || s.includes("acord");
    });
    const pct = encerrados.length ? Math.round((favoraveis.length / encerrados.length) * 100) : 0;

    return { serie, encerrados, favoraveis, pct };
  }, [lawsuits]);

  const lawsuitsColumns = [
    { key: "number", label: "Número" },
    { key: "name", label: "Nome" },
    { key: "customer_name", label: "Cliente" },
    { key: "encerrado_at", label: "Encerrado em" },
    { key: "advbox_id", label: "ADVBox", render: (l: any) => <a href={lawsuitLink(l.advbox_id)} target="_blank" rel="noreferrer" className="text-primary inline-flex items-center gap-1"><ExternalLink className="w-3 h-3" />ver</a> },
  ];

  if (isLoading) return <><KPISkeleton count={3} /><div className="mt-4"><ChartSkeleton /></div></>;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <KPICard label="Encerrados (no filtro)" value={stats.encerrados.length} onClick={() => setDrill({ open: true, title: "Processos encerrados", items: stats.encerrados, searchKeys: ["number", "name", "customer_name"], columns: lawsuitsColumns, exportFilename: "encerrados-safra" })} />
        <KPICard label="Favoráveis" value={stats.favoraveis.length} onClick={() => setDrill({ open: true, title: "Encerramentos favoráveis", items: stats.favoraveis, searchKeys: ["number", "name", "customer_name"], columns: lawsuitsColumns, exportFilename: "favoraveis-safra" })} />
        <KPICard label="% Sucesso" value={`${stats.pct}%`} />
      </div>

      <Card>
        <CardHeader><CardTitle className="text-sm">Safra: entrada x encerramento por mês</CardTitle></CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={320}>
            <BarChart data={stats.serie}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="mes" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <RechartsTooltip content={<BIChartTooltip />} />
              <Legend />
              <Bar dataKey="Entrada" fill={COLORS[0]} />
              <Bar dataKey="Encerramento" fill={COLORS[1]} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
    </div>
  );
}
