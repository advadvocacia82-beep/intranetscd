// Financeiro > Inadimplência — layout compacto, filtros inteligentes,
// varredura completa do Asaas (OVERDUE) via edge function.
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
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
  History, SlidersHorizontal, X, Download, Hash,
} from "lucide-react";
import { toast } from "sonner";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import { cn } from "@/lib/utils";
import { useUnifiedTransacoes } from "@/hooks/useUnifiedTransacoes";
import { diasDeAtraso, hojeFortaleza, isInadimplente } from "@/lib/inadimplencia";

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
  const [detalhe, setDetalhe] = useState<Row | null>(null);
  const [historico, setHistorico] = useState<Row | null>(null);

  // MESMA fonte do Painel Financeiro e de Transações: os números nunca divergem entre as telas.
  // Inadimplente = receita em aberto com vencimento já passado (ver src/lib/inadimplencia.ts).
  const qc = useQueryClient();
  const { unified, isLoading: loadingUnif } = useUnifiedTransacoes("1900-01-01", "2999-12-31");
  const hoje = hojeFortaleza();
  const base = useMemo(() => unified.filter((t) => isInadimplente(t, hoje)), [unified, hoje]);
  const asaasIds = useMemo(
    () => Array.from(new Set(base.map((t) => t.asaas_charge_id).filter(Boolean))) as string[],
    [base],
  );

  // Contato/CPF/links vêm do cadastro da cobrança no Asaas.
  const { data: asaasMap, isLoading: loadingAsaas } = useQuery({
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
  const isLoading = loadingUnif || loadingAsaas;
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

  const filtered = useMemo(() => {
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

  function limpar() {
    setQ(""); setPeriodo("tudo"); setClienteFilter("__all__"); setTipoFilter("__all__");
    setDateFrom(""); setDateTo(""); setStatusFilter("__all__");
    setMinVal(""); setMaxVal(""); setMinDias(""); setMaxDias("");
    setRespFilter("__all__"); setOrigemFilter("__all__");
    setSortKey("venc_asc");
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

  return (
    <div className="mx-auto max-w-[1440px] space-y-4 p-4 font-[Inter,Roboto,system-ui] text-[14px]">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Inadimplência</h1>
          <p className="text-sm text-muted-foreground">Cobranças em atraso — sincronizadas em tempo real com o Asaas.</p>
        </div>
      </div>

      {/* KPIs compactos */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <KPI icon={Wallet} label="Total inadimplente" value={BRL(kpis.total)} tone="danger" />
        <KPI icon={Users} label="Clientes" value={String(kpis.clientes)} tone="danger" />
        <KPI icon={FileText} label="Títulos" value={String(kpis.qtd)} tone="warning" />
        <KPI icon={AlertTriangle} label="Valor médio" value={BRL(kpis.media)} tone="warning" />
        <KPI icon={Clock} label="Dias médios" value={`${kpis.diasMed}d`} tone="warning" />
      </div>

      {/* Barra de ações */}
      <Card>
        <CardContent className="flex flex-wrap items-center gap-2 p-3">
          <div className="relative min-w-[260px] flex-1">
            <Search size={14} className="absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cliente, CPF/CNPJ, e-mail, telefone, descrição, nº cobrança…"
              className="h-9 pl-7 text-sm"
            />
          </div>

          <Select value={periodo} onValueChange={(v) => setPeriodo(v as PeriodoKey)}>
            <SelectTrigger className="h-9 w-[170px] text-sm"><SelectValue placeholder="Período" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="mes_atual">Mês atual</SelectItem>
              <SelectItem value="ultimos_3">Últimos 3 meses</SelectItem>
              <SelectItem value="ultimos_6">Últimos 6 meses</SelectItem>
              <SelectItem value="ano_atual">Ano atual</SelectItem>
              <SelectItem value="tudo">Todo o histórico</SelectItem>
              <SelectItem value="personalizado">Personalizado…</SelectItem>
            </SelectContent>
          </Select>

          <Select value={clienteFilter} onValueChange={setClienteFilter}>
            <SelectTrigger className="h-9 w-[180px] text-sm"><SelectValue placeholder="Cliente" /></SelectTrigger>
            <SelectContent className="max-h-72">
              <SelectItem value="__all__">Todos os clientes</SelectItem>
              {clientesDisp.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
            </SelectContent>
          </Select>

          <Select value={tipoFilter} onValueChange={setTipoFilter}>
            <SelectTrigger className="h-9 w-[130px] text-sm"><SelectValue placeholder="Tipo" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">Todos os tipos</SelectItem>
              <SelectItem value="asaas">Asaas</SelectItem>
              <SelectItem value="manual">Manual</SelectItem>
              <SelectItem value="advbox">ADVBox</SelectItem>
            </SelectContent>
          </Select>

          <Select value={sortKey} onValueChange={(v) => setSortKey(v as any)}>
            <SelectTrigger className="h-9 w-[180px] text-sm"><SelectValue placeholder="Ordenar" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="venc_asc">Vencimento (mais antigo)</SelectItem>
              <SelectItem value="atraso_desc">Maior atraso</SelectItem>
              <SelectItem value="valor_desc">Maior valor</SelectItem>
            </SelectContent>
          </Select>


          <Popover>
            <PopoverTrigger asChild>
              <Button size="sm" variant="outline" className="h-9">
                <SlidersHorizontal size={14} className="mr-1" /> Filtros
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

          <Button size="sm" variant="ghost" onClick={limpar} className="h-9">
            <X size={14} className="mr-1" /> Limpar
          </Button>

          <Button size="sm" onClick={sincronizarAsaas} disabled={syncing} className="h-9">
            <RefreshCw size={14} className={cn("mr-1", syncing && "animate-spin")} /> Sincronizar Asaas
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" variant="outline" className="h-9" disabled={!filtered.length}>
                <Download size={14} className="mr-1" /> Exportar
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={exportPdf}><FileText size={14} className="mr-2" /> PDF</DropdownMenuItem>
              <DropdownMenuItem onClick={exportXlsx}><FileSpreadsheet size={14} className="mr-2" /> Excel</DropdownMenuItem>
              <DropdownMenuItem onClick={exportCsv}><FileDown size={14} className="mr-2" /> CSV</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </CardContent>
      </Card>

      {/* Tabela */}
      <Card>
        <CardHeader className="py-3">
          <CardTitle className="text-sm">Cobranças em atraso <span className="ml-2 text-xs font-normal text-muted-foreground">({filtered.length})</span></CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="text-xs">
                  <TableHead>Cliente</TableHead>
                  <TableHead>CPF/CNPJ</TableHead>
                  <TableHead>Descrição</TableHead>
                  <TableHead>Vencimento</TableHead>
                  <TableHead>Atraso</TableHead>
                  <TableHead className="text-right">Valor</TableHead>
                  <TableHead>Origem</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow><TableCell colSpan={9} className="py-10 text-center text-sm text-muted-foreground">Carregando…</TableCell></TableRow>
                ) : filtered.length === 0 ? (
                  <TableRow><TableCell colSpan={9} className="py-10 text-center text-sm text-muted-foreground">Nenhuma inadimplência encontrada. 🎉</TableCell></TableRow>
                ) : filtered.map((r) => (
                  <InadRow key={r.id} r={r} onView={() => setDetalhe(r)} onHist={() => setHistorico(r)} />
                ))}
              </TableBody>
            </Table>
          </div>
          {filtered.length > 0 && (
            <div className="flex items-center justify-end gap-4 border-t px-4 py-3 text-sm">
              <span className="text-muted-foreground">Total filtrado:</span>
              <span className="font-mono text-base font-semibold">{BRL(kpis.total)}</span>
            </div>
          )}
        </CardContent>
      </Card>

      <DetalheDialog row={detalhe} onOpenChange={(o) => !o && setDetalhe(null)} />
      <HistoricoDialog row={historico} onOpenChange={(o) => !o && setHistorico(null)} />
    </div>
  );
}

function KPI({ icon: Icon, label, value, tone }: any) {
  const ring = tone === "danger" ? "border-red-200 dark:border-red-900/40" : "border-amber-200 dark:border-amber-900/40";
  const c = tone === "danger" ? "text-red-600" : "text-amber-600";
  return (
    <Card className={cn("border", ring)}>
      <CardContent className="flex items-center justify-between p-3">
        <div className="min-w-0">
          <p className="truncate text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
          <p className="mt-0.5 font-mono text-lg font-semibold">{value}</p>
        </div>
        <Icon size={18} className={c} />
      </CardContent>
    </Card>
  );
}

function InadRow({ r, onView, onHist }: { r: Row; onView: () => void; onHist: () => void }) {
  const badge = r.diasAtraso < 30 ? "bg-amber-100 text-amber-800"
    : r.diasAtraso <= 60 ? "bg-orange-100 text-orange-800"
    : "bg-red-100 text-red-800";

  const link = r.bank_slip_url || r.invoice_url || "";

  function cobrarWhats() {
    const phone = (r.phone || "").replace(/\D/g, "");
    if (!phone) return toast.warning("Cliente sem telefone.");
    const num = phone.length <= 11 ? `55${phone}` : phone;
    const msg =
      `Olá, ${r.cliente_nome || "cliente"}.\n\n` +
      `Identificamos uma cobrança em aberto no valor de ${BRL(r.valor)}, vencida em ${fmtDate(r.data_vencimento)} (${r.diasAtraso} dia(s) de atraso).\n\n` +
      (link ? `Segue o link para pagamento:\n${link}\n\n` : "") +
      `Em caso de dúvidas estamos à disposição.`;
    window.open(`https://wa.me/${num}?text=${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer");
  }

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
    <TableRow className="text-sm">
      <TableCell className="font-medium">{r.cliente_nome || "—"}</TableCell>
      <TableCell className="font-mono text-xs">{fmtDoc(r.cpf)}</TableCell>
      <TableCell className="max-w-[280px] truncate text-xs" title={r.descricao || ""}>{r.descricao || "—"}</TableCell>
      <TableCell className="whitespace-nowrap">{fmtDate(r.data_vencimento)}</TableCell>
      <TableCell><Badge className={cn("font-normal", badge)}><Clock size={10} className="mr-1" />{r.diasAtraso}d</Badge></TableCell>
      <TableCell className="text-right font-mono">{BRL(r.valor)}</TableCell>
      <TableCell><Badge variant="outline" className="text-[10px] uppercase">{r.origem || "—"}</Badge></TableCell>
      <TableCell><Badge variant="secondary" className="text-[10px]">{STATUS_LABEL[r.status] || r.status}</Badge></TableCell>
      <TableCell className="text-right">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="icon" variant="ghost" className="h-8 w-8"><MoreVertical size={14} /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel>Ações</DropdownMenuLabel>
            <DropdownMenuItem onClick={onView}><Eye size={14} className="mr-2" /> Visualizar</DropdownMenuItem>
            <DropdownMenuItem onClick={abrirCliente}><UserIcon size={14} className="mr-2" /> Abrir cliente</DropdownMenuItem>
            <DropdownMenuItem onClick={abrirAsaas} disabled={!r.asaas_charge_id}>
              <ExternalLink size={14} className="mr-2" /> Abrir cobrança no Asaas
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={cobrarWhats}><MessageCircle size={14} className="mr-2" /> Enviar cobrança (WhatsApp)</DropdownMenuItem>
            <DropdownMenuItem onClick={onHist}><History size={14} className="mr-2" /> Ver histórico</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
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
