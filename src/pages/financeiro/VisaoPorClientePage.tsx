/**
 * Visão por Cliente — tela principal do módulo Financeiro.
 *
 * Objetivo: a usuária seleciona UM cliente e vê TUDO dele em um lugar só
 * (lançamentos manuais + cobranças Asaas + RPV/Precatório), em ordem
 * cronológica. Reaproveita a `fin_view_unificada` (que já consolida
 * lançamentos internos + cobranças Asaas + transações ADVBox) e mescla
 * com `rpvs` e `precatorios` para os recebíveis judiciais.
 */
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import ModulePage from "@/components/layout/ModulePage";
import ManualHelpButton from "@/components/help/ManualHelpButton";

import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  Search, Users, Plus, FileText, TrendingUp, TrendingDown, Wallet,
  AlertCircle, CheckCircle2, Clock, DollarSign, Loader2, Download,
} from "lucide-react";
import { format, parseISO, startOfMonth, endOfMonth, subMonths } from "date-fns";
import { ptBR } from "date-fns/locale";
import { cn } from "@/lib/utils";
import NovoLancamentoDialog from "@/components/financeiro/NovoLancamentoDialog";
import EditarLancamentoDialog from "@/components/financeiro/EditarLancamentoDialog";
import LancamentoRowActions from "@/components/financeiro/LancamentoRowActions";
import { useLancamentoActions } from "@/hooks/useLancamentoActions";
import HelpTip from "@/components/ui/HelpTip";
import {
  aggregateByCliente, calcKPIs, exportPDF, fetchUnifiedAll, projetar6Meses,
} from "@/lib/faturamentoCliente";
import { toast } from "sonner";

