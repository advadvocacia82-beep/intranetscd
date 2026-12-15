import { useMemo, useState } from "react";
import {
  DollarSign, Search, XCircle, TrendingUp, TrendingDown, Wallet,
  RefreshCw, Filter, Download, Eye, Sparkles,
  AlertCircle, Clock, CheckCircle2, Receipt, Plus, Edit, Trash2,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { exportToCSV, exportToPDF, type ExportColumn } from "@/lib/export-utils";
import { EmptyState } from "@/components/advbox/EmptyState";
import { TableSkeleton } from "@/components/advbox/AdvboxSkeletons";
import { usePersistedFilters } from "@/hooks/usePersistedFilters";
import { motion } from "framer-motion";
import { format, parseISO, startOfDay, startOfMonth, endOfMonth, subMonths } from "date-fns";
import { toast } from "@/hooks/use-toast";
import { getEdgeFunctionErrorMessage } from "@/lib/edge-function-error";
import { useCustomerNameMaps } from "@/hooks/useCustomerNameMaps";
import { resolveCustomerName } from "@/lib/customer-name";
import { obterCobrancaParaImpressao } from "@/lib/asaas-cobranca";
import { useLancamentoActions } from "@/hooks/useLancamentoActions";

const fmt = (v: number) => `R$ ${(v || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`;
const PAGE_SIZE = 50;

// Tipo unificado para transação na tela
type Fonte = "lancamento" | "cobranca_pagamento" | "transacao_advbox";
type UnifiedTx = {
  id: string;
  source: "internal" | "asaas";
  fonte: Fonte;
  tipo: "receita" | "despesa";
  descricao: string;
  cliente_nome: string;
  forma_pagamento: string;
  valor: number;
  status: "recebido" | "pago" | "pendente" | "atrasado" | "cancelado";
  data_vencimento: string | null;
  data_pagamento: string | null;
  data_lancamento: string | null;
  competencia: string | null; // data usada para o filtro mensal
  raw: any;
};

const FONTE_META: Record<Fonte, { label: string; classes: string; tooltip: string }> = {
  lancamento: {
    label: "Lançamento",
    classes: "bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30",
    tooltip: "Lançamento interno criado manualmente ou importado (planilha/PDF) na Intranet.",
  },
  cobranca_pagamento: {
    label: "Cobrança/Pagamento",
    classes: "bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/30",
    tooltip: "Cobrança ou pagamento originado no Asaas (boleto, PIX, cartão, TED).",
  },
  transacao_advbox: {
    label: "Transação ADVBox",
    classes: "bg-muted text-muted-foreground border-border",
    tooltip: "Transação sincronizada do ADVBox (CRM/financeiro do escritório).",
  },
};

function renderFonte(f: Fonte) {
  const m = FONTE_META[f];
  return (
    <span
      title={m.tooltip}
      className={`inline-flex items-center text-[10px] px-2 py-0.5 rounded-full border cursor-help ${m.classes}`}
    >
      {m.label}
    </span>
  );
}


// Calcula a "competência financeira":
// pago/recebido -> data_pagamento; pendente/atrasado/cancelado -> data_vencimento;
// manual sem pagamento -> data_lancamento (com fallback)
function calcCompetencia(
  status: UnifiedTx["status"],
  dataPagamento: string | null,
  dataVencimento: string | null,
  dataLancamento: string | null,
): string | null {
  if (status === "recebido" || status === "pago") {
    return dataPagamento || dataVencimento || dataLancamento;
  }
  if (status === "pendente" || status === "atrasado" || status === "cancelado") {
    return dataVencimento || dataLancamento || dataPagamento;
  }
  return dataLancamento || dataVencimento || dataPagamento;
}


const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  pago: { label: "Pago", cls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30" },
  recebido: { label: "Recebido", cls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30" },
  pendente: { label: "Pendente", cls: "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30" },
  atrasado: { label: "Em atraso", cls: "bg-red-500/15 text-red-700 dark:text-red-400 border-red-500/30" },
  cancelado: { label: "Cancelado", cls: "bg-muted text-muted-foreground border-border" },
};

const QUICK_FILTERS = [
  { v: "todas", l: "Todas" },
  { v: "receitas", l: "Receitas" },
  { v: "despesas", l: "Despesas" },
  { v: "asaas", l: "Apenas Asaas" },
  { v: "recebido", l: "Recebidos" },
  { v: "pago", l: "Pagos" },
  { v: "pendente", l: "Pendentes" },
  { v: "atrasado", l: "Em atraso" },
];

// Normaliza o status exibido conforme o tipo:
// - Receita quitada (pago/recebido) => "recebido"
// - Despesa quitada (pago/recebido) => "pago"
// - Pendente/atrasado/cancelado mantém-se
function normalizeStatus(
  tipo: "receita" | "despesa",
  status: UnifiedTx["status"],
): UnifiedTx["status"] {
  if (status === "pago" || status === "recebido") {
    return tipo === "receita" ? "recebido" : "pago";
  }
  return status;
}

const FORMAS = ["pix", "boleto", "dinheiro", "cartao", "transferencia", "manual"];

// Mapeia status Asaas -> status interno
function mapAsaasStatus(s: string, dueDate: string | null): UnifiedTx["status"] {
  const today = startOfDay(new Date());
  switch (s) {
    case "RECEIVED":
    case "RECEIVED_IN_CASH":
    case "CONFIRMED":
      return "recebido";
    case "OVERDUE":
      return "atrasado";
    case "REFUNDED":
    case "CANCELED":
    case "CHARGEBACK_REQUESTED":
    case "CHARGEBACK_DISPUTE":
    case "DUNNING_REQUESTED":
      return "cancelado";
    case "PENDING":
    default:
      if (dueDate && parseISO(dueDate) < today) return "atrasado";
      return "pendente";
  }
}

function mapAsaasBillingType(t: string): string {
  if (!t) return "manual";
  const m: Record<string, string> = {
    BOLETO: "boleto",
    PIX: "pix",
    CREDIT_CARD: "cartao",
    UNDEFINED: "boleto",
  };
  return m[t] || t.toLowerCase();
}

function normText(value: unknown): string {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function descSemParcela(value: unknown): string {
  return normText(value)
    .replace(/^parcela\s*\d{1,2}\s*de\s*\d{1,2}\.?\s*/, "")
    .replace(/^\d{1,2}\s*\/\s*\d{1,2}\.?\s*/, "")
    .trim();
}

function parcelaTotal(value: unknown): number | null {
  const text = normText(value);
  const explicit = text.match(/^parcela\s*\d{1,2}\s*de\s*(\d{1,2})/);
  const slash = text.match(/^\d{1,2}\s*\/\s*(\d{1,2})/);
  const total = Number(explicit?.[1] ?? slash?.[1] ?? 0);
  return Number.isFinite(total) && total > 1 ? total : null;
}

function valoresEquivalentes(a: number, b: number): boolean {
  return Math.abs(a - b) <= Math.max(0.05, Math.abs(b) * 0.002);
}

function descEquivalente(parent: string, parcela: string): boolean {
  const p = normText(parent);
  const d = descSemParcela(parcela);
  return !!p && !!d && (p === d || p.includes(d) || d.includes(p));
}

function dedupeTransacoes(rows: UnifiedTx[]): UnifiedTx[] {
  const parcelas = rows.filter((r) => parcelaTotal(r.descricao));
  const removerPais = new Set<string>();

  for (const parent of rows) {
    if (parcelaTotal(parent.descricao)) continue;
    if (parent.tipo !== "receita" || !["pendente", "atrasado"].includes(parent.status)) continue;
    if (!parent.cliente_nome || !parent.data_vencimento) continue;
    const hasParcelaEquivalente = parcelas.some((parcela) => {
      const total = parcelaTotal(parcela.descricao);
      return total
        && normText(parcela.cliente_nome) === normText(parent.cliente_nome)
        && (parcela.data_vencimento || "") >= (parent.data_vencimento || "")
        && descEquivalente(parent.descricao, parcela.descricao)
        && valoresEquivalentes(parcela.valor * total, parent.valor);
    });
    if (hasParcelaEquivalente) removerPais.add(parent.id);
  }

  const semPais = rows.filter((r) => !removerPais.has(r.id));
  const grupos = new Map<string, UnifiedTx[]>();
  for (const row of semPais) {
    if (row.tipo !== "receita" || !["pendente", "atrasado"].includes(row.status)) continue;
    if (!row.cliente_nome || !row.data_vencimento) continue;
    const key = `${normText(row.cliente_nome)}|${row.data_vencimento}|${row.valor.toFixed(2)}`;
    const group = grupos.get(key) ?? [];
    group.push(row);
    grupos.set(key, group);
  }

  const removerMesmoValor = new Set<string>();
  for (const group of grupos.values()) {
    if (group.length < 2) continue;
    const sorted = [...group].sort((a, b) => {
      const rankA = a.source === "asaas" || a.raw?.asaas_charge_id ? 0 : a.raw?.advbox_transaction_id ? 2 : 1;
      const rankB = b.source === "asaas" || b.raw?.asaas_charge_id ? 0 : b.raw?.advbox_transaction_id ? 2 : 1;
      if (rankA !== rankB) return rankA - rankB;
      return String(a.raw?.created_at ?? "").localeCompare(String(b.raw?.created_at ?? ""));
    });
    for (const dup of sorted.slice(1)) removerMesmoValor.add(dup.id);
  }

  return semPais.filter((row) => !removerMesmoValor.has(row.id));
}

export default function AdvboxTransacoes() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { remove: removeLancamento } = useLancamentoActions();
  const { filters, setFilters } = usePersistedFilters("transacoes-unified-v1", {
    quick: "todas",
    busca: "",
    forma: "all",
    periodo: "mes", // mes | 6m | custom | tudo
    dateStart: format(startOfMonth(new Date()), "yyyy-MM-dd"),
    dateEnd: format(endOfMonth(new Date()), "yyyy-MM-dd"),
    valorMin: "",
    valorMax: "",
    sort: "venc_desc",
    page: 0,
  });

  const [detalheOpen, setDetalheOpen] = useState<UnifiedTx | null>(null);
  const [asaasQuotaWarning, setAsaasQuotaWarning] = useState<string | null>(null);

  // 1) Lê do view unificado (cobre lancamento + cobranca_pagamento + transacao_advbox)
  // Não filtra por data no servidor: a competência depende do status.
  const internalQuery = useQuery({
    queryKey: ["transacoes_internas"],
    queryFn: async () => {
      // Paginado: o banco devolve no máximo 1000 linhas por consulta (antes os totais ficavam errados).
      const { fetchAllPaginated } = await import("@/lib/supabase-paginate");
      const data = await fetchAllPaginated((from, to) =>
        (supabase as any)
          .from("fin_view_unificada")
          .select("*")
          .order("data_vencimento", { ascending: false })
          .order("id", { ascending: true })
          .range(from, to));
      return data ?? [];
    },
    staleTime: 1000 * 60 * 5,
    refetchOnWindowFocus: false,
  });

  // 2) Cobranças Asaas
  const asaasQuery = useQuery({
    queryKey: ["transacoes_asaas"],
    queryFn: async () => {
      const { fetchAllPaginated } = await import("@/lib/supabase-paginate");
      const data = await fetchAllPaginated((from, to) =>
        (supabase as any)
          .from("asaas_charges")
          .select("*")
          .order("due_date", { ascending: false })
          .order("id", { ascending: true })
          .range(from, to));
      return data ?? [];
    },
    staleTime: 1000 * 60 * 5,
    refetchOnWindowFocus: false,
  });


  const { asaasMap, advboxMap } = useCustomerNameMaps();

  // Unifica + dedupe (fin_lancamentos com asaas_charge_id tem prioridade)
  const unified: UnifiedTx[] = useMemo(() => {
    const internals = internalQuery.data ?? [];
    const asaas = asaasQuery.data ?? [];
    const linkedAsaasIds = new Set(
      internals.map((i: any) => i.asaas_charge_id).filter(Boolean)
    );

    const fromInternal: UnifiedTx[] = internals.map((l: any) => {
      const tipo = l.tipo as "receita" | "despesa";
      const status = normalizeStatus(tipo, l.status as UnifiedTx["status"]);
      const data_vencimento = l.data_vencimento ?? null;
      const data_pagamento = l.data_pagamento ?? null;
      const data_lancamento = l.created_at ? String(l.created_at).slice(0, 10) : null;
      const cliente_nome = resolveCustomerName({
        saved: l.cliente_nome,
        asaasCustomerId: l.asaas_customer_id ?? null,
        advboxCustomerId: l.cliente_advbox_id,
        asaasCustomerNames: asaasMap,
        advboxCustomerNames: advboxMap,
      });
      const fonte: Fonte =
        (l.fonte as Fonte) ??
        (l.origem === "advbox" ? "transacao_advbox"
          : (l.origem === "asaas" || l.asaas_charge_id) ? "cobranca_pagamento"
          : "lancamento");
      return {
        id: `i_${l.id}`,
        source: l.origem === "asaas" || l.asaas_charge_id ? "asaas" : "internal",
        fonte,
        tipo,
        descricao: l.descricao || l.categoria || "—",
        cliente_nome,
        forma_pagamento: (l.forma_pagamento || "manual").toLowerCase(),
        valor: Number(l.valor || 0),
        status,
        data_vencimento,
        data_pagamento,
        data_lancamento,
        competencia: calcCompetencia(status, data_pagamento, data_vencimento, data_lancamento),
        raw: l,
      };
    });

    const fromAsaas: UnifiedTx[] = asaas
      .filter((c: any) => !linkedAsaasIds.has(c.asaas_id))
      .map((c: any) => {
        const status = mapAsaasStatus(c.status, c.due_date);
        const rp = c.raw_payload || {};
        const data_pagamento =
          c.payment_date || c.client_payment_date ||
          rp.paymentDate || rp.confirmedDate || rp.clientPaymentDate || null;
        const data_vencimento = c.due_date ?? null;
        const data_lancamento = c.created_at ? String(c.created_at).slice(0, 10) : null;
        const cliente_nome = resolveCustomerName({
          saved: c.customer_name,
          asaasCustomerId: c.asaas_customer_id,
          asaasCustomerNames: asaasMap,
          advboxCustomerNames: advboxMap,
        });
        return {
          id: `a_${c.id}`,
          source: "asaas",
          fonte: "cobranca_pagamento" as Fonte,
          tipo: "receita",
          descricao: c.description || "Cobrança Asaas",
          cliente_nome,
          forma_pagamento: mapAsaasBillingType(c.billing_type),
          valor: Number(c.value || 0),
          status,
          data_vencimento,
          data_pagamento,
          data_lancamento,
          competencia: calcCompetencia(status, data_pagamento, data_vencimento, data_lancamento),
          raw: c,
        };
      });


    return dedupeTransacoes([...fromInternal, ...fromAsaas]);
  }, [internalQuery.data, asaasQuery.data, asaasMap, advboxMap]);

  // Filtros client-side (período aplicado sobre a competência financeira)
  const filtered = useMemo(() => {
    let rows = unified;

    // Filtro por período usa a COMPETÊNCIA (não data de vencimento)
    if (filters.dateStart) rows = rows.filter((r) => (r.competencia || "") >= filters.dateStart);
    if (filters.dateEnd) rows = rows.filter((r) => (r.competencia || "") <= filters.dateEnd);

    if (filters.quick === "receitas") rows = rows.filter((r) => r.tipo === "receita");
    else if (filters.quick === "despesas") rows = rows.filter((r) => r.tipo === "despesa");
    else if (filters.quick === "asaas") rows = rows.filter((r) => r.source === "asaas");
    else if (filters.quick === "recebido")
      rows = rows.filter((r) => r.tipo === "receita" && r.status === "recebido");
    else if (filters.quick === "pago")
      rows = rows.filter((r) => r.tipo === "despesa" && r.status === "pago");
    else if (["pendente", "atrasado"].includes(filters.quick))
      rows = rows.filter((r) => r.status === filters.quick);

    if (filters.forma !== "all") rows = rows.filter((r) => r.forma_pagamento === filters.forma);

    if (filters.busca.trim()) {
      const b = filters.busca.trim().toLowerCase();
      rows = rows.filter((r) =>
        r.descricao.toLowerCase().includes(b) || r.cliente_nome.toLowerCase().includes(b)
      );
    }
    if (filters.valorMin) rows = rows.filter((r) => r.valor >= Number(filters.valorMin));
    if (filters.valorMax) rows = rows.filter((r) => r.valor <= Number(filters.valorMax));

    const sortMap: any = {
      venc_desc: (a: UnifiedTx, b: UnifiedTx) => (b.competencia || "").localeCompare(a.competencia || ""),
      venc_asc: (a: UnifiedTx, b: UnifiedTx) => (a.competencia || "").localeCompare(b.competencia || ""),
      valor_desc: (a: UnifiedTx, b: UnifiedTx) => b.valor - a.valor,
      valor_asc: (a: UnifiedTx, b: UnifiedTx) => a.valor - b.valor,
    };
    return [...rows].sort(sortMap[filters.sort] || sortMap.venc_desc);
  }, [unified, filters.quick, filters.forma, filters.busca, filters.valorMin, filters.valorMax, filters.sort, filters.dateStart, filters.dateEnd]);


  const paged = filtered.slice(filters.page * PAGE_SIZE, (filters.page + 1) * PAGE_SIZE);
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));

  // Stats
  const stats = useMemo(() => {
    let receitas = 0, despesas = 0, asaasRecebido = 0, asaasPendente = 0, asaasAtrasado = 0;
    let boletosCriados = 0, boletosPagos = 0, pendentes = 0, atrasadas = 0;
    filtered.forEach((t) => {
      // "Recebido" só conta receita; "Pago" só conta despesa
      if (t.tipo === "receita" && t.status === "recebido") receitas += t.valor;
      if (t.tipo === "despesa" && t.status === "pago") despesas += t.valor;
      if (t.source === "asaas") {
        boletosCriados++;
        if (t.tipo === "receita" && t.status === "recebido") { asaasRecebido += t.valor; boletosPagos++; }
        else if (t.status === "pendente") asaasPendente += t.valor;
        else if (t.status === "atrasado") asaasAtrasado += t.valor;
      }
      if (t.status === "pendente") pendentes++;
      if (t.status === "atrasado") atrasadas++;
    });
    return {
      receitas, despesas, saldo: receitas - despesas,
      asaasRecebido, asaasPendente, asaasAtrasado,
      boletosCriados, boletosPagos, pendentes, atrasadas,
      total: filtered.length,
    };
  }, [filtered]);

  // Sync Asaas
  const [syncing, setSyncing] = useState(false);
  const handleSync = async () => {
    setSyncing(true);
    setAsaasQuotaWarning(null);
    try {
      const { data, error } = await supabase.functions.invoke("asaas-sync-charges?days=180");
      if (error) throw error;
      toast({
        title: "Sincronização Asaas concluída",
        description: `${data?.upserted ?? 0} cobranças atualizadas.`,
      });
      qc.invalidateQueries({ queryKey: ["transacoes_asaas"] });
      qc.invalidateQueries({ queryKey: ["transacoes_internas"] });
    } catch (e: any) {
      const msg = await getEdgeFunctionErrorMessage(e, "Erro ao sincronizar Asaas");
      if (/cota|quota|limit/i.test(msg)) {
        setAsaasQuotaWarning(
          "Limite de consulta da API Asaas atingido. Os dados exibidos podem estar desatualizados."
        );
      } else {
        toast({ title: "Erro na sincronização", description: msg, variant: "destructive" });
      }
    } finally {
      setSyncing(false);
    }
  };

  // Resolver nomes de clientes Asaas (backfill controlado pelo botão)
  const [resolvingNames, setResolvingNames] = useState(false);
  const handleResolveNames = async () => {
    setResolvingNames(true);
    try {
      const { data, error } = await supabase.functions.invoke("asaas-resolve-customers", {
        body: { limit: 30 },
      });
      if (error) throw error;
      const pending = data?.pending ?? 0;
      toast({
        title: "Nomes atualizados",
        description: `${data?.resolved ?? 0} clientes resolvidos${pending ? ` (faltam ~${pending}, rode novamente)` : ""}.`,
      });
      qc.invalidateQueries({ queryKey: ["asaas_customers_map"] });
      qc.invalidateQueries({ queryKey: ["transacoes_asaas"] });
      qc.invalidateQueries({ queryKey: ["transacoes_internas"] });
    } catch (e: any) {
      const msg = await getEdgeFunctionErrorMessage(e, "Erro ao resolver nomes");
      toast({ title: "Não foi possível resolver nomes", description: msg, variant: "destructive" });
    } finally {
      setResolvingNames(false);
    }
  };

  // Excluir lançamento interno
  const handleDelete = async (tx: UnifiedTx) => {
    if (tx.source !== "internal") return;
    if (!confirm("Excluir este lançamento?")) return;
    // Mesma exclusão das demais telas: marca como excluído e bloqueia a volta pela sincronização.
    const ok = await removeLancamento({
      id: tx.raw.id,
      asaas_charge_id: tx.raw.asaas_charge_id ?? null,
      advbox_transaction_id: tx.raw.advbox_transaction_id ?? null,
      cliente_nome: tx.raw.cliente_nome ?? null,
      valor: tx.raw.valor ?? null,
      data_vencimento: tx.raw.data_vencimento ?? null,
      data_pagamento: tx.raw.data_pagamento ?? null,
    });
    if (ok) setDetalheOpen(null);
  };

  // Período rápido
  const setPeriodo = (p: "mes" | "6m" | "tudo" | "custom") => {
    const today = new Date();
    if (p === "mes") {
      setFilters({ periodo: p, dateStart: format(startOfMonth(today), "yyyy-MM-dd"), dateEnd: format(endOfMonth(today), "yyyy-MM-dd"), page: 0 });
    } else if (p === "6m") {
      setFilters({ periodo: p, dateStart: format(startOfMonth(subMonths(today, 5)), "yyyy-MM-dd"), dateEnd: format(endOfMonth(today), "yyyy-MM-dd"), page: 0 });
    } else if (p === "tudo") {
      setFilters({ periodo: p, dateStart: "", dateEnd: "", page: 0 });
    } else {
      setFilters({ periodo: p, page: 0 });
    }
  };

  const exportCols: ExportColumn[] = [
    { key: "competencia", label: "Competência", format: (v) => v ? format(parseISO(v), "dd/MM/yyyy") : "—" },
    { key: "data_vencimento", label: "Vencimento", format: (v) => v ? format(parseISO(v), "dd/MM/yyyy") : "—" },
    { key: "data_pagamento", label: "Pagamento", format: (v) => v ? format(parseISO(v), "dd/MM/yyyy") : "—" },
    { key: "data_lancamento", label: "Lançamento", format: (v) => v ? format(parseISO(v), "dd/MM/yyyy") : "—" },
    { key: "cliente_nome", label: "Cliente" },
    { key: "descricao", label: "Descrição" },
    { key: "source", label: "Origem", format: (v) => v === "asaas" ? "Asaas" : "Sistema" },
    { key: "tipo", label: "Tipo", format: (v) => v === "receita" ? "Receita" : "Despesa" },
    { key: "forma_pagamento", label: "Forma" },
    { key: "valor", label: "Valor", format: (v) => fmt(Number(v)) },
    { key: "status", label: "Status", format: (v) => STATUS_BADGE[v]?.label || v },
  ];


  const exportar = (kind: "all" | "receitas" | "despesas" | "asaas", fmtType: "csv" | "pdf") => {
    let data = filtered as any[];
    if (kind === "receitas") data = data.filter((t) => t.tipo === "receita");
    if (kind === "despesas") data = data.filter((t) => t.tipo === "despesa");
    if (kind === "asaas") data = data.filter((t) => t.source === "asaas");
    const filename = `transacoes-${kind}-${format(new Date(), "yyyy-MM-dd")}`;
    const title = `Transações ${kind === "all" ? "Financeiras" : kind === "receitas" ? "— Receitas" : kind === "despesas" ? "— Despesas" : "— Asaas"}`;
    if (fmtType === "csv") exportToCSV(data, exportCols, filename);
    else exportToPDF(data, exportCols, title);
  };

  const renderStatus = (s: string) => {
    const m = STATUS_BADGE[s] || { label: s || "—", cls: "bg-muted text-muted-foreground" };
    return <span className={`inline-flex items-center px-2 py-0.5 text-[11px] rounded-full border ${m.cls}`}>{m.label}</span>;
  };

  const limparFiltros = () => setFilters({
    quick: "todas", busca: "", forma: "all", valorMin: "", valorMax: "", sort: "venc_desc", page: 0,
  });

  const isLoading = internalQuery.isLoading || asaasQuery.isLoading;
  const error = internalQuery.error || asaasQuery.error;

  return (
    <div className="space-y-6 p-1">
      {/* Header */}
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold flex items-center gap-3">
            <DollarSign className="w-7 h-7 text-primary" />
            Transações Financeiras
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Lançamentos internos e cobranças do Asaas unificados.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Button size="sm" variant="default" onClick={handleSync} disabled={syncing}>
            <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${syncing ? "animate-spin" : ""}`} />
            {syncing ? "Sincronizando..." : "Sincronizar Asaas"}
          </Button>
          <Button size="sm" variant="outline" onClick={handleResolveNames} disabled={resolvingNames}>
            <Sparkles className={`w-3.5 h-3.5 mr-1.5 ${resolvingNames ? "animate-pulse" : ""}`} />
            {resolvingNames ? "Resolvendo..." : "Resolver nomes"}
          </Button>
          <Button size="sm" onClick={() => navigate("/financeiro/lancamentos")}>
            <Plus className="w-3.5 h-3.5 mr-1.5" />Novo lançamento
          </Button>
        </div>
      </div>

      {asaasQuotaWarning && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-700 dark:text-amber-400 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{asaasQuotaWarning}</span>
        </div>
      )}

      {/* Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-3">
        {[
          { l: "Total Recebido", v: fmt(stats.receitas), i: TrendingUp, c: "text-emerald-600", bg: "bg-emerald-500/10" },
          { l: "Total Pago", v: fmt(stats.despesas), i: TrendingDown, c: "text-destructive", bg: "bg-red-500/10" },
          { l: "Saldo", v: fmt(stats.saldo), i: Wallet, c: stats.saldo >= 0 ? "text-primary" : "text-destructive", bg: "bg-primary/10" },
          { l: "Asaas recebido", v: fmt(stats.asaasRecebido), i: CheckCircle2, c: "text-emerald-600", bg: "bg-emerald-500/10" },
          { l: "Asaas pendente", v: fmt(stats.asaasPendente), i: Clock, c: "text-amber-600", bg: "bg-amber-500/10" },
          { l: "Asaas em atraso", v: fmt(stats.asaasAtrasado), i: AlertCircle, c: "text-destructive", bg: "bg-red-500/10" },
          { l: "Boletos criados", v: stats.boletosCriados.toLocaleString("pt-BR"), i: Receipt, c: "text-foreground", bg: "bg-muted" },
          { l: "Boletos pagos", v: stats.boletosPagos.toLocaleString("pt-BR"), i: CheckCircle2, c: "text-emerald-600", bg: "bg-emerald-500/10" },
        ].map((card, i) => (
          <motion.div key={card.l} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}
            className="rounded-2xl border bg-card p-3 hover:shadow-md transition-shadow">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{card.l}</p>
                <p className={`text-sm font-bold font-display mt-1 truncate ${card.c}`}>{card.v}</p>
              </div>
              <div className={`p-1.5 rounded-lg ${card.bg}`}><card.i className={`w-3.5 h-3.5 ${card.c}`} /></div>
            </div>
          </motion.div>
        ))}
      </div>

      {/* Período */}
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-xs text-muted-foreground mr-1">Período:</span>
        {[
          { v: "mes", l: "Mês atual" },
          { v: "6m", l: "Últimos 6 meses" },
          { v: "custom", l: "Personalizado" },
          { v: "tudo", l: "Tudo" },
        ].map((p) => (
          <Button key={p.v} size="sm" variant={filters.periodo === p.v ? "default" : "outline"}
            className="h-8 text-xs" onClick={() => setPeriodo(p.v as any)}>
            {p.l}
          </Button>
        ))}
        {filters.periodo === "custom" && (
          <div className="flex items-center gap-2">
            <Input type="date" className="h-8 w-[140px]" value={filters.dateStart}
              onChange={(e) => setFilters({ dateStart: e.target.value, page: 0 })} />
            <span className="text-xs">→</span>
            <Input type="date" className="h-8 w-[140px]" value={filters.dateEnd}
              onChange={(e) => setFilters({ dateEnd: e.target.value, page: 0 })} />
          </div>
        )}
      </div>

      {/* Quick tabs */}
      <Tabs value={filters.quick} onValueChange={(v) => setFilters({ quick: v, page: 0 })}>
        <TabsList className="h-9 flex-wrap">
          {QUICK_FILTERS.map((f) => <TabsTrigger key={f.v} value={f.v} className="text-xs">{f.l}</TabsTrigger>)}
        </TabsList>
      </Tabs>

      {/* Busca + filtros + exportar */}
      <Card className="rounded-2xl shadow-sm">
        <CardContent className="p-4">
          <div className="flex flex-wrap gap-2 items-center">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input className="pl-9" placeholder="Buscar por cliente ou descrição..."
                value={filters.busca} onChange={(e) => setFilters({ busca: e.target.value, page: 0 })} />
            </div>
            <Select value={filters.forma} onValueChange={(v) => setFilters({ forma: v, page: 0 })}>
              <SelectTrigger className="w-[160px] h-9"><SelectValue placeholder="Forma" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas as formas</SelectItem>
                {FORMAS.map((f) => <SelectItem key={f} value={f}>{f.charAt(0).toUpperCase() + f.slice(1)}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={filters.sort} onValueChange={(v) => setFilters({ sort: v })}>
              <SelectTrigger className="w-[220px] h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="venc_desc">Competência (recente)</SelectItem>
                <SelectItem value="venc_asc">Competência (antiga)</SelectItem>
                <SelectItem value="valor_desc">Maior valor</SelectItem>
                <SelectItem value="valor_asc">Menor valor</SelectItem>
              </SelectContent>
            </Select>

            <Sheet>
              <SheetTrigger asChild>
                <Button variant="outline" size="sm"><Filter className="w-3.5 h-3.5 mr-1.5" />Mais filtros</Button>
              </SheetTrigger>
              <SheetContent className="w-[400px] overflow-y-auto">
                <SheetHeader><SheetTitle>Filtros avançados</SheetTitle></SheetHeader>
                <div className="space-y-4 mt-6">
                  <div className="grid grid-cols-2 gap-2">
                    <div><label className="text-xs">Valor mínimo</label><Input type="number" value={filters.valorMin} onChange={(e) => setFilters({ valorMin: e.target.value, page: 0 })} /></div>
                    <div><label className="text-xs">Valor máximo</label><Input type="number" value={filters.valorMax} onChange={(e) => setFilters({ valorMax: e.target.value, page: 0 })} /></div>
                  </div>
                  <Button variant="outline" className="w-full" onClick={limparFiltros}>Limpar filtros</Button>
                </div>
              </SheetContent>
            </Sheet>
            <Dialog>
              <DialogTrigger asChild>
                <Button size="sm" variant="outline"><Download className="w-3.5 h-3.5 mr-1.5" />Exportar</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Exportar transações filtradas</DialogTitle></DialogHeader>
                <div className="space-y-2 mt-2">
                  <p className="text-xs text-muted-foreground">{filtered.length.toLocaleString("pt-BR")} transações no escopo atual</p>
                  <div className="grid grid-cols-2 gap-2">
                    <Button variant="outline" onClick={() => exportar("all", "pdf")}>Tudo (PDF)</Button>
                    <Button variant="outline" onClick={() => exportar("all", "csv")}>Tudo (CSV)</Button>
                    <Button variant="outline" onClick={() => exportar("receitas", "pdf")}>Receitas (PDF)</Button>
                    <Button variant="outline" onClick={() => exportar("receitas", "csv")}>Receitas (CSV)</Button>
                    <Button variant="outline" onClick={() => exportar("despesas", "pdf")}>Despesas (PDF)</Button>
                    <Button variant="outline" onClick={() => exportar("despesas", "csv")}>Despesas (CSV)</Button>
                    <Button variant="outline" onClick={() => exportar("asaas", "pdf")}>Asaas (PDF)</Button>
                    <Button variant="outline" onClick={() => exportar("asaas", "csv")}>Asaas (CSV)</Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
            <Button size="sm" variant="ghost" onClick={limparFiltros}>Limpar</Button>
          </div>
        </CardContent>
      </Card>

      {/* Tabela */}
      <Card className="rounded-2xl shadow-sm">
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-4"><TableSkeleton rows={8} cols={10} /></div>
          ) : error ? (
            <EmptyState icon={XCircle} title="Erro ao carregar" subtitle={(error as Error).message} onRetry={() => { internalQuery.refetch(); asaasQuery.refetch(); }} />
          ) : paged.length === 0 ? (
            <EmptyState icon={DollarSign} title="Nenhuma transação encontrada" subtitle="Ajuste os filtros ou registre um novo lançamento." />
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[100px]">Competência</TableHead>
                    <TableHead className="w-[100px]">Vencimento</TableHead>
                    <TableHead className="w-[100px]">Pagamento</TableHead>
                    <TableHead>Cliente / Descrição</TableHead>
                    <TableHead className="w-[150px]">Fonte</TableHead>
                    <TableHead className="w-[90px]">Tipo</TableHead>
                    <TableHead className="w-[100px]">Forma</TableHead>
                    <TableHead className="w-[100px]">Status</TableHead>
                    <TableHead className="text-right w-[120px]">Valor</TableHead>
                    <TableHead className="w-[100px]">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paged.map((t) => (
                    <TableRow key={t.id} className="cursor-pointer" onClick={() => setDetalheOpen(t)}>
                      <TableCell className="text-xs tabular-nums font-medium">
                        {t.competencia ? format(parseISO(t.competencia), "dd/MM/yy") : "—"}
                      </TableCell>
                      <TableCell className="text-xs tabular-nums text-muted-foreground">
                        {t.data_vencimento ? format(parseISO(t.data_vencimento), "dd/MM/yy") : "—"}
                      </TableCell>
                      <TableCell className="text-xs tabular-nums text-muted-foreground">
                        {t.data_pagamento ? format(parseISO(t.data_pagamento), "dd/MM/yy") : "—"}
                      </TableCell>
                      <TableCell className="text-sm max-w-[280px]">
                        <div className="font-medium truncate">{t.cliente_nome}</div>
                        <div className="text-xs text-muted-foreground truncate">{t.descricao}</div>
                      </TableCell>
                      <TableCell>
                        {renderFonte(t.fonte)}
                      </TableCell>
                      <TableCell>
                        <span className={`inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full ${t.tipo === "receita" ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" : "bg-red-500/15 text-red-700 dark:text-red-400"}`}>
                          {t.tipo === "receita" ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                          {t.tipo === "receita" ? "Receita" : "Despesa"}
                        </span>
                      </TableCell>
                      <TableCell className="text-xs capitalize">{t.forma_pagamento}</TableCell>
                      <TableCell>{renderStatus(t.status)}</TableCell>
                      <TableCell className={`text-right font-mono text-sm tabular-nums ${t.tipo === "receita" ? "text-emerald-600" : "text-destructive"}`}>
                        {t.tipo === "receita" ? "+" : "-"}{fmt(t.valor)}
                      </TableCell>

                      <TableCell onClick={(e) => e.stopPropagation()}>
                        <div className="flex gap-1">
                          <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setDetalheOpen(t)}>
                            <Eye className="w-3.5 h-3.5" />
                          </Button>
                          {t.source === "internal" && (
                            <>
                              <Button size="icon" variant="ghost" className="h-7 w-7"
                                onClick={() => navigate(`/financeiro/lancamentos?edit=${t.raw.id}`)}>
                                <Edit className="w-3.5 h-3.5" />
                              </Button>
                              <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive"
                                onClick={() => handleDelete(t)}>
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            </>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <div className="flex items-center justify-between px-4 py-3 border-t">
                <span className="text-xs text-muted-foreground tabular-nums">
                  Página {Math.min(filters.page + 1, totalPages)} de {totalPages} · {filtered.length.toLocaleString("pt-BR")} resultados
                </span>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" disabled={filters.page === 0} onClick={() => setFilters({ page: Math.max(0, filters.page - 1) })}>Anterior</Button>
                  <Button size="sm" variant="outline" disabled={filters.page + 1 >= totalPages} onClick={() => setFilters({ page: filters.page + 1 })}>Próximo</Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Detalhes */}
      <Sheet open={!!detalheOpen} onOpenChange={(o) => !o && setDetalheOpen(null)}>
        <SheetContent className="w-[440px] overflow-y-auto">
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-primary" />
              Detalhes da transação
            </SheetTitle>
          </SheetHeader>
          {detalheOpen && (
            <div className="mt-6 space-y-3 text-sm">
              {[
                ["Origem", detalheOpen.source === "asaas" ? "Asaas" : "Sistema"],
                ["Tipo", detalheOpen.tipo === "receita" ? "Receita" : "Despesa"],
                ["Cliente", detalheOpen.cliente_nome],
                ["Descrição", detalheOpen.descricao],
                ["Forma", detalheOpen.forma_pagamento],
                ["Competência", detalheOpen.competencia ? format(parseISO(detalheOpen.competencia), "dd/MM/yyyy") : null],
                ["Vencimento", detalheOpen.data_vencimento ? format(parseISO(detalheOpen.data_vencimento), "dd/MM/yyyy") : null],
                ["Pagamento", detalheOpen.data_pagamento ? format(parseISO(detalheOpen.data_pagamento), "dd/MM/yyyy") : null],
                ["Lançamento", detalheOpen.data_lancamento ? format(parseISO(detalheOpen.data_lancamento), "dd/MM/yyyy") : null],
                ["Status", STATUS_BADGE[detalheOpen.status]?.label || detalheOpen.status],
                ["Valor", fmt(detalheOpen.valor)],
              ].map(([l, v]) => (

                <div key={String(l)} className="flex justify-between gap-3 border-b pb-2">
                  <span className="text-muted-foreground">{l}</span>
                  <span className="font-medium text-right">{v || "—"}</span>
                </div>
              ))}
              {detalheOpen.source === "asaas" && detalheOpen.raw.asaas_id && (
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={async () => {
                    try {
                      // Confirmamos a cobrança no Asaas na hora: link salvo pode
                      // apontar para outra parcela após a virada do mês.
                      const { url } = await obterCobrancaParaImpressao(String(detalheOpen.raw.asaas_id));
                      window.open(url, "_blank", "noopener,noreferrer");
                    } catch (e: any) {
                      toast({
                        title: "Cobrança não confirmada",
                        description: e?.message || "Não foi possível confirmar esta cobrança no Asaas.",
                        variant: "destructive",
                      });
                    }
                  }}
                >
                  Abrir cobrança no Asaas
                </Button>
              )}
              {detalheOpen.source === "internal" && (
                <div className="flex gap-2 pt-2">
                  <Button variant="outline" className="flex-1" onClick={() => navigate(`/financeiro/lancamentos?edit=${detalheOpen.raw.id}`)}>
                    <Edit className="w-3.5 h-3.5 mr-1.5" />Editar
                  </Button>
                  <Button variant="destructive" className="flex-1" onClick={() => handleDelete(detalheOpen)}>
                    <Trash2 className="w-3.5 h-3.5 mr-1.5" />Excluir
                  </Button>
                </div>
              )}
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
