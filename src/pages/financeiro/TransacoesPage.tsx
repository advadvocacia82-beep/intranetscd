/**
 * Aba Transações — restaurada na Rodada 23.
 * Tela única com 5 sub-abas: Recebidos / Pendentes / Despesas pagas / Despesas pendentes / Boletos do mês.
 * Reaproveita fin_view_unificada + asaas_charges (mesma lógica de AdvboxTransacoes).
 */
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { format, parseISO, startOfMonth, endOfMonth, startOfDay } from "date-fns";
import {
  Receipt,
  Search,
  FileDown,
  Printer,
  Copy,
  Mail,
  ExternalLink,
  Wallet,
  AlertCircle,
  TrendingDown,
  FileText,
  Loader2,
  SlidersHorizontal,
  Download,
  Plus,
  FileSpreadsheet,
  FileType2,
  CalendarRange,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { dedupeCrossSource } from "@/lib/unified-transacoes";

import ModulePage from "@/components/layout/ModulePage";
import ManualHelpButton from "@/components/help/ManualHelpButton";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import { supabase } from "@/integrations/supabase/client";
import { useCustomerNameMaps } from "@/hooks/useCustomerNameMaps";
import { resolveCustomerName } from "@/lib/customer-name";
import { openAsaasBankSlipPdf, CobrancaBloqueadaError } from "@/lib/asaas-pdf";
import { exportToPDF, exportToCSV, type ExportColumn } from "@/lib/export-utils";
import LancamentoRowActions from "@/components/financeiro/LancamentoRowActions";
import AsaasChargeActions from "@/components/financeiro/AsaasChargeActions";
import InconsistenciasFinanceiras from "@/components/financeiro/InconsistenciasFinanceiras";
import SyncStatusHeader from "@/components/financeiro/SyncStatusHeader";
import { obterCobrancaParaImpressao, CobrancaInvalidaError } from "@/lib/asaas-cobranca";
import EditarLancamentoDialog from "@/components/financeiro/EditarLancamentoDialog";
import NovoLancamentoDialog from "@/components/financeiro/NovoLancamentoDialog";
import { useLancamentoActions } from "@/hooks/useLancamentoActions";


const fmt = (v: number) =>
  `R$ ${(v || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`;
const fmtDate = (d?: string | null) =>
  d ? format(parseISO(d.slice(0, 10)), "dd/MM/yyyy") : "—";

// RODADA 37 — extrai "Parcela X de Y" da descrição livre.
// Aceita "Parcela 1 de 5", "1/10", "parcela 2/12", etc.
function extractParcela(desc?: string | null): { label: string | null; rest: string } {
  const s = String(desc || "").trim();
  if (!s) return { label: null, rest: "" };
  let m = s.match(/parcela\s*(\d+)\s*(?:de|\/)\s*(\d+)/i);
  if (!m) m = s.match(/(?:^|\s)(\d{1,3})\s*\/\s*(\d{1,3})(?=\s|\.|$)/);
  if (!m) return { label: null, rest: s };
  const label = `Parcela ${m[1]} de ${m[2]}`;
  const rest = s.replace(m[0], "").replace(/^[\s\-—.·:]+/, "").trim();
  return { label, rest };
}

type Status = "recebido" | "pago" | "pendente" | "atrasado" | "cancelado";
type Tipo = "receita" | "despesa";

interface UnifiedTx {
  id: string;
  source: "internal" | "asaas";
  tipo: Tipo;
  descricao: string;
  cliente_nome: string;
  categoria: string;
  valor: number;
  status: Status;
  data_vencimento: string | null;
  data_pagamento: string | null;
  data_lancamento: string | null;
  competencia: string | null;
  asaas_charge_id: string | null;
  invoice_url: string | null;
  bank_slip_url: string | null;
  customer_email: string | null;
  raw: any;
}

function mapAsaasStatus(s: string, dueDate: string | null): Status {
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

// Aceita variantes livres: PAGO/PAGA/QUITADO/QUITADA/CONCLUÍDO/CONCLUIDA/LIQUIDADO
// para despesas, e RECEBIDO/RECEBIDA para receitas.
const PAID_ALIASES = new Set([
  "pago", "paga", "quitado", "quitada", "quitada.", "concluido", "concluída", "concluido.",
  "liquidado", "liquidada", "recebido", "recebida",
]);
const CANCELLED_ALIASES = new Set([
  "cancelado", "cancelada", "estornado", "estornada", "refunded", "excluido", "excluida",
]);
function normalizeStatus(tipo: Tipo, statusRaw: any): Status {
  const s = String(statusRaw || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
  if (PAID_ALIASES.has(s)) return tipo === "receita" ? "recebido" : "pago";
  if (CANCELLED_ALIASES.has(s)) return "cancelado";
  if (s === "atrasado" || s === "vencido" || s === "overdue") return "atrasado";
  if (s === "recebido") return "recebido";
  if (s === "pago") return "pago";
  return "pendente";
}

function calcCompetencia(
  status: Status,
  dp: string | null,
  dv: string | null,
  dl: string | null,
): string | null {
  if (status === "recebido" || status === "pago") return dp || dv || dl;
  if (status === "pendente" || status === "atrasado" || status === "cancelado")
    return dv || dl || dp;
  return dl || dv || dp;
}

const PAGE_SIZE = 1000;
const TABLE_RENDER_BATCH = 100;

async function fetchAllRows(table: "fin_view_unificada" | "asaas_charges", orderColumn: string) {
  const rows: any[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await (supabase as any)
      .from(table)
      .select("*")
      .order(orderColumn, { ascending: false })
      .order("id", { ascending: false })
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE_SIZE) break;
  }
  return rows;
}

const STATUS_BADGE: Record<Status, { label: string; cls: string }> = {
  recebido: { label: "Recebido", cls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30" },
  pago: { label: "Pago", cls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30" },
  pendente: { label: "Pendente", cls: "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30" },
  atrasado: { label: "Em atraso", cls: "bg-red-500/15 text-red-700 dark:text-red-400 border-red-500/30" },
  cancelado: { label: "Cancelado", cls: "bg-muted text-muted-foreground border-border" },
};

// Normaliza a coluna `categoria` de fin_view_unificada (mesma fonte usada por
// TODAS as 5 sub-abas) em um rótulo canônico. Boletos Asaas sem categoria
// explícita são contabilizados como "Honorários" — pois é o que o escritório
// emite via Asaas.
function inferCategoria(raw: any): string {
  const tipoRaw = (raw?.tipo || "").toString().toLowerCase();
  const isDespesa =
    tipoRaw === "despesa" ||
    tipoRaw === "saida" ||
    tipoRaw === "saída" ||
    tipoRaw === "expense" ||
    tipoRaw === "debit";

  const c = (
    raw?.categoria ||
    raw?.subtipo ||
    raw?.subtipo_receita ||
    raw?.subtipo_despesa ||
    ""
  )
    .toString()
    .toLowerCase()
    .trim();

  // DESPESAS: nunca aplicar regex/fallback de Honorários. Retorna a categoria
  // crua (ou "Outros") — Honorários é exclusivo de receitas.
  if (isDespesa) {
    if (c.includes("salario") || c.includes("salário")) return "Salários";
    if (c.includes("imposto")) return "Impostos";
    if (c.includes("internet")) return "Internet";
    if (c.includes("combust")) return "Combustível";
    if (c.includes("material")) return "Material de Escritório";
    return raw?.categoria || "Outros";
  }

  if (c.includes("rpv")) return "RPV";
  if (c.includes("precat")) return "Precatório";
  if (
    c.includes("honor") ||
    c.includes("sucumb") ||
    c.includes("acordo") ||
    c.includes("mensalidade") ||
    c.includes("entrada")
  )
    return "Honorários";
  if (c.includes("salario") || c.includes("salário")) return "Salários";
  if (c.includes("imposto")) return "Impostos";

  // Receita sem categoria vinculada a cobrança Asaas → Honorários.
  if (!c && raw?.asaas_charge_id) return "Honorários";

  return raw?.categoria || "Outros";
}


export default function TransacoesPage() {
  const [params, setParams] = useSearchParams();
  const tabParam = params.get("tab") || "recebidos";

  const now = new Date();
  const [mes, setMes] = useState<number>(now.getMonth() + 1);
  const [ano, setAno] = useState<number>(now.getFullYear());
  const [categoria, setCategoria] = useState<string>("__all__");
  const [statusFiltro, setStatusFiltro] = useState<string>("__all__");
  const [clienteBusca, setClienteBusca] = useState("");
  const deferredClienteBusca = useDeferredValue(clienteBusca);
  // RODADA 37 — Toggle "Só do mês" / "Histórico" para pendentes.
  const [pendentesEscopo, setPendentesEscopo] = useState<"mes" | "hist">("mes");
  // Atalhos rápidos de período
  type QuickPeriod = "mes" | "3m" | "6m" | "year" | "custom";
  const [quickPeriod, setQuickPeriod] = useState<QuickPeriod>("mes");
  const [customStart, setCustomStart] = useState<string>(format(startOfMonth(now), "yyyy-MM-dd"));
  const [customEnd, setCustomEnd] = useState<string>(format(endOfMonth(now), "yyyy-MM-dd"));

  const { dateStart, dateEnd } = useMemo(() => {
    if (quickPeriod === "3m") {
      const start = startOfMonth(new Date(now.getFullYear(), now.getMonth() - 2, 1));
      const end = endOfMonth(now);
      return { dateStart: format(start, "yyyy-MM-dd"), dateEnd: format(end, "yyyy-MM-dd") };
    }
    if (quickPeriod === "6m") {
      const start = startOfMonth(new Date(now.getFullYear(), now.getMonth() - 5, 1));
      const end = endOfMonth(now);
      return { dateStart: format(start, "yyyy-MM-dd"), dateEnd: format(end, "yyyy-MM-dd") };
    }
    if (quickPeriod === "year") {
      const start = new Date(now.getFullYear(), 0, 1);
      const end = new Date(now.getFullYear(), 11, 31);
      return { dateStart: format(start, "yyyy-MM-dd"), dateEnd: format(end, "yyyy-MM-dd") };
    }
    if (quickPeriod === "custom") {
      return { dateStart: customStart, dateEnd: customEnd };
    }
    // "mes"
    const start = startOfMonth(new Date(ano, mes - 1, 1));
    const end = endOfMonth(new Date(ano, mes - 1, 1));
    return { dateStart: format(start, "yyyy-MM-dd"), dateEnd: format(end, "yyyy-MM-dd") };
  }, [quickPeriod, mes, ano, customStart, customEnd]);



  const internalQuery = useQuery({
    queryKey: ["transacoes_v_unif"],
    queryFn: () => fetchAllRows("fin_view_unificada", "data_vencimento"),
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  const asaasQuery = useQuery({
    queryKey: ["transacoes_v_asaas"],
    queryFn: () => fetchAllRows("asaas_charges", "due_date"),
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });


  // Cobranças Asaas excluídas na Intranet: o cache local pode continuar
  // existindo (ou ser recriado pelo sync), então filtramos pela lista de
  // supressões para a transação nunca reaparecer.
  const exclusoesQuery = useQuery({
    queryKey: ["fin_exclusoes_ativas"],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("fin_sync_exclusions")
        .select("source, external_id");
      if (error) throw error;
      return (data ?? []) as { source: string; external_id: string }[];
    },
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  const asaasExcluidos = useMemo(
    () =>
      new Set(
        (exclusoesQuery.data ?? [])
          .filter((e) => e.source === "asaas")
          .map((e) => String(e.external_id)),
      ),
    [exclusoesQuery.data],
  );

  const { asaasMap, asaasChargeMap, advboxMap } = useCustomerNameMaps({ extended: false });

  const unified: UnifiedTx[] = useMemo(() => {
    const internals = internalQuery.data ?? [];
    const asaas = (asaasQuery.data ?? []).filter(
      (c: any) => !asaasExcluidos.has(String(c.asaas_id)),
    );

    const linked = new Set(
      internals.map((i: any) => i.asaas_charge_id).filter(Boolean),
    );

    // Mapa auxiliar: asaas_id -> payment_date para preencher data_pagamento
    // nos lançamentos internos que estão linkados a uma cobrança Asaas mas
    // ainda não tiveram o campo replicado (senão a ordenação por pagamento
    // fica furada no fromInternal).
    const asaasPayDateById = new Map<string, string>();
    const asaasLinksById = new Map<string, { invoice_url: string | null; bank_slip_url: string | null; email: string | null }>();
    for (const c of asaas as any[]) {
      const rp = c.raw_payload || {};
      const pd = c.payment_date || c.client_payment_date || rp.paymentDate || rp.confirmedDate;
      if (c.asaas_id && pd) asaasPayDateById.set(String(c.asaas_id), String(pd).slice(0, 10));
      if (c.asaas_id) {
        asaasLinksById.set(String(c.asaas_id), {
          invoice_url: c.invoice_url ?? rp.invoiceUrl ?? null,
          bank_slip_url: c.bank_slip_url ?? rp.bankSlipUrl ?? null,
          email: c.customer_email ?? rp.customerEmail ?? null,
        });
      }
    }

    const fromInternal: UnifiedTx[] = internals.map((l: any) => {
      const tipo = (l.tipo as Tipo) || "receita";
      let status = normalizeStatus(tipo, l.status ?? "pendente");
      const data_vencimento = l.data_vencimento ?? null;
      const data_pagamento =
        (l.data_pagamento ?? null) ||
        (l.asaas_charge_id ? asaasPayDateById.get(String(l.asaas_charge_id)) ?? null : null);
      // Regra defensiva: se há data_pagamento, considera pago/recebido.
      if (data_pagamento && status !== "cancelado") {
        status = tipo === "receita" ? "recebido" : "pago";
      }
      const links = l.asaas_charge_id ? asaasLinksById.get(String(l.asaas_charge_id)) ?? null : null;
      const data_lancamento = l.created_at ? String(l.created_at).slice(0, 10) : null;
      const cliente_nome = resolveCustomerName({
        saved: l.cliente_nome,
        asaasCustomerId: l.asaas_customer_id ?? null,
        asaasChargeId: l.asaas_charge_id ?? null,
        advboxCustomerId: l.cliente_advbox_id,
        asaasCustomerNames: asaasMap,
        asaasChargeNames: asaasChargeMap,
        advboxCustomerNames: advboxMap,
      });
      return {
        id: `i_${l.id}`,
        source: l.asaas_charge_id ? "asaas" : "internal",
        tipo,
        descricao: l.descricao || l.categoria || "—",
        cliente_nome,
        categoria: inferCategoria(l),
        valor: Number(l.valor || 0),
        status,
        data_vencimento,
        data_pagamento,
        data_lancamento,
        competencia: calcCompetencia(status, data_pagamento, data_vencimento, data_lancamento),
        asaas_charge_id: l.asaas_charge_id ?? null,
        invoice_url: links?.invoice_url ?? null,
        bank_slip_url: links?.bank_slip_url ?? null,
        customer_email: links?.email ?? null,
        raw: l,
      };
    });

    const fromAsaas: UnifiedTx[] = asaas
      .filter((c: any) => !linked.has(c.asaas_id))
      .map((c: any) => {
        const status = mapAsaasStatus(c.status, c.due_date);
        const rp = c.raw_payload || {};
        const data_pagamento =
          c.payment_date ||
          c.client_payment_date ||
          rp.paymentDate ||
          rp.confirmedDate ||
          null;
        const data_vencimento = c.due_date ?? null;
        const data_lancamento = c.created_at ? String(c.created_at).slice(0, 10) : null;
        const cliente_nome = resolveCustomerName({
          saved: c.customer_name,
          asaasCustomerId: c.asaas_customer_id,
          asaasChargeId: c.asaas_id ?? null,
          asaasCustomerNames: asaasMap,
          asaasChargeNames: asaasChargeMap,
          advboxCustomerNames: advboxMap,
        });
        return {
          id: `a_${c.id}`,
          source: "asaas",
          tipo: "receita" as Tipo,
          descricao: c.description || "Cobrança Asaas",
          cliente_nome,
          categoria: "Honorários",
          valor: Number(c.value || 0),
          status,
          data_vencimento,
          data_pagamento,
          data_lancamento,
          competencia: calcCompetencia(status, data_pagamento, data_vencimento, data_lancamento),
          asaas_charge_id: c.asaas_id ?? null,
          invoice_url: c.invoice_url ?? rp.invoiceUrl ?? null,
          bank_slip_url: c.bank_slip_url ?? rp.bankSlipUrl ?? null,
          customer_email: rp.customerEmail ?? null,
          raw: c,
        };
      });

    // Dedupe cross-source compartilhado (Asaas > ADVBox > manual/importação),
    // usando cliente normalizado + valor + vencimento/pagamento + parcela.
    return dedupeCrossSource([...fromInternal, ...fromAsaas]);
  }, [internalQuery.data, asaasQuery.data, asaasExcluidos, asaasMap, asaasChargeMap, advboxMap]);



  // Filtros gerais (período/categoria/status/cliente busca)
  const filteredBase = useMemo(() => {
    return unified.filter((t) => {
      if (categoria !== "__all__" && t.categoria !== categoria) return false;
      if (statusFiltro !== "__all__" && t.status !== statusFiltro) return false;
      if (deferredClienteBusca.trim()) {
        const b = deferredClienteBusca.trim().toLowerCase();
        if (
          !t.cliente_nome.toLowerCase().includes(b) &&
          !t.descricao.toLowerCase().includes(b)
        )
          return false;
      }
      return true;
    });
  }, [unified, categoria, statusFiltro, deferredClienteBusca]);

  const buscaAtiva = deferredClienteBusca.trim().length > 0;
  useEffect(() => {
    if (buscaAtiva && tabParam !== "todos") {
      params.set("tab", "todos");
      setParams(params, { replace: true });
    }
  }, [buscaAtiva, tabParam, params, setParams]);

  // Helpers de janela do período. Cada aba usa a data que semanticamente lhe
  // corresponde (pagamento vs. vencimento). Fallback: quando a data primária
  // está nula (ex.: baixa manual sem data_pagamento; Asaas RECEIVED_IN_CASH
  // sem sync), usa competência → vencimento → data_lancamento — evitando
  // que registros pagos/recebidos "somem" das abas.
  const inRange = (d?: string | null) =>
    !!d && d >= dateStart && d <= dateEnd;
  const inPeriodByPay = (t: UnifiedTx) =>
    inRange(t.data_pagamento) ||
    (!t.data_pagamento && (inRange(t.competencia) || inRange(t.data_vencimento) || inRange(t.data_lancamento)));
  const inPeriodByVenc = (t: UnifiedTx) =>
    inRange(t.data_vencimento) ||
    (!t.data_vencimento && (inRange(t.competencia) || inRange(t.data_pagamento) || inRange(t.data_lancamento)));
  const inMonthByCreation = (t: UnifiedTx) =>
    (t.data_lancamento || "") >= dateStart && (t.data_lancamento || "") <= dateEnd;

  // Chaves de ordenação robustas (fallback quando data_pagamento vem null
  // em lançamentos linkados ao Asaas ou importados sem baixa manual).
  const payKey = (t: UnifiedTx) =>
    (t.data_pagamento || t.competencia || t.data_vencimento || "") as string;
  const dueKey = (t: UnifiedTx) =>
    (t.data_vencimento || t.competencia || t.data_pagamento || "") as string;
  const nameKey = (t: UnifiedTx) => (t.cliente_nome || "").toLocaleLowerCase("pt-BR");

  // Data pagamento DESC (mais recente primeiro), tie-breaker cliente ASC.
  const sortByPagoDesc = (arr: UnifiedTx[]) =>
    [...arr].sort((a, b) => {
      const cmp = payKey(b).localeCompare(payKey(a));
      if (cmp !== 0) return cmp;
      return nameKey(a).localeCompare(nameKey(b), "pt-BR");
    });
  // Vencimento ASC (mais próximos/atrasados primeiro), tie-breaker cliente ASC.
  const sortByVencAsc = (arr: UnifiedTx[]) =>
    [...arr].sort((a, b) => {
      const cmp = dueKey(a).localeCompare(dueKey(b));
      if (cmp !== 0) return cmp;
      return nameKey(a).localeCompare(nameKey(b), "pt-BR");
    });

  // Listas das 5 sub-abas
  const recebidos = useMemo(
    () =>
      sortByPagoDesc(
        filteredBase.filter(
          (t) => t.tipo === "receita" && t.status === "recebido" && inPeriodByPay(t),
        ),
      ),
    [filteredBase, dateStart, dateEnd],
  );

  // RODADA 37 — separa histórico vs mês corrente para receitas pendentes.
  const pendentesHist = useMemo(
    () =>
      sortByVencAsc(
        filteredBase.filter(
          (t) =>
            t.tipo === "receita" &&
            (t.status === "pendente" || t.status === "atrasado"),
        ),
      ),
    [filteredBase],
  );
  const pendentesMes = useMemo(
    () => pendentesHist.filter((t) => (t.data_vencimento || "") >= dateStart && (t.data_vencimento || "") <= dateEnd),
    [pendentesHist, dateStart, dateEnd],
  );
  const pendentes = buscaAtiva || pendentesEscopo === "hist" ? pendentesHist : pendentesMes;

  const despesasPagas = useMemo(
    () =>
      sortByPagoDesc(
        filteredBase.filter(
          (t) => t.tipo === "despesa" && t.status === "pago" && inPeriodByPay(t),
        ),
      ),
    [filteredBase, dateStart, dateEnd],
  );

  const despesasPendentesHist = useMemo(
    () =>
      sortByVencAsc(
        filteredBase.filter(
          (t) =>
            t.tipo === "despesa" &&
            (t.status === "pendente" || t.status === "atrasado"),
        ),
      ),
    [filteredBase],
  );
  const despesasPendentesMes = useMemo(
    () => despesasPendentesHist.filter((t) => (t.data_vencimento || "") >= dateStart && (t.data_vencimento || "") <= dateEnd),
    [despesasPendentesHist, dateStart, dateEnd],
  );
  const despesasPendentes = buscaAtiva || pendentesEscopo === "hist" ? despesasPendentesHist : despesasPendentesMes;

  // Boletos: cobrança emitida no Asaas com vencimento no período (regra Rodada 40).
  const boletosMes = useMemo(
    () =>
      sortByVencAsc(
        filteredBase.filter((t) => t.source === "asaas" && inPeriodByVenc(t)),
      ),
    [filteredBase, dateStart, dateEnd],
  );

  const todosResultados = useMemo(
    () =>
      sortByVencAsc(filteredBase).sort((a, b) => {
        const createdCmp = (b.data_lancamento || "").localeCompare(a.data_lancamento || "");
        return createdCmp !== 0 ? createdCmp : 0;
      }),
    [filteredBase],
  );

  // KPIs
  // KPIs — consideram todos os registros filtrados no período (não a página).
  const kpi = useMemo(() => {
    const totalRecebido = recebidos.reduce((s, t) => s + t.valor, 0);
    const totalPendenteMes = pendentesMes.reduce((s, t) => s + t.valor, 0);
    const totalPendenteHist = pendentesHist.reduce((s, t) => s + t.valor, 0);
    const totalDespesasPagas = despesasPagas.reduce((s, t) => s + t.valor, 0);
    const totalDespesasPendentes = despesasPendentesMes.reduce((s, t) => s + t.valor, 0);
    const vencidas = despesasPendentesMes.filter((t) => t.status === "atrasado");
    const totalVencidas = vencidas.reduce((s, t) => s + t.valor, 0);
    return {
      totalRecebido,
      totalPendenteMes,
      totalPendenteHist,
      totalDespesasPagas,
      qtdDespesasPagas: despesasPagas.length,
      totalDespesasPendentes,
      qtdDespesasPendentes: despesasPendentesMes.length,
      totalVencidas,
      qtdVencidas: vencidas.length,
    };
  }, [recebidos, pendentesMes, pendentesHist, despesasPagas, despesasPendentesMes, boletosMes]);

  // PDFs
  const gerarPdfBoletosConsolidado = () => {
    const cols: ExportColumn[] = [
      { key: "data_vencimento", label: "Vencimento", format: (v) => fmtDate(v) },
      { key: "cliente_nome", label: "Cliente" },
      { key: "descricao", label: "Descrição" },
      { key: "valor", label: "Valor", format: (v) => fmt(Number(v)) },
      { key: "status", label: "Status", format: (v: Status) => STATUS_BADGE[v]?.label || v },
      { key: "invoice_url", label: "Fatura online" },
    ];
    exportToPDF(boletosMes, cols, `Boletos emitidos — ${String(mes).padStart(2, "0")}/${ano}`);
  };

  const gerarPdfReceitas = () => {
    // Mesma ordenação da aba "Recebidos no mês": data_pagamento DESC,
    // tie-breaker cliente ASC. Pendentes vão em seguida por vencimento ASC.
    const recebidasMes = sortByPagoDesc(
      filteredBase.filter(
        (t) => t.tipo === "receita" && t.status === "recebido" && inPeriodByPay(t),
      ),
    );
    const outrasReceitasMes = sortByVencAsc(
      filteredBase.filter(
        (t) => t.tipo === "receita" && t.status !== "recebido" && inPeriodByVenc(t),
      ),
    );
    const rows = [...recebidasMes, ...outrasReceitasMes];
    const cols: ExportColumn[] = [
      { key: "data_pagamento", label: "Pagamento", format: (v, r) => fmtDate(v || r.competencia) },
      { key: "cliente_nome", label: "Cliente" },
      { key: "descricao", label: "Descrição" },
      { key: "categoria", label: "Categoria" },
      { key: "valor", label: "Valor", format: (v) => fmt(Number(v)) },
      { key: "status", label: "Status", format: (v: Status) => STATUS_BADGE[v]?.label || v },
    ];
    exportToPDF(rows, cols, `Receitas — ${String(mes).padStart(2, "0")}/${ano}`);
  };

  const gerarPdfDespesas = () => {
    // Mantém ordenação por data_pagamento DESC (não regredir Rodada 33).
    const pagas = sortByPagoDesc(
      filteredBase.filter(
        (t) => t.tipo === "despesa" && t.status === "pago" && inPeriodByPay(t),
      ),
    );
    const outras = sortByVencAsc(
      filteredBase.filter(
        (t) => t.tipo === "despesa" && t.status !== "pago" && inPeriodByVenc(t),
      ),
    );
    const rows = [...pagas, ...outras];
    const cols: ExportColumn[] = [
      { key: "data_pagamento", label: "Pagamento", format: (v, r) => fmtDate(v || r.competencia) },
      { key: "descricao", label: "Descrição" },
      { key: "categoria", label: "Categoria" },
      { key: "valor", label: "Valor", format: (v) => fmt(Number(v)) },
      { key: "status", label: "Status", format: (v: Status) => STATUS_BADGE[v]?.label || v },
    ];
    exportToPDF(rows, cols, `Despesas — ${String(mes).padStart(2, "0")}/${ano}`);
  };

  // Exporta a aba atualmente selecionada (respeita período/filtros).
  const exportarAba = (kind: "csv" | "xlsx") => {
    const map: Record<string, { rows: UnifiedTx[]; title: string }> = {
      todos: { rows: todosResultados, title: "Todos os resultados" },
      recebidos: { rows: recebidos, title: "Recebidos" },
      pendentes: { rows: pendentes, title: "Pendentes" },
      despesas_pagas: { rows: despesasPagas, title: "Despesas pagas" },
      despesas_pendentes: { rows: despesasPendentes, title: "Despesas pendentes" },
      boletos: { rows: boletosMes, title: "Boletos do período" },
    };
    const sel = map[tabParam] || map.recebidos;
    const cols: ExportColumn[] = [
      { key: "data_vencimento", label: "Vencimento", format: (v) => fmtDate(v) },
      { key: "data_pagamento", label: "Pagamento", format: (v) => fmtDate(v) },
      { key: "cliente_nome", label: "Cliente" },
      { key: "descricao", label: "Descrição" },
      { key: "categoria", label: "Categoria" },
      { key: "tipo", label: "Tipo" },
      { key: "valor", label: "Valor", format: (v) => fmt(Number(v)) },
      { key: "status", label: "Status", format: (v: Status) => STATUS_BADGE[v]?.label || v },
    ];
    const filename = `${sel.title.toLowerCase().replace(/\s+/g, "-")}-${dateStart}_${dateEnd}${kind === "xlsx" ? "-excel" : ""}`;
    exportToCSV(sel.rows, cols, filename);
  };




  // Ações por boleto
  const [busyId, setBusyId] = useState<string | null>(null);

  /**
   * Garante que a transação tenha vínculo real com o Asaas.
   * Se não houver asaas_charge_id (ou faltarem os links oficiais), consulta a API
   * do Asaas e atualiza o registro antes de qualquer impressão/envio.
   */
  const garantirCobrancaAsaas = async (
    t: UnifiedTx,
  ): Promise<{ asaas_id: string | null; invoice_url: string | null; bank_slip_url: string | null }> => {
    if (t.asaas_charge_id && t.invoice_url) {
      return { asaas_id: t.asaas_charge_id, invoice_url: t.invoice_url, bank_slip_url: t.bank_slip_url };
    }
    const { data, error } = await supabase.functions.invoke("asaas-recover-charge", {
      body: {
        lancamento_id: t.id.startsWith("i_") ? t.id.slice(2) : null,
        asaas_charge_id: t.asaas_charge_id,
        cliente_nome: t.cliente_nome,
        valor: t.valor,
        data_vencimento: t.data_vencimento,
        descricao: t.descricao,
      },
    });
    if (error) throw new Error("Não foi possível consultar o Asaas agora. Tente novamente.");
    if (!data?.linked) {
      throw new Error(
        data?.reason || "Boleto ainda não emitido no Asaas. Gere a cobrança para liberar impressão e link.",
      );
    }
    await Promise.all([internalQuery.refetch(), asaasQuery.refetch()]);
    return {
      asaas_id: data.asaas_id ?? null,
      invoice_url: data.invoice_url ?? null,
      bank_slip_url: data.bank_slip_url ?? null,
    };
  };

  const imprimirBoleto = async (t: UnifiedTx) => {
    setBusyId(t.id);
    try {
      if (!t.asaas_charge_id) {
        throw new Error(
          "Não foi possível confirmar a cobrança original no Asaas. Nenhum boleto foi criado ou alterado. Consulte a aba Inconsistências.",
        );
      }

      // O boleto sai sempre do payment_id exato, validado ao vivo no Asaas.
      // Sem fallback para link antigo/fatura online: isso é o que fazia o cliente
      // cair em "cobrança anterior aguardando pagamento" e pagar a parcela errada.
      await openAsaasBankSlipPdf({
        paymentId: t.asaas_charge_id,
        clienteNome: t.cliente_nome,
        vencimento: (t as any)?.data_vencimento ?? null,
        lancamentoId: (t as any)?.id ?? null,
      });
      toast.success("Boleto confirmado no Asaas e baixado — abra o PDF para imprimir.");
    } catch (e: any) {
      if (e instanceof CobrancaBloqueadaError) {
        toast.error(e.message, { duration: 9000 });
      } else if (e instanceof CobrancaInvalidaError) {
        toast.error(`${e.message} Use a aba Inconsistências para corrigir.`, { duration: 9000 });
      } else {
        toast.error(e?.message || "Falha ao abrir boleto.");
      }
    } finally {
      setBusyId(null);
    }
  };

  // Somente o link oficial de pagamento do Asaas (invoiceUrl) é enviado ao cliente,
  // e apenas depois de o provedor confirmar que a cobrança está ativa e pagável.
  const obterLinkPagamento = async (t: UnifiedTx) => {
    const cobranca = await garantirCobrancaAsaas(t);
    if (!cobranca.asaas_id) throw new Error("Cobrança sem ID no Asaas.");
    const { url, validacao } = await obterCobrancaParaImpressao(
      cobranca.asaas_id,
      (t as any)?.id ?? null,
    );
    if (validacao.paga) {
      throw new Error("Esta parcela já está paga — não envie nova cobrança ao cliente.");
    }
    if (!validacao.pode_pagar) {
      throw new Error(
        "Esta cobrança não está pagável no provedor. Regenere a cobrança na aba Inconsistências.",
      );
    }
    return url;
  };


  const copiarLink = async (t: UnifiedTx) => {
    setBusyId(t.id);
    try {
      const url = await obterLinkPagamento(t);
      await navigator.clipboard.writeText(url);
      toast.success("Link oficial de pagamento copiado!");
    } catch (e: any) {
      toast.error(e?.message || "Sem link disponível.");
    } finally {
      setBusyId(null);
    }
  };

  const reenviarEmail = async (t: UnifiedTx) => {
    setBusyId(t.id);
    try {
      const url = await obterLinkPagamento(t);
      const subject = encodeURIComponent(`Boleto/Cobrança — ${t.descricao}`);
      const body = encodeURIComponent(
        `Olá ${t.cliente_nome || ""},\n\nSegue o link oficial para pagamento:\n${url}\n\nVencimento: ${fmtDate(t.data_vencimento)}\nValor: ${fmt(t.valor)}\n\nQualquer dúvida, estamos à disposição.`,
      );
      const to = t.customer_email || "";
      window.open(`mailto:${to}?subject=${subject}&body=${body}`, "_blank");
    } catch (e: any) {
      toast.error(e?.message || "Sem link disponível.");
    } finally {
      setBusyId(null);
    }
  };

  // Opções de categoria reais
  const categoriasDisp = useMemo(() => {
    const s = new Set<string>();
    unified.forEach((t) => t.categoria && s.add(t.categoria));
    return Array.from(s).sort();
  }, [unified]);

  const isLoading = internalQuery.isLoading || asaasQuery.isLoading;

  const setTab = (v: string) => {
    params.set("tab", v);
    setParams(params, { replace: true });
  };

  const { remove: removeLancamento, deletingId } = useLancamentoActions();
  const [editar, setEditar] = useState<any | null>(null);
  const [novoOpen, setNovoOpen] = useState(false);
  const [filtrosOpen, setFiltrosOpen] = useState(false);
  const [reparando, setReparando] = useState(false);



  // Para rows oriundas só do Asaas (sem fin_lancamentos espelho), buscamos a linha
  // correspondente em fin_lancamentos via asaas_charge_id ao editar.
  async function handleEdit(t: UnifiedTx) {
    if (t.id.startsWith("i_")) {
      setEditar(t.raw);
      return;
    }
    if (t.asaas_charge_id) {
      const { data } = await supabase
        .from("fin_lancamentos")
        .select("*")
        .eq("asaas_charge_id", t.asaas_charge_id)
        .maybeSingle();
      if (data) setEditar(data);
      else toast.error("Sincronize com o Asaas antes de editar este registro.");
    }
  }

  async function handleDelete(t: UnifiedTx) {
    const raw: any = (t as any).raw ?? {};
    const base = {
      asaas_charge_id: t.asaas_charge_id ?? null,
      advbox_transaction_id: raw.advbox_transaction_id ?? null,
      cliente_nome: (t as any).cliente_nome ?? raw.cliente_nome ?? null,
      valor: (t as any).valor ?? raw.valor ?? null,
      data_vencimento: (t as any).data_vencimento ?? raw.data_vencimento ?? null,
      data_pagamento: (t as any).data_pagamento ?? raw.data_pagamento ?? null,
    };

    // Linha vinda só do Asaas: se houver espelho local usamos o id dele,
    // senão registramos a supressão pela própria cobrança.
    if (t.id.startsWith("a_") && t.asaas_charge_id) {
      const { data: mirror } = await supabase
        .from("fin_lancamentos")
        .select("id, advbox_transaction_id")
        .eq("asaas_charge_id", t.asaas_charge_id)
        .maybeSingle();
      await removeLancamento({
        ...base,
        id: mirror?.id ?? t.id,
        advbox_transaction_id: mirror?.advbox_transaction_id ?? base.advbox_transaction_id,
        asaas_only: !mirror,
      });
      return;
    }

    const realId = t.id.replace(/^i_/, "");
    await removeLancamento({ ...base, id: realId });
  }


  return (
    <ModulePage
      icon={Receipt}
      title="Transações"
      description="Tudo o que entrou, saiu, está em aberto e os boletos emitidos no mês."
      headerAction={<ManualHelpButton section="fin-lancamentos" />}
    >
      <SyncStatusHeader />

      {/* KPIs — ordem fintech fixa: Recebido, Pendente, Despesas pagas,
          Despesas pendentes. Recebido sempre à esquerda. */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 mb-4">
        <KpiCard icon={Wallet} label="Recebido no período" value={fmt(kpi.totalRecebido)} tone="emerald" />
        <KpiCard icon={AlertCircle} label="Pendente" value={fmt(kpi.totalPendenteMes)} tone="blue" />
        <KpiCard icon={TrendingDown} label="Despesas pagas" value={fmt(kpi.totalDespesasPagas)} tone="red" />
        <KpiCard icon={AlertCircle} label="Despesas pendentes" value={fmt(kpi.totalDespesasPendentes)} tone="orange" />
      </div>

      {/* Períodos rápidos */}
      <div className="flex flex-wrap items-center gap-1.5 mb-3">
        {([
          { v: "mes", label: "Mês atual" },
          { v: "3m", label: "3 meses" },
          { v: "6m", label: "6 meses" },
          { v: "year", label: "Ano" },
          { v: "custom", label: "Personalizado" },
        ] as const).map((b) => (
          <Button
            key={b.v}
            size="sm"
            variant={quickPeriod === b.v ? "default" : "outline"}
            className="h-8 px-3 text-xs rounded-full"
            onClick={() => {
              setQuickPeriod(b.v);
              if (b.v === "mes") {
                setMes(now.getMonth() + 1);
                setAno(now.getFullYear());
              }
              if (b.v === "custom") setFiltrosOpen(true);
            }}
          >
            {b.label}
          </Button>
        ))}
        <span className="text-[11px] text-muted-foreground ml-2 hidden sm:inline">
          {fmtDate(dateStart)} — {fmtDate(dateEnd)}
        </span>
      </div>

      {/* Barra principal compacta */}
      <Card className="rounded-2xl mb-3 border-border/60 shadow-sm">
        <CardContent className="p-2.5 flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px] max-w-[360px]">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              value={clienteBusca}
              onChange={(e) => setClienteBusca(e.target.value)}
              placeholder="Pesquisar cliente ou descrição..."
              className="pl-8 h-9 text-sm"
            />
          </div>

          <Select value={categoria} onValueChange={setCategoria}>
            <SelectTrigger className="h-9 w-[150px] text-xs"><SelectValue placeholder="Categoria" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">Todas categorias</SelectItem>
              {categoriasDisp.map((c) => (
                <SelectItem key={c} value={c}>{c}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={statusFiltro} onValueChange={setStatusFiltro}>
            <SelectTrigger className="h-9 w-[140px] text-xs"><SelectValue placeholder="Status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">Todos status</SelectItem>
              <SelectItem value="recebido">Recebido</SelectItem>
              <SelectItem value="pago">Pago</SelectItem>
              <SelectItem value="pendente">Pendente</SelectItem>
              <SelectItem value="atrasado">Em atraso</SelectItem>
              <SelectItem value="cancelado">Cancelado</SelectItem>
            </SelectContent>
          </Select>

          <Popover open={filtrosOpen} onOpenChange={setFiltrosOpen}>
            <PopoverTrigger asChild>
              <Button variant="outline" size="sm" className="h-9 gap-1.5 text-xs">
                <SlidersHorizontal className="h-3.5 w-3.5" /> Filtros
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-[320px] p-4">
              <div className="text-sm font-semibold mb-3 flex items-center gap-2">
                <CalendarRange className="h-4 w-4" /> Filtros avançados
              </div>
              {quickPeriod === "custom" ? (
                <div className="grid grid-cols-2 gap-2 mb-3">
                  <div>
                    <label className="text-[10px] text-muted-foreground block mb-1">Data inicial</label>
                    <Input type="date" value={customStart} onChange={(e) => setCustomStart(e.target.value)} className="h-9 text-xs" />
                  </div>
                  <div>
                    <label className="text-[10px] text-muted-foreground block mb-1">Data final</label>
                    <Input type="date" value={customEnd} onChange={(e) => setCustomEnd(e.target.value)} className="h-9 text-xs" />
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2 mb-3">
                  <div>
                    <label className="text-[10px] text-muted-foreground block mb-1">Mês</label>
                    <Select value={String(mes)} onValueChange={(v) => { setMes(Number(v)); setQuickPeriod("mes"); }}>
                      <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {Array.from({ length: 12 }, (_, i) => (
                          <SelectItem key={i + 1} value={String(i + 1)}>{String(i + 1).padStart(2, "0")}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <label className="text-[10px] text-muted-foreground block mb-1">Ano</label>
                    <Select value={String(ano)} onValueChange={(v) => { setAno(Number(v)); setQuickPeriod("mes"); }}>
                      <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {Array.from({ length: 5 }, (_, i) => now.getFullYear() - 2 + i).map((y) => (
                          <SelectItem key={y} value={String(y)}>{y}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )}
              <div className="flex items-center gap-2 text-xs">
                <span className="text-muted-foreground">Escopo pendentes:</span>
                <Button size="sm" variant={pendentesEscopo === "mes" ? "default" : "outline"} className="h-7 text-[11px]" onClick={() => setPendentesEscopo("mes")}>
                  Só do período
                </Button>
                <Button size="sm" variant={pendentesEscopo === "hist" ? "default" : "outline"} className="h-7 text-[11px]" onClick={() => setPendentesEscopo("hist")}>
                  Histórico
                </Button>
              </div>
            </PopoverContent>
          </Popover>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="h-9 gap-1.5 text-xs">
                <Download className="h-3.5 w-3.5" /> Exportar
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel className="text-[10px] uppercase text-muted-foreground">PDF</DropdownMenuLabel>
              <DropdownMenuItem onClick={gerarPdfBoletosConsolidado}>
                <FileText className="h-3.5 w-3.5 mr-2" /> Todos os boletos
              </DropdownMenuItem>
              <DropdownMenuItem onClick={gerarPdfReceitas}>
                <FileText className="h-3.5 w-3.5 mr-2" /> Somente receitas
              </DropdownMenuItem>
              <DropdownMenuItem onClick={gerarPdfDespesas}>
                <FileText className="h-3.5 w-3.5 mr-2" /> Somente despesas
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuLabel className="text-[10px] uppercase text-muted-foreground">Planilha</DropdownMenuLabel>
              <DropdownMenuItem onClick={() => exportarAba("xlsx")}>
                <FileType2 className="h-3.5 w-3.5 mr-2" /> Excel (aba atual)
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => exportarAba("csv")}>
                <FileSpreadsheet className="h-3.5 w-3.5 mr-2" /> CSV (aba atual)
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <Button
            size="sm"
            variant="outline"
            className="h-9 gap-1.5 text-xs"
            onClick={async () => {
              const t = toast.loading("Recarregando transações...");
              await Promise.all([internalQuery.refetch(), asaasQuery.refetch()]);
              toast.success("Transações atualizadas", { id: t });
            }}
            disabled={internalQuery.isFetching || asaasQuery.isFetching}
            title="Reconciliar status e recarregar dados"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${internalQuery.isFetching || asaasQuery.isFetching ? "animate-spin" : ""}`} />
            Atualizar
          </Button>

          <Button
            size="sm"
            variant="outline"
            className="h-9 gap-1.5 text-xs"
            disabled={reparando}
            title="Confere clientes no Asaas e no ADVBox, corrige nomes e status de boletos pagos"
            onClick={async () => {
              setReparando(true);
              const t = toast.loading("Conferindo clientes (Asaas + ADVBox)...");
              try {
                // 1) Asaas: busca nomes reais direto na API (cobranças sem nome)
                const { data, error } = await supabase.functions.invoke("fin-reparar-nomes-clientes", {
                  body: { limit: 300 },
                });
                if (error) throw error;
                if (data?.error) throw new Error(data.error);

                // 2) Conferência completa no banco (Asaas → ADVBox → processo → descrição)
                const { data: conf, error: confErr } = await supabase.rpc("fin_conferencia_clientes" as any);
                if (confErr) throw confErr;
                const c: any = conf ?? {};
                const corrigidos =
                  (c.resolvidos_asaas ?? 0) +
                  (c.resolvidos_advbox_cliente ?? 0) +
                  (c.resolvidos_advbox_movimentacao ?? 0) +
                  (c.resolvidos_advbox_processo ?? 0) +
                  (c.resolvidos_contraparte ?? 0) +
                  (c.resolvidos_descricao ?? 0) +
                  (c.resolvidos_nome_parcial ?? 0) +
                  (data.corrigidas ?? 0);

                toast.success(
                  `${corrigidos} clientes identificados · ${c.status_corrigidos ?? 0} boletos pagos atualizados · ${c.pendentes ?? 0} sem vínculo`,
                  { id: t, duration: 8000 },
                );
                await Promise.all([internalQuery.refetch(), asaasQuery.refetch()]);
              } catch (e: any) {
                toast.error(e?.message || "Falha ao conferir clientes", { id: t });
              } finally {
                setReparando(false);
              }
            }}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${reparando ? "animate-spin" : ""}`} />
            Conferir clientes
          </Button>



          <Button size="sm" className="h-9 gap-1.5 text-xs" onClick={() => setNovoOpen(true)}>
            <Plus className="h-3.5 w-3.5" /> Nova transação
          </Button>
        </CardContent>
      </Card>



      {/* Sub-abas — estilo fintech (ativa destacada, contadores discretos) */}
      <Tabs value={tabParam} onValueChange={setTab}>
        <div className="overflow-x-auto mb-2">
          <TabsList className="h-10 inline-flex w-max bg-muted/40 p-1 rounded-xl">
            <TabsTrigger value="todos" className="text-xs h-8 px-3.5 rounded-lg data-[state=active]:bg-background data-[state=active]:shadow-sm data-[state=active]:text-primary font-medium">
              Todos <span className="ml-1.5 text-[10px] opacity-60">{todosResultados.length}</span>
            </TabsTrigger>
            <TabsTrigger value="recebidos" className="text-xs h-8 px-3.5 rounded-lg data-[state=active]:bg-background data-[state=active]:shadow-sm data-[state=active]:text-emerald-700 dark:data-[state=active]:text-emerald-400 font-medium">
              Recebidos <span className="ml-1.5 text-[10px] opacity-60">{recebidos.length}</span>
            </TabsTrigger>
            <TabsTrigger value="pendentes" className="text-xs h-8 px-3.5 rounded-lg data-[state=active]:bg-background data-[state=active]:shadow-sm data-[state=active]:text-sky-700 dark:data-[state=active]:text-sky-400 font-medium">
              Pendentes <span className="ml-1.5 text-[10px] opacity-60">{pendentes.length}</span>
            </TabsTrigger>
            <TabsTrigger value="despesas_pagas" className="text-xs h-8 px-3.5 rounded-lg data-[state=active]:bg-background data-[state=active]:shadow-sm data-[state=active]:text-red-700 dark:data-[state=active]:text-red-400 font-medium">
              Despesas pagas <span className="ml-1.5 text-[10px] opacity-60">{despesasPagas.length}</span>
            </TabsTrigger>
            <TabsTrigger value="despesas_pendentes" className="text-xs h-8 px-3.5 rounded-lg data-[state=active]:bg-background data-[state=active]:shadow-sm data-[state=active]:text-orange-700 dark:data-[state=active]:text-orange-400 font-medium">
              Despesas pendentes <span className="ml-1.5 text-[10px] opacity-60">{despesasPendentes.length}</span>
            </TabsTrigger>
            <TabsTrigger value="boletos" className="text-xs h-8 px-3.5 rounded-lg data-[state=active]:bg-background data-[state=active]:shadow-sm data-[state=active]:text-violet-700 dark:data-[state=active]:text-violet-400 font-medium">
              Boletos <span className="ml-1.5 text-[10px] opacity-60">{boletosMes.length}</span>
            </TabsTrigger>
            <TabsTrigger value="inconsistencias" className="text-xs h-8 px-3.5 rounded-lg data-[state=active]:bg-background data-[state=active]:shadow-sm data-[state=active]:text-amber-700 dark:data-[state=active]:text-amber-400 font-medium">
              Inconsistências
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="todos">
          <TxTable rows={todosResultados} loading={isLoading} dateLabel="Vence em" dateKey="data_vencimento" showOrigem onEdit={handleEdit} onDelete={handleDelete} deletingId={deletingId} />
        </TabsContent>
        <TabsContent value="recebidos">
          <TxTable rows={recebidos} loading={isLoading} dateLabel="Pago em" dateKey="data_pagamento" showOrigem onEdit={handleEdit} onDelete={handleDelete} deletingId={deletingId} />
        </TabsContent>
        <TabsContent value="pendentes">
          <BoletosTable
            rows={pendentes}
            loading={isLoading}
            busyId={busyId}
            onImprimir={imprimirBoleto}
            onCopiar={copiarLink}
            onEmail={reenviarEmail}
            onEdit={handleEdit}
            onDelete={handleDelete}
            deletingId={deletingId}
          />
        </TabsContent>
        <TabsContent value="despesas_pagas">
          <TxTable rows={despesasPagas} loading={isLoading} dateLabel="Pago em" dateKey="data_pagamento" onEdit={handleEdit} onDelete={handleDelete} deletingId={deletingId} />
        </TabsContent>
        <TabsContent value="despesas_pendentes">
          <TxTable rows={despesasPendentes} loading={isLoading} dateLabel="Vence em" dateKey="data_vencimento" onEdit={handleEdit} onDelete={handleDelete} deletingId={deletingId} />
        </TabsContent>
        <TabsContent value="boletos">
          <BoletosTable
            rows={boletosMes}
            loading={isLoading}
            busyId={busyId}
            onImprimir={imprimirBoleto}
            onCopiar={copiarLink}
            onEmail={reenviarEmail}
            onEdit={handleEdit}
            onDelete={handleDelete}
            deletingId={deletingId}
          />
        </TabsContent>
        <TabsContent value="inconsistencias">
          <InconsistenciasFinanceiras />
        </TabsContent>
      </Tabs>
      <EditarLancamentoDialog
        open={!!editar}
        onOpenChange={(v) => !v && setEditar(null)}
        lancamento={editar}
      />
      <NovoLancamentoDialog
        open={novoOpen}
        onOpenChange={setNovoOpen}
        defaultTipo="receita"
        onSaved={() => {
          internalQuery.refetch();
          asaasQuery.refetch();
        }}
      />
    </ModulePage>

  );
}

function KpiCard({
  icon: Icon,
  label,
  value,
  subValue,
  tone,
}: {
  icon: any;
  label: string;
  value: string;
  subValue?: string;
  tone: "emerald" | "amber" | "red" | "violet" | "blue" | "orange";
}) {
  const toneMap: Record<string, { bg: string; icon: string; ring: string }> = {
    emerald: { bg: "bg-emerald-500/10", icon: "text-emerald-600 dark:text-emerald-400", ring: "ring-emerald-500/20" },
    blue:    { bg: "bg-sky-500/10",     icon: "text-sky-600 dark:text-sky-400",         ring: "ring-sky-500/20" },
    amber:   { bg: "bg-amber-500/10",   icon: "text-amber-600 dark:text-amber-400",     ring: "ring-amber-500/20" },
    orange:  { bg: "bg-orange-500/10",  icon: "text-orange-600 dark:text-orange-400",   ring: "ring-orange-500/20" },
    red:     { bg: "bg-red-500/10",     icon: "text-red-600 dark:text-red-400",         ring: "ring-red-500/20" },
    violet:  { bg: "bg-violet-500/10",  icon: "text-violet-600 dark:text-violet-400",   ring: "ring-violet-500/20" },
  };
  const t = toneMap[tone];
  return (
    <Card className="rounded-2xl border-border/60 shadow-sm hover:shadow-md transition-shadow animate-fade-in">
      <CardContent className="p-4 flex items-center gap-3">
        <div className={`w-11 h-11 rounded-xl flex items-center justify-center ring-1 ${t.bg} ${t.icon} ${t.ring}`}>
          <Icon className="h-[18px] w-[18px]" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground truncate font-medium">{label}</p>
          <p className="text-[22px] font-bold leading-tight truncate tabular-nums whitespace-nowrap mt-0.5">{value}</p>
          {subValue && (
            <p className="text-[10px] text-muted-foreground truncate mt-0.5">{subValue}</p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function TxTable({
  rows,
  loading,
  dateLabel,
  dateKey,
  showOrigem = false,
  onEdit,
  onDelete,
  deletingId,
}: {
  rows: UnifiedTx[];
  loading: boolean;
  dateLabel: string;
  dateKey: "data_pagamento" | "data_vencimento";
  showOrigem?: boolean;
  onEdit: (t: UnifiedTx) => void;
  onDelete: (t: UnifiedTx) => void;
  deletingId: string | null;
}) {
  const [visibleCount, setVisibleCount] = useState(TABLE_RENDER_BATCH);
  useEffect(() => {
    setVisibleCount(TABLE_RENDER_BATCH);
  }, [rows]);
  const visibleRows = rows.slice(0, visibleCount);

  if (loading)
    return (
      <Card className="rounded-2xl mt-3"><CardContent className="p-8 text-center text-sm text-muted-foreground">Carregando...</CardContent></Card>
    );
  if (rows.length === 0)
    return (
      <Card className="rounded-2xl mt-3"><CardContent className="p-8 text-center text-sm text-muted-foreground">Nenhum registro encontrado.</CardContent></Card>
    );
  return (
    <Card className="rounded-2xl mt-3 border-border/60 shadow-sm overflow-hidden">
      <CardContent className="p-0">
        <div className="max-h-[calc(100vh-360px)] overflow-auto">
        <Table>
          <TableHeader className="sticky top-0 z-10 bg-muted/60 backdrop-blur">
            <TableRow className="hover:bg-transparent">
              <TableHead className="text-[11px] uppercase tracking-wide text-muted-foreground text-center">{dateLabel}</TableHead>
              <TableHead className="text-[11px] uppercase tracking-wide text-muted-foreground">Cliente / Descrição</TableHead>
              <TableHead className="text-[11px] uppercase tracking-wide text-muted-foreground">Categoria</TableHead>
              {showOrigem && <TableHead className="text-[11px] uppercase tracking-wide text-muted-foreground">Origem</TableHead>}
              <TableHead className="text-[11px] uppercase tracking-wide text-muted-foreground text-right">Valor</TableHead>
              <TableHead className="text-[11px] uppercase tracking-wide text-muted-foreground">Status</TableHead>
              <TableHead className="text-[11px] uppercase tracking-wide text-muted-foreground text-right w-[180px]">Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibleRows.map((t) => {
              const realId = t.id.replace(/^[ia]_/, "");
              const valorTone =
                t.tipo === "despesa" ? "text-red-600 dark:text-red-400" :
                (t.status === "recebido" ? "text-emerald-600 dark:text-emerald-400" : "");
              return (
                <TableRow key={t.id} className="hover:bg-muted/40 transition-colors">
                  <TableCell className="text-xs text-center tabular-nums">{fmtDate(t[dateKey])}</TableCell>
                  <TableCell className="text-sm">
                    <div className="font-medium">{t.cliente_nome || "—"}</div>
                    {(() => { const p = extractParcela(t.descricao); return (
                      <div className="text-[11px] max-w-[280px]">
                        {p.label && <span className="inline-block mr-1.5 px-1.5 py-0.5 rounded bg-primary/10 text-primary font-semibold">{p.label}</span>}
                        <span className="text-muted-foreground truncate align-middle" title={t.descricao}>{p.rest || (p.label ? "" : t.descricao)}</span>
                      </div>
                    ); })()}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">{t.categoria}</TableCell>
                  {showOrigem && (
                    <TableCell>
                      <Badge variant="outline" className="text-[10px]">
                        {t.source === "asaas" ? "Asaas" : (t.raw?.origem === "advbox" ? "ADVBox" : "Manual")}
                      </Badge>
                    </TableCell>
                  )}
                  <TableCell className={`text-right text-sm font-semibold tabular-nums whitespace-nowrap ${valorTone}`}>{fmt(t.valor)}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className={`text-[10px] ${STATUS_BADGE[t.status]?.cls}`}>
                      {STATUS_BADGE[t.status]?.label || t.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    {(() => {
                      const parcela = extractParcela(t.descricao);
                      const isCarneRow = !!parcela.label && t.tipo === "receita" && !!t.asaas_charge_id;
                      return (
                        <div className="flex items-center justify-end gap-1">
                          {isCarneRow && (
                            <AsaasChargeActions
                              row={{
                                id: realId,
                                tipo: t.tipo,
                                asaas_charge_id: t.asaas_charge_id,
                                valor: t.valor,
                                data_vencimento: t.data_vencimento || "",
                                descricao: t.descricao,
                                cliente_nome: t.cliente_nome,
                                forma_pagamento: "carne",
                                repetir_meses: 2,
                              }}
                            />
                          )}
                          <LancamentoRowActions
                            row={{ id: realId, asaas_charge_id: t.asaas_charge_id }}
                            onEdit={() => onEdit(t)}
                            onDelete={() => onDelete(t)}
                            deleting={deletingId === realId}
                          />
                        </div>
                      );
                    })()}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        {visibleCount < rows.length && (
          <div className="sticky bottom-0 flex items-center justify-center border-t bg-background/95 p-2 backdrop-blur">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 text-xs"
              onClick={() => setVisibleCount((count) => Math.min(count + TABLE_RENDER_BATCH, rows.length))}
            >
              Carregar mais {Math.min(TABLE_RENDER_BATCH, rows.length - visibleCount)} de {rows.length}
            </Button>
          </div>
        )}
        </div>
      </CardContent>
    </Card>
  );
}

function BoletosTable({
  rows,
  loading,
  busyId,
  onImprimir,
  onCopiar,
  onEmail,
  onEdit,
  onDelete,
  deletingId,
}: {
  rows: UnifiedTx[];
  loading: boolean;
  busyId: string | null;
  onImprimir: (t: UnifiedTx) => void;
  onCopiar: (t: UnifiedTx) => void;
  onEmail: (t: UnifiedTx) => void;
  onEdit: (t: UnifiedTx) => void;
  onDelete: (t: UnifiedTx) => void;
  deletingId: string | null;
}) {
  const [visibleCount, setVisibleCount] = useState(TABLE_RENDER_BATCH);
  useEffect(() => {
    setVisibleCount(TABLE_RENDER_BATCH);
  }, [rows]);
  const visibleRows = rows.slice(0, visibleCount);

  if (loading)
    return (
      <Card className="rounded-2xl mt-3"><CardContent className="p-8 text-center text-sm text-muted-foreground">Carregando...</CardContent></Card>
    );
  if (rows.length === 0)
    return (
      <Card className="rounded-2xl mt-3"><CardContent className="p-8 text-center text-sm text-muted-foreground">Nenhum boleto emitido no período.</CardContent></Card>
    );
  return (
    <Card className="rounded-2xl mt-3 border-border/60 shadow-sm overflow-hidden">
      <CardContent className="p-0">
        <div className="max-h-[calc(100vh-360px)] overflow-auto">
        <Table>
          <TableHeader className="sticky top-0 z-10 bg-muted/60 backdrop-blur">
            <TableRow className="hover:bg-transparent">
              <TableHead className="text-[11px] uppercase tracking-wide text-muted-foreground text-center">Vencimento</TableHead>
              <TableHead className="text-[11px] uppercase tracking-wide text-muted-foreground">Cliente</TableHead>
              <TableHead className="text-[11px] uppercase tracking-wide text-muted-foreground">Descrição</TableHead>
              <TableHead className="text-[11px] uppercase tracking-wide text-muted-foreground text-right">Valor</TableHead>
              <TableHead className="text-[11px] uppercase tracking-wide text-muted-foreground">Status</TableHead>
              <TableHead className="text-[11px] uppercase tracking-wide text-muted-foreground text-right">Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibleRows.map((t) => {
              const busy = busyId === t.id;
              return (
                <TableRow key={t.id} className="hover:bg-muted/40 transition-colors">
                  <TableCell className="text-xs text-center tabular-nums">{fmtDate(t.data_vencimento)}</TableCell>
                  <TableCell className="text-sm font-medium">{t.cliente_nome || "—"}</TableCell>
                  <TableCell className="text-xs max-w-[300px]">
                    {(() => { const p = extractParcela(t.descricao); return (
                      <div className="flex flex-wrap items-center gap-1">
                        {p.label && <span className="px-1.5 py-0.5 rounded bg-primary/10 text-primary font-semibold text-[10px]">{p.label}</span>}
                        <span className="text-muted-foreground truncate" title={t.descricao}>{p.rest || (p.label ? "" : t.descricao)}</span>
                      </div>
                    ); })()}
                  </TableCell>
                  <TableCell className="text-right text-sm font-semibold tabular-nums whitespace-nowrap">{fmt(t.valor)}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className={`text-[10px] ${STATUS_BADGE[t.status]?.cls}`}>
                      {STATUS_BADGE[t.status]?.label || t.status}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      {(() => {
                        const parcela = extractParcela(t.descricao);
                        const isCarneRow = !!parcela.label && !!t.asaas_charge_id;
                        return isCarneRow ? (
                          <AsaasChargeActions
                            row={{
                              id: t.id.replace(/^[ia]_/, ""),
                              tipo: "receita",
                              asaas_charge_id: t.asaas_charge_id,
                              valor: t.valor,
                              data_vencimento: t.data_vencimento || "",
                              descricao: t.descricao,
                              cliente_nome: t.cliente_nome,
                              forma_pagamento: "carne",
                              repetir_meses: 2,
                            }}
                          />
                        ) : null;
                      })()}
                      <Button size="icon" variant="ghost" className="h-7 w-7" title="Imprimir boleto" onClick={() => onImprimir(t)} disabled={busy}>
                        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Printer className="h-3.5 w-3.5" />}
                      </Button>
                      <Button size="icon" variant="ghost" className="h-7 w-7" title="Baixar PDF" onClick={() => onImprimir(t)} disabled={busy}>
                        <FileDown className="h-3.5 w-3.5" />
                      </Button>
                      <Button size="icon" variant="ghost" className="h-7 w-7" title="Copiar link da fatura" onClick={() => onCopiar(t)}>
                        <Copy className="h-3.5 w-3.5" />
                      </Button>
                      <Button size="icon" variant="ghost" className="h-7 w-7" title="Reenviar por email" onClick={() => onEmail(t)}>
                        <Mail className="h-3.5 w-3.5" />
                      </Button>
                      {t.invoice_url && (
                        <Button size="icon" variant="ghost" className="h-7 w-7" title="Abrir fatura online" asChild>
                          <a href={t.invoice_url} target="_blank" rel="noreferrer">
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        </Button>
                      )}
                      <LancamentoRowActions
                        row={{ id: t.id.replace(/^[ia]_/, ""), asaas_charge_id: t.asaas_charge_id }}
                        onEdit={() => onEdit(t)}
                        onDelete={() => onDelete(t)}
                        deleting={deletingId === t.id.replace(/^[ia]_/, "")}
                      />
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        {visibleCount < rows.length && (
          <div className="sticky bottom-0 flex items-center justify-center border-t bg-background/95 p-2 backdrop-blur">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 text-xs"
              onClick={() => setVisibleCount((count) => Math.min(count + TABLE_RENDER_BATCH, rows.length))}
            >
              Carregar mais {Math.min(TABLE_RENDER_BATCH, rows.length - visibleCount)} de {rows.length}
            </Button>
          </div>
        )}
        </div>
      </CardContent>
    </Card>
  );
}
