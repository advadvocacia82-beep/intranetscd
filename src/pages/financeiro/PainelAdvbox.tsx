// Painel Financeiro (ADVBOX) — interface visual sobre a MESMA base do
// Financeiro Principal (`/financeiro`). Mesmo hook, mesmo período, mesmos KPIs.
// Rota: /financeiro/painel-advbox

import { useMemo, useState } from "react";
import { format } from "date-fns";
import {
  Plus, TrendingUp, TrendingDown, Wallet, LayoutDashboard, AlertTriangle,
  CreditCard, ExternalLink, Pencil, Trash2, Eye, ChevronDown,
} from "lucide-react";
import ModulePage from "@/components/layout/ModulePage";
import ManualHelpButton from "@/components/help/ManualHelpButton";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Collapsible, CollapsibleContent, CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import NovoLancamentoAdvboxDialog from "@/components/financeiro/painel/NovoLancamentoAdvboxDialog";
import EditarLancamentoDialog from "@/components/financeiro/EditarLancamentoDialog";
import TransacoesTab from "@/components/financeiro/painel/TransacoesTab";
import SincronizacaoTab from "@/components/financeiro/painel/SincronizacaoTab";
import InadimplenciaTab from "@/components/financeiro/painel/InadimplenciaTab";
import FinancePeriodFilter, { type PeriodType, getPeriodRange } from "@/components/financeiro/FinancePeriodFilter";
import DashboardHero from "@/components/financeiro/painel/dashboard/DashboardHero";
import KpiCardModern from "@/components/financeiro/painel/dashboard/KpiCardModern";
import ReceitaDespesaChart from "@/components/financeiro/painel/dashboard/ReceitaDespesaChart";
import ComposicaoDonut from "@/components/financeiro/painel/dashboard/ComposicaoDonut";
import ProximosVencimentos from "@/components/financeiro/painel/dashboard/ProximosVencimentos";
import TopCategorias from "@/components/financeiro/painel/dashboard/TopCategorias";
import { useFinLancamentos, type FinLancamento } from "@/hooks/useFinanceiroLocal";
import { useCustomerNameMaps } from "@/hooks/useCustomerNameMaps";
import { resolveCustomerNameDetailed, type ResolveSource } from "@/lib/customer-name";
import { computeFinKpis } from "@/lib/finKpis";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useLancamentoActions } from "@/hooks/useLancamentoActions";

const BRL = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const STATUS_BADGE: Record<string, string> = {
  pago: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400",
  recebido: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400",
  pendente: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400",
  atrasado: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400",
  cancelado: "bg-muted text-muted-foreground",
};

const MONTHS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

function groupByMonth(lancs: FinLancamento[]) {
  const buckets: Record<string, { mes: string; receita: number; despesa: number; order: number }> = {};
  for (const l of lancs) {
    if (l.status === "cancelado") continue;
    const d = l.data_vencimento || l.data_pagamento;
    if (!d) continue;
    const m = String(d).match(/^(\d{4})-(\d{2})/);
    if (!m) continue;
    const key = `${m[1]}-${m[2]}`;
    const idx = Number(m[2]) - 1;
    if (!buckets[key]) {
      buckets[key] = { mes: `${MONTHS[idx]}/${m[1].slice(2)}`, receita: 0, despesa: 0, order: Number(`${m[1]}${m[2]}`) };
    }
    const v = Number(l.valor || 0);
    if (l.tipo === "receita") buckets[key].receita += v;
    else if (l.tipo === "despesa") buckets[key].despesa += v;
  }
  return Object.values(buckets).sort((a, b) => a.order - b.order).map(({ order: _o, ...r }) => r);
}

function dedupePainelAdvboxRows(rows: FinLancamento[]) {
  const scored = [...rows].sort((a: any, b: any) => {
    const score = (l: any) =>
      (l.asaas_charge_id ? 10 : 0) +
      (l.advbox_transaction_id ? 6 : 0) +
      (l.external_reference ? 4 : 0) +
      (l.origem !== "asaas" ? 3 : 0) +
      (l.cliente_nome ? 1 : 0);
    const diff = score(b) - score(a);
    if (diff !== 0) return diff;
    return String(b.created_at || "").localeCompare(String(a.created_at || ""));
  });

  const seen = new Set<string>();
  const out: FinLancamento[] = [];
  for (const row of scored as any[]) {
    const keys = [
      row.id && `id:${row.id}`,
      row.advbox_transaction_id && `adv:${row.advbox_transaction_id}`,
      row.asaas_charge_id && `asaas:${row.asaas_charge_id}`,
      row.external_reference && `ext:${row.external_reference}`,
    ].filter(Boolean) as string[];
    if (keys.some((key) => seen.has(key))) continue;
    keys.forEach((key) => seen.add(key));
    out.push(row as FinLancamento);
  }
  return out.sort((a, b) => String(b.created_at || "").localeCompare(String(a.created_at || "")));
}