const fmt = (v: number) =>
  `R$ ${(v || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const normalize = (s: string | null | undefined) =>
  (s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

type Mov = {
  id: string;
  tipo: "receita" | "despesa";
  valor: number;
  data_vencimento: string | null;
  data_pagamento: string | null;
  status: string;
  categoria: string | null;
  cliente_nome: string | null;
  descricao: string | null;
  origem: string | null;
  forma_pagamento: string | null;
  asaas_charge_id: string | null;
  created_at: string;
  fonte: string | null;
};

type ClienteAgg = {
  nome: string;
  totalRecebido: number;
  totalPendente: number;
  totalAtrasado: number;
  saldo: number;
  countPendentes: number;
  ultimoMovimento: string | null;
  status: "em_dia" | "a_vencer" | "inadimplente" | "quitado";
};

type FiltroCliente = "todos" | "em_dia" | "a_vencer" | "inadimplente" | "quitado";
type TabMovimentos = "tudo" | "asaas" | "manuais" | "rpv";

function statusBadge(status: string) {
  const s = status?.toLowerCase();
  if (s === "pago" || s === "recebido") {
    return <Badge className="bg-emerald-500/15 text-emerald-600 border-0">Pago</Badge>;
  }
  if (s === "atrasado") {
    return <Badge className="bg-red-500/15 text-red-600 border-0">Atrasado</Badge>;
  }
  if (s === "cancelado") {
    return <Badge variant="outline">Cancelado</Badge>;
  }
  return <Badge className="bg-amber-500/15 text-amber-600 border-0">Pendente</Badge>;
}

function origemBadge(origem: string | null) {
  const o = (origem || "manual").toLowerCase();
  const map: Record<string, { label: string; cls: string }> = {
    manual: { label: "Manual", cls: "bg-slate-500/15 text-slate-600" },
    asaas: { label: "Asaas", cls: "bg-blue-500/15 text-blue-600" },
    advbox: { label: "ADVBox", cls: "bg-violet-500/15 text-violet-600" },
    rpv: { label: "RPV", cls: "bg-cyan-500/15 text-cyan-600" },
    precatorio: { label: "Precatório", cls: "bg-fuchsia-500/15 text-fuchsia-600" },
  };
  const cfg = map[o] || map.manual;
  return <Badge className={cn(cfg.cls, "border-0")}>{cfg.label}</Badge>;
}

export default function VisaoPorClientePage() {
  const navigate = useNavigate();
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<FiltroCliente>("todos");
  const [ordenacao, setOrdenacao] = useState<"nome" | "devido" | "recente">("devido");
  const [clienteAtivo, setClienteAtivo] = useState<string | null>(null);
  const [tabAtiva, setTabAtiva] = useState<TabMovimentos>("tudo");
  const [novoOpen, setNovoOpen] = useState(false);
  const [editar, setEditar] = useState<any | null>(null);
  const { remove: removeLancamento, deletingId } = useLancamentoActions();

  // Dados unificados
  const { data: movs = [], isLoading } = useQuery({
    queryKey: ["visao_cliente_movs", busca],
    queryFn: async () => {
      const selectCols =
        "id,tipo,valor,data_vencimento,data_pagamento,status,categoria,cliente_nome,descricao,origem,forma_pagamento,asaas_charge_id,created_at,fonte";
      const search = busca.trim();

      if (search.length >= 2) {
        const { data, error } = await (supabase as any)
          .from("fin_view_unificada")
          .select(selectCols)
          .ilike("cliente_nome", `%${search}%`)
          .order("data", { ascending: false, nullsFirst: false })
          .limit(1000);
        if (error) throw error;
        return (data || []) as Mov[];
      }

      const pageSize = 1000;
      const all: Mov[] = [];
      for (let from = 0; from < 5000; from += pageSize) {
        const { data, error } = await (supabase as any)
          .from("fin_view_unificada")
          .select(selectCols)
          .order("data", { ascending: false, nullsFirst: false })
          .range(from, from + pageSize - 1);
        if (error) throw error;
        all.push(...((data || []) as Mov[]));
        if (!data || data.length < pageSize) break;
      }
      return all;
    },
    staleTime: 60_000,
  });

  // Agrega por cliente
  const clientes = useMemo<ClienteAgg[]>(() => {
    const today = new Date();
    const map = new Map<string, ClienteAgg>();
    for (const m of movs) {
      const nome = (m.cliente_nome || "Sem cliente identificado").trim();
      if (!map.has(nome)) {
        map.set(nome, {
          nome,
          totalRecebido: 0,
          totalPendente: 0,
          totalAtrasado: 0,
          saldo: 0,
          countPendentes: 0,
          ultimoMovimento: null,
          status: "em_dia",
        });
      }
      const agg = map.get(nome)!;
      const v = Math.abs(Number(m.valor || 0));
      const pago = m.status === "pago" || m.status === "recebido";
      // Considera RECEITAS e DESPESAS — clientes que são o próprio escritório
      // só têm despesas; ignorar zeraria os KPIs.
      if (m.tipo === "receita" || m.tipo === "despesa") {
        if (pago) {
          agg.totalRecebido += v;
        } else if (m.status !== "cancelado") {
          agg.totalPendente += v;
          agg.countPendentes += 1;
          if (m.data_vencimento && parseISO(m.data_vencimento) < today) {
            agg.totalAtrasado += v;
          }
        }
      }
      agg.saldo = agg.totalRecebido - agg.totalPendente;
      const last = m.data_pagamento || m.data_vencimento || m.created_at?.slice(0, 10) || null;
      if (last && (!agg.ultimoMovimento || last > agg.ultimoMovimento)) agg.ultimoMovimento = last;
    }
    for (const c of map.values()) {
      if (c.totalAtrasado > 0) c.status = "inadimplente";
      else if (c.totalPendente > 0) c.status = "a_vencer";
      else if (c.totalRecebido > 0) c.status = "quitado";
      else c.status = "em_dia";
    }
    return Array.from(map.values());
  }, [movs]);

  // KPIs globais do mês — MESMA lógica usada na aba Transações (fonte da verdade).
  // Recebido/Despesas pagas usam "competência" (data_pagamento || data_vencimento || created_at).
  // Pendente do mês usa data_vencimento no mês. Histórico é o acumulado de pendentes.
  const kpisMes = useMemo(() => {
    const inicio = startOfMonth(new Date()).toISOString().slice(0, 10);
    const fim = endOfMonth(new Date()).toISOString().slice(0, 10);
    const today = new Date();
    const inMonth = (d: string | null | undefined) => !!d && d >= inicio && d <= fim;
    const competencia = (m: Mov) =>
      (m.status === "pago" || m.status === "recebido")
        ? (m.data_pagamento || m.data_vencimento || m.created_at?.slice(0, 10) || null)
        : (m.data_vencimento || m.created_at?.slice(0, 10) || m.data_pagamento || null);

    let recebidoMes = 0;
    let despesasPagasMes = 0;
    let pendenteMes = 0;
    let pendenteHist = 0;
    let inadimplencia = 0;

    for (const m of movs) {
      if (m.status === "cancelado") continue;
      const v = Math.abs(Number(m.valor || 0));
      const pago = m.status === "pago" || m.status === "recebido";
      const comp = competencia(m);

      if (m.tipo === "receita") {
        if (pago && inMonth(comp)) recebidoMes += v;
        if (!pago) {
          pendenteHist += v;
          if (inMonth(m.data_vencimento)) pendenteMes += v;
          if (m.data_vencimento && parseISO(m.data_vencimento) < today) inadimplencia += v;
        }
      } else if (m.tipo === "despesa") {
        if (pago && inMonth(comp)) despesasPagasMes += v;
      }
    }
    return {
      recebidoMes,
      despesasPagasMes,
      pendenteMes,
      pendenteHist,
      inadimplencia,
      saldo: recebidoMes - despesasPagasMes,
    };
  }, [movs]);

  // Filtragem + ordenação da lista de clientes
  const clientesFiltrados = useMemo(() => {
    const q = normalize(busca);
    let arr = clientes;
    if (q) arr = arr.filter((c) => normalize(c.nome).includes(q));
    if (filtro !== "todos") arr = arr.filter((c) => c.status === filtro);
    arr = [...arr].sort((a, b) => {
      if (ordenacao === "nome") return a.nome.localeCompare(b.nome, "pt-BR");
      if (ordenacao === "recente")
        return (b.ultimoMovimento || "").localeCompare(a.ultimoMovimento || "");
      return b.totalPendente - a.totalPendente;
    });
    return arr;
  }, [clientes, busca, filtro, ordenacao]);

  // Top 5 do mês (empty state)
  const top5 = useMemo(() => {
    return [...clientes]
      .filter((c) => c.totalRecebido + c.totalPendente > 0)
      .sort((a, b) => b.totalRecebido + b.totalPendente - (a.totalRecebido + a.totalPendente))
      .slice(0, 5);
  }, [clientes]);

  // Movimentos do cliente selecionado
  const movsCliente = useMemo(() => {
    if (!clienteAtivo) return [] as Mov[];
    return movs
      .filter((m) => (m.cliente_nome || "Sem cliente identificado").trim() === clienteAtivo)
      .sort((a, b) => {
        const ka = a.data_pagamento || a.data_vencimento || a.created_at?.slice(0, 10) || "";
        const kb = b.data_pagamento || b.data_vencimento || b.created_at?.slice(0, 10) || "";
        return kb.localeCompare(ka);
      });
  }, [movs, clienteAtivo]);

  const clienteAggAtivo = clientes.find((c) => c.nome === clienteAtivo);

  const movimentosFiltrados = useMemo(() => {
    const isAsaas = (m: Mov) =>
      ["asaas", "pix", "boleto", "carne"].includes((m.origem || "").toLowerCase()) ||
      m.asaas_charge_id != null;
    const isManual = (m: Mov) => (m.origem || "").toLowerCase() === "manual";
    const isJudicial = (m: Mov) => {
      const c = (m.categoria || "").toUpperCase();
      return c.includes("RPV") || c.includes("PRECAT");
    };
    const filtrados =
      tabAtiva === "asaas"
        ? movsCliente.filter(isAsaas)
        : tabAtiva === "manuais"
          ? movsCliente.filter(isManual)
          : tabAtiva === "rpv"
            ? movsCliente.filter(isJudicial)
            : movsCliente;
    console.log('[Filter]', tabAtiva, movsCliente.length, '→', filtrados.length);
    return filtrados;
  }, [movsCliente, tabAtiva]);

  const emptyMsg =
    tabAtiva === "asaas"
      ? "Este cliente não tem cobranças geradas no Asaas."
      : tabAtiva === "manuais"
      ? "Este cliente não tem lançamentos manuais."
      : tabAtiva === "rpv"
      ? "Este cliente não tem RPV nem Precatório vinculado."
      : "Nenhum movimento para este cliente.";

  const exportarAnaliseCliente = async (nome: string) => {
    try {
      toast.loading("Gerando análise...", { id: "exp-cli" });
      const { rows, centrosMap } = await fetchUnifiedAll();
      const start = subMonths(startOfMonth(new Date()), 11);
      const end = endOfMonth(new Date());
      const linhas = aggregateByCliente(rows, centrosMap, { start, end, search: nome });
      const apenasCliente = linhas.filter(
        (l) => l.cliente.toLowerCase() === nome.toLowerCase()
      );
      const rowsCliente = rows.filter(
        (r) => (r.cliente_nome || "").trim().toLowerCase() === nome.toLowerCase()
      );
      const projecao = projetar6Meses(rowsCliente);
      const kpis = calcKPIs(apenasCliente, projecao);
      await exportPDF({
        titulo: `Análise individual — ${nome}`,
        periodoLabel: `Últimos 12 meses (${format(start, "dd/MM/yy")} → ${format(end, "dd/MM/yy")})`,
        kpis,
        linhas: apenasCliente,
        projecao,
        subTitulo: `Cliente: ${nome}`,
      });
      toast.success("Análise exportada", { id: "exp-cli" });
    } catch (e: any) {
      toast.error("Erro ao exportar: " + (e?.message || String(e)), { id: "exp-cli" });
    }
  };

  return (
    <ModulePage
      icon={Users}
      title="Financeiro — Visão por Cliente"
      description="Selecione um cliente para ver tudo dele: pagamentos, cobranças, parcelas e vencimentos em um só lugar."
      headerAction={<ManualHelpButton section="fin-visao-cliente" />}
    >

      {/* KPIs globais — alinhados 1:1 com a aba Transações (fonte da verdade) */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-4">
        <Card className="rounded-2xl">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <TrendingUp className="w-3 h-3 text-emerald-600" /> Recebido no mês
              <HelpTip text="Soma dos pagamentos confirmados (status Recebido) com data de pagamento dentro do mês atual. Bate exatamente com o card 'Total recebido no mês' da tela Transações." />
            </div>
            <p className="text-xl font-bold mt-1 text-emerald-600">{fmt(kpisMes.recebidoMes)}</p>
          </CardContent>
        </Card>
        <Card className="rounded-2xl">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Clock className="w-3 h-3 text-amber-600" /> Pendente no mês
              <HelpTip text="Receitas com vencimento no mês atual que ainda não foram pagas (Pendente + Em atraso). Igual ao card 'Total pendente' de Transações. Abaixo, o histórico é o acumulado de TODOS os pendentes (mês + anteriores)." />
            </div>
            <p className="text-xl font-bold mt-1 text-amber-600">{fmt(kpisMes.pendenteMes)}</p>
            <p className="text-[10px] text-muted-foreground mt-0.5">Histórico: {fmt(kpisMes.pendenteHist)}</p>
          </CardContent>
        </Card>
        <Card className="rounded-2xl">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <TrendingDown className="w-3 h-3 text-red-600" /> Despesas pagas no mês
              <HelpTip text="Soma das despesas efetivamente pagas (status Pago) com data de pagamento dentro do mês atual. Bate com 'Despesas pagas no mês' de Transações." />
            </div>
            <p className="text-xl font-bold mt-1 text-red-600">{fmt(kpisMes.despesasPagasMes)}</p>
          </CardContent>
        </Card>
        <Card className="rounded-2xl">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Wallet className="w-3 h-3 text-primary" /> Saldo do mês
              <HelpTip text="Recebido no mês menos Despesas pagas no mês. Não inclui pendentes." />
            </div>
            <p
              className={cn(
                "text-xl font-bold mt-1",
                kpisMes.saldo >= 0 ? "text-emerald-600" : "text-red-600"
              )}
            >
              {fmt(kpisMes.saldo)}
            </p>
          </CardContent>
        </Card>
        <Card className="rounded-2xl">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <AlertCircle className="w-3 h-3 text-amber-600" /> Inadimplência (acumulada)
              <HelpTip text="Total de cobranças com vencimento passado ainda não pagas — acumulado histórico de todos os clientes, não apenas do mês." />
            </div>
            <p className="text-xl font-bold mt-1 text-amber-600">{fmt(kpisMes.inadimplencia)}</p>
          </CardContent>
        </Card>
      </div>


      <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-4">
        {/* PAINEL ESQUERDO — lista de clientes */}
        <Card className="rounded-2xl h-[calc(100vh-260px)] flex flex-col">
          <div className="p-3 border-b space-y-2">
            <div className="relative">
              <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar cliente..."
                className="pl-8 h-9"
              />
            </div>
            <div className="flex gap-1 flex-wrap">
              {(
                [
                  ["todos", "Todos"],
                  ["a_vencer", "A vencer"],
                  ["inadimplente", "Inadimplentes"],
                  ["quitado", "Quitados"],
                ] as [FiltroCliente, string][]
              ).map(([k, label]) => (
                <button
                  key={k}
                  onClick={() => setFiltro(k)}
                  className={cn(
                    "text-[11px] px-2 py-1 rounded-md transition",
                    filtro === k
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground hover:bg-muted/70"
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
            <Select value={ordenacao} onValueChange={(v) => setOrdenacao(v as any)}>
              <SelectTrigger className="h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="devido">Maior pendência</SelectItem>
                <SelectItem value="nome">Nome (A-Z)</SelectItem>
                <SelectItem value="recente">Movimento mais recente</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-[10px] text-muted-foreground">
              {clientesFiltrados.length} cliente(s)
            </p>
          </div>
          <div className="flex-1 overflow-y-auto divide-y">
            {isLoading ? (
              <div className="p-6 text-center text-muted-foreground">
                <Loader2 className="w-5 h-5 animate-spin mx-auto" />
              </div>
            ) : clientesFiltrados.length === 0 ? (
              <p className="p-6 text-center text-xs text-muted-foreground">
                Nenhum cliente encontrado.
              </p>
            ) : (
              clientesFiltrados.map((c) => (
                <button
                  key={c.nome}
                  onClick={() => setClienteAtivo(c.nome)}
                  className={cn(
                    "w-full text-left px-3 py-2.5 hover:bg-accent/50 transition-colors",
                    clienteAtivo === c.nome && "bg-accent"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium truncate">{c.nome}</p>
                    {c.countPendentes > 0 && (
                      <span className="text-[10px] text-muted-foreground shrink-0">
                        {c.countPendentes}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between mt-1">
                    <span
                      className={cn(
                        "text-xs font-semibold",
                        c.totalAtrasado > 0
                          ? "text-red-600"
                          : c.totalPendente > 0
                            ? "text-amber-600"
                            : "text-emerald-600"
                      )}
                    >
                      {fmt(c.totalPendente)}
                    </span>
                    <span className="text-[10px] text-muted-foreground">
                      {c.ultimoMovimento &&
                        format(parseISO(c.ultimoMovimento), "dd/MM/yy", { locale: ptBR })}
                    </span>
                  </div>
                </button>
              ))
            )}
          </div>
        </Card>

        {/* PAINEL DIREITO — detalhe do cliente */}
        <Card className="rounded-2xl h-[calc(100vh-260px)] flex flex-col">
          {!clienteAtivo ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
              <Users className="w-12 h-12 text-muted-foreground/40 mb-3" />
              <h3 className="font-semibold text-lg">Selecione um cliente à esquerda</h3>
              <p className="text-sm text-muted-foreground mb-6 max-w-md">
                Você verá <strong>tudo</strong> daquele cliente em ordem cronológica —
                pagamentos manuais, cobranças Asaas, PIX, parcelas e RPV/Precatório.
              </p>
              {top5.length > 0 && (
                <div className="w-full max-w-md">
                  <p className="text-xs font-semibold text-muted-foreground mb-2 uppercase tracking-wide">
                    Atalhos — mais movimentados
                  </p>
                  <div className="space-y-1.5">
                    {top5.map((c) => (
                      <button
                        key={c.nome}
                        onClick={() => setClienteAtivo(c.nome)}
                        className="w-full flex items-center justify-between px-3 py-2 rounded-lg border hover:bg-accent transition text-left"
                      >
                        <span className="text-sm truncate">{c.nome}</span>
                        <span className="text-xs font-medium text-muted-foreground">
                          {fmt(c.totalRecebido + c.totalPendente)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="p-4 border-b">
                <div className="flex items-start justify-between gap-3 mb-3 flex-wrap">
                  <div className="min-w-0 flex-1">
                    <h2 className="text-lg font-bold truncate" title={clienteAtivo}>{clienteAtivo}</h2>
                    <p className="text-xs text-muted-foreground">
                      {movsCliente.length} movimento(s)
                    </p>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <Button size="sm" variant="outline" className="shrink-0 whitespace-nowrap"
                      onClick={() => exportarAnaliseCliente(clienteAtivo)}>
                      <Download className="w-3.5 h-3.5 mr-1" /> Exportar Análise
                    </Button>
                    <Button size="sm" variant="outline" className="shrink-0 whitespace-nowrap" onClick={() => navigate("/financeiro/faturamento-cliente")}>
                      <FileText className="w-3.5 h-3.5 mr-1" /> Relatório
                    </Button>
                    <Button size="sm" className="shrink-0 whitespace-nowrap" onClick={() => setNovoOpen(true)}>
                      <Plus className="w-3.5 h-3.5 mr-1" /> Novo lançamento
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-2 text-center">
                  <div className="rounded-lg border p-2">
                    <p className="text-[10px] text-muted-foreground uppercase flex items-center justify-center gap-1">
                      Recebido <HelpTip text="Total que esse cliente já pagou (acumulado, todos os períodos)." />
                    </p>
                    <p className="text-sm font-bold text-emerald-600">
                      {fmt(clienteAggAtivo?.totalRecebido || 0)}
                    </p>
                  </div>
                  <div className="rounded-lg border p-2">
                    <p className="text-[10px] text-muted-foreground uppercase flex items-center justify-center gap-1">
                      Pendente <HelpTip text="Total que esse cliente ainda deve, com data futura." />
                    </p>
                    <p className="text-sm font-bold text-amber-600">
                      {fmt(clienteAggAtivo?.totalPendente || 0)}
                    </p>
                  </div>
                  <div className="rounded-lg border p-2">
                    <p className="text-[10px] text-muted-foreground uppercase flex items-center justify-center gap-1">
                      Atrasado <HelpTip text="Pendentes que já passaram do vencimento." />
                    </p>
                    <p className="text-sm font-bold text-red-600">
                      {fmt(clienteAggAtivo?.totalAtrasado || 0)}
                    </p>
                  </div>
                  <div className="rounded-lg border p-2">
                    <p className="text-[10px] text-muted-foreground uppercase flex items-center justify-center gap-1">
                      Saldo <HelpTip text="Recebido menos Pendente — quanto sobra no caixa desse cliente." />
                    </p>
                    <p
                      className={cn(
                        "text-sm font-bold",
                        (clienteAggAtivo?.saldo || 0) >= 0 ? "text-emerald-600" : "text-red-600"
                      )}
                    >
                      {fmt(clienteAggAtivo?.saldo || 0)}
                    </p>
                  </div>
                </div>
              </div>

              <Tabs value={tabAtiva} onValueChange={(value) => setTabAtiva(value as TabMovimentos)} className="flex-1 flex flex-col">
                <TabsList className="m-3 grid grid-cols-4 w-fit">
                  <TabsTrigger value="tudo" onClick={() => setTabAtiva("tudo")}>Tudo</TabsTrigger>
                  <TabsTrigger value="asaas" onClick={() => setTabAtiva("asaas")}>Cobranças Asaas</TabsTrigger>
                  <TabsTrigger value="manuais" onClick={() => setTabAtiva("manuais")}>Manuais</TabsTrigger>
                  <TabsTrigger value="rpv" onClick={() => setTabAtiva("rpv")}>RPV/Precatório</TabsTrigger>
                </TabsList>

                <TabsContent value={tabAtiva} className="flex-1 overflow-y-auto m-0 px-3 pb-3">
                  {movimentosFiltrados.length === 0 ? (
                    <p className="text-center text-sm text-muted-foreground py-8">
                      {emptyMsg}
                    </p>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Vencimento</TableHead>
                          <TableHead>Pagamento</TableHead>
                          <TableHead>Descrição</TableHead>
                          <TableHead>Categoria</TableHead>
                          <TableHead>Origem</TableHead>
                          <TableHead className="text-right">Valor</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead></TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {movimentosFiltrados.map((m) => (
                          <TableRow key={m.id}>
                            <TableCell className="text-xs">
                              {m.data_vencimento
                                ? format(parseISO(m.data_vencimento), "dd/MM/yy", { locale: ptBR })
                                : "—"}
                            </TableCell>
                            <TableCell className="text-xs">
                              {m.data_pagamento
                                ? format(parseISO(m.data_pagamento), "dd/MM/yy", { locale: ptBR })
                                : "—"}
                            </TableCell>
                            <TableCell className="text-xs max-w-[220px] truncate">
                              {m.descricao || "—"}
                            </TableCell>
                            <TableCell className="text-xs">{m.categoria || "—"}</TableCell>
                            <TableCell>{origemBadge(m.origem)}</TableCell>
                            <TableCell
                              className={cn(
                                "text-right text-xs font-semibold",
                                m.tipo === "receita" ? "text-emerald-600" : "text-red-600"
                              )}
                            >
                              {m.tipo === "receita" ? "+" : "−"} {fmt(Number(m.valor || 0))}
                            </TableCell>
                            <TableCell>{statusBadge(m.status)}</TableCell>
                            <TableCell className="text-right">
                              <LancamentoRowActions
                                row={m}
                                onEdit={(r) => setEditar(r)}
                                onDelete={(r) => removeLancamento(r)}
                                deleting={deletingId === m.id}
                              />
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </TabsContent>
              </Tabs>
            </>
          )}
        </Card>
      </div>

      <NovoLancamentoDialog open={novoOpen} onOpenChange={setNovoOpen} />
      <EditarLancamentoDialog
        open={!!editar}
        onOpenChange={(v) => !v && setEditar(null)}
        lancamento={editar}
      />
    </ModulePage>
  );
}
