// Painel Financeiro — espelho ADVBOX consolidado (Local + ADVBOX + Asaas)
// Rota: /financeiro/painel-advbox

import { useMemo, useState } from "react";
import {
  Plus, TrendingUp, TrendingDown, Wallet, LayoutDashboard, AlertTriangle,
} from "lucide-react";
import ModulePage from "@/components/layout/ModulePage";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend,
} from "recharts";
import NovoLancamentoDialog from "@/components/financeiro/NovoLancamentoDialog";
import TransacoesTab from "@/components/financeiro/painel/TransacoesTab";
import SincronizacaoTab from "@/components/financeiro/painel/SincronizacaoTab";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { usePainelAdvboxData } from "@/hooks/usePainelAdvboxData";
import {
  computeRange, filtrarLancamentos, groupByMonth,
  type DateField, type Periodo,
} from "@/components/financeiro/painel/consolidarLancamentos";
import { cn } from "@/lib/utils";

const BRL = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export default function PainelAdvbox() {
  const [openDialog, setOpenDialog] = useState(false);
  const [dateField, setDateField] = useState<DateField>("data_vencimento");
  const [periodo, setPeriodo] = useState<Periodo>("mes_atual");
  const [customFrom, setCustomFrom] = useState<string>("");
  const [customTo, setCustomTo] = useState<string>("");
  const [tipo, setTipo] = useState<"todos" | "receita" | "despesa">("todos");
  const [origem, setOrigem] = useState<string>("todos");
  const [status, setStatus] = useState<string>("todos");
  const [search, setSearch] = useState("");

  const { data: allRows = [], isLoading } = usePainelAdvboxData();
  const range = useMemo(() => computeRange(periodo, customFrom, customTo), [periodo, customFrom, customTo]);

  const list = useMemo(
    () => filtrarLancamentos(allRows, { tipo, origem, status, dateField, from: range.from, to: range.to, search }),
    [allRows, tipo, origem, status, dateField, range.from, range.to, search],
  );

  // KPIs com a MESMA REGRA do Financeiro Principal (src/pages/financeiro/Financeiro.tsx)
  const kpis = useMemo(() => {
    const today = new Date();
    const todayStr = today.toISOString().slice(0, 10);
    const ativos = list.filter((l) => String(l.status) !== "cancelado");

    const aReceber = ativos
      .filter((l) => l.tipo === "receita" && l.status !== "pago" && l.status !== "recebido")
      .reduce((s, l) => s + Number(l.valor || 0), 0);

    const recebido = ativos
      .filter((l) => l.tipo === "receita" && (l.status === "pago" || l.status === "recebido") && l.data_pagamento)
      .reduce((s, l) => s + Number(l.valor || 0), 0);

    const despesas = ativos
      .filter((l) => l.tipo === "despesa")
      .reduce((s, l) => s + Number(l.valor || 0), 0);

    const despesasPagas = ativos
      .filter((l) => l.tipo === "despesa" && l.data_pagamento)
      .reduce((s, l) => s + Number(l.valor || 0), 0);

    const atrasados = ativos.filter((l) =>
      l.tipo === "receita" &&
      l.status !== "pago" && l.status !== "recebido" &&
      l.data_vencimento && l.data_vencimento < todayStr,
    );
    const atrasadosValor = atrasados.reduce((s, l) => s + Number(l.valor || 0), 0);

    return {
      saldo: recebido - despesasPagas,
      aReceber, recebido,
      despesas, despesasPagas,
      atrasadosValor, atrasadosCount: atrasados.length,
    };
  }, [list]);

  const chartData = useMemo(() => groupByMonth(list, dateField), [list, dateField]);

  const debug = useMemo(() => {
    const byOrigem = { local: 0, advbox: 0, asaas: 0 };
    for (const r of allRows) {
      if (r.origem.includes("advbox")) byOrigem.advbox++;
      else if (r.origem.includes("asaas")) byOrigem.asaas++;
      else byOrigem.local++;
    }
    return { ...byOrigem, consolidado: allRows.length, aposFiltros: list.length };
  }, [allRows, list]);

  const mesAtualVazio = periodo === "mes_atual" && !isLoading && list.length === 0 && allRows.length > 0;


  return (
    <ModulePage
      title="Painel Financeiro (ADVBOX)"
      description="Consolidado Local + ADVBOX + Asaas, com cobrança opcional e sincronização manual"
      icon={LayoutDashboard}
    >
      <Tabs defaultValue="dashboard" className="space-y-4">
        <TabsList>
          <TabsTrigger value="dashboard">Dashboard</TabsTrigger>
          <TabsTrigger value="novo">Novo lançamento</TabsTrigger>
          <TabsTrigger value="transacoes">Transações</TabsTrigger>
          <TabsTrigger value="sync">Sincronização</TabsTrigger>
        </TabsList>

        <TabsContent value="dashboard" className="space-y-4">
          <div className="flex flex-wrap justify-between gap-2">
            <div className="flex gap-2">
              {([
                { v: "todos", label: "Todos" },
                { v: "receita", label: "Receitas" },
                { v: "despesa", label: "Despesas" },
              ] as const).map((b) => (
                <Button key={b.v} size="sm" variant={tipo === b.v ? "default" : "outline"} onClick={() => setTipo(b.v)}>
                  {b.label}
                </Button>
              ))}
            </div>
            <Button onClick={() => setOpenDialog(true)} className="gap-2">
              <Plus size={16} /> Novo lançamento
            </Button>
          </div>

          {/* Contadores de diagnóstico (Etapa 6) */}
          <Card className="border-dashed">
            <CardContent className="flex flex-wrap items-center gap-x-6 gap-y-1 p-3 text-xs">
              <span className="font-medium text-muted-foreground">Diagnóstico:</span>
              <span>Local: <strong className="text-foreground">{debug.local}</strong></span>
              <span>ADVBOX: <strong className="text-foreground">{debug.advbox}</strong></span>
              <span>Asaas: <strong className="text-foreground">{debug.asaas}</strong></span>
              <span>Consolidado: <strong className="text-foreground">{debug.consolidado}</strong></span>
              <span>Após filtros: <strong className={cn(debug.aposFiltros === 0 ? "text-destructive" : "text-success")}>{debug.aposFiltros}</strong></span>
              {isLoading && <span className="text-muted-foreground">(carregando…)</span>}
            </CardContent>
          </Card>

          {mesAtualVazio && (
            <Card className="border-warning/40 bg-warning/5">
              <CardContent className="p-3 text-sm">
                Não há lançamentos no mês atual com os filtros aplicados. Tente o período <button className="underline font-medium" onClick={() => setPeriodo("todos")}>"Todos"</button> ou <button className="underline font-medium" onClick={() => setPeriodo("ano_atual")}>"Ano atual"</button>.
              </CardContent>
            </Card>
          )}

          {/* Cards — mesma regra do Financeiro Principal */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
            <KpiCard icon={Wallet} label="Saldo (recebido − pago)" value={BRL(kpis.saldo)}
                     tone={kpis.saldo >= 0 ? "success" : "destructive"} />
            <KpiCard icon={TrendingUp} label="Receita Prevista" value={BRL(kpis.aReceber)}
                     sub={`Recebida: ${BRL(kpis.recebido)}`} tone="success" />
            <KpiCard icon={TrendingDown} label="Despesa Prevista" value={`- ${BRL(kpis.despesas)}`}
                     sub={`Paga: ${BRL(kpis.despesasPagas)}`} tone="destructive" />
            <KpiCard icon={AlertTriangle} label="Pagamentos Atrasados" value={BRL(kpis.atrasadosValor)}
                     sub={`${kpis.atrasadosCount} vencida(s)`} tone="destructive" />
          </div>


          {/* Gráfico */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Receitas x Despesas — por {dateField === "data_vencimento" ? "vencimento" : dateField === "data_pagamento" ? "pagamento" : "competência"}
              </CardTitle>
            </CardHeader>
            <CardContent className="h-[280px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="mes" className="text-xs" />
                  <YAxis className="text-xs" tickFormatter={(v) => `R$ ${(v / 1000).toFixed(0)}k`} />
                  <Tooltip formatter={(v: any) => BRL(Number(v))} />
                  <Legend />
                  <Bar dataKey="receita" name="Receita" fill="hsl(var(--success))" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="despesa" name="Despesa" fill="hsl(var(--destructive))" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* Filtros */}
          <Card>
            <CardContent className="grid grid-cols-2 gap-3 p-4 md:grid-cols-6">
              <Select value={dateField} onValueChange={(v) => setDateField(v as DateField)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="data_vencimento">Vencimento</SelectItem>
                  <SelectItem value="data_pagamento">Pagamento</SelectItem>
                  <SelectItem value="competencia">Competência</SelectItem>
                </SelectContent>
              </Select>
              <Select value={periodo} onValueChange={(v) => setPeriodo(v as Periodo)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="mes_atual">Mês atual</SelectItem>
                  <SelectItem value="mes_anterior">Mês anterior</SelectItem>
                  <SelectItem value="ultimos_30">Últimos 30 dias</SelectItem>
                  <SelectItem value="ano_atual">Ano atual</SelectItem>
                  <SelectItem value="todos">Todos</SelectItem>
                  <SelectItem value="custom">Personalizado</SelectItem>
                </SelectContent>
              </Select>
              {periodo === "custom" ? (
                <>
                  <Input type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} />
                  <Input type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} />
                </>
              ) : (
                <>
                  <Select value={origem} onValueChange={setOrigem}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="todos">Todas as origens</SelectItem>
                      <SelectItem value="local">Local</SelectItem>
                      <SelectItem value="advbox">ADVBOX</SelectItem>
                      <SelectItem value="asaas">Asaas</SelectItem>
                    </SelectContent>
                  </Select>
                  <Select value={status} onValueChange={setStatus}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="todos">Todos os status</SelectItem>
                      <SelectItem value="pendente">Pendente</SelectItem>
                      <SelectItem value="vencido">Vencido</SelectItem>
                      <SelectItem value="recebido">Recebido</SelectItem>
                      <SelectItem value="pago">Pago</SelectItem>
                      <SelectItem value="boleto_gerado">Boleto gerado</SelectItem>
                    </SelectContent>
                  </Select>
                </>
              )}
              <Input
                placeholder="Buscar cliente/descrição..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="col-span-2 md:col-span-2"
              />
              <div className="col-span-2 md:col-span-6 text-xs text-muted-foreground">
                {isLoading ? "Carregando..." : `${list.length} lançamento(s) no período`}
              </div>
            </CardContent>
          </Card>

        </TabsContent>


        <TabsContent value="novo">
          <Card>
            <CardContent className="flex flex-col items-center gap-3 p-8">
              <p className="text-sm text-muted-foreground">Abrir o formulário de lançamento financeiro.</p>
              <Button onClick={() => setOpenDialog(true)} className="gap-2">
                <Plus size={16} /> Novo lançamento
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="transacoes">
          <TransacoesTab />
        </TabsContent>

        <TabsContent value="sync">
          <SincronizacaoTab />
        </TabsContent>
      </Tabs>

      <NovoLancamentoDialog open={openDialog} onOpenChange={setOpenDialog} defaultTipo="receita" />
    </ModulePage>
  );
}

function KpiCard({
  icon: Icon, label, value, sub, tone = "default",
}: {
  icon: any; label: string; value: string; sub?: string;
  tone?: "default" | "success" | "destructive";
}) {
  const toneClass =
    tone === "success" ? "text-success" :
    tone === "destructive" ? "text-destructive" : "text-foreground";
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-xs font-medium text-muted-foreground">{label}</CardTitle>
        <Icon size={14} className="text-muted-foreground" />
      </CardHeader>
      <CardContent>
        <div className={cn("text-2xl font-bold font-mono", toneClass)}>{value}</div>
        {sub && <p className="text-xs text-muted-foreground mt-1">{sub}</p>}
      </CardContent>
    </Card>
  );
}
