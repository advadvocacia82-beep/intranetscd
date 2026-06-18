// PAINEL FINANCEIRO UNIFICADO (FASE 3)
import HowToUseCard from "@/components/financeiro/HowToUseCard";
// Lê apenas de fin_view_unificada (que já inclui Asaas via trigger Fase 1).
// 6 KPIs + 4 abas: Clientes, Lançamentos, Despesas, Resumo Mensal.
// Rollback: a versão anterior está em /financeiro/legado (FinanceiroLegado.tsx).

import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  DollarSign, AlertTriangle, TrendingUp, TrendingDown, Receipt, CreditCard,
  Plus, FileText, ArrowRight, Loader2, Search,
} from "lucide-react";
import { format, parseISO, subMonths, startOfMonth, endOfMonth, isAfter } from "date-fns";
import { ptBR } from "date-fns/locale";
import ModulePage from "@/components/layout/ModulePage";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from "recharts";
import { useFinLancamentos, type FinLancamento } from "@/hooks/useFinanceiroLocal";
import FinancePeriodFilter, { type PeriodType, getPeriodRange } from "@/components/financeiro/FinancePeriodFilter";
import NovoLancamentoDialog from "@/components/financeiro/NovoLancamentoDialog";
import { useCustomerNameMaps } from "@/hooks/useCustomerNameMaps";
import { resolveCustomerName } from "@/lib/customer-name";
import { computeFinKpis } from "@/lib/finKpis";

const BRL = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

function KPI({
  icon: Icon, label, value, sub, tone = "default",
}: {
  icon: any; label: string; value: string; sub?: string;
  tone?: "default" | "danger" | "warn" | "success" | "info";
}) {
  const toneClass = {
    default: "text-foreground",
    danger: "text-destructive",
    warn: "text-amber-600 dark:text-amber-400",
    success: "text-emerald-600 dark:text-emerald-400",
    info: "text-blue-600 dark:text-blue-400",
  }[tone];
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs text-muted-foreground font-medium">{label}</span>
          <Icon className={`w-4 h-4 ${toneClass}`} />
        </div>
        <div className={`text-xl font-semibold ${toneClass}`}>{value}</div>
        {sub && <div className="text-xs text-muted-foreground mt-0.5">{sub}</div>}
      </CardContent>
    </Card>
  );
}

const STATUS_BADGE: Record<string, string> = {
  pago: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400",
  recebido: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400",
  pendente: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400",
  atrasado: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400",
  cancelado: "bg-muted text-muted-foreground",
};

