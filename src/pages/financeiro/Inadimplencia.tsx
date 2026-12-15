// Financeiro > Inadimplência — layout compacto, filtros inteligentes,
// varredura completa do Asaas (OVERDUE) via edge function.
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import PixCobrancaDialog from "@/components/financeiro/PixCobrancaDialog";
import { QrCode } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  AlertTriangle, Users, Wallet, Clock, FileText, FileSpreadsheet, FileDown,
  RefreshCw, Search, MoreVertical, ExternalLink, Eye, MessageCircle, User as UserIcon,
  History, SlidersHorizontal, X, Download, Hash, ChevronDown, ChevronRight, Receipt,
} from "lucide-react";
import { toast } from "sonner";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import { cn } from "@/lib/utils";
import { useUnifiedTransacoes } from "@/hooks/useUnifiedTransacoes";
import { diasDeAtraso, hojeFortaleza, isInadimplente } from "@/lib/inadimplencia";
import {
  agruparPorCliente, pertenceFaixa, resumoFaixas, toneAtraso, type FaixaKey, type GrupoCliente,
} from "@/lib/inadimplenciaView";

const BRL = (v: number) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const fmtDate = (s: string | null | undefined) => {
  if (!s) return "—";
  const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : String(s);
};

const fmtDoc = (d: string | null | undefined) => {
  if (!d) return "—";
  const n = String(d).replace(/\D/g, "");
  if (n.length === 11) return n.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
  if (n.length === 14) return n.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5");
  return d;
};

const STATUS_LABEL: Record<string, string> = {
  pendente: "Pendente",
  atrasado: "Atrasado",
  vencido: "Vencido",
  a_vencer: "A vencer",
};

type Row = {
  id: string;
  cliente_nome: string | null;
  descricao: string | null;
  valor: number;
  data_vencimento: string | null;
  status: string;
  origem: string | null;
  responsavel: string | null;
  asaas_charge_id: string | null;
  asaas_status: string | null;
  invoice_url: string | null;
  bank_slip_url: string | null;
  cpf: string | null;
  email: string | null;
  phone: string | null;
  numero_cobranca: string | null;
  diasAtraso: number;
};

const ASAAS_APP_BASE = "https://www.asaas.com/i/";

type PeriodoKey = "mes_atual" | "ultimos_3" | "ultimos_6" | "ano_atual" | "tudo" | "personalizado";

function periodoRange(k: PeriodoKey, from: string, to: string): { start: string; end: string } {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  // Data local (sem toISOString/UTC, que muda o dia dependendo do fuso).
  const iso = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  if (k === "mes_atual") return { start: iso(new Date(y, m, 1)), end: iso(new Date(y, m + 1, 0)) };
  if (k === "ultimos_3") return { start: iso(new Date(y, m - 2, 1)), end: iso(new Date(y, m + 1, 0)) };
  if (k === "ultimos_6") return { start: iso(new Date(y, m - 5, 1)), end: iso(new Date(y, m + 1, 0)) };
  if (k === "ano_atual") return { start: iso(new Date(y, 0, 1)), end: iso(new Date(y, 11, 31)) };
  if (k === "personalizado") return { start: from || "1900-01-01", end: to || "2999-12-31" };
  return { start: "1900-01-01", end: "2999-12-31" };
}