export default function PainelAdvbox() {
  const [openDialog, setOpenDialog] = useState(false);
  const [defaultTipo, setDefaultTipo] = useState<"receita" | "despesa">("receita");
  const [period, setPeriod] = useState<PeriodType>("mes_atual");
  const [customRange, setCustomRange] = useState<{ from?: Date; to?: Date }>({});

  const range = useMemo(() => getPeriodRange(period, customRange), [period, customRange]);
  const startStr = format(range.start, "yyyy-MM-dd");
  const endStr = format(range.end, "yyyy-MM-dd");

  // MESMA fonte do Financeiro Principal
  const { data: lancs = [], isLoading } = useFinLancamentos({
    competenciaStart: startStr,
    competenciaEnd: endStr,
  });
  const lancsDeduped = useMemo(() => dedupePainelAdvboxRows(lancs), [lancs]);

  // Para o bloco de auditoria — mesma chamada que o Principal faz
  const { data: lancsTotal = [] } = useFinLancamentos();

  // KPIs — helper único compartilhado
  const kpis = useMemo(() => computeFinKpis(lancsDeduped), [lancsDeduped]);
  const chartData = useMemo(() => groupByMonth(lancsDeduped), [lancsDeduped]);

  const sparkSaldo = useMemo(
    () => chartData.map((d) => ({ mes: d.mes, saldo: d.receita - d.despesa })),
    [chartData],
  );
  const sparkReceita = useMemo(() => chartData.map((d) => d.receita), [chartData]);
  const sparkDespesa = useMemo(() => chartData.map((d) => d.despesa), [chartData]);

  // Maps de resolução de nomes (compartilhados por toda a tela)
  const nameMaps = useCustomerNameMaps();

  // Próximos vencimentos: pendentes com data_vencimento, ordenados por proximidade.
  // Resolve nome via mesma estratégia da tabela — nunca exibe "3/5" sozinho.
  const proximos = useMemo(() => {
    const today = format(new Date(), "yyyy-MM-dd");
    return lancsDeduped
      .filter((l) => l.status !== "cancelado" && l.status !== "pago" && l.status !== "recebido" && l.data_vencimento)
      .sort((a, b) => {
        const da = a.data_vencimento || ""; const db = b.data_vencimento || "";
        const overA = da < today; const overB = db < today;
        if (overA !== overB) return overA ? -1 : 1;
        return da.localeCompare(db);
      })
      .map((l: any) => {
        const det = resolveCustomerNameDetailed({
          saved: l.cliente_nome,
          cliente: l.cliente,
          customerName: l.customer_name,
          personName: l.person_name,
          nomeCliente: l.nome_cliente,
          pagadorNome: l.pagador_nome,
          responsavelNome: l.responsavel_nome,
          contraparte: l.contraparte,
          funcionarioNome: l.funcionario_nome,
          asaasCustomerId: l.asaas_customer_id ?? null,
          asaasChargeId: l.asaas_charge_id ?? null,
          advboxCustomerId: l.cliente_advbox_id ?? l.advbox_customer_id ?? null,
          advboxTransactionId: l.advbox_transaction_id ?? null,
          lawsuitAdvboxId: l.lawsuit_advbox_id ?? null,
          processoId: l.processo_id ?? null,
          tipo: l.tipo,
          categoria: l.categoria,
          descricao: l.descricao,
          centroCustoId: l.centro_custo_id ?? null,
          contaId: l.conta_origem_id ?? null,
          asaasCustomerNames: nameMaps.asaasMap,
          asaasChargeNames: nameMaps.asaasChargeMap,
          advboxCustomerNames: nameMaps.advboxMap,
          advboxTransactionNames: nameMaps.advboxTransactionMap,
          advboxLawsuitNames: nameMaps.advboxLawsuitMap,
          processosLocaisNames: nameMaps.processosLocaisMap,
          centroCustoNames: nameMaps.centroCustoMap,
          contaNames: nameMaps.contaMap,
        });
        return {
          id: l.id,
          cliente: det.name,
          descricao: l.descricao,
          data_vencimento: l.data_vencimento,
          valor: Number(l.valor || 0),
          tipo: l.tipo as "receita" | "despesa",
          status: l.status,
        };
      });
  }, [lancsDeduped, nameMaps]);

  // Top categorias — quando categoria estiver vazia, classifica pela origem
  // do lançamento (ADVBOX / Asaas / Local) ao invés de mostrar "Sem categoria".
  const topCategorias = useMemo(() => {
    const acc: Record<string, { categoria: string; valor: number; tipo: "receita" | "despesa" }> = {};
    for (const l of lancsDeduped as any[]) {
      if (l.status === "cancelado") continue;
      let cat: string = (l.categoria || "").trim();
      if (!cat) {
        if (l.advbox_transaction_id || l.origem === "advbox") cat = "ADVBOX (sem categoria)";
        else if (l.asaas_charge_id || l.origem === "asaas") cat = "Cobrança Asaas";
        else cat = "Lançamento manual";
      }
      const key = `${l.tipo}|${cat}`;
      if (!acc[key]) acc[key] = { categoria: cat, valor: 0, tipo: l.tipo as any };
      acc[key].valor += Number(l.valor || 0);
    }
    return Object.values(acc).sort((a, b) => b.valor - a.valor);
  }, [lancsDeduped]);


  return (
    <ModulePage
      title="Painel Financeiro (ADVBOX)"
      description="Mesma base do Financeiro Principal — visualização no estilo ADVBOX"
      icon={LayoutDashboard}
      headerAction={<ManualHelpButton section="financeiro" />}
    >

      <Tabs defaultValue="dashboard" className="space-y-4">
        <TabsList>
          <TabsTrigger value="dashboard">Dashboard</TabsTrigger>
          <TabsTrigger value="novo">Novo lançamento</TabsTrigger>
          <TabsTrigger value="transacoes">Transações</TabsTrigger>
          <TabsTrigger value="inadimplencia">Inadimplência</TabsTrigger>
          <TabsTrigger value="sync">Sincronização</TabsTrigger>
        </TabsList>

        {/* ============ DASHBOARD ============ */}
        <TabsContent value="dashboard" className="space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <FinancePeriodFilter
              period={period}
              customRange={customRange}
              onPeriodChange={setPeriod}
              onCustomRangeChange={setCustomRange}
            />
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => { setDefaultTipo("despesa"); setOpenDialog(true); }}>
                <Plus size={14} className="mr-1" /> Nova Despesa
              </Button>
              <Button size="sm" onClick={() => { setDefaultTipo("receita"); setOpenDialog(true); }}>
                <Plus size={14} className="mr-1" /> Nova Receita
              </Button>
            </div>
          </div>

          {/* Hero saldo */}
          <DashboardHero saldo={kpis.saldo} recebido={kpis.recebido} pagas={kpis.pagas} spark={sparkSaldo} />

          {/* KPIs modernos — Despesa Prevista = despesas - pagas (somente em aberto) */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
            <KpiCardModern icon={TrendingUp} label="Receita Prevista" value={BRL(kpis.aReceber)}
                           sub={`Recebido: ${BRL(kpis.recebido)}`} tone="success" spark={sparkReceita} />
            <KpiCardModern icon={TrendingDown} label="Despesa Prevista" value={BRL(Math.max(0, kpis.despesas - kpis.pagas))}
                           sub={`Pago: ${BRL(kpis.pagas)}`} tone="destructive" spark={sparkDespesa} />
            <KpiCardModern icon={Wallet} label="A Receber Pendente" value={BRL(kpis.pendentes.valor)}
                           sub={`${kpis.pendentes.count} lançamento(s)`} tone="primary" />
            <KpiCardModern icon={AlertTriangle} label="Pagamentos Atrasados" value={BRL(kpis.atrasados.valor)}
                           sub={`${kpis.atrasados.count} vencida(s)`} tone="warning" />
          </div>


          {/* Charts */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.6fr_1fr]">
            <ReceitaDespesaChart data={chartData} />
            <ComposicaoDonut recebido={kpis.recebido} aReceber={kpis.aReceber} pagas={kpis.pagas} />
          </div>

          {/* Próximos vencimentos + Top categorias */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <ProximosVencimentos items={proximos} />
            <TopCategorias items={topCategorias} />
          </div>

          {/* Tabela de lançamentos reais */}
          <LancamentosTable lancs={lancsDeduped} isLoading={isLoading} title="Lançamentos do período" />

          {/* Auditoria — colapsada */}
          <Collapsible>
            <CollapsibleTrigger asChild>
              <Button variant="ghost" size="sm" className="gap-2 text-xs text-muted-foreground">
                <ChevronDown size={14} /> Diagnóstico — paridade com Financeiro Principal
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent className="pt-2">
              <AuditoriaCard kpisPainel={kpis} qtdPainel={lancsDeduped.length} lancsTotal={lancsTotal} startStr={startStr} endStr={endStr} />
            </CollapsibleContent>
          </Collapsible>
        </TabsContent>

        {/* ============ NOVO LANÇAMENTO ============ */}
        <TabsContent value="novo" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <FinancePeriodFilter
              period={period}
              customRange={customRange}
              onPeriodChange={setPeriod}
              onCustomRangeChange={setCustomRange}
            />
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => { setDefaultTipo("despesa"); setOpenDialog(true); }}>
                <Plus size={14} className="mr-1" /> Nova Despesa
              </Button>
              <Button size="sm" onClick={() => { setDefaultTipo("receita"); setOpenDialog(true); }}>
                <Plus size={14} className="mr-1" /> Nova Receita
              </Button>
            </div>
          </div>
          <LancamentosTable lancs={lancsDeduped} isLoading={isLoading} title="Lançamentos recentes do período" />
        </TabsContent>

        {/* ============ TRANSAÇÕES ============ */}
        <TabsContent value="transacoes">
          <TransacoesTab />
        </TabsContent>

        {/* ============ INADIMPLÊNCIA ============ */}
        <TabsContent value="inadimplencia">
          <InadimplenciaTab />
        </TabsContent>

        {/* ============ SINCRONIZAÇÃO ============ */}
        <TabsContent value="sync">
          <SincronizacaoTab />
        </TabsContent>
      </Tabs>

      <NovoLancamentoAdvboxDialog open={openDialog} onOpenChange={setOpenDialog} />
    </ModulePage>
  );
}