export default function Financeiro() {
  const navigate = useNavigate();
  const [period, setPeriod] = useState<PeriodType>("mes_atual");
  const [customRange, setCustomRange] = useState<{ from?: Date; to?: Date }>({});
  const [novoOpen, setNovoOpen] = useState(false);

  const range = useMemo(() => getPeriodRange(period, customRange), [period, customRange]);
  const startStr = format(range.start, "yyyy-MM-dd");
  const endStr = format(range.end, "yyyy-MM-dd");

  // Carrega lançamentos do período (data_vencimento OU data_pagamento dentro do range)
  const { data: lancs = [], isLoading } = useFinLancamentos({
    competenciaStart: startStr,
    competenciaEnd: endStr,
  });

  // Para "Visão por Cliente" - carrega TUDO (até 5000), pra somar pendentes históricos
  const { data: allLancs = [] } = useFinLancamentos();

  const today = new Date();

  // ============ KPIs ============
  const kpis = useMemo(() => {
    const ativos = lancs.filter((l) => l.status !== "cancelado");

    const pendentes = ativos.filter(
      (l) => l.tipo === "receita" && (l.status === "pendente" || l.status === "atrasado")
    );
    const inadimplentes = ativos.filter((l) => {
      if (l.tipo !== "receita") return false;
      if (l.status === "pago" || l.status === "recebido" || l.status === "cancelado") return false;
      if (!l.data_vencimento) return false;
      return parseISO(l.data_vencimento) < today;
    });
    const recebidoMes = ativos
      .filter((l) => l.tipo === "receita" && (l.status === "pago" || l.status === "recebido") && l.data_pagamento)
      .reduce((s, l) => s + Number(l.valor || 0), 0);
    const aReceberMes = ativos
      .filter((l) => l.tipo === "receita" && l.status !== "pago" && l.status !== "recebido")
      .reduce((s, l) => s + Number(l.valor || 0), 0);
    const despesas = ativos
      .filter((l) => l.tipo === "despesa")
      .reduce((s, l) => s + Number(l.valor || 0), 0);

    return {
      pendentes: { valor: pendentes.reduce((s, l) => s + Number(l.valor || 0), 0), count: pendentes.length },
      inadimplentes: { valor: inadimplentes.reduce((s, l) => s + Number(l.valor || 0), 0), count: inadimplentes.length },
      aReceberMes,
      recebidoMes,
      lancamentos: ativos.length,
      despesas,
    };
  }, [lancs]);

  return (
    <ModulePage
      title="Painel Financeiro"
      description="Visão unificada — pendentes, recebíveis, lançamentos e despesas"
      icon={DollarSign}
    >
      <HowToUseCard bullets={[
        "Use os KPIs no topo para ver o saldo do mês, contas a receber e despesas pendentes.",
        "Clique em 'Nova Receita' ou 'Nova Despesa' para registrar um lançamento.",
        "O filtro de período no canto superior afeta todos os números e gráficos.",
        "Tudo que aparece aqui já consolida ADVBox + Asaas + lançamentos internos.",
        "Para a tela simples (só lista, sem gráficos), use 'Lançamentos (simples)' no menu.",
      ]} />
      {/* Header: período + ações */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <FinancePeriodFilter
          period={period}
          customRange={customRange}
          onPeriodChange={setPeriod}
          onCustomRangeChange={setCustomRange}
        />
        <div className="flex gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link to="/financeiro/legado">
              <FileText className="w-4 h-4 mr-1" /> Versão Anterior
            </Link>
          </Button>
          <Button variant="outline" size="sm" onClick={() => navigate("/financeiro/cobrancas")}>
            <CreditCard className="w-4 h-4 mr-1" /> Nova Cobrança
          </Button>
          <Button size="sm" onClick={() => setNovoOpen(true)}>
            <Plus className="w-4 h-4 mr-1" /> Novo Lançamento
          </Button>
        </div>
      </div>

      {/* 6 KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 mb-6">
        <KPI icon={AlertTriangle} label="Pendentes" value={BRL(kpis.pendentes.valor)}
          sub={`${kpis.pendentes.count} cobrança(s)`} tone="warn" />
        <KPI icon={AlertTriangle} label="Inadimplentes" value={BRL(kpis.inadimplentes.valor)}
          sub={`${kpis.inadimplentes.count} vencida(s)`} tone="danger" />
        <KPI icon={TrendingUp} label="A Receber (período)" value={BRL(kpis.aReceberMes)} tone="info" />
        <KPI icon={DollarSign} label="Recebido (período)" value={BRL(kpis.recebidoMes)} tone="success" />
        <KPI icon={Receipt} label="Lançamentos" value={String(kpis.lancamentos)}
          sub="no período" />
        <KPI icon={TrendingDown} label="Despesas (período)" value={BRL(kpis.despesas)} tone="danger" />
      </div>

      {isLoading && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground mb-4">
          <Loader2 className="w-4 h-4 animate-spin" /> Carregando…
        </div>
      )}

      {/* 4 Abas */}
      <Tabs defaultValue="clientes" className="w-full">
        <TabsList>
          <TabsTrigger value="clientes">Visão por Cliente</TabsTrigger>
          <TabsTrigger value="lancamentos">Lançamentos</TabsTrigger>
          <TabsTrigger value="despesas">Despesas</TabsTrigger>
          <TabsTrigger value="resumo">Resumo Mensal</TabsTrigger>
        </TabsList>

        <TabsContent value="clientes" className="mt-4">
          <ClientesTab lancs={allLancs} />
        </TabsContent>
        <TabsContent value="lancamentos" className="mt-4">
          <LancamentosTab lancs={lancs} />
        </TabsContent>
        <TabsContent value="despesas" className="mt-4">
          <DespesasTab lancs={lancs.filter((l) => l.tipo === "despesa")} />
        </TabsContent>
        <TabsContent value="resumo" className="mt-4">
          <ResumoMensalTab lancs={allLancs} />
        </TabsContent>
      </Tabs>

      <NovoLancamentoDialog open={novoOpen} onOpenChange={setNovoOpen} defaultTipo="receita" />
    </ModulePage>
  );
}

// ============ Aba: Visão por Cliente ============
function ClientesTab({ lancs }: { lancs: FinLancamento[] }) {
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("todos");
  const { asaasMap, advboxMap } = useCustomerNameMaps();

  const clientes = useMemo(() => {
    const map = new Map<string, {
      nome: string; totalPendente: number; totalPago: number;
      ultimaCobranca: string | null; inadimplente: boolean;
    }>();
    const today = new Date();
    for (const l of lancs) {
      if (l.tipo !== "receita") continue;
      if (l.status === "cancelado") continue;
      const resolved = resolveCustomerName({
        saved: l.cliente_nome,
        asaasCustomerId: (l as any).asaas_customer_id ?? null,
        advboxCustomerId: (l as any).cliente_advbox_id ?? null,
        asaasCustomerNames: asaasMap,
        advboxCustomerNames: advboxMap,
      });
      const nome = resolved.trim().toUpperCase();
      const cur = map.get(nome) || { nome, totalPendente: 0, totalPago: 0, ultimaCobranca: null, inadimplente: false };
      const v = Number(l.valor || 0);
      if (l.status === "pago" || l.status === "recebido") cur.totalPago += v;
      else cur.totalPendente += v;

      const dueDate = l.data_vencimento;
      if (dueDate && (!cur.ultimaCobranca || dueDate > cur.ultimaCobranca)) cur.ultimaCobranca = dueDate;
      if (dueDate && parseISO(dueDate) < today && l.status !== "pago" && l.status !== "recebido") {
        cur.inadimplente = true;
      }
      map.set(nome, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.totalPendente - a.totalPendente);
  }, [lancs, asaasMap, advboxMap]);

  const filtered = clientes.filter((c) => {
    if (q && !c.nome.toLowerCase().includes(q.toLowerCase())) return false;
    if (statusFilter === "inadimplentes" && !c.inadimplente) return false;
    if (statusFilter === "em-dia" && c.inadimplente) return false;
    if (statusFilter === "com-pendente" && c.totalPendente <= 0) return false;
    return true;
  });

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap gap-2 items-center justify-between">
          <CardTitle className="text-base">Clientes ({filtered.length})</CardTitle>
          <div className="flex gap-2">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-2 top-2.5 text-muted-foreground" />
              <Input placeholder="Buscar cliente…" value={q} onChange={(e) => setQ(e.target.value)}
                className="pl-8 h-9 w-56" />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="h-9 w-44"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos</SelectItem>
                <SelectItem value="com-pendente">Com pendente</SelectItem>
                <SelectItem value="inadimplentes">Inadimplentes</SelectItem>
                <SelectItem value="em-dia">Em dia</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <div className="max-h-[500px] overflow-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Cliente</TableHead>
                <TableHead className="text-right">Pendente</TableHead>
                <TableHead className="text-right">Pago</TableHead>
                <TableHead>Última Cobrança</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 ? (
                <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-8">
                  Nenhum cliente encontrado.
                </TableCell></TableRow>
              ) : filtered.slice(0, 200).map((c) => (
                <TableRow key={c.nome}>
                  <TableCell className="font-medium">{c.nome}</TableCell>
                  <TableCell className="text-right">{BRL(c.totalPendente)}</TableCell>
                  <TableCell className="text-right text-emerald-600 dark:text-emerald-400">{BRL(c.totalPago)}</TableCell>
                  <TableCell>{c.ultimaCobranca ? format(parseISO(c.ultimaCobranca), "dd/MM/yy") : "—"}</TableCell>
                  <TableCell>
                    {c.inadimplente
                      ? <Badge variant="destructive">Inadimplente</Badge>
                      : c.totalPendente > 0
                        ? <Badge className={STATUS_BADGE.pendente}>Com pendente</Badge>
                        : <Badge className={STATUS_BADGE.pago}>Em dia</Badge>}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}

// ============ Aba: Lançamentos ============
function LancamentosTab({ lancs }: { lancs: FinLancamento[] }) {
  const [origem, setOrigem] = useState<string>("todos");
  const [status, setStatus] = useState<string>("todos");
  const [q, setQ] = useState("");
  const { asaasMap, advboxMap } = useCustomerNameMaps();

  const enriched = useMemo(() => lancs.map((l: any) => ({
    ...l,
    cliente_nome_resolved: resolveCustomerName({
      saved: l.cliente_nome,
      asaasCustomerId: l.asaas_customer_id ?? null,
      advboxCustomerId: l.cliente_advbox_id ?? null,
      asaasCustomerNames: asaasMap,
      advboxCustomerNames: advboxMap,
    }),
  })), [lancs, asaasMap, advboxMap]);

  const filtered = enriched.filter((l: any) => {
    if (origem !== "todos" && (l as any).origem !== origem && (l as any).fonte !== origem) return false;
    if (status !== "todos" && l.status !== status) return false;
    if (q) {
      const hay = `${l.cliente_nome_resolved || ""} ${l.descricao || ""} ${l.categoria || ""}`.toLowerCase();
      if (!hay.includes(q.toLowerCase())) return false;
    }
    return true;
  });

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap gap-2 items-center justify-between">
          <CardTitle className="text-base">Lançamentos ({filtered.length})</CardTitle>
          <div className="flex gap-2 flex-wrap">
            <Input placeholder="Buscar…" value={q} onChange={(e) => setQ(e.target.value)} className="h-9 w-48" />
            <Select value={origem} onValueChange={setOrigem}>
              <SelectTrigger className="h-9 w-36"><SelectValue placeholder="Origem" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todas Origens</SelectItem>
                <SelectItem value="asaas">Asaas</SelectItem>
                <SelectItem value="manual">Manual</SelectItem>
                <SelectItem value="advbox">ADVBox</SelectItem>
                <SelectItem value="import_pdf">Import PDF</SelectItem>
              </SelectContent>
            </Select>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger className="h-9 w-36"><SelectValue placeholder="Status" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos Status</SelectItem>
                <SelectItem value="pago">Pago</SelectItem>
                <SelectItem value="pendente">Pendente</SelectItem>
                <SelectItem value="atrasado">Atrasado</SelectItem>
                <SelectItem value="cancelado">Cancelado</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <div className="max-h-[500px] overflow-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Data</TableHead>
                <TableHead>Vencimento</TableHead>
                <TableHead>Cliente / Descrição</TableHead>
                <TableHead>Origem</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead className="text-right">Valor</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 ? (
                <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                  Nenhum lançamento.
                </TableCell></TableRow>
              ) : filtered.slice(0, 300).map((l: any) => (
                <TableRow key={l.id}>
                  <TableCell className="whitespace-nowrap text-xs">
                    {l.data_pagamento || l.data_vencimento
                      ? format(parseISO((l.data_pagamento || l.data_vencimento)!), "dd/MM/yy")
                      : "—"}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs">
                    {l.data_vencimento ? format(parseISO(l.data_vencimento), "dd/MM/yy") : "—"}
                  </TableCell>
                  <TableCell className="max-w-xs">
                    <div className="font-medium truncate">{l.cliente_nome_resolved}</div>
                    {l.descricao && <div className="text-xs text-muted-foreground truncate">{l.descricao}</div>}
                  </TableCell>
                  <TableCell><Badge variant="outline" className="text-xs">{(l as any).origem || "—"}</Badge></TableCell>
                  <TableCell>
                    <Badge variant="outline" className={l.tipo === "receita" ? "border-emerald-500 text-emerald-600" : "border-red-500 text-red-600"}>
                      {l.tipo}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap font-medium">{BRL(Number(l.valor || 0))}</TableCell>
                  <TableCell><Badge className={STATUS_BADGE[l.status] || STATUS_BADGE.pendente}>{l.status}</Badge></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}

// ============ Aba: Despesas ============
function DespesasTab({ lancs }: { lancs: FinLancamento[] }) {
  const porCategoria = useMemo(() => {
    const map = new Map<string, number>();
    for (const l of lancs) {
      if (l.status === "cancelado") continue;
      const key = l.categoria || l.subtipo_despesa || "Outras";
      map.set(key, (map.get(key) || 0) + Number(l.valor || 0));
    }
    return Array.from(map.entries()).map(([k, v]) => ({ categoria: k, total: v }))
      .sort((a, b) => b.total - a.total);
  }, [lancs]);
  const total = porCategoria.reduce((s, c) => s + c.total, 0);

  return (
    <div className="grid lg:grid-cols-2 gap-4">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Despesas por Categoria</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow><TableHead>Categoria</TableHead><TableHead className="text-right">Total</TableHead></TableRow>
            </TableHeader>
            <TableBody>
              {porCategoria.length === 0 ? (
                <TableRow><TableCell colSpan={2} className="text-center text-muted-foreground py-8">Sem despesas no período.</TableCell></TableRow>
              ) : porCategoria.map((c) => (
                <TableRow key={c.categoria}>
                  <TableCell>{c.categoria}</TableCell>
                  <TableCell className="text-right text-destructive font-medium">{BRL(c.total)}</TableCell>
                </TableRow>
              ))}
              {porCategoria.length > 0 && (
                <TableRow className="bg-muted/40">
                  <TableCell className="font-semibold">Total</TableCell>
                  <TableCell className="text-right font-semibold text-destructive">{BRL(total)}</TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Últimas Despesas</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow><TableHead>Data</TableHead><TableHead>Descrição</TableHead><TableHead className="text-right">Valor</TableHead></TableRow>
            </TableHeader>
            <TableBody>
              {lancs.slice(0, 50).map((l) => (
                <TableRow key={l.id}>
                  <TableCell className="text-xs whitespace-nowrap">
                    {(l.data_pagamento || l.data_vencimento) ? format(parseISO((l.data_pagamento || l.data_vencimento)!), "dd/MM/yy") : "—"}
                  </TableCell>
                  <TableCell className="max-w-xs truncate">{l.descricao || l.categoria || "—"}</TableCell>
                  <TableCell className="text-right text-destructive">{BRL(Number(l.valor || 0))}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

// ============ Aba: Resumo Mensal (últimos 6 meses) ============
function ResumoMensalTab({ lancs }: { lancs: FinLancamento[] }) {
  const data = useMemo(() => {
    const buckets: Record<string, { mes: string; Recebido: number; AReceber: number; Despesas: number; Saldo: number }> = {};
    const hoje = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = subMonths(hoje, i);
      const key = format(d, "yyyy-MM");
      buckets[key] = { mes: format(d, "MMM/yy", { locale: ptBR }), Recebido: 0, AReceber: 0, Despesas: 0, Saldo: 0 };
    }
    for (const l of lancs) {
      if (l.status === "cancelado") continue;
      const ref = l.data_pagamento || l.data_vencimento;
      if (!ref) continue;
      const key = ref.slice(0, 7);
      if (!buckets[key]) continue;
      const v = Number(l.valor || 0);
      if (l.tipo === "receita") {
        if (l.status === "pago" || l.status === "recebido") buckets[key].Recebido += v;
        else buckets[key].AReceber += v;
      } else {
        buckets[key].Despesas += v;
      }
      buckets[key].Saldo = buckets[key].Recebido - buckets[key].Despesas;
    }
    return Object.values(buckets);
  }, [lancs]);

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">Recebido vs A Receber vs Despesas — últimos 6 meses</CardTitle>
      </CardHeader>
      <CardContent>
        <ResponsiveContainer width="100%" height={340}>
          <BarChart data={data}>
            <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
            <XAxis dataKey="mes" fontSize={12} />
            <YAxis tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`} fontSize={12} />
            <Tooltip formatter={(v: number) => BRL(v)} />
            <Legend />
            <Bar dataKey="Recebido" fill="hsl(160, 60%, 45%)" radius={[6, 6, 0, 0]} />
            <Bar dataKey="AReceber" fill="hsl(40, 90%, 55%)" radius={[6, 6, 0, 0]} />
            <Bar dataKey="Despesas" fill="hsl(0, 72%, 55%)" radius={[6, 6, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-4">
          {data.slice(-1).map((d) => (
            <div key={d.mes} className="col-span-full text-center text-sm text-muted-foreground">
              Saldo do mês corrente: <span className={`font-semibold ${d.Saldo >= 0 ? "text-emerald-600" : "text-destructive"}`}>{BRL(d.Saldo)}</span>
            </div>
          ))}
        </div>
        <div className="mt-3 text-xs text-muted-foreground flex items-center gap-1">
          Ver detalhes completos: <Link to="/financeiro/relatorios" className="text-primary hover:underline">Relatórios</Link>
          <ArrowRight className="w-3 h-3" />
        </div>
      </CardContent>
    </Card>
  );
}