export default function InadimplenciaPage() {
  // Filtros principais
  const [q, setQ] = useState("");
  // Inadimplência é ACUMULADA: por padrão mostra tudo que venceu e não foi pago (não só o mês atual).
  const [periodo, setPeriodo] = useState<PeriodoKey>("tudo");
  const [clienteFilter, setClienteFilter] = useState("__all__");
  const [tipoFilter, setTipoFilter] = useState("__all__");
  // Avançados (dateFrom/dateTo só valem com periodo=personalizado)
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [statusFilter, setStatusFilter] = useState("__all__");
  const [minVal, setMinVal] = useState("");
  const [maxVal, setMaxVal] = useState("");
  const [minDias, setMinDias] = useState("");
  const [maxDias, setMaxDias] = useState("");
  const [respFilter, setRespFilter] = useState("__all__");
  const [origemFilter, setOrigemFilter] = useState("__all__");
  // Ordenação
  const [sortKey, setSortKey] = useState<"venc_asc" | "atraso_desc" | "valor_desc">("venc_asc");
  // Ações
  const [syncing, setSyncing] = useState(false);
  // Visão: "cliente" junta os títulos de cada devedor (mais fácil para cobrar); "titulo" lista um por linha.
  const [visao, setVisao] = useState<"cliente" | "titulo">("cliente");
  const [faixa, setFaixa] = useState<FaixaKey>("todas");
  const [abertos, setAbertos] = useState<Set<string>>(new Set());
  const [detalhe, setDetalhe] = useState<Row | null>(null);
  const [historico, setHistorico] = useState<Row | null>(null);

  // MESMA fonte do Painel Financeiro e de Transações: os números nunca divergem entre as telas.
  // Inadimplente = receita em aberto com vencimento já passado (ver src/lib/inadimplencia.ts).
  const qc = useQueryClient();
  const { unified, isLoading: loadingUnif } = useUnifiedTransacoes("1900-01-01", "2999-12-31", { groups: false });
  const hoje = hojeFortaleza();
  const base = useMemo(() => unified.filter((t) => isInadimplente(t, hoje)), [unified, hoje]);
  const asaasIds = useMemo(
    () => Array.from(new Set(base.map((t) => t.asaas_charge_id).filter(Boolean))) as string[],
    [base],
  );

  // Contato/CPF/links vêm do cadastro da cobrança no Asaas.
  const { data: asaasMap } = useQuery({
    queryKey: ["inadimplencia-asaas-contatos", asaasIds.length, asaasIds[0] ?? "", asaasIds[asaasIds.length - 1] ?? ""],
    enabled: asaasIds.length > 0,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const map = new Map<string, any>();
      const CHUNK = 200;
      for (let i = 0; i < asaasIds.length; i += CHUNK) {
        const { data: ch, error } = await supabase
          .from("asaas_charges")
          .select("asaas_id, status, customer_name, customer_cpf_cnpj, customer_email, customer_phone, invoice_url, bank_slip_url")
          .in("asaas_id", asaasIds.slice(i, i + CHUNK));
        if (error) throw error;
        (ch || []).forEach((c: any) => map.set(c.asaas_id, c));
      }
      return map;
    },
  });

  const rows: Row[] = useMemo(
    () =>
      base.map((t) => {
        const a = t.asaas_charge_id ? asaasMap?.get(t.asaas_charge_id) : null;
        return {
          id: t.id,
          cliente_nome: t.cliente_nome || a?.customer_name || null,
          descricao: t.descricao,
          valor: Number(t.valor || 0),
          data_vencimento: t.data_vencimento,
          status: t.status,
          origem: String(t.raw?.origem ?? (t.source === "asaas" ? "asaas" : "manual")),
          responsavel: null,
          asaas_charge_id: t.asaas_charge_id,
          asaas_status: a?.status ?? null,
          invoice_url: a?.invoice_url || t.invoice_url || null,
          bank_slip_url: a?.bank_slip_url || t.bank_slip_url || null,
          cpf: a?.customer_cpf_cnpj || t.raw?.customer_cpf_cnpj || null,
          email: a?.customer_email || t.customer_email || null,
          phone: a?.customer_phone || t.raw?.customer_phone || null,
          numero_cobranca: t.asaas_charge_id || null,
          diasAtraso: diasDeAtraso(t.data_vencimento, hoje),
        } as Row;
      }),
    [base, asaasMap, hoje],
  );
  // A lista aparece assim que os títulos carregam; CPF/telefone/links do Asaas entram logo depois.
  const isLoading = loadingUnif;
  const refetch = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["transacoes_v_unif"] }),
      qc.invalidateQueries({ queryKey: ["transacoes_v_asaas"] }),
      qc.invalidateQueries({ queryKey: ["inadimplencia-asaas-contatos"] }),
    ]);
  };

  const clientesDisp = useMemo(() => {
    const s = new Set<string>();
    rows.forEach((r) => r.cliente_nome && s.add(r.cliente_nome));
    return Array.from(s).sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [rows]);

  const responsaveis = useMemo(() => {
    const s = new Set<string>();
    rows.forEach((r) => r.responsavel && s.add(r.responsavel));
    return Array.from(s).sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [rows]);

  const range = useMemo(() => periodoRange(periodo, dateFrom, dateTo), [periodo, dateFrom, dateTo]);

  const baseFiltered = useMemo(() => {
    const t = q.trim().toLowerCase();
    const min = Number(minVal || 0);
    const max = maxVal ? Number(maxVal) : Infinity;
    const dMin = Number(minDias || 0);
    const dMax = maxDias ? Number(maxDias) : Infinity;
    const list = rows.filter((r) => {
      // Regra core: só inadimplente = já venceu (diasAtraso > 0)
      if (r.diasAtraso <= 0) return false;
      // Período por data de vencimento
      const venc = r.data_vencimento || "";
      if (venc < range.start || venc > range.end) return false;
      if (clienteFilter !== "__all__" && r.cliente_nome !== clienteFilter) return false;
      if (tipoFilter !== "__all__") {
        const origem = String(r.origem || "").toLowerCase();
        if (tipoFilter === "asaas" && !r.asaas_charge_id) return false;
        if (tipoFilter === "manual" && (origem !== "manual" || r.asaas_charge_id)) return false;
        if (tipoFilter === "advbox" && origem !== "advbox") return false;
      }
      if (statusFilter !== "__all__" && r.status !== statusFilter) return false;
      if (origemFilter !== "__all__" && String(r.origem || "").toLowerCase() !== origemFilter) return false;
      if (respFilter !== "__all__" && r.responsavel !== respFilter) return false;
      if (r.valor < min || r.valor > max) return false;
      if (r.diasAtraso < dMin || r.diasAtraso > dMax) return false;
      if (!t) return true;
      return [r.cliente_nome, r.cpf, r.descricao, r.email, r.phone, r.numero_cobranca]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(t));
    });

    list.sort((a, b) => {
      if (sortKey === "atraso_desc") return b.diasAtraso - a.diasAtraso || (a.data_vencimento || "").localeCompare(b.data_vencimento || "");
      if (sortKey === "valor_desc") return b.valor - a.valor;
      // venc_asc (padrão): vencimento mais antigo primeiro
      return (a.data_vencimento || "").localeCompare(b.data_vencimento || "") || b.diasAtraso - a.diasAtraso;
    });
    return list;
  }, [rows, q, clienteFilter, tipoFilter, statusFilter, origemFilter, respFilter, range, minVal, maxVal, minDias, maxDias, sortKey]);

  // Faixas de atraso: os números de cada faixa respeitam os demais filtros.
  const resumoFaixa = useMemo(() => resumoFaixas(baseFiltered), [baseFiltered]);
  const filtered = useMemo(() => baseFiltered.filter((r) => pertenceFaixa(r.diasAtraso, faixa)), [baseFiltered, faixa]);
  const grupos = useMemo(() => agruparPorCliente(filtered, sortKey), [filtered, sortKey]);

  const kpis = useMemo(() => {
    const total = filtered.reduce((s, r) => s + r.valor, 0);
    const clientes = new Set(filtered.map((r) => (r.cpf || r.cliente_nome || r.id).toLowerCase())).size;
    const media = filtered.length ? total / filtered.length : 0;
    const diasMed = filtered.length ? Math.round(filtered.reduce((s, r) => s + r.diasAtraso, 0) / filtered.length) : 0;
    return { total, qtd: filtered.length, clientes, media, diasMed };
  }, [filtered]);

  const advCount = [
    statusFilter !== "__all__" ? "s" : "",
    minVal, maxVal, minDias, maxDias,
    respFilter !== "__all__" ? "r" : "",
    origemFilter !== "__all__" ? "o" : "",
  ].filter(Boolean).length;

  const temFiltro = !!q || periodo !== "tudo" || clienteFilter !== "__all__" || tipoFilter !== "__all__" || faixa !== "todas" || advCount > 0;

  function limpar() {
    setQ(""); setPeriodo("tudo"); setClienteFilter("__all__"); setTipoFilter("__all__");
    setDateFrom(""); setDateTo(""); setStatusFilter("__all__");
    setMinVal(""); setMaxVal(""); setMinDias(""); setMaxDias("");
    setRespFilter("__all__"); setOrigemFilter("__all__");
    setSortKey("venc_asc");
    setFaixa("todas");
  }


  async function sincronizarAsaas() {
    setSyncing(true);
    try {
      toast.loading("Varrendo cobranças em atraso no Asaas…", { id: "sync-asaas" });
      const { data, error } = await supabase.functions.invoke("asaas-sync-overdue", { body: {} });
      if (error) throw error;
      const r: any = data;
      toast.success(
        r?.rate_limited
          ? `Sincronização parcial: ${r?.upserted ?? 0} atualizada(s). Tente novamente em alguns minutos.`
          : `Asaas sincronizado: ${r?.upserted ?? 0} cobrança(s) atualizada(s) (${r?.pagas_atualizadas ?? 0} pagas recentes, ${r?.revalidadas ?? 0} revalidadas).` +
            (r?.parcial ? " Ainda há cobranças para conferir: clique em Sincronizar de novo." : ""),
        { id: "sync-asaas" }
      );
      const { data: rec } = await supabase.functions.invoke("fin-reconciliar-status", { body: {} });
      const n = (rec as any)?.updated ?? 0;
      if (n > 0) toast.info(`Reconciliação: ${n} lançamento(s) atualizado(s).`);
      await refetch();
    } catch (e: any) {
      toast.error("Falha ao sincronizar: " + (e?.message || e), { id: "sync-asaas" });
    } finally {
      setSyncing(false);
    }
  }

  function exportPdf() {
    const doc = new jsPDF({ orientation: "landscape" });
    doc.setFontSize(14);
    doc.text(`Relatório de Inadimplência`, 14, 14);
    doc.setFontSize(9);
    doc.text(`Gerado em ${new Date().toLocaleString("pt-BR")} — ${filtered.length} título(s) — Total ${BRL(kpis.total)}`, 14, 20);
    autoTable(doc, {
      startY: 26,
      head: [["Cliente", "CPF/CNPJ", "Descrição", "Vencimento", "Atraso", "Valor", "Origem", "Status"]],
      body: filtered.map((r) => [
        r.cliente_nome || "—",
        fmtDoc(r.cpf),
        r.descricao || "—",
        fmtDate(r.data_vencimento),
        `${r.diasAtraso}d`,
        BRL(r.valor),
        (r.origem || "—").toUpperCase(),
        STATUS_LABEL[r.status] || r.status,
      ]),
      styles: { fontSize: 8 },
      headStyles: { fillColor: [220, 38, 38] },
      foot: [["", "", "", "", "TOTAL", BRL(kpis.total), "", ""]],
      footStyles: { fillColor: [240, 240, 240], textColor: 20, fontStyle: "bold" },
    });
    doc.save(`inadimplencia-${new Date().toISOString().slice(0, 10)}.pdf`);
  }

  function exportXlsx() {
    const data = filtered.map((r) => ({
      Cliente: r.cliente_nome || "",
      "CPF/CNPJ": fmtDoc(r.cpf),
      Descrição: r.descricao || "",
      Vencimento: r.data_vencimento ? new Date(r.data_vencimento + "T00:00:00") : "",
      "Dias em atraso": r.diasAtraso,
      Valor: r.valor,
      Origem: (r.origem || "").toUpperCase(),
      Status: STATUS_LABEL[r.status] || r.status,
      "Nº cobrança": r.numero_cobranca || "",
      Contato: r.phone || r.email || "",
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    const range2 = XLSX.utils.decode_range(ws["!ref"] || "A1");
    for (let R = 1; R <= range2.e.r; ++R) {
      const dCell = ws[XLSX.utils.encode_cell({ c: 3, r: R })];
      if (dCell && dCell.v instanceof Date) { dCell.t = "d"; dCell.z = "dd/mm/yyyy"; }
      const vCell = ws[XLSX.utils.encode_cell({ c: 5, r: R })];
      if (vCell) { vCell.t = "n"; vCell.z = 'R$ #,##0.00'; }
    }
    ws["!cols"] = [{ wch: 32 }, { wch: 18 }, { wch: 34 }, { wch: 12 }, { wch: 12 }, { wch: 14 }, { wch: 10 }, { wch: 12 }, { wch: 20 }, { wch: 24 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Inadimplência");
    XLSX.writeFile(wb, `inadimplencia-${new Date().toISOString().slice(0, 10)}.xlsx`);
  }

  function exportCsv() {
    const header = ["Cliente","CPF/CNPJ","Descrição","Vencimento","Dias em atraso","Valor","Origem","Status","Nº cobrança"];
    const lines = filtered.map((r) => [
      r.cliente_nome || "", fmtDoc(r.cpf), (r.descricao || "").replace(/"/g, '""'),
      fmtDate(r.data_vencimento), r.diasAtraso, String(r.valor).replace(".", ","),
      (r.origem || "").toUpperCase(), STATUS_LABEL[r.status] || r.status, r.numero_cobranca || "",
    ]);
    const csv = [header, ...lines].map((row) => row.map((c) => `"${c}"`).join(";")).join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `inadimplencia-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click(); URL.revokeObjectURL(url);
  }

  const alternar = (key: string) =>
    setAbertos((prev) => { const n = new Set(prev); n.has(key) ? n.delete(key) : n.add(key); return n; });

  return (
    <div className="mx-auto max-w-[1440px] space-y-4 p-3 text-[14px] sm:p-4">
      {/* Cabeçalho: título à esquerda, ações principais à direita */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight">Inadimplência</h1>
          <p className="text-sm text-muted-foreground">
            Títulos vencidos e ainda não pagos, atualizados com o Asaas.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={sincronizarAsaas} disabled={syncing} className="h-10">
            <RefreshCw size={15} className={cn("mr-2", syncing && "animate-spin")} />
            {syncing ? "Sincronizando…" : "Sincronizar Asaas"}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" className="h-10" disabled={!filtered.length}>
                <Download size={15} className="mr-2" /> Exportar
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={exportPdf}><FileText size={14} className="mr-2" /> PDF</DropdownMenuItem>
              <DropdownMenuItem onClick={exportXlsx}><FileSpreadsheet size={14} className="mr-2" /> Excel</DropdownMenuItem>
              <DropdownMenuItem onClick={exportCsv}><FileDown size={14} className="mr-2" /> CSV</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Indicadores (rótulos completos, sem texto cortado) */}
      <div className="grid grid-cols-3 gap-3 xl:grid-cols-5">
        <KPI icon={Wallet} label="Total em atraso" value={BRL(kpis.total)} tone="danger" className="col-span-3 xl:col-span-1" />
        <KPI icon={Users} label="Clientes devedores" value={String(kpis.clientes)} tone="danger" />
        <KPI icon={FileText} label="Títulos vencidos" value={String(kpis.qtd)} tone="warning" />
        <KPI icon={Receipt} label="Valor médio" value={BRL(kpis.media)} tone="warning" className="hidden xl:block" />
        <KPI icon={Clock} label="Atraso médio" value={`${kpis.diasMed} dias`} tone="warning" />
      </div>

      {/* Faixas de atraso: clique para filtrar. Mostra quanto há em cada faixa. */}
      <Card>
        <CardContent className="p-3">
          <p className="mb-2 text-xs font-medium text-muted-foreground">Tempo de atraso — clique para filtrar</p>
          <div className="flex gap-2 overflow-x-auto pb-1 xl:grid xl:grid-cols-5 xl:overflow-visible xl:pb-0">
            {resumoFaixa.map((f) => {
              const ativo = faixa === f.k;
              return (
                <button
                  key={f.k}
                  type="button"
                  onClick={() => setFaixa(f.k)}
                  aria-pressed={ativo}
                  className={cn(
                    "min-w-[150px] shrink-0 rounded-lg border px-3 py-2 text-left transition-colors xl:min-w-0",
                    ativo ? "border-primary bg-primary/10 ring-1 ring-primary" : "hover:bg-muted/60",
                  )}
                >
                  <span className="block text-xs text-muted-foreground">{f.label}</span>
                  <span className="block text-base font-semibold tabular-nums">{BRL(f.total)}</span>
                  <span className="block text-[11px] text-muted-foreground">{f.qtd} título(s)</span>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Busca e filtros */}
      <Card>
        <CardContent className="space-y-3 p-3">
          <div className="relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Buscar por cliente, CPF/CNPJ, telefone, e-mail ou nº da cobrança"
              className="h-10 pl-9 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-2 xl:grid-cols-[repeat(4,minmax(0,1fr))_auto_auto]">
            <Select value={periodo} onValueChange={(v) => setPeriodo(v as PeriodoKey)}>
              <SelectTrigger className="h-10 text-sm"><SelectValue placeholder="Vencimento" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="mes_atual">Venceu neste mês</SelectItem>
                <SelectItem value="ultimos_3">Venceu nos últimos 3 meses</SelectItem>
                <SelectItem value="ultimos_6">Venceu nos últimos 6 meses</SelectItem>
                <SelectItem value="ano_atual">Venceu neste ano</SelectItem>
                <SelectItem value="tudo">Todo o histórico</SelectItem>
                <SelectItem value="personalizado">Personalizado…</SelectItem>
              </SelectContent>
            </Select>

            <Select value={clienteFilter} onValueChange={setClienteFilter}>
              <SelectTrigger className="h-10 text-sm"><SelectValue placeholder="Cliente" /></SelectTrigger>
              <SelectContent className="max-h-72">
                <SelectItem value="__all__">Todos os clientes</SelectItem>
                {clientesDisp.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </SelectContent>
            </Select>

            <Select value={tipoFilter} onValueChange={setTipoFilter}>
              <SelectTrigger className="h-10 text-sm"><SelectValue placeholder="Origem" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">Todas as origens</SelectItem>
                <SelectItem value="asaas">Asaas</SelectItem>
                <SelectItem value="manual">Manual</SelectItem>
                <SelectItem value="advbox">ADVBox</SelectItem>
              </SelectContent>
            </Select>

            <Select value={sortKey} onValueChange={(v) => setSortKey(v as any)}>
              <SelectTrigger className="h-10 text-sm"><SelectValue placeholder="Ordenar" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="valor_desc">Maior valor primeiro</SelectItem>
                <SelectItem value="atraso_desc">Maior atraso primeiro</SelectItem>
                <SelectItem value="venc_asc">Vencimento mais antigo</SelectItem>
              </SelectContent>
            </Select>

          <Popover>
            <PopoverTrigger asChild>
              <Button size="sm" variant="outline" className="h-10">
                <SlidersHorizontal size={14} className="mr-1" /> Mais filtros
                {advCount > 0 && <Badge className="ml-2 h-5 px-1.5">{advCount}</Badge>}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-[440px]" align="end">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-sm font-semibold">Filtros avançados</p>
                <Button size="sm" variant="ghost" onClick={limpar} className="h-7 px-2 text-xs">
                  <X size={12} className="mr-1" /> Limpar
                </Button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs">Vencimento de {periodo !== "personalizado" && <span className="text-[10px] text-muted-foreground">(use Período: Personalizado)</span>}</Label>
                  <Input type="date" value={dateFrom} onChange={(e) => { setDateFrom(e.target.value); setPeriodo("personalizado"); }} className="h-9" />
                </div>
                <div>
                  <Label className="text-xs">Vencimento até</Label>
                  <Input type="date" value={dateTo} onChange={(e) => { setDateTo(e.target.value); setPeriodo("personalizado"); }} className="h-9" />
                </div>
                <div className="col-span-2">
                  <Label className="text-xs">Status</Label>
                  <Select value={statusFilter} onValueChange={setStatusFilter}>
                    <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__all__">Todos</SelectItem>
                      <SelectItem value="atrasado">Atrasado</SelectItem>
                      <SelectItem value="vencido">Vencido</SelectItem>
                      <SelectItem value="pendente">Pendente</SelectItem>
                      <SelectItem value="a_vencer">A vencer</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div><Label className="text-xs">Valor mín. (R$)</Label><Input type="number" value={minVal} onChange={(e) => setMinVal(e.target.value)} className="h-9" /></div>
                <div><Label className="text-xs">Valor máx. (R$)</Label><Input type="number" value={maxVal} onChange={(e) => setMaxVal(e.target.value)} className="h-9" /></div>
                <div><Label className="text-xs">Atraso mín. (dias)</Label><Input type="number" value={minDias} onChange={(e) => setMinDias(e.target.value)} className="h-9" /></div>
                <div><Label className="text-xs">Atraso máx. (dias)</Label><Input type="number" value={maxDias} onChange={(e) => setMaxDias(e.target.value)} className="h-9" /></div>
                <div>
                  <Label className="text-xs">Responsável</Label>
                  <Select value={respFilter} onValueChange={setRespFilter}>
                    <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="__all__">Todos</SelectItem>{responsaveis.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-xs">Origem</Label>
                  <Select value={origemFilter} onValueChange={setOrigemFilter}>
                    <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__all__">Todas</SelectItem>
                      <SelectItem value="asaas">Asaas</SelectItem>
                      <SelectItem value="advbox">ADVBox</SelectItem>
                      <SelectItem value="manual">Manual</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </PopoverContent>
          </Popover>

            {temFiltro && (
              <Button variant="ghost" onClick={limpar} className="h-10">
                <X size={14} className="mr-1" /> Limpar filtros
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Resultado */}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0 py-3">
          <CardTitle className="text-sm">
            {visao === "cliente" ? `${grupos.length} cliente(s)` : `${filtered.length} título(s)`}
            <span className="ml-2 text-xs font-normal text-muted-foreground">
              {visao === "cliente" ? `${filtered.length} título(s) em atraso` : `de ${kpis.clientes} cliente(s)`}
            </span>
          </CardTitle>
          <div className="inline-flex rounded-lg border p-0.5" role="group" aria-label="Forma de exibição">
            {([["cliente", "Por cliente"], ["titulo", "Por título"]] as const).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setVisao(k)}
                aria-pressed={visao === k}
                className={cn(
                  "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                  visao === k ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted",
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="text-xs">
                  <TableHead>Cliente</TableHead>
                  <TableHead className="hidden xl:table-cell">Descrição</TableHead>
                  <TableHead className="hidden whitespace-nowrap xl:table-cell">Vencimento</TableHead>
                  <TableHead>Atraso</TableHead>
                  <TableHead className="text-right">Valor</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow><TableCell colSpan={6} className="py-10 text-center text-sm text-muted-foreground">Carregando…</TableCell></TableRow>
                ) : filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="py-10 text-center text-sm text-muted-foreground">
                      {temFiltro ? "Nenhum título com esses filtros." : "Nenhuma inadimplência encontrada. 🎉"}
                      {temFiltro && (
                        <Button variant="link" size="sm" onClick={limpar}>Limpar filtros</Button>
                      )}
                    </TableCell>
                  </TableRow>
                ) : visao === "titulo" ? (
                  filtered.map((r) => (
                    <InadRow key={r.id} r={r} onView={() => setDetalhe(r)} onHist={() => setHistorico(r)} />
                  ))
                ) : (
                  grupos.map((g) => (
                    <GrupoRows
                      key={g.key}
                      g={g}
                      aberto={abertos.has(g.key)}
                      onToggle={() => alternar(g.key)}
                      onView={(r) => setDetalhe(r)}
                      onHist={(r) => setHistorico(r)}
                    />
                  ))
                )}
              </TableBody>
            </Table>
          </div>
          {filtered.length > 0 && (
            <div className="flex items-center justify-end gap-4 border-t px-4 py-3 text-sm">
              <span className="text-muted-foreground">Total em atraso (filtrado):</span>
              <span className="text-base font-semibold tabular-nums">{BRL(kpis.total)}</span>
            </div>
          )}
        </CardContent>
      </Card>

      <DetalheDialog row={detalhe} onOpenChange={(o) => !o && setDetalhe(null)} />
      <HistoricoDialog row={historico} onOpenChange={(o) => !o && setHistorico(null)} />
    </div>
  );
}

function KPI({ icon: Icon, label, value, tone, className }: any) {
  const ring = tone === "danger" ? "border-red-200 dark:border-red-900/40" : "border-amber-200 dark:border-amber-900/40";
  const c = tone === "danger" ? "text-red-600" : "text-amber-600";
  return (
    <Card className={cn("border", ring, className)}>
      <CardContent className="p-3">
        <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
          <Icon size={14} className={cn("shrink-0", c)} />
          <span>{label}</span>
        </div>
        <p className="mt-1 break-words text-lg font-semibold tabular-nums sm:text-xl">{value}</p>
      </CardContent>
    </Card>
  );
}

const TOM_ATRASO: Record<string, string> = {
  amber: "bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300",
  orange: "bg-orange-100 text-orange-800 dark:bg-orange-950/40 dark:text-orange-300",
  red: "bg-red-100 text-red-800 dark:bg-red-950/40 dark:text-red-300",
};

function AtrasoBadge({ dias }: { dias: number }) {
  return (
    <Badge className={cn("whitespace-nowrap font-normal", TOM_ATRASO[toneAtraso(dias)])}>
      <Clock size={10} className="mr-1" />{dias === 1 ? "1 dia" : `${dias} dias`}
    </Badge>
  );
}

/** Abre o WhatsApp com a cobrança de UM título. */
function whatsTitulo(r: Row) {
  const phone = (r.phone || "").replace(/\D/g, "");
  if (!phone) return toast.warning("Cliente sem telefone cadastrado.");
  const num = phone.length <= 11 ? `55${phone}` : phone;
  const link = r.bank_slip_url || r.invoice_url || "";
  const msg =
    `Olá, ${r.cliente_nome || "cliente"}.\n\n` +
    `Identificamos uma cobrança em aberto no valor de ${BRL(r.valor)}, vencida em ${fmtDate(r.data_vencimento)} (${r.diasAtraso} dia(s) de atraso).\n\n` +
    (link ? `Segue o link para pagamento:\n${link}\n\n` : "") +
    `Em caso de dúvidas estamos à disposição.`;
  window.open(`https://wa.me/${num}?text=${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer");
}

/** Abre o WhatsApp com a cobrança de TODOS os títulos em atraso do cliente. */
function whatsGrupo(g: GrupoCliente<Row>) {
  const phone = (g.phone || "").replace(/\D/g, "");
  if (!phone) return toast.warning("Cliente sem telefone cadastrado.");
  const num = phone.length <= 11 ? `55${phone}` : phone;
  const MAX = 6;
  const linhas = g.titulos.slice(0, MAX).map((t) => {
    const link = t.bank_slip_url || t.invoice_url || "";
    return `• ${fmtDate(t.data_vencimento)} — ${BRL(t.valor)} (${t.diasAtraso} dia(s))${link ? `\n  ${link}` : ""}`;
  });
  const resto = g.titulos.length > MAX ? `\n… e mais ${g.titulos.length - MAX} cobrança(s).` : "";
  const msg =
    `Olá, ${g.nome}.\n\n` +
    `Identificamos ${g.titulos.length} cobrança(s) em aberto, totalizando ${BRL(g.total)}:\n\n` +
    `${linhas.join("\n")}${resto}\n\n` +
    `Em caso de dúvidas estamos à disposição.`;
  window.open(`https://wa.me/${num}?text=${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer");
}

function BotaoWhats({ onClick, disabled, titulo }: { onClick: () => void; disabled?: boolean; titulo: string }) {
  return (
    <Button
      size="icon"
      variant="ghost"
      className="h-9 w-9 text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700 dark:hover:bg-emerald-950/40"
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      disabled={disabled}
      title={disabled ? "Cliente sem telefone" : titulo}
      aria-label={titulo}
    >
      <MessageCircle size={16} />
    </Button>
  );
}

function GrupoRows({
  g, aberto, onToggle, onView, onHist,
}: { g: GrupoCliente<Row>; aberto: boolean; onToggle: () => void; onView: (r: Row) => void; onHist: (r: Row) => void }) {
  const unico = g.titulos.length === 1;
  return (
    <>
      <TableRow className="cursor-pointer bg-muted/30 text-sm hover:bg-muted/60" onClick={onToggle}>
        <TableCell>
          <div className="flex items-start gap-2">
            {aberto ? <ChevronDown size={16} className="mt-0.5 shrink-0" /> : <ChevronRight size={16} className="mt-0.5 shrink-0" />}
            <div className="min-w-0">
              <p className="font-semibold leading-tight">{g.nome}</p>
              <p className="whitespace-nowrap font-mono text-[11px] text-muted-foreground">{fmtDoc(g.cpf)}</p>
              <p className="text-[11px] text-muted-foreground">
                {g.titulos.length} título(s) · desde {fmtDate(g.vencMaisAntigo)}
              </p>
            </div>
          </div>
        </TableCell>
        <TableCell className="hidden text-xs text-muted-foreground xl:table-cell">
          {unico ? (g.titulos[0].descricao || "Sem descrição") : `${g.titulos.length} cobranças — clique para ver`}
        </TableCell>
        <TableCell className="hidden whitespace-nowrap text-xs xl:table-cell">
          {fmtDate(g.vencMaisAntigo)}
          <span className="block text-[10px] text-muted-foreground">mais antigo</span>
        </TableCell>
        <TableCell><AtrasoBadge dias={g.maxAtraso} /></TableCell>
        <TableCell className="text-right text-base font-semibold tabular-nums">{BRL(g.total)}</TableCell>
        <TableCell className="text-right">
          <BotaoWhats onClick={() => whatsGrupo(g)} disabled={!g.phone} titulo="Cobrar todos os títulos pelo WhatsApp" />
        </TableCell>
      </TableRow>
      {aberto && g.titulos.map((t) => (
        <InadRow key={t.id} r={t} filho onView={() => onView(t)} onHist={() => onHist(t)} />
      ))}
    </>
  );
}

function InadRow({ r, onView, onHist, filho = false }: { r: Row; onView: () => void; onHist: () => void; filho?: boolean }) {
  const link = r.bank_slip_url || r.invoice_url || "";
  const [pixOpen, setPixOpen] = useState(false);
  const desc = r.descricao || "Sem descrição";

  function abrirCliente() {
    const doc = (r.cpf || "").replace(/\D/g, "");
    if (doc) window.open(`/crm/clientes?search=${encodeURIComponent(doc)}`, "_blank");
    else if (r.cliente_nome) window.open(`/crm/clientes?search=${encodeURIComponent(r.cliente_nome)}`, "_blank");
    else toast.warning("Cliente sem identificação.");
  }

  function abrirAsaas() {
    if (!r.asaas_charge_id) return toast.warning("Sem vínculo com Asaas.");
    const asaasId = r.asaas_charge_id.replace(/^pay_/, "");
    window.open(link || `${ASAAS_APP_BASE}${asaasId}`, "_blank", "noopener,noreferrer");
  }

  return (
    <TableRow className={cn("text-sm", filho && "bg-background")}>
      <TableCell className={cn(filho && "pl-10")}>
        {filho ? (
          <div className="text-xs text-muted-foreground">
            <span className="xl:hidden">Venc. {fmtDate(r.data_vencimento)} · {desc}</span>
            <span className="hidden xl:inline">Título</span>
            <Badge variant="outline" className="ml-2 text-[10px] uppercase">{r.origem || "—"}</Badge>
          </div>
        ) : (
          <div className="min-w-0">
            <p className="font-medium leading-tight">{r.cliente_nome || "—"}</p>
            <p className="whitespace-nowrap font-mono text-[11px] text-muted-foreground">{fmtDoc(r.cpf)}</p>
            <p className="mt-0.5 text-[11px] text-muted-foreground xl:hidden">Venc. {fmtDate(r.data_vencimento)}</p>
            <p className="truncate text-[11px] text-muted-foreground xl:hidden">{desc}</p>
          </div>
        )}
      </TableCell>
      <TableCell className="hidden max-w-[320px] text-xs xl:table-cell" title={r.descricao || ""}>
        <span className={cn("block truncate", !r.descricao && "text-muted-foreground")}>{desc}</span>
        {!filho && <Badge variant="outline" className="mt-1 text-[10px] uppercase">{r.origem || "—"}</Badge>}
      </TableCell>
      <TableCell className="hidden whitespace-nowrap text-xs xl:table-cell">{fmtDate(r.data_vencimento)}</TableCell>
      <TableCell><AtrasoBadge dias={r.diasAtraso} /></TableCell>
      <TableCell className="text-right font-semibold tabular-nums">{BRL(r.valor)}</TableCell>
      <TableCell className="text-right">
        <div className="flex items-center justify-end gap-0.5">
          <BotaoWhats onClick={() => whatsTitulo(r)} disabled={!r.phone} titulo="Cobrar pelo WhatsApp" />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="icon" variant="ghost" className="h-9 w-9" aria-label="Mais ações"><MoreVertical size={16} /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>Ações</DropdownMenuLabel>
              <DropdownMenuItem onClick={onView}><Eye size={14} className="mr-2" /> Ver detalhes</DropdownMenuItem>
              <DropdownMenuItem onClick={abrirCliente}><UserIcon size={14} className="mr-2" /> Abrir cliente</DropdownMenuItem>
              <DropdownMenuItem onClick={abrirAsaas} disabled={!r.asaas_charge_id}>
                <ExternalLink size={14} className="mr-2" /> Abrir boleto / cobrança
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setPixOpen(true)} disabled={!r.asaas_charge_id}>
                <QrCode size={14} className="mr-2" /> Gerar Pix
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={onHist}><History size={14} className="mr-2" /> Ver histórico</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          {pixOpen && (
            <PixCobrancaDialog open onOpenChange={setPixOpen} asaasId={r.asaas_charge_id} lancamentoId={r.id} clienteNome={r.cliente_nome} />
          )}
        </div>
      </TableCell>
    </TableRow>
  );
}

function DetalheDialog({ row, onOpenChange }: { row: Row | null; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog open={!!row} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Detalhes da cobrança</DialogTitle>
          <DialogDescription>{row?.cliente_nome || "—"}</DialogDescription>
        </DialogHeader>
        {row && (
          <div className="grid grid-cols-2 gap-3 text-sm">
            <Info label="CPF/CNPJ" value={fmtDoc(row.cpf)} />
            <Info label="E-mail" value={row.email || "—"} />
            <Info label="Telefone" value={row.phone || "—"} />
            <Info label="Vencimento" value={fmtDate(row.data_vencimento)} />
            <Info label="Dias em atraso" value={`${row.diasAtraso}d`} />
            <Info label="Valor" value={BRL(row.valor)} />
            <Info label="Origem" value={(row.origem || "—").toUpperCase()} />
            <Info label="Status" value={STATUS_LABEL[row.status] || row.status} />
            <div className="col-span-2"><Info label="Descrição" value={row.descricao || "—"} /></div>
            {row.numero_cobranca && (
              <div className="col-span-2"><Info label="Nº cobrança (Asaas)" value={row.numero_cobranca} icon={<Hash size={12} />} /></div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function HistoricoDialog({ row, onOpenChange }: { row: Row | null; onOpenChange: (o: boolean) => void }) {
  const { data: eventos = [], isLoading } = useQuery({
    queryKey: ["inad-hist", row?.asaas_charge_id],
    enabled: !!row?.asaas_charge_id,
    queryFn: async () => {
      const { data } = await supabase
        .from("asaas_webhook_events")
        .select("event_type, received_at, payload")
        .contains("payload", { payment: { id: row!.asaas_charge_id } } as any)
        .order("received_at", { ascending: false })
        .limit(50);
      return data || [];
    },
  });

  return (
    <Dialog open={!!row} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Histórico da cobrança</DialogTitle>
          <DialogDescription>{row?.cliente_nome || "—"}</DialogDescription>
        </DialogHeader>
        {!row?.asaas_charge_id ? (
          <p className="text-sm text-muted-foreground">Sem histórico Asaas para esta cobrança.</p>
        ) : isLoading ? (
          <p className="text-sm text-muted-foreground">Carregando…</p>
        ) : eventos.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum evento registrado ainda.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {eventos.map((e: any, i: number) => (
              <li key={i} className="rounded border p-2">
                <p className="font-medium">{e.event_type}</p>
                <p className="text-xs text-muted-foreground">{new Date(e.received_at).toLocaleString("pt-BR")}</p>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Info({ label, value, icon }: { label: string; value: string; icon?: React.ReactNode }) {
  return (
    <div>
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-0.5 flex items-center gap-1 font-mono text-sm">{icon}{value}</p>
    </div>
  );
}
