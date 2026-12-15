import { ASAAS_PAGOS, classificarCobrancaAsaas, hojeFortaleza } from "@/lib/inadimplencia";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import ModulePage from "@/components/layout/ModulePage";
import ManualHelpButton from "@/components/help/ManualHelpButton";
import { Banknote, Plus, RefreshCw, Search, Loader2, ExternalLink, Copy, QrCode, MessageCircle, MoreVertical, Eye, Pencil, Trash2, CheckCircle2, SlidersHorizontal, Filter } from "lucide-react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import PaymentsTab, { PaymentLogsTab } from "@/components/financeiro/PaymentsTab";
import ExportMenu from "@/components/financeiro/ExportMenu";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { format, parseISO } from "date-fns";
import { getMessageFromErrorPayload } from "@/lib/edge-function-error";
import { useCustomerNameMaps } from "@/hooks/useCustomerNameMaps";
import { resolveCustomerName } from "@/lib/customer-name";
import { Sparkles } from "lucide-react";
import PixCobrancaDialog from "@/components/financeiro/PixCobrancaDialog";

// Mapeia ?preset= da URL para configuração inicial do dialog "Nova cobrança"
type Preset = { billing_type: string; interest_percent?: string; fine_percent?: string; title?: string };
const PRESETS: Record<string, Preset> = {
  pix: { billing_type: "PIX", title: "Pagamento com PIX (Asaas)" },
  boleto: { billing_type: "BOLETO", title: "Lançar Boleto" },
  "boleto-juros": { billing_type: "BOLETO", interest_percent: "1", fine_percent: "2", title: "Lançamento com Juros" },
};

type Charge = {
  id: string;
  asaas_id: string;
  asaas_customer_id: string | null;
  customer_name: string;
  customer_cpf_cnpj: string | null;
  customer_email: string | null;
  customer_phone: string | null;
  billing_type: string;
  value: number;
  net_value: number | null;
  due_date: string;
  description: string | null;
  status: string;
  payment_date: string | null;
  client_payment_date?: string | null;
  replaced_by_charge_id?: string | null;
  invoice_url: string | null;
  bank_slip_url: string | null;
  pix_qr_code: string | null;
  pix_qr_image: string | null;
  created_at: string;
};