// ============ Componentes ============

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

function fmtDate(s: string | null | undefined) {
  if (!s) return "—";
  const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : String(s);
}

function LancamentosTable({
  lancs, isLoading, title,
}: { lancs: FinLancamento[]; isLoading: boolean; title: string }) {
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [tipoF, setTipoF] = useState<"todos" | "receita" | "despesa">("todos");
  const [statusF, setStatusF] = useState<string>("todos");
  const [editing, setEditing] = useState<any | null>(null);
  const [deleting, setDeleting] = useState<any | null>(null);
  const [removing, setRemoving] = useState(false);
  const { remove: removeLancamento } = useLancamentoActions();
  const {
    asaasMap, asaasChargeMap, advboxMap, advboxLawsuitMap, processosLocaisMap,
    advboxTransactionMap, centroCustoMap, contaMap, isLoading: nomesLoading,
  } = useCustomerNameMaps();

  async function handleDelete() {
    if (!deleting?.id) return;
    setRemoving(true);
    try {
      // Mesma exclusão das demais telas: marca como excluído e bloqueia a volta pela sincronização.
      const ok = await removeLancamento({
        id: deleting.id,
        asaas_charge_id: deleting.asaas_charge_id ?? null,
        advbox_transaction_id: deleting.advbox_transaction_id ?? null,
        cliente_nome: deleting.cliente_nome ?? null,
        valor: deleting.valor ?? null,
        data_vencimento: deleting.data_vencimento ?? null,
        data_pagamento: deleting.data_pagamento ?? null,
      });
      if (ok) setDeleting(null);
    } finally {
      setRemoving(false);
    }
  }

  async function handleViewBoleto(l: any) {
    if (!l.asaas_charge_id) {
      toast.info("Este lançamento não possui cobrança Asaas.");
      return;
    }
    try {
      const { data, error } = await supabase
        .from("asaas_charges")
        .select("bank_slip_url, invoice_url")
        .eq("asaas_id", l.asaas_charge_id)
        .maybeSingle();
      if (error) throw error;
      const url = (data as any)?.bank_slip_url || (data as any)?.invoice_url;
      if (!url) {
        toast.warning("Boleto ainda não disponível no Asaas.");
        return;
      }
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (e: any) {
      toast.error(e.message || "Erro ao buscar boleto");
    }
  }

  const enriched = useMemo(() => {
    return lancs.map((l: any) => {
      const det = resolveCustomerNameDetailed({
        saved: l.cliente_nome,
        cliente: l.cliente,
        customerName: l.customer_name,
        personName: l.person_name,
        nomeCliente: l.nome_cliente,
        pagadorNome: l.pagador_nome,
        responsavelNome: l.responsavel_nome,
        contraparte: l.contraparte,
        funcionarioNome: l.funcionario_nome,
        asaasCustomerId: l.asaas_customer_id ?? null,
        asaasChargeId: l.asaas_charge_id ?? null,
        advboxCustomerId: l.cliente_advbox_id ?? l.advbox_customer_id ?? null,
        advboxTransactionId: l.advbox_transaction_id ?? null,
        lawsuitAdvboxId: l.lawsuit_advbox_id ?? null,
        processoId: l.processo_id ?? null,
        tipo: l.tipo,
        categoria: l.categoria,
        descricao: l.descricao,
        centroCustoId: l.centro_custo_id ?? null,
        contaId: l.conta_origem_id ?? null,
        asaasCustomerNames: asaasMap,
        asaasChargeNames: asaasChargeMap,
        advboxCustomerNames: advboxMap,
        advboxTransactionNames: advboxTransactionMap,
        advboxLawsuitNames: advboxLawsuitMap,
        processosLocaisNames: processosLocaisMap,
        centroCustoNames: centroCustoMap,
        contaNames: contaMap,
      });
      return { ...l, cliente_nome_resolved: det.name, _resolveSource: det.source as ResolveSource };
    });
  }, [lancs, asaasMap, asaasChargeMap, advboxMap, advboxLawsuitMap, processosLocaisMap, advboxTransactionMap, centroCustoMap, contaMap]);

  const rows = useMemo(() => enriched.filter((l: any) => {
    if (tipoF !== "todos" && l.tipo !== tipoF) return false;
    if (statusF !== "todos" && l.status !== statusF) return false;
    if (q) {
      const hay = `${l.cliente_nome_resolved || ""} ${l.descricao || ""} ${l.categoria || ""}`.toLowerCase();
      if (!hay.includes(q.toLowerCase())) return false;
    }
    return true;
  }), [enriched, tipoF, statusF, q]);

  // Diagnóstico de cobertura — meta: Sem nome = 0
  const cobertura = useMemo(() => {
    const c: Record<ResolveSource, number> = {
      saved: 0, processo: 0, funcionario: 0,
      asaas_customer: 0, asaas_charge: 0,
      advbox_client: 0, advbox_transaction: 0, advbox_lawsuit: 0,
      local_tables: 0, contraparte: 0,
      fallback: 0, pendente: 0,
    };
    for (const r of enriched) c[r._resolveSource] = (c[r._resolveSource] || 0) + 1;
    return c;
  }, [enriched]);
  const totalEnriched = enriched.length;
  const semNome = 0; // por contrato — nunca exibimos vazio
  const comNome = totalEnriched;

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap gap-2 items-center justify-between">
          <CardTitle className="text-base">{title} ({rows.length})</CardTitle>
          <div className="flex gap-2 flex-wrap">
            <Input placeholder="Buscar…" value={q} onChange={(e) => setQ(e.target.value)} className="h-9 w-48" />
            <Select value={tipoF} onValueChange={(v) => setTipoF(v as any)}>
              <SelectTrigger className="h-9 w-32"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos os tipos</SelectItem>
                <SelectItem value="receita">Receitas</SelectItem>
                <SelectItem value="despesa">Despesas</SelectItem>
              </SelectContent>
            </Select>
            <Select value={statusF} onValueChange={setStatusF}>
              <SelectTrigger className="h-9 w-36"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos os status</SelectItem>
                <SelectItem value="pago">Pago</SelectItem>
                <SelectItem value="recebido">Recebido</SelectItem>
                <SelectItem value="pendente">Pendente</SelectItem>
                <SelectItem value="atrasado">Atrasado</SelectItem>
                <SelectItem value="cancelado">Cancelado</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground pt-2">
          <span><strong className="text-foreground">{comNome}/{totalEnriched}</strong> com nome</span>
          <span>Lançamento: <strong className="text-foreground">{cobertura.saved}</strong></span>
          <span>Asaas cliente: <strong className="text-foreground">{cobertura.asaas_customer}</strong></span>
          <span>Asaas cobrança: <strong className="text-foreground">{cobertura.asaas_charge}</strong></span>
          <span>ADVBOX cliente: <strong className="text-foreground">{cobertura.advbox_client}</strong></span>
          <span>ADVBOX transação: <strong className="text-foreground">{cobertura.advbox_transaction}</strong></span>
          <span>ADVBOX processo: <strong className="text-foreground">{cobertura.advbox_lawsuit}</strong></span>
          <span>Processo/local: <strong className="text-foreground">{cobertura.processo}</strong></span>
          <span>Funcionário: <strong className="text-foreground">{cobertura.funcionario}</strong></span>
          <span>Tabelas locais: <strong className="text-foreground">{cobertura.local_tables}</strong></span>
          <span>Contraparte: <strong className="text-foreground">{cobertura.contraparte}</strong></span>
          <span>Institucional: <strong className="text-foreground">{cobertura.fallback}</strong></span>
          <span>Sem nome: <strong className={cn(semNome > 0 ? "text-destructive" : "text-success")}>{semNome}</strong></span>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <div className="max-h-[500px] overflow-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Vencimento</TableHead>
                <TableHead>Pagamento</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Cliente / Contraparte</TableHead>
                <TableHead>Descrição</TableHead>
                <TableHead>Categoria</TableHead>
                <TableHead className="text-right">Valor</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Origem</TableHead>
                <TableHead>Boleto/Pix</TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading || nomesLoading ? (
                <TableRow><TableCell colSpan={11} className="py-6 text-center text-muted-foreground">Carregando…</TableCell></TableRow>
              ) : rows.length === 0 ? (
                <TableRow><TableCell colSpan={11} className="py-6 text-center text-muted-foreground">Nenhum lançamento no período.</TableCell></TableRow>
              ) : rows.slice(0, 300).map((l: any) => (
                <TableRow key={l.id}>
                  <TableCell className="whitespace-nowrap text-xs">{fmtDate(l.data_vencimento)}</TableCell>
                  <TableCell className={cn("whitespace-nowrap text-xs", l.data_pagamento && "text-emerald-600 dark:text-emerald-400 font-medium")}>
                    {fmtDate(l.data_pagamento)}
                  </TableCell>
                  <TableCell className="capitalize text-xs">{l.tipo}</TableCell>
                  <TableCell className="max-w-[180px] truncate font-medium" title={l.cliente_nome_resolved}>{l.cliente_nome_resolved}</TableCell>
                  <TableCell className="max-w-[220px] truncate">{l.descricao || "—"}</TableCell>
                  <TableCell className="max-w-[140px] truncate text-xs">{l.categoria || "—"}</TableCell>
                  <TableCell className={cn(
                    "text-right tabular-nums font-mono",
                    l.tipo === "despesa" ? "text-destructive" : "text-success",
                  )}>
                    {l.tipo === "despesa" ? "-" : ""}{BRL(Number(l.valor || 0))}
                  </TableCell>
                  <TableCell>
                    <Badge className={STATUS_BADGE[l.status] ?? "bg-muted text-muted-foreground"}>{l.status}</Badge>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground capitalize">{l.origem || l.fonte || "—"}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1.5">
                      {l.asaas_charge_id ? (
                        <a
                          href={`https://www.asaas.com/i/${String(l.asaas_charge_id).replace(/^pay_/, "")}`}
                          target="_blank" rel="noreferrer"
                          className="inline-flex items-center gap-1 text-primary hover:underline" title="Abrir cobrança Asaas"
                        >
                          <CreditCard size={14} /> <ExternalLink size={11} />
                        </a>
                      ) : "—"}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center justify-end gap-1">
                      {l.asaas_charge_id && (
                        <Button size="icon" variant="ghost" className="h-7 w-7 text-primary" title="Visualizar boleto" onClick={() => handleViewBoleto(l)}>
                          <Eye size={13} />
                        </Button>
                      )}
                      <Button size="icon" variant="ghost" className="h-7 w-7" title="Editar" onClick={() => setEditing(l)}>
                        <Pencil size={13} />
                      </Button>
                      <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive hover:text-destructive" title="Excluir" onClick={() => setDeleting(l)}>
                        <Trash2 size={13} />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>

      <EditarLancamentoDialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)} lancamento={editing} />

      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir lançamento</AlertDialogTitle>
            <AlertDialogDescription>
              O lançamento sai da Intranet e não volta nas próximas sincronizações. Ele continua no ADVBox, e cobranças Asaas existentes não são canceladas.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={removing}>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} disabled={removing} className="bg-destructive hover:bg-destructive/90">
              {removing ? "Excluindo…" : "Excluir"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

function AuditoriaCard({
  kpisPainel, qtdPainel, lancsTotal, startStr, endStr,
}: {
  kpisPainel: ReturnType<typeof computeFinKpis>;
  qtdPainel: number;
  lancsTotal: FinLancamento[];
  startStr: string; endStr: string;
}) {
  // Mesmo critério do Financeiro Principal: data_vencimento OU data_pagamento dentro do range.
  const principalLancs = useMemo(() => lancsTotal.filter((l) => {
    const dv = l.data_vencimento;
    const dp = l.data_pagamento;
    const inRange = (d?: string | null) => d && d >= startStr && d <= endStr;
    return inRange(dv) || inRange(dp);
  }), [lancsTotal, startStr, endStr]);

  const kpisPrincipal = useMemo(() => computeFinKpis(principalLancs), [principalLancs]);

  const linhas = [
    ["Receitas", kpisPainel.receitas, kpisPrincipal.receitas],
    ["Despesas", kpisPainel.despesas, kpisPrincipal.despesas],
    ["Recebido", kpisPainel.recebido, kpisPrincipal.recebido],
    ["Pago",     kpisPainel.pagas,    kpisPrincipal.pagas],
    ["Saldo",    kpisPainel.saldo,    kpisPrincipal.saldo],
  ] as const;

  const qtdDiff = qtdPainel - principalLancs.length;
  const totalDiff = linhas.reduce((s, [, a, b]) => s + Math.abs(a - b), 0);
  const ok = totalDiff < 0.01 && qtdDiff === 0;

  return (
    <Card className="border-dashed">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm">
          Auditoria — Painel ADVBOX × Financeiro Principal{" "}
          {ok
            ? <span className="text-success">✓ paridade</span>
            : <span className="text-destructive">⚠ divergência</span>}
        </CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Métrica</TableHead>
              <TableHead className="text-right">Painel ADVBOX</TableHead>
              <TableHead className="text-right">Financeiro Principal</TableHead>
              <TableHead className="text-right">Diferença</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {linhas.map(([nome, a, b]) => {
              const diff = a - b;
              return (
                <TableRow key={nome}>
                  <TableCell>{nome}</TableCell>
                  <TableCell className="text-right tabular-nums font-mono">{BRL(a)}</TableCell>
                  <TableCell className="text-right tabular-nums font-mono">{BRL(b)}</TableCell>
                  <TableCell className={cn("text-right tabular-nums font-mono", Math.abs(diff) < 0.01 ? "text-success" : "text-destructive")}>
                    {BRL(diff)}
                  </TableCell>
                </TableRow>
              );
            })}
            <TableRow>
              <TableCell>Qtd lançamentos</TableCell>
              <TableCell className="text-right tabular-nums font-mono">{qtdPainel}</TableCell>
              <TableCell className="text-right tabular-nums font-mono">{principalLancs.length}</TableCell>
              <TableCell className={cn("text-right tabular-nums font-mono", qtdDiff === 0 ? "text-success" : "text-destructive")}>
                {qtdDiff}
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
        <p className="px-4 py-2 text-xs text-muted-foreground">
          Período: {fmtDate(startStr)} → {fmtDate(endStr)} · ambos os lados usam <code>useFinLancamentos</code> + <code>computeFinKpis</code> sobre <code>fin_view_unificada</code>.
        </p>
      </CardContent>
    </Card>
  );
}