const STATUS_LABEL: Record<string, { label: string; className: string }> = {
  PENDING:                { label: "Pendente",              className: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300" },
  CONFIRMED:              { label: "Confirmada",            className: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300" },
  RECEIVED:               { label: "Recebida",              className: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300" },
  RECEIVED_IN_CASH:       { label: "Recebida em dinheiro",  className: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300" },
  OVERDUE:                { label: "Em atraso",             className: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300" },
  REFUNDED:               { label: "Estornada",             className: "bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300" },
  CANCELED:               { label: "Cancelada",             className: "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300" },
  DELETED:                { label: "Excluída",              className: "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300" },
  CHARGEBACK:             { label: "Chargeback",            className: "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300" },
  AWAITING_RISK_ANALYSIS: { label: "Aguardando análise",    className: "bg-slate-100 text-slate-800 dark:bg-slate-900/30 dark:text-slate-300" },
  DUNNING_REQUESTED:      { label: "Cobrança solicitada",   className: "bg-cyan-100 text-cyan-800 dark:bg-cyan-900/30 dark:text-cyan-300" },
  DUNNING_RECEIVED:       { label: "Cobrança recebida",     className: "bg-teal-100 text-teal-800 dark:bg-teal-900/30 dark:text-teal-300" },
};

const BILLING_TYPE_LABEL: Record<string, string> = {
  BOLETO: "Boleto",
  PIX: "PIX",
  CREDIT_CARD: "Cartão de crédito",
  DEBIT_CARD: "Cartão de débito",
  TRANSFER: "Transferência",
  UNDEFINED: "Indefinido",
};

const fmtMoney = (v: number | null | undefined) =>
  `R$ ${(Number(v) || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`;

type PeriodPreset = "month" | "3m" | "6m" | "year" | "all" | "custom";

// Datas como texto (YYYY-MM-DD) calculadas em UTC puro a partir do "hoje" de Fortaleza:
// nunca usar toISOString() de uma data local (muda o dia perto da meia-noite).
const isoUTC = (y: number, m0: number, d: number) => new Date(Date.UTC(y, m0, d)).toISOString().slice(0, 10);
const addDaysISO = (iso: string, n: number) => {
  const [y, m, d] = iso.split("-").map(Number);
  return isoUTC(y, m - 1, d + n);
};

function computeRange(preset: PeriodPreset, from?: string, to?: string): { from: string; to: string } {
  const hoje = hojeFortaleza();
  const y = Number(hoje.slice(0, 4));
  const m0 = Number(hoje.slice(5, 7)) - 1;
  if (preset === "custom") return { from: from || hoje, to: to || hoje };
  if (preset === "all") return { from: "2000-01-01", to: "2999-12-31" };
  if (preset === "3m") return { from: isoUTC(y, m0 - 2, 1), to: isoUTC(y, m0 + 1, 0) };
  if (preset === "6m") return { from: isoUTC(y, m0 - 5, 1), to: isoUTC(y, m0 + 1, 0) };
  if (preset === "year") return { from: `${y}-01-01`, to: `${y}-12-31` };
  return { from: isoUTC(y, m0, 1), to: isoUTC(y, m0 + 1, 0) }; // mês atual
}

const PERIOD_LS_KEY = "asaas:cobrancas:period:v1";

export default function CobrancasAsaas() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [charges, setCharges] = useState<Charge[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [openCreate, setOpenCreate] = useState(false);
  const [openDetail, setOpenDetail] = useState<Charge | null>(null);
  const [openPix, setOpenPix] = useState<Charge | null>(null);
  const [openEdit, setOpenEdit] = useState<Charge | null>(null);
  const [openDelete, setOpenDelete] = useState<Charge | null>(null);
  const [openReceive, setOpenReceive] = useState<Charge | null>(null);
  const [receiveDate, setReceiveDate] = useState<string>(hojeFortaleza());
  const [receivingNow, setReceivingNow] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [resolvingNames, setResolvingNames] = useState(false);
  const [fullSyncing, setFullSyncing] = useState(false);

  async function handleFullSync() {
    setFullSyncing(true);
    try {
      const { data, error } = await supabase.functions.invoke("asaas-sync-all-charges", {
        body: {
          date_from: dateRange.from,
          date_to: dateRange.to,
        },
      });
      if (error) throw error;
      if (data?.rate_limited) {
        toast.warning("Limite da API Asaas atingido. Tente novamente em alguns minutos.");
      } else if (data?.ok) {
        toast.success(
          `Sincronização concluída — Analisadas: ${data.analyzed} • Novas: ${data.created} • Atualizadas: ${data.updated} • Clientes vinculados: ${data.linked} • Erros: ${data.errors?.length ?? 0}`,
          { duration: 8000 },
        );
      } else {
        toast.error("Sync falhou: " + (data?.error || "erro desconhecido"));
      }
      await load({ sync: false });
    } catch (e: any) {
      toast.error("Falha ao sincronizar: " + (e?.message || e));
    } finally {
      setFullSyncing(false);
    }
  }

  const { asaasMap, advboxMap } = useCustomerNameMaps();

  async function handleResolveNames() {
    setResolvingNames(true);
    try {
      const { data, error } = await supabase.functions.invoke("asaas-resolve-customers", {
        body: { limit: 50 },
      });
      if (error) throw error;
      if (data?.rate_limited) {
        toast.warning("Limite temporário da API Asaas atingido. Exibindo dados salvos. Tente novamente em alguns minutos.");
      } else {
        toast.success(`Nomes resolvidos: ${data?.resolved ?? 0}`);
      }
      load({ sync: false });
    } catch (e: any) {
      toast.error("Falha ao resolver nomes: " + (e.message || e));
    } finally {
      setResolvingNames(false);
    }
  }


  async function handleDelete() {
    if (!openDelete) return;
    setDeleting(true);
    try {
      const { data, error } = await supabase.functions.invoke("asaas-delete-charge", {
        body: { asaas_id: openDelete.asaas_id },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success("Cobrança excluída!");
      setOpenDelete(null);
      load({ sync: false });
    } catch (e: any) {
      toast.error("Erro ao excluir: " + (e.message || e));
    } finally {
      setDeleting(false);
    }
  }

  async function handleReceive() {
    if (!openReceive) return;
    setReceivingNow(true);
    try {
      const { data, error } = await supabase.functions.invoke("asaas-update-charge", {
        body: {
          asaas_id: openReceive.asaas_id,
          status: "RECEIVED",
          payment_date: receiveDate,
        },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success("Cobrança marcada como recebida!");
      setOpenReceive(null);
      load({ sync: false });
    } catch (e: any) {
      toast.error("Erro ao marcar como recebida: " + (e.message || e));
    } finally {
      setReceivingNow(false);
    }
  }

  // Filtro de período — SEMPRE inicia em "Mês atual" ao abrir a tela.
  const [periodPreset, setPeriodPreset] = useState<PeriodPreset>("month");
  const [customFrom, setCustomFrom] = useState<string>("");
  const [customTo, setCustomTo] = useState<string>("");

  useEffect(() => {
    try {
      localStorage.setItem(PERIOD_LS_KEY, JSON.stringify({ preset: periodPreset, from: customFrom, to: customTo }));
    } catch {}
  }, [periodPreset, customFrom, customTo]);

  const dateRange = useMemo(
    () => computeRange(periodPreset, customFrom, customTo),
    [periodPreset, customFrom, customTo]
  );

  // Abre o dialog automaticamente quando vier ?preset=pix|boleto|boleto-juros do menu
  const presetKey = searchParams.get("preset");
  const preset = presetKey ? PRESETS[presetKey] ?? null : null;
  useEffect(() => {
    if (preset && !openCreate) setOpenCreate(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presetKey]);


  async function load(opts: { sync?: boolean } = {}) {
    setLoading(true);
    try {
      const session = (await supabase.auth.getSession()).data.session;
      const projectId = import.meta.env.VITE_SUPABASE_PROJECT_ID;
      const headers = {
        Authorization: `Bearer ${session?.access_token}`,
        apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
      };

      // Sync ativo: só revalida cobranças em aberto do período selecionado,
      // usando o modo controlado da edge function (fila + backoff em 429).
      if (opts.sync) {
        try {
          const sres = await fetch(
            `https://${projectId}.supabase.co/functions/v1/asaas-sync-charges`,
            {
              method: "POST",
              headers: { ...headers, "Content-Type": "application/json" },
              body: JSON.stringify({
                only_open: true,
                period_start: dateRange.from,
                period_end: dateRange.to,
              }),
            }
          );
          const sdata = await sres.json();
          if (sres.ok && sdata.ok) {
            if (sdata.upserted > 0) toast.success(`Sincronizado: ${sdata.upserted} cobranças atualizadas`);
            else toast.info("Tudo em dia — nada para atualizar.");
          } else if (sdata?.rate_limited) {
            toast.warning("Limite temporário da API Asaas. Exibindo dados salvos.");
          } else {
            toast.warning("Sync parcial: " + (sdata?.error || "ver logs"));
          }
        } catch (e: any) {
          toast.warning("Sync falhou: " + e.message);
        }
      }

      const params = new URLSearchParams();
      // Status e busca são filtrados no CLIENTE (o status gravado pode estar defasado e o nome exibido
      // vem de outras tabelas); o servidor só recorta por data.
      // Janela ampliada (±90 dias) para capturar pagamentos cuja data_pagamento
      // caia no período mas o vencimento esteja fora. O filtro definitivo por
      // competência é feito no cliente abaixo.
      if (dateRange.from) params.set("date_from", addDaysISO(dateRange.from, -90));
      if (dateRange.to) params.set("date_to", addDaysISO(dateRange.to, 90));

      const res = await fetch(
        `https://${projectId}.supabase.co/functions/v1/asaas-list-charges?${params}`,
        { headers }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Erro ao carregar");
      setCharges(data.charges || []);
    } catch (e: any) {
      toast.error("Erro: " + e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load({ sync: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, dateRange.from, dateRange.to]);

  /**
   * Competência financeira para cobranças Asaas:
   * - RECEIVED/CONFIRMED → payment_date (regime de caixa)
   * - PENDING/OVERDUE → due_date
   * - Outros → due_date como fallback
   */
  function asaasCompetencia(c: Charge): string | null {
    if (ASAAS_PAGOS.includes(String(c.status).toUpperCase())) {
      return c.payment_date || c.client_payment_date || c.due_date || null;
    }
    return c.due_date || c.payment_date || null;
  }

  const hojeStr = hojeFortaleza();

  const enrichedCharges = useMemo(
    () => charges.map((c) => ({
      ...c,
      competencia: asaasCompetencia(c),
      displayName: resolveCustomerName({
        saved: c.customer_name,
        asaasCustomerId: c.asaas_customer_id,
        asaasCustomerNames: asaasMap,
        advboxCustomerNames: advboxMap,
      }),
    })),
    [charges, asaasMap, advboxMap],
  );

  // Filtros avançados
  const [advTipo, setAdvTipo] = useState<string>("ALL");
  const [advValMin, setAdvValMin] = useState<string>("");
  const [advValMax, setAdvValMax] = useState<string>("");
  const [advVinculo, setAdvVinculo] = useState<"ALL" | "LINKED" | "UNLINKED">("ALL");
  const advActiveCount =
    (advTipo !== "ALL" ? 1 : 0) +
    (advValMin ? 1 : 0) +
    (advValMax ? 1 : 0) +
    (advVinculo !== "ALL" ? 1 : 0);

  // Cobranças excluídas na Intranet (o cache local pode continuar existindo): não aparecem aqui nem nos totais,
  // igual ao Painel e a Transações (era uma das causas de "Boletos mostra mais que o Painel").
  const { data: exclusoes } = useQuery({
    queryKey: ["fin_exclusoes_ativas"],
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("fin_sync_exclusions").select("source, external_id");
      if (error) throw error;
      return (data ?? []) as { source: string; external_id: string }[];
    },
  });
  const asaasExcluidos = useMemo(
    () => new Set((exclusoes ?? []).filter((e) => e.source === "asaas").map((e) => String(e.external_id))),
    [exclusoes],
  );

  const filteredCharges = useMemo(() => {
    const q = search.trim().toLowerCase();
    const min = advValMin ? Number(advValMin) : null;
    const max = advValMax ? Number(advValMax) : null;
    const list = enrichedCharges.filter((c: any) => {
      // Cobrança substituída por outra (duplicada) não existe para fins de cobrança nem de totais.
      if (c.replaced_by_charge_id) return false;
      if (asaasExcluidos.has(String(c.asaas_id))) return false;
      const classe = classificarCobrancaAsaas(c.status, c.due_date, hojeStr);
      // Cobrança excluída/estornada/cancelada só aparece se o filtro de status pedir.
      if (classe === "morta" && !["REFUNDED", "CANCELED"].includes(statusFilter)) return false;
      // Status filtrado aqui (no cliente): PENDING/OVERDUE pela DATA, os demais pelo status exato.
      if (statusFilter === "PENDING" && classe !== "pendente") return false;
      if (statusFilter === "OVERDUE" && classe !== "atrasada") return false;
      if (!["ALL", "PENDING", "OVERDUE"].includes(statusFilter) && c.status !== statusFilter) return false;
      // Período: PAGA entra pela data do PAGAMENTO (caixa); as demais pelo vencimento.
      const base = (classe === "paga"
        ? String(c.payment_date || c.client_payment_date || c.due_date || "")
        : String(c.due_date || "")).slice(0, 10);
      if (!base) return false;
      if (base < dateRange.from || base > dateRange.to) return false;
      if (advTipo !== "ALL" && c.billing_type !== advTipo) return false;
      if (min != null && (Number(c.value) || 0) < min) return false;
      if (max != null && (Number(c.value) || 0) > max) return false;
      if (advVinculo === "LINKED" && !c.asaas_customer_id) return false;
      if (advVinculo === "UNLINKED" && c.asaas_customer_id) return false;
      if (q) {
        const hay = [
          c.displayName,
          c.customer_name,
          c.customer_cpf_cnpj,
          c.customer_email,
          c.customer_phone,
          c.asaas_customer_id,
          c.asaas_id,
          c.description,
        ].filter(Boolean).join(" ").toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    // Ordenação padrão: vencimento ASC (mais antigos primeiro)
    return list.sort((a, b) => (a.due_date || "").localeCompare(b.due_date || ""));
  }, [enrichedCharges, dateRange, search, statusFilter, hojeStr, asaasExcluidos, advTipo, advValMin, advValMax, advVinculo]);

  const stats = useMemo(() => {
    let received = 0, pending = 0, overdue = 0;
    filteredCharges.forEach((c) => {
      const v = Number(c.value) || 0;
      // Mesma regra do Painel/Transações: pago inclui baixa manual; atraso pela data; negativação segue em aberto.
      const classe = classificarCobrancaAsaas(c.status, c.due_date, hojeStr);
      if (classe === "paga") received += v;
      else if (classe === "atrasada") overdue += v;
      else if (classe === "pendente") pending += v;
    });
    return { received, pending, overdue, total: filteredCharges.length };
  }, [filteredCharges, hojeStr]);

  // Paginação client-side: renderizar 500+ linhas (cada uma com 5 botões) era
  // a principal causa da lentidão. 25 por página mantém a UI fluida.
  const PAGE_SIZE = 25;
  const [page, setPage] = useState(1);
  useEffect(() => { setPage(1); }, [statusFilter, search, dateRange.from, dateRange.to]);
  const totalPages = Math.max(1, Math.ceil(filteredCharges.length / PAGE_SIZE));
  const pagedCharges = useMemo(
    () => filteredCharges.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [filteredCharges, page],
  );


  return (
    <ModulePage
      title="Boletos & Cobranças"
      description="Gestão de cobranças e pagamentos integrados ao Asaas"
      icon={Banknote}
      headerAction={<ManualHelpButton section="fin-asaas" />}
    >
      <Tabs defaultValue="cobrancas" className="w-full">
        <TabsList className="mb-4 flex-wrap h-auto bg-muted/50 p-1 rounded-xl">
          <TabsTrigger value="cobrancas" className="rounded-lg data-[state=active]:shadow-sm">Cobranças</TabsTrigger>
          <TabsTrigger value="pagamentos" className="rounded-lg data-[state=active]:shadow-sm">Pagamentos</TabsTrigger>
          <TabsTrigger value="payment-logs" className="rounded-lg data-[state=active]:shadow-sm">Logs de pagamentos</TabsTrigger>
          <TabsTrigger value="logs" className="rounded-lg data-[state=active]:shadow-sm">Logs de cobrança</TabsTrigger>
          <TabsTrigger value="config" className="rounded-lg data-[state=active]:shadow-sm">Configurações</TabsTrigger>
        </TabsList>

        <TabsContent value="cobrancas" className="mt-0">
          {/* KPIs compactos em linha única */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 mb-4">
            <Card className="rounded-xl border-border/60 shadow-sm">
              <CardContent className="py-3 px-4">
                <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Recebido</p>
                <p className="text-lg font-semibold text-emerald-600 tabular-nums">{fmtMoney(stats.received)}</p>
              </CardContent>
            </Card>
            <Card className="rounded-xl border-border/60 shadow-sm">
              <CardContent className="py-3 px-4">
                <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Pendente</p>
                <p className="text-lg font-semibold text-amber-600 tabular-nums">{fmtMoney(stats.pending)}</p>
              </CardContent>
            </Card>
            <Card className="rounded-xl border-border/60 shadow-sm">
              <CardContent className="py-3 px-4">
                <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Em atraso</p>
                <p className="text-lg font-semibold text-red-600 tabular-nums">{fmtMoney(stats.overdue)}</p>
              </CardContent>
            </Card>
            <Card className="rounded-xl border-border/60 shadow-sm">
              <CardContent className="py-3 px-4">
                <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Total de cobranças</p>
                <p className="text-lg font-semibold tabular-nums">{stats.total}</p>
              </CardContent>
            </Card>
          </div>

          {/* Barra de ações compacta */}
          <div className="flex flex-wrap items-center gap-2 mb-4">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && load()}
                placeholder="Buscar cliente, CPF, e-mail, descrição..."
                className="pl-9 h-9"
              />
            </div>
            <Select value={periodPreset} onValueChange={(v) => setPeriodPreset(v as PeriodPreset)}>
              <SelectTrigger className="w-[150px] h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="month">Mês atual</SelectItem>
                <SelectItem value="3m">3 meses</SelectItem>
                <SelectItem value="6m">6 meses</SelectItem>
                <SelectItem value="year">Ano atual</SelectItem>
                <SelectItem value="all">Tudo</SelectItem>
                <SelectItem value="custom">Personalizado</SelectItem>
              </SelectContent>
            </Select>
            {periodPreset === "custom" && (
              <>
                <Input type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} className="w-[145px] h-9" />
                <Input type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} className="w-[145px] h-9" />
              </>
            )}
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-[140px] h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Todos status</SelectItem>
                <SelectItem value="PENDING">Pendentes</SelectItem>
                <SelectItem value="RECEIVED">Recebidas</SelectItem>
                <SelectItem value="RECEIVED_IN_CASH">Recebidas em dinheiro</SelectItem>
                <SelectItem value="OVERDUE">Em atraso</SelectItem>
                <SelectItem value="CONFIRMED">Confirmadas</SelectItem>
                <SelectItem value="REFUNDED">Estornadas</SelectItem>
                <SelectItem value="CANCELED">Canceladas</SelectItem>
              </SelectContent>
            </Select>
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" size="sm" className="gap-2 h-9">
                  <SlidersHorizontal className="w-4 h-4" /> Filtros
                  {advActiveCount > 0 && <Badge className="ml-1 h-5 px-1.5">{advActiveCount}</Badge>}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-80" align="end">
                <div className="space-y-3">
                  <p className="text-sm font-medium">Filtros avançados</p>
                  <div className="space-y-1">
                    <Label className="text-xs">Tipo de cobrança</Label>
                    <Select value={advTipo} onValueChange={setAdvTipo}>
                      <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ALL">Todos</SelectItem>
                        <SelectItem value="BOLETO">Boleto</SelectItem>
                        <SelectItem value="PIX">PIX</SelectItem>
                        <SelectItem value="CREDIT_CARD">Cartão</SelectItem>
                        <SelectItem value="UNDEFINED">Indefinido</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Vínculo com cliente</Label>
                    <Select value={advVinculo} onValueChange={(v: any) => setAdvVinculo(v)}>
                      <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ALL">Todos</SelectItem>
                        <SelectItem value="LINKED">Somente vinculados</SelectItem>
                        <SelectItem value="UNLINKED">Somente não vinculados</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label className="text-xs">Valor mín.</Label>
                      <Input type="number" inputMode="decimal" value={advValMin} onChange={(e) => setAdvValMin(e.target.value)} className="h-8" placeholder="0" />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Valor máx.</Label>
                      <Input type="number" inputMode="decimal" value={advValMax} onChange={(e) => setAdvValMax(e.target.value)} className="h-8" placeholder="0" />
                    </div>
                  </div>
                  {advActiveCount > 0 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="w-full"
                      onClick={() => { setAdvTipo("ALL"); setAdvVinculo("ALL"); setAdvValMin(""); setAdvValMax(""); }}
                    >
                      Limpar filtros
                    </Button>
                  )}
                </div>
              </PopoverContent>
            </Popover>
            <Button variant="outline" size="sm" onClick={() => load({ sync: true })} disabled={loading} className="gap-2 h-9">
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
              Atualizar
            </Button>
            <Button variant="outline" size="sm" onClick={handleResolveNames} disabled={resolvingNames} className="gap-2 h-9" title="Buscar nomes reais dos clientes Asaas">
              {resolvingNames ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              Resolver nomes
            </Button>
            <ExportMenu
              data={filteredCharges}
              columns={[
                { key: "displayName", label: "Cliente" },
                { key: "customer_cpf_cnpj", label: "CPF/CNPJ" },
                { key: "customer_email", label: "E-mail" },
                { key: "customer_phone", label: "Telefone" },
                { key: "billing_type", label: "Tipo", format: (v) => BILLING_TYPE_LABEL[v] || v },
                { key: "competencia", label: "Competência", format: (v) => v ? format(parseISO(v), "dd/MM/yyyy") : "" },
                { key: "due_date", label: "Vencimento", format: (v) => v ? format(parseISO(v), "dd/MM/yyyy") : "" },
                { key: "payment_date", label: "Pago em", format: (v) => v ? format(parseISO(v), "dd/MM/yyyy") : "" },
                { key: "created_at", label: "Lançamento", format: (v) => v ? format(parseISO(v), "dd/MM/yyyy") : "" },
                { key: "value", label: "Valor", format: (v) => fmtMoney(Number(v)) },
                { key: "net_value", label: "Valor líquido", format: (v) => v != null ? fmtMoney(Number(v)) : "" },
                { key: "status", label: "Status", format: (v) => STATUS_LABEL[v]?.label || v },
                { key: "description", label: "Descrição" },
              ]}
              filename={`cobrancas-asaas-${statusFilter.toLowerCase()}-${dateRange.from}-a-${dateRange.to}`}
              title={`Cobranças Asaas — ${dateRange.from} a ${dateRange.to}`}
            />
            <Button variant="outline" size="sm" onClick={handleFullSync} disabled={fullSyncing} className="gap-2 h-9" title="Sincroniza tudo com o Asaas">
              {fullSyncing ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
              Sincronizar
            </Button>
            <Button size="sm" onClick={() => setOpenCreate(true)} className="gap-2 h-9">
              <Plus className="w-4 h-4" /> Nova cobrança
            </Button>
          </div>

          <Card className="rounded-xl border-border/60 shadow-sm overflow-hidden">
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader className="bg-muted/40 sticky top-0">
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="text-xs font-medium">Cliente</TableHead>
                      <TableHead className="text-xs font-medium">Tipo</TableHead>
                      <TableHead className="text-xs font-medium text-center">Competência</TableHead>
                      <TableHead className="text-xs font-medium text-center">Vencimento</TableHead>
                      <TableHead className="text-xs font-medium text-center">Pago em</TableHead>
                      <TableHead className="text-xs font-medium text-center">Lançamento</TableHead>
                      <TableHead className="text-xs font-medium text-right">Valor</TableHead>
                      <TableHead className="text-xs font-medium">Status</TableHead>
                      <TableHead className="text-xs font-medium text-right">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredCharges.length === 0 && !loading && (
                      <TableRow>
                        <TableCell colSpan={9} className="text-center py-10 text-muted-foreground text-sm">
                          Nenhuma cobrança no período selecionado.
                        </TableCell>
                      </TableRow>
                    )}
                    {pagedCharges.map((c: any) => {
                      // O selo segue a DATA (igual aos cartões): PENDING vencido é "Em atraso", mesmo que o status
                      // gravado ainda não tenha virado OVERDUE.
                      const classeLinha = classificarCobrancaAsaas(c.status, c.due_date, hojeStr);
                      const statusExibido = classeLinha === "atrasada" && c.status === "PENDING" ? "OVERDUE" : c.status;
                      const st = STATUS_LABEL[statusExibido] || { label: statusExibido, className: "" };
                      const canReceive = classeLinha !== "paga" && classeLinha !== "morta";
                      return (
                        <TableRow key={c.id} className="cursor-pointer text-sm" onClick={() => setOpenDetail(c)}>
                          <TableCell className="max-w-[240px]">
                            <TooltipProvider delayDuration={300}>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <p className="font-medium truncate">{c.displayName}</p>
                                </TooltipTrigger>
                                <TooltipContent side="top" align="start">{c.displayName}</TooltipContent>
                              </Tooltip>
                            </TooltipProvider>
                            {c.customer_cpf_cnpj && <p className="text-[11px] text-muted-foreground truncate">{c.customer_cpf_cnpj}</p>}
                          </TableCell>
                          <TableCell><Badge variant="outline" className="text-[11px]">{BILLING_TYPE_LABEL[c.billing_type] || c.billing_type}</Badge></TableCell>
                          <TableCell className="text-center tabular-nums">
                            {c.competencia ? format(parseISO(c.competencia), "dd/MM/yyyy") : "—"}
                          </TableCell>
                          <TableCell className="text-center tabular-nums">
                            {c.due_date ? format(parseISO(c.due_date), "dd/MM/yyyy") : "—"}
                          </TableCell>
                          <TableCell className="text-center tabular-nums">
                            {c.payment_date ? format(parseISO(c.payment_date), "dd/MM/yyyy") : "—"}
                          </TableCell>
                          <TableCell className="text-center text-xs text-muted-foreground tabular-nums">
                            {c.created_at ? format(parseISO(c.created_at), "dd/MM/yyyy") : "—"}
                          </TableCell>
                          <TableCell className="text-right font-mono tabular-nums">{fmtMoney(c.value)}</TableCell>
                          <TableCell><Badge className={st.className}>{st.label}</Badge></TableCell>
                          <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button size="icon" variant="ghost" className="h-8 w-8">
                                  <MoreVertical className="w-4 h-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="w-48">
                                <DropdownMenuItem onClick={() => setOpenDetail(c)}>
                                  <Eye className="w-4 h-4 mr-2" /> Visualizar
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => setOpenEdit(c)}>
                                  <Pencil className="w-4 h-4 mr-2" /> Editar
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() => setOpenPix(c)}
                                  disabled={!canReceive}
                                  title={canReceive ? undefined : "Cobrança paga ou cancelada não gera Pix"}
                                >
                                  <QrCode className="w-4 h-4 mr-2" /> Gerar Pix
                                </DropdownMenuItem>
                                {canReceive && (
                                  <DropdownMenuItem onClick={() => setOpenReceive(c)} className="text-emerald-600">
                                    <CheckCircle2 className="w-4 h-4 mr-2" /> Marcar recebido
                                  </DropdownMenuItem>
                                )}
                                {c.invoice_url && (
                                  <DropdownMenuItem onClick={() => window.open(c.invoice_url!, "_blank")}>
                                    <ExternalLink className="w-4 h-4 mr-2" /> Abrir fatura
                                  </DropdownMenuItem>
                                )}
                                <DropdownMenuSeparator />
                                <DropdownMenuItem onClick={() => setOpenDelete(c)} className="text-red-600 focus:text-red-600">
                                  <Trash2 className="w-4 h-4 mr-2" /> Excluir
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>

          {filteredCharges.length > PAGE_SIZE && (
            <div className="flex items-center justify-between mt-3 text-sm">
              <span className="text-muted-foreground">
                Mostrando {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, filteredCharges.length)} de {filteredCharges.length}
              </span>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                  Anterior
                </Button>
                <span className="px-2">Página {page} de {totalPages}</span>
                <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>
                  Próxima
                </Button>
              </div>
            </div>
          )}
        </TabsContent>

        <TabsContent value="pagamentos" className="mt-0">
          <PaymentsTab />
        </TabsContent>

        <TabsContent value="payment-logs" className="mt-0">
          <PaymentLogsTab />
        </TabsContent>

        <TabsContent value="logs" className="mt-0">
          <CollectionLogsTab />
        </TabsContent>

        <TabsContent value="config" className="mt-0">
          <CollectionSettingsTab />
        </TabsContent>
      </Tabs>

      <NewChargeDialog
        open={openCreate}
        onOpenChange={(v) => {
          setOpenCreate(v);
          if (!v && presetKey) {
            searchParams.delete("preset");
            setSearchParams(searchParams, { replace: true });
          }
        }}
        onCreated={() => load({ sync: false })}
        preset={preset}
      />
      <ChargeDetailDialog charge={openDetail} onOpenChange={() => setOpenDetail(null)} />
      {openPix && (
        <PixCobrancaDialog
          open
          onOpenChange={(v) => !v && setOpenPix(null)}
          asaasId={openPix.asaas_id}
          clienteNome={openPix.customer_name}
        />
      )}
      <EditChargeDialog
        charge={openEdit}
        onOpenChange={() => setOpenEdit(null)}
        onUpdated={() => { setOpenEdit(null); load({ sync: false }); }}
      />
      <AlertDialog open={!!openDelete} onOpenChange={(v) => !v && setOpenDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir cobrança</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja excluir esta cobrança?
              {openDelete && (
                <span className="block mt-2 text-foreground">
                  <strong>{resolveCustomerName({ saved: openDelete.customer_name, asaasCustomerId: openDelete.asaas_customer_id, asaasCustomerNames: asaasMap, advboxCustomerNames: advboxMap })}</strong> — {fmtMoney(openDelete.value)}
                </span>
              )}
              <span className="block mt-2 text-xs">A cobrança será cancelada também no Asaas.</span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => { e.preventDefault(); handleDelete(); }}
              disabled={deleting}
              className="bg-red-600 hover:bg-red-700"
            >
              {deleting && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={!!openReceive}
        onOpenChange={(v) => {
          if (!v) setOpenReceive(null);
          else setReceiveDate(hojeFortaleza());
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Marcar cobrança como recebida</AlertDialogTitle>
            <AlertDialogDescription>
              {openReceive && (
                <span className="block mb-3 text-foreground">
                  <strong>{resolveCustomerName({ saved: openReceive.customer_name, asaasCustomerId: openReceive.asaas_customer_id, asaasCustomerNames: asaasMap, advboxCustomerNames: advboxMap })}</strong> — {fmtMoney(openReceive.value)}
                </span>
              )}
              Use quando o cliente pagar em dinheiro, PIX externo ou outro meio fora do Asaas. A baixa é enviada ao Asaas (receiveInCash).
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-2">
            <Label>Data do pagamento</Label>
            <Input type="date" value={receiveDate} onChange={(e) => setReceiveDate(e.target.value)} />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={receivingNow}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => { e.preventDefault(); handleReceive(); }}
              disabled={receivingNow}
              className="bg-green-600 hover:bg-green-700"
            >
              {receivingNow && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
              Confirmar recebimento
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ModulePage>
  );
}


function NewChargeDialog({
  open, onOpenChange, onCreated, preset,
}: { open: boolean; onOpenChange: (v: boolean) => void; onCreated: () => void; preset?: Preset | null }) {
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    customer_name: "",
    customer_cpf_cnpj: "",
    customer_email: "",
    customer_phone: "",
    billing_type: "UNDEFINED",
    value: "",
    due_date: "",
    description: "",
    interest_percent: "",
    fine_percent: "",
  });

  // Aplica o preset (PIX / Boleto / Boleto+Juros) ao abrir o dialog
  useEffect(() => {
    if (open && preset) {
      setForm((f) => ({
        ...f,
        billing_type: preset.billing_type ?? f.billing_type,
        interest_percent: preset.interest_percent ?? f.interest_percent,
        fine_percent: preset.fine_percent ?? f.fine_percent,
      }));
    }
  }, [open, preset]);

  async function submit() {
    if (!form.customer_name || !form.value || !form.due_date) {
      toast.error("Preencha cliente, valor e vencimento");
      return;
    }
    setSubmitting(true);
    try {
      const session = (await supabase.auth.getSession()).data.session;
      const projectId = import.meta.env.VITE_SUPABASE_PROJECT_ID;
      const res = await fetch(
        `https://${projectId}.supabase.co/functions/v1/asaas-create-charge`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${session?.access_token}`,
            apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            customer_name: form.customer_name,
            customer_cpf_cnpj: form.customer_cpf_cnpj || undefined,
            customer_email: form.customer_email || undefined,
            customer_phone: form.customer_phone || undefined,
            billing_type: form.billing_type,
            value: parseFloat(form.value),
            due_date: form.due_date,
            description: form.description || undefined,
            interest_percent: form.interest_percent ? parseFloat(form.interest_percent) : undefined,
            fine_percent: form.fine_percent ? parseFloat(form.fine_percent) : undefined,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(getMessageFromErrorPayload(data, "Erro ao criar cobrança"));
      }
      toast.success("Cobrança criada no Asaas!");
      onOpenChange(false);
      onCreated();
      setForm({
        customer_name: "", customer_cpf_cnpj: "", customer_email: "", customer_phone: "",
        billing_type: "UNDEFINED", value: "", due_date: "", description: "",
        interest_percent: "", fine_percent: "",
      });
    } catch (e: any) {
      toast.error("Falha: " + e.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{preset?.title ?? "Nova cobrança Asaas"}</DialogTitle>
          <DialogDescription>Cria a cobrança em produção e gera link de pagamento.</DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div>
            <Label>Cliente *</Label>
            <Input value={form.customer_name} onChange={(e) => setForm({ ...form, customer_name: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>CPF / CNPJ</Label>
              <Input value={form.customer_cpf_cnpj} onChange={(e) => setForm({ ...form, customer_cpf_cnpj: e.target.value })} />
            </div>
            <div>
              <Label>Telefone</Label>
              <Input value={form.customer_phone} onChange={(e) => setForm({ ...form, customer_phone: e.target.value })} />
            </div>
          </div>
          <div>
            <Label>E-mail</Label>
            <Input type="email" value={form.customer_email} onChange={(e) => setForm({ ...form, customer_email: e.target.value })} />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <Label>Forma</Label>
              <Select value={form.billing_type} onValueChange={(v) => setForm({ ...form, billing_type: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="UNDEFINED">Boleto + Pix (cliente escolhe)</SelectItem>
                  <SelectItem value="BOLETO">Boleto</SelectItem>
                  <SelectItem value="PIX">PIX</SelectItem>
                  <SelectItem value="CREDIT_CARD">Cartão</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Valor (R$) *</Label>
              <Input type="number" step="0.01" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} />
            </div>
            <div>
              <Label>Vencimento *</Label>
              <Input type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} />
            </div>
          </div>

          <div>
            <Label>Descrição</Label>
            <Textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Juros (% ao mês)</Label>
              <Input type="number" step="0.01" value={form.interest_percent} onChange={(e) => setForm({ ...form, interest_percent: e.target.value })} />
            </div>
            <div>
              <Label>Multa (%)</Label>
              <Input type="number" step="0.01" value={form.fine_percent} onChange={(e) => setForm({ ...form, fine_percent: e.target.value })} />
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>Cancelar</Button>
          <Button onClick={submit} disabled={submitting}>
            {submitting && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
            Criar cobrança
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// -----------------------------------------------------------------------------
function ChargeDetailDialog({ charge, onOpenChange }: { charge: Charge | null; onOpenChange: () => void }) {
  const [sendingWA, setSendingWA] = useState(false);
  if (!charge) return null;

  async function sendWhatsApp() {
    if (!charge) return;
    if (!charge.customer_phone) {
      toast.error("Cliente sem telefone cadastrado");
      return;
    }
    setSendingWA(true);
    try {
      const session = (await supabase.auth.getSession()).data.session;
      const projectId = import.meta.env.VITE_SUPABASE_PROJECT_ID;
      const res = await fetch(
        `https://${projectId}.supabase.co/functions/v1/asaas-collection-cron`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${session?.access_token}`,
            apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ asaas_id: charge.asaas_id, message_type: "MANUAL" }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Falha");
      const results = Array.isArray(data.results) ? data.results : [];
      const queued = results.filter((r: any) => r.queued).length;
      const sent = data.sent ?? 0;
      if (sent > 0 || queued > 0) toast.success("Mensagem enfileirada para envio via WhatsApp!");
      else toast.warning("Não enviado: " + JSON.stringify(results));
    } catch (e: any) {
      toast.error("Erro: " + e.message);
    } finally {
      setSendingWA(false);
    }
  }

  const st = STATUS_LABEL[charge.status] || { label: charge.status, className: "" };

  return (
    <Dialog open={!!charge} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Cobrança • {(charge as any).displayName || "—"}</DialogTitle>
          <DialogDescription>ID Asaas: {charge.asaas_id}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3 text-sm">
          <div className="flex items-center justify-between">
            <Badge className={st.className}>{st.label}</Badge>
            <span className="font-mono font-bold text-lg">{fmtMoney(charge.value)}</span>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div><span className="text-muted-foreground">Forma:</span> {charge.billing_type}</div>
            <div><span className="text-muted-foreground">Vencimento:</span> {charge.due_date && format(parseISO(charge.due_date), "dd/MM/yyyy")}</div>
            {charge.payment_date && <div><span className="text-muted-foreground">Pago em:</span> {format(parseISO(charge.payment_date), "dd/MM/yyyy")}</div>}
            {charge.net_value && <div><span className="text-muted-foreground">Valor líquido:</span> {fmtMoney(charge.net_value)}</div>}
          </div>

          {charge.description && (
            <div className="text-xs text-muted-foreground border-l-2 border-muted pl-2">{charge.description}</div>
          )}

          {charge.invoice_url && (
            <Button variant="outline" className="w-full gap-2" onClick={() => window.open(charge.invoice_url!, "_blank")}>
              <ExternalLink className="w-4 h-4" /> Abrir fatura no Asaas
            </Button>
          )}

          {charge.customer_phone && (
            <Button className="w-full gap-2" onClick={sendWhatsApp} disabled={sendingWA}>
              {sendingWA ? <Loader2 className="w-4 h-4 animate-spin" /> : <MessageCircle className="w-4 h-4" />}
              Cobrar via WhatsApp
            </Button>
          )}

          {charge.bank_slip_url && (
            <Button variant="outline" className="w-full gap-2" onClick={() => window.open(charge.bank_slip_url!, "_blank")}>
              <ExternalLink className="w-4 h-4" /> Baixar boleto (PDF)
            </Button>
          )}

          {charge.pix_qr_image && (
            <div className="border rounded-lg p-3 flex flex-col items-center gap-2">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <QrCode className="w-3 h-3" /> QR Code PIX
              </div>
              <img
                src={`data:image/png;base64,${charge.pix_qr_image}`}
                alt="QR Code PIX"
                className="w-44 h-44"
              />
              {charge.pix_qr_code && (
                <Button
                  variant="ghost" size="sm" className="gap-2 text-xs"
                  onClick={() => {
                    navigator.clipboard.writeText(charge.pix_qr_code!);
                    toast.success("Código PIX copiado!");
                  }}
                >
                  <Copy className="w-3 h-3" /> Copiar código copia-e-cola
                </Button>
              )}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

// -----------------------------------------------------------------------------
function EditChargeDialog({
  charge, onOpenChange, onUpdated,
}: { charge: Charge | null; onOpenChange: () => void; onUpdated: () => void }) {
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    customer_name: "",
    value: "",
    due_date: "",
    description: "",
    billing_type: "UNDEFINED",
    status: "PENDING",
    observations: "",
    payment_date: "",
  });

  useEffect(() => {
    if (charge) {
      setForm({
        customer_name: charge.customer_name || "",
        value: String(charge.value ?? ""),
        due_date: charge.due_date || "",
        description: charge.description || "",
        billing_type: charge.billing_type || "UNDEFINED",
        status: charge.status || "PENDING",
        observations: (charge as any).observations || "",
        payment_date: (charge as any).payment_date || hojeFortaleza(),
      });
    }
  }, [charge]);

  if (!charge) return null;

  async function submit() {
    if (!charge) return;
    if (!form.customer_name || !form.value || !form.due_date) {
      toast.error("Preencha cliente, valor e vencimento");
      return;
    }
    setSubmitting(true);
    try {
      const { data, error } = await supabase.functions.invoke("asaas-update-charge", {
        body: {
          asaas_id: charge.asaas_id,
          customer_name: form.customer_name,
          value: parseFloat(form.value),
          due_date: form.due_date,
          description: form.description,
          billing_type: form.billing_type,
          status: form.status,
          observations: form.observations,
          payment_date: form.payment_date || undefined,
        },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success("Cobrança atualizada!");
      onUpdated();
    } catch (e: any) {
      toast.error("Erro ao atualizar: " + (e.message || e));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={!!charge} onOpenChange={(v) => !v && onOpenChange()}>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Editar cobrança</DialogTitle>
          <DialogDescription>ID Asaas: {charge.asaas_id}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div>
            <Label>Cliente *</Label>
            <Input value={form.customer_name} onChange={(e) => setForm({ ...form, customer_name: e.target.value })} />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <Label>Tipo de cobrança</Label>
              <Select value={form.billing_type} onValueChange={(v) => setForm({ ...form, billing_type: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="UNDEFINED">Boleto + Pix (cliente escolhe)</SelectItem>
                  <SelectItem value="BOLETO">Boleto</SelectItem>
                  <SelectItem value="PIX">PIX</SelectItem>
                  <SelectItem value="CREDIT_CARD">Cartão</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Valor (R$) *</Label>
              <Input type="number" step="0.01" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} />
            </div>
            <div>
              <Label>Vencimento *</Label>
              <Input type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Status</Label>
              <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="PENDING">Pendente</SelectItem>
                  <SelectItem value="CONFIRMED">Confirmada</SelectItem>
                  <SelectItem value="RECEIVED">Recebida (pago em dinheiro/PIX externo)</SelectItem>
                  <SelectItem value="OVERDUE">Em atraso</SelectItem>
                  <SelectItem value="REFUNDED">Estornada</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {(form.status === "RECEIVED" || form.status === "CONFIRMED") && (
              <div>
                <Label>Data do pagamento</Label>
                <Input
                  type="date"
                  value={form.payment_date}
                  onChange={(e) => setForm({ ...form, payment_date: e.target.value })}
                />
              </div>
            )}
          </div>
          <p className="text-[10px] text-muted-foreground -mt-1">
            Ao marcar como Recebida/Confirmada, a baixa é enviada ao Asaas (receiveInCash) e o status fica sincronizado.
          </p>

          <div>
            <Label>Descrição</Label>
            <Textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>

          <div>
            <Label>Observações</Label>
            <Textarea
              rows={3}
              value={form.observations}
              onChange={(e) => setForm({ ...form, observations: e.target.value })}
              placeholder="Notas internas (não enviadas ao cliente)"
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange()} disabled={submitting}>Cancelar</Button>
          <Button onClick={submit} disabled={submitting}>
            {submitting && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
            Salvar alterações
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// -----------------------------------------------------------------------------
// Logs de envio de cobrança via WhatsApp
type LogRow = {
  id: string;
  asaas_id: string;
  message_type: string;
  status: string;
  phone: string | null;
  message_preview: string | null;
  error_detail: string | null;
  sent_at: string;
};

const TYPE_LABEL: Record<string, string> = {
  INITIAL: "No vencimento",
  REMINDER_D1: "Lembrete D+1",
  REMINDER_D3: "Lembrete D+3",
  REMINDER_D7: "Lembrete D+7",
  MANUAL: "Manual",
};

function CollectionLogsTab() {
  const [logs, setLogs] = useState<LogRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [period, setPeriod] = useState<string>("7");

  async function load() {
    setLoading(true);
    try {
      const since = new Date();
      since.setDate(since.getDate() - parseInt(period, 10));
      let q = supabase
        .from("asaas_collection_messages")
        .select("id, asaas_id, message_type, status, phone, message_preview, error_detail, sent_at")
        .gte("sent_at", since.toISOString())
        .order("sent_at", { ascending: false })
        .limit(500);
      if (statusFilter !== "ALL") q = q.eq("status", statusFilter);
      const { data, error } = await q;
      if (error) throw error;
      setLogs((data as any) || []);
    } catch (e: any) {
      toast.error("Erro ao carregar logs: " + e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); /* eslint-disable-next-line */ }, [statusFilter, period]);

  return (
    <Card className="rounded-2xl shadow-sm">
      <CardContent className="pt-5">
        <div className="flex flex-col md:flex-row gap-2 mb-4">
          <Select value={period} onValueChange={setPeriod}>
            <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="1">Últimas 24h</SelectItem>
              <SelectItem value="7">Últimos 7 dias</SelectItem>
              <SelectItem value="30">Último mês</SelectItem>
              <SelectItem value="90">Últimos 90 dias</SelectItem>
            </SelectContent>
          </Select>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Todos os status</SelectItem>
              <SelectItem value="sent">Enviados</SelectItem>
              <SelectItem value="failed">Com erro</SelectItem>
            </SelectContent>
          </Select>
          <Button variant="outline" onClick={load} disabled={loading} className="gap-2">
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
            Atualizar
          </Button>
        </div>

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Data/Hora</TableHead>
              <TableHead>Tipo</TableHead>
              <TableHead>Telefone</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Mensagem</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {logs.length === 0 && !loading && (
              <TableRow>
                <TableCell colSpan={5} className="text-center py-10 text-muted-foreground">
                  Nenhum envio registrado no período selecionado.
                </TableCell>
              </TableRow>
            )}
            {logs.map((l) => (
              <TableRow key={l.id}>
                <TableCell className="text-sm whitespace-nowrap">
                  {format(new Date(l.sent_at), "dd/MM/yyyy HH:mm")}
                </TableCell>
                <TableCell><Badge variant="outline">{TYPE_LABEL[l.message_type] ?? l.message_type}</Badge></TableCell>
                <TableCell className="text-sm font-mono">{l.phone || "—"}</TableCell>
                <TableCell>
                  {l.status === "sent" ? (
                    <Badge className="bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300">Enviado</Badge>
                  ) : (
                    <Badge className="bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300">Falhou</Badge>
                  )}
                </TableCell>
                <TableCell className="max-w-md">
                  <p className="text-xs truncate">{l.message_preview || "—"}</p>
                  {l.error_detail && <p className="text-[10px] text-red-600 truncate">{l.error_detail}</p>}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

// -----------------------------------------------------------------------------
// Configurações de templates e automação
const DEFAULT_TEMPLATES: Record<string, string> = {
  INITIAL:
    "Olá, {{nome}}! 👋\n\nPassando para lembrar que sua cobrança no valor de *{{valor}}* vence hoje ({{vencimento}}).\n\n💳 Pague pelo link: {{link}}{{pix_block}}\n\nQualquer dúvida estamos à disposição. Obrigado!",
  REMINDER_D1:
    "Olá, {{nome}}.\n\nIdentificamos que sua cobrança de *{{valor}}* venceu ontem ({{vencimento}}) e ainda consta em aberto.\n\nPara regularizar, basta acessar: {{link}}{{pix_block}}\n\nSe já efetuou o pagamento, por favor desconsidere esta mensagem.",
  REMINDER_D3:
    "Olá, {{nome}}.\n\nSua cobrança no valor de *{{valor}}* (vencimento {{vencimento}}) está com 3 dias de atraso.\n\nPedimos a gentileza de regularizar o quanto antes:\n{{link}}{{pix_block}}",
  REMINDER_D7:
    "Prezado(a) {{nome}},\n\nSeu pagamento de *{{valor}}* venceu em {{vencimento}} e está com 7 dias de atraso.\n\nSolicitamos a regularização:\n{{link}}{{pix_block}}",
  MANUAL:
    "Olá, {{nome}}.\n\nSegue cobrança no valor de *{{valor}}* com vencimento em {{vencimento}}.\n\n💳 Pagamento: {{link}}{{pix_block}}",
};

const TEMPLATE_TYPES: { key: string; label: string }[] = [
  { key: "INITIAL", label: "No vencimento (INITIAL)" },
  { key: "REMINDER_D1", label: "Lembrete D+1" },
  { key: "REMINDER_D3", label: "Lembrete D+3" },
  { key: "REMINDER_D7", label: "Lembrete D+7" },
  { key: "MANUAL", label: "Cobrança manual" },
];

function CollectionSettingsTab() {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [settings, setSettings] = useState<any>({
    enabled: true,
    channel: "whatsapp",
    send_on_due_date: true,
    reminder_days_after: [1, 3, 7],
    reminder_days_before: [],
    send_interval_seconds: 30,
  });
  const [templates, setTemplates] = useState<Record<string, string>>({ ...DEFAULT_TEMPLATES });

  async function load() {
    setLoading(true);
    try {
      const { data: s } = await supabase
        .from("asaas_collection_settings").select("*")
        .order("updated_at", { ascending: false }).limit(1).maybeSingle();
      if (s) setSettings(s);
      const { data: t } = await supabase.from("asaas_collection_templates").select("message_type, body");
      const map = { ...DEFAULT_TEMPLATES };
      (t || []).forEach((row: any) => { map[row.message_type] = row.body; });
      setTemplates(map);
    } catch (e: any) {
      toast.error("Erro ao carregar configurações: " + e.message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { load(); }, []);

  async function save() {
    setSaving(true);
    try {
      const { data: existing } = await supabase
        .from("asaas_collection_settings").select("id").limit(1).maybeSingle();
      const payload = {
        enabled: settings.enabled,
        channel: settings.channel,
        send_on_due_date: settings.send_on_due_date,
        reminder_days_after: settings.reminder_days_after,
        reminder_days_before: settings.reminder_days_before,
        send_interval_seconds: Number(settings.send_interval_seconds ?? 30),
        updated_at: new Date().toISOString(),
      };
      if (existing) {
        const { error } = await supabase.from("asaas_collection_settings").update(payload).eq("id", existing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("asaas_collection_settings").insert(payload);
        if (error) throw error;
      }
      // upsert templates
      for (const t of TEMPLATE_TYPES) {
        const body = templates[t.key];
        const { error } = await supabase
          .from("asaas_collection_templates")
          .upsert({ message_type: t.key, body, updated_at: new Date().toISOString() }, { onConflict: "message_type" });
        if (error) throw error;
      }
      toast.success("Configurações salvas!");
    } catch (e: any) {
      toast.error("Erro ao salvar: " + e.message);
    } finally {
      setSaving(false);
    }
  }

  function toggleDay(arr: number[], n: number, key: "reminder_days_after" | "reminder_days_before") {
    const has = arr.includes(n);
    const next = has ? arr.filter((x) => x !== n) : [...arr, n].sort((a, b) => a - b);
    setSettings({ ...settings, [key]: next });
  }

  if (loading) {
    return (
      <Card className="rounded-2xl shadow-sm"><CardContent className="pt-10 pb-10 flex justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </CardContent></Card>
    );
  }

  const webhookUrl = `https://${import.meta.env.VITE_SUPABASE_PROJECT_ID}.supabase.co/functions/v1/asaas-webhook`;

  return (
    <div className="space-y-4">
      <Card className="rounded-2xl shadow-sm border-blue-200 dark:border-blue-900/40 bg-blue-50/50 dark:bg-blue-950/20">
        <CardContent className="pt-5 space-y-3">
          <div>
            <p className="text-base font-semibold">Webhook Asaas</p>
            <p className="text-xs text-muted-foreground">
              Configure esta URL no painel do Asaas em <strong>Integrações → Webhooks</strong> para receber
              atualizações de cobranças em tempo real (sem consumir cota de consultas).
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Input readOnly value={webhookUrl} className="font-mono text-xs" />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                navigator.clipboard.writeText(webhookUrl);
                toast.success("URL copiada");
              }}
            >
              <Copy className="w-4 h-4 mr-1" /> Copiar
            </Button>
          </div>
          <p className="text-[11px] text-muted-foreground">
            Eventos recomendados: <code>PAYMENT_CREATED</code>, <code>PAYMENT_RECEIVED</code>,{" "}
            <code>PAYMENT_CONFIRMED</code>, <code>PAYMENT_OVERDUE</code>, <code>PAYMENT_DELETED</code>,{" "}
            <code>PAYMENT_REFUNDED</code>. Defina um <strong>Auth Token</strong> no Asaas igual ao secret{" "}
            <code>ASAAS_WEBHOOK_TOKEN</code>.
          </p>
        </CardContent>
      </Card>

      <Card className="rounded-2xl shadow-sm">
        <CardContent className="pt-5 space-y-4">
          <div>
            <p className="text-base font-semibold">Automação de cobrança</p>
            <p className="text-xs text-muted-foreground">Regras gerais de envio das mensagens automáticas.</p>
          </div>

          <div className="flex items-center justify-between border rounded-lg p-3">
            <div>
              <Label className="text-sm">Envio automático ativo</Label>
              <p className="text-xs text-muted-foreground">Quando desligado, o sistema não dispara cobranças automáticas.</p>
            </div>
            <Switch
              checked={!!settings.enabled}
              onCheckedChange={(v) => setSettings({ ...settings, enabled: v })}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <Label className="text-sm">Canal de envio</Label>
              <Select value={settings.channel} onValueChange={(v) => setSettings({ ...settings, channel: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="whatsapp">WhatsApp (Z-API)</SelectItem>
                  <SelectItem value="email">E-mail (em breve)</SelectItem>
                  <SelectItem value="sms">SMS (em breve)</SelectItem>
                </SelectContent>
              </Select>
              {settings.channel !== "whatsapp" && (
                <p className="text-[10px] text-amber-600 mt-1">Apenas WhatsApp está implementado no envio automático.</p>
              )}
            </div>
            <div className="flex items-center justify-between border rounded-lg p-3">
              <div>
                <Label className="text-sm">Enviar no dia do vencimento</Label>
                <p className="text-xs text-muted-foreground">Mensagem inicial quando a fatura vence.</p>
              </div>
              <Switch
                checked={!!settings.send_on_due_date}
                onCheckedChange={(v) => setSettings({ ...settings, send_on_due_date: v })}
              />
            </div>
          </div>

          <div>
            <Label className="text-sm">Lembretes APÓS o vencimento</Label>
            <div className="flex flex-wrap gap-2 mt-2">
              {[1, 3, 7, 15, 30].map((n) => {
                const active = (settings.reminder_days_after || []).includes(n);
                return (
                  <Button
                    key={n} type="button" size="sm"
                    variant={active ? "default" : "outline"}
                    onClick={() => toggleDay(settings.reminder_days_after || [], n, "reminder_days_after")}
                  >D+{n}</Button>
                );
              })}
            </div>
          </div>

          <div>
            <Label className="text-sm">Lembretes ANTES do vencimento</Label>
            <div className="flex flex-wrap gap-2 mt-2">
              {[1, 2, 3, 5, 7].map((n) => {
                const active = (settings.reminder_days_before || []).includes(n);
                return (
                  <Button
                    key={n} type="button" size="sm"
                    variant={active ? "default" : "outline"}
                    onClick={() => toggleDay(settings.reminder_days_before || [], n, "reminder_days_before")}
                  >D-{n}</Button>
                );
              })}
            </div>
          </div>

          <div className="border-t pt-4">
            <Label className="text-sm">Intervalo entre disparos automáticos</Label>
            <p className="text-xs text-muted-foreground mb-2">
              Tempo de espera entre o envio para um cliente e o próximo, evitando bloqueio do WhatsApp.
            </p>
            <div className="flex flex-wrap gap-2">
              {[15, 30, 45, 60, 120, 300].map((sec) => {
                const active = Number(settings.send_interval_seconds ?? 30) === sec;
                const label = sec < 60 ? `${sec}s` : `${Math.round(sec / 60)} min`;
                return (
                  <Button
                    key={sec}
                    type="button"
                    size="sm"
                    variant={active ? "default" : "outline"}
                    onClick={() => setSettings({ ...settings, send_interval_seconds: sec })}
                  >
                    {label}
                  </Button>
                );
              })}
              <div className="flex items-center gap-1">
                <Input
                  type="number"
                  min={0}
                  className="w-24 h-9"
                  value={settings.send_interval_seconds ?? 30}
                  onChange={(e) => setSettings({ ...settings, send_interval_seconds: Math.max(0, Number(e.target.value) || 0) })}
                />
                <span className="text-xs text-muted-foreground">seg</span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="rounded-2xl shadow-sm">
        <CardContent className="pt-5 space-y-4">
          <div>
            <p className="text-base font-semibold">Templates de mensagens</p>
            <p className="text-xs text-muted-foreground">
              Variáveis disponíveis: <code>{"{{nome}}"}</code>, <code>{"{{valor}}"}</code>,{" "}
              <code>{"{{vencimento}}"}</code>, <code>{"{{link}}"}</code>, <code>{"{{pix_block}}"}</code>
            </p>
          </div>
          {TEMPLATE_TYPES.map((t) => (
            <div key={t.key}>
              <Label className="text-sm">{t.label}</Label>
              <Textarea
                rows={5}
                value={templates[t.key] ?? ""}
                onChange={(e) => setTemplates({ ...templates, [t.key]: e.target.value })}
                className="font-mono text-xs"
              />
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button onClick={save} disabled={saving} className="gap-2">
          {saving && <Loader2 className="w-4 h-4 animate-spin" />}
          Salvar configurações
        </Button>
      </div>
    </div>
  );
}
