// Precatórios, RPVs e Alvarás — 3 abas independentes com dados isolados via tipo_recebimento.
// Suporte a: cadastro, edição, exclusão lógica, restauração, histórico, filtros,
// paginação, exportação (PDF/Excel/CSV) e permissões por perfil financeiro.
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Landmark, FileText, FileSpreadsheet, Search, Plus, MoreVertical, Eye, Pencil, Copy,
  Trash2, History as HistoryIcon, RotateCcw, X, Archive, SlidersHorizontal, Download, FileDown,
} from "lucide-react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import ModulePage from "@/components/layout/ModulePage";
import PrecatorioFormDialog, { TipoRec } from "@/components/financeiro/PrecatorioFormDialog";
import { useFinancialAccess } from "@/hooks/useFinancialAccess";
import PrecatoriosSheetPanel from "@/components/financeiro/PrecatoriosSheetPanel";
import { useSheetSyncState } from "@/hooks/usePrecatoriosSheet";
import { toast } from "sonner";

const BRL = (v: number) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const fmtDate = (s?: string | null) => {
  if (!s) return "—";
  const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : s;
};
// Extrai nome do cliente a partir da descrição quando cliente_nome não veio na importação.
// Ex.: "HONORÁRIOS PRECATÓRIO - JAIRON CESAR" → "JAIRON CESAR"
//      "HONORARIOSM MARIA DE LOURDES" → "MARIA DE LOURDES"
function extrairNomeDaDescricao(desc?: string | null): string | null {
  if (!desc) return null;
  const s = String(desc).trim();
  const partes = s.split(/\s+-\s+/);
  if (partes.length > 1) {
    const cand = partes.slice(1).join(" - ").trim();
    if (cand.length >= 3) return cand;
  }
  const m = s.match(/(?:REFERENTE\s+)?(?:HONOR[ÁA]RIOS?M?|PRECAT[ÓO]RIO|RPV|ALVAR[ÁA]|DE\s+ALVAR[ÁA])\s+(?:DE\s+)?([A-ZÁÉÍÓÚÂÊÔÃÕÇ][A-ZÁÉÍÓÚÂÊÔÃÕÇ\s]{2,})$/i);
  if (m && m[1]) return m[1].trim();
  return null;
}
const nomeCliente = (r: any) => {
  const n = (r?.cliente_nome ?? "").toString().trim();
  if (n) return n;
  return extrairNomeDaDescricao(r?.descricao) ?? "—";
};

type TabKey = "precatorios" | "rpv" | "alvaras";
const TAB_TO_TIPO: Record<TabKey, TipoRec> = { precatorios: "PRECATORIO", rpv: "RPV", alvaras: "ALVARA" };
const TAB_LABEL: Record<TabKey, string> = { precatorios: "Precatórios", rpv: "RPV", alvaras: "Alvarás" };
const STATUS_RECEBIDOS = new Set(["recebido", "pago", "received", "confirmed"]);
const STATUS_VARIANT: Record<string, "default" | "secondary" | "outline" | "destructive"> = {
  recebido: "default", pago: "default", pendente: "secondary", cancelado: "destructive",
};

interface Filters {
  busca: string;
  status: string;
  responsavel: string;
  banco: string;
  ente_devedor: string;
  origem: string;
  data_ini: string;
  data_fim: string;
  valor_min: string;
  valor_max: string;
  incluir_excluidos: boolean;
}
const emptyFilters: Filters = {
  busca: "", status: "todos", responsavel: "", banco: "", ente_devedor: "",
  origem: "todos", data_ini: "", data_fim: "", valor_min: "", valor_max: "", incluir_excluidos: false,
};

function useDados(tipo: TipoRec, incluirExcluidos: boolean) {
  return useQuery({
    queryKey: ["fin-precat-rpv-alvara", tipo, incluirExcluidos],
    queryFn: async () => {
      let q = supabase
        .from("fin_lancamentos")
        .select("*")
        .eq("tipo", "receita")
        .eq("tipo_recebimento", tipo as any)
        .order("data_vencimento", { ascending: true, nullsFirst: false });
      if (!incluirExcluidos) q = q.is("deleted_at", null);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as any[];
    },
    staleTime: 5 * 60 * 1000,
  });
}

function HistoricoDialog({ open, onOpenChange, registroId }: { open: boolean; onOpenChange: (v: boolean) => void; registroId: string | null }) {
  const { data = [], isLoading } = useQuery({
    queryKey: ["fin-audit", registroId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("fin_audit_log")
        .select("id, acao, detalhes, created_at, user_id")
        .contains("detalhes", { id: registroId } as any)
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!registroId && open,
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Histórico de alterações</DialogTitle>
          <DialogDescription>Todas as ações registradas para este registro.</DialogDescription>
        </DialogHeader>
        {isLoading ? <Skeleton className="h-32" /> : data.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-6">Sem histórico registrado.</p>
        ) : (
          <div className="space-y-2">
            {data.map((h: any) => (
              <div key={h.id} className="border rounded-md p-2 text-xs">
                <div className="flex justify-between">
                  <Badge variant="outline">{h.acao}</Badge>
                  <span className="text-muted-foreground">{new Date(h.created_at).toLocaleString("pt-BR")}</span>
                </div>
                <pre className="mt-1 whitespace-pre-wrap break-all text-[10px] text-muted-foreground max-h-40 overflow-auto">
                  {JSON.stringify(h.detalhes, null, 2)}
                </pre>
              </div>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function VerRegistroDialog({ open, onOpenChange, registro }: { open: boolean; onOpenChange: (v: boolean) => void; registro: any | null }) {
  if (!registro) return null;
  const linhas: Array<[string, any]> = [
    ["Tipo", registro.tipo_recebimento],
    ["Cliente", nomeCliente(registro)],
    ["Processo", registro.processo_id],
    ["Nº documento", registro.numero_documento],
    ["Beneficiário", registro.beneficiario],
    ["Ente devedor", registro.ente_devedor],
    ["Banco", registro.banco],
    ["Descrição", registro.descricao],
    ["Valor bruto", registro.valor_bruto != null ? BRL(registro.valor_bruto) : "—"],
    ["Honorários contratuais", registro.honorarios_contratuais != null ? BRL(registro.honorarios_contratuais) : "—"],
    ["Honorários sucumbenciais", registro.honorarios_sucumbenciais != null ? BRL(registro.honorarios_sucumbenciais) : "—"],
    ["Valor líquido", BRL(registro.valor_liquido ?? registro.valor)],
    ["Vencimento", fmtDate(registro.data_vencimento)],
    ["Pagamento", fmtDate(registro.data_pagamento)],
    ["Status", registro.status],
    ["Responsável", registro.responsavel],
    ["Origem", registro.origem],
    ["Observações", registro.observacoes],
  ];
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Detalhes do registro</DialogTitle></DialogHeader>
        <dl className="text-sm divide-y">
          {linhas.map(([k, v]) => (
            <div key={k} className="grid grid-cols-3 py-1.5 gap-2">
              <dt className="text-muted-foreground">{k}</dt>
              <dd className="col-span-2 font-medium break-words">{v || "—"}</dd>
            </div>
          ))}
        </dl>
      </DialogContent>
    </Dialog>
  );
}

function TabPanel({ tab }: { tab: TabKey }) {
  const tipo = TAB_TO_TIPO[tab];
  const label = TAB_LABEL[tab];
  const { canEdit, canDelete, canExport } = useFinancialAccess();
  const qc = useQueryClient();

  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState<number>(20);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<any | null>(null);
  const [historyId, setHistoryId] = useState<string | null>(null);
  const [viewing, setViewing] = useState<any | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);

  const { data = [], isLoading } = useDados(tipo, filters.incluir_excluidos);

  const filtered = useMemo(() => {
    let list = data;
    const q = filters.busca.trim().toLowerCase();
    if (q) list = list.filter((r) =>
      [nomeCliente(r), r.descricao, r.processo_id, r.beneficiario, r.numero_documento]
        .some((s) => (s || "").toString().toLowerCase().includes(q))
    );
    if (filters.status !== "todos") list = list.filter((r) => (r.status || "") === filters.status);
    if (filters.responsavel) list = list.filter((r) => (r.responsavel || "").toLowerCase().includes(filters.responsavel.toLowerCase()));
    if (filters.banco) list = list.filter((r) => (r.banco || "").toLowerCase().includes(filters.banco.toLowerCase()));
    if (filters.ente_devedor) list = list.filter((r) => (r.ente_devedor || "").toLowerCase().includes(filters.ente_devedor.toLowerCase()));
    if (filters.origem !== "todos") list = list.filter((r) => (r.origem || "manual") === filters.origem);
    if (filters.data_ini) list = list.filter((r) => (r.data_vencimento || "") >= filters.data_ini);
    if (filters.data_fim) list = list.filter((r) => (r.data_vencimento || "") <= filters.data_fim);
    const min = parseFloat(filters.valor_min);
    const max = parseFloat(filters.valor_max);
    if (!isNaN(min)) list = list.filter((r) => Number(r.valor_bruto ?? r.valor ?? 0) >= min);
    if (!isNaN(max)) list = list.filter((r) => Number(r.valor_bruto ?? r.valor ?? 0) <= max);
    return list;
  }, [data, filters]);

  const kpis = useMemo(() => {
    let bruto = 0, hon = 0, liquido = 0, recebido = 0;
    filtered.forEach((r) => {
      const b = Number(r.valor_bruto ?? r.valor ?? 0);
      const hc = Number(r.honorarios_contratuais ?? 0);
      const hs = Number(r.honorarios_sucumbenciais ?? 0);
      const l = Number(r.valor_liquido ?? (b - hc - hs));
      bruto += b; hon += hc + hs; liquido += l;
      if (STATUS_RECEBIDOS.has((r.status || "").toLowerCase()) || r.data_pagamento) recebido += l || b;
    });
    return { qtd: filtered.length, bruto, hon, liquido, recebido, pendente: Math.max(0, (bruto || liquido) - recebido) };
  }, [filtered]);

  const statusOptions = useMemo(() => {
    const s = new Set<string>(); data.forEach((r) => r.status && s.add(r.status)); return Array.from(s).sort();
  }, [data]);
  const origens = useMemo(() => {
    const s = new Set<string>(); data.forEach((r) => s.add(r.origem || "manual")); return Array.from(s).sort();
  }, [data]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const pageRows = useMemo(() => filtered.slice(page * pageSize, page * pageSize + pageSize), [filtered, page, pageSize]);
  useEffect(() => { setPage(0); }, [filters, pageSize]);

  const activeFilterCount = useMemo(() => {
    let n = 0;
    if (filters.busca) n++;
    if (filters.status !== "todos") n++;
    if (filters.responsavel) n++;
    if (filters.banco) n++;
    if (filters.ente_devedor) n++;
    if (filters.origem !== "todos") n++;
    if (filters.data_ini) n++;
    if (filters.data_fim) n++;
    if (filters.valor_min) n++;
    if (filters.valor_max) n++;
    return n;
  }, [filters]);

  const softDelete = useMutation({
    mutationFn: async (row: any) => {
      const uid = (await supabase.auth.getUser()).data.user?.id ?? null;
      const { error } = await supabase.from("fin_lancamentos")
        .update({ deleted_at: new Date().toISOString(), deleted_by: uid, status: "cancelado" })
        .eq("id", row.id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Registro excluído"); qc.invalidateQueries({ queryKey: ["fin-precat-rpv-alvara"] }); setDeleteTarget(null); },
    onError: (e: any) => toast.error(e.message || "Falha ao excluir"),
  });

  const restore = useMutation({
    mutationFn: async (row: any) => {
      const { error } = await supabase.from("fin_lancamentos")
        .update({ deleted_at: null, deleted_by: null })
        .eq("id", row.id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Registro restaurado"); qc.invalidateQueries({ queryKey: ["fin-precat-rpv-alvara"] }); },
    onError: (e: any) => toast.error(e.message || "Falha ao restaurar"),
  });

  const duplicate = useMutation({
    mutationFn: async (row: any) => {
      const uid = (await supabase.auth.getUser()).data.user?.id ?? null;
      const copy = { ...row };
      delete copy.id; delete copy.created_at; delete copy.updated_at;
      copy.descricao = `(Cópia) ${copy.descricao ?? ""}`.trim();
      copy.status = "pendente"; copy.data_pagamento = null;
      copy.deleted_at = null; copy.deleted_by = null;
      copy.created_by = uid;
      copy.asaas_charge_id = null; copy.advbox_transaction_id = null;
      const { error } = await supabase.from("fin_lancamentos").insert(copy);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Registro duplicado"); qc.invalidateQueries({ queryKey: ["fin-precat-rpv-alvara"] }); },
    onError: (e: any) => toast.error(e.message || "Falha ao duplicar"),
  });

  const alterarStatus = useMutation({
    mutationFn: async ({ row, status }: { row: any; status: string }) => {
      const patch: any = { status };
      if (STATUS_RECEBIDOS.has(status) && !row.data_pagamento) patch.data_pagamento = new Date().toISOString().slice(0, 10);
      if (!STATUS_RECEBIDOS.has(status)) patch.data_pagamento = null;
      const { error } = await supabase.from("fin_lancamentos").update(patch).eq("id", row.id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Status atualizado"); qc.invalidateQueries({ queryKey: ["fin-precat-rpv-alvara"] }); },
    onError: (e: any) => toast.error(e.message || "Falha ao alterar status"),
  });

  function exportarPDF() {
    const doc = new jsPDF();
    doc.setFontSize(14); doc.text(`${label} — Relatório`, 14, 15);
    doc.setFontSize(9);
    doc.text(`Qtd ${kpis.qtd} · Bruto ${BRL(kpis.bruto)} · Honor. ${BRL(kpis.hon)} · Líquido ${BRL(kpis.liquido)} · Recebido ${BRL(kpis.recebido)} · Pendente ${BRL(kpis.pendente)}`, 14, 22);
    autoTable(doc, {
      startY: 28,
      head: [["Cliente", "Processo", "Nº Doc", "Bruto", "Líquido", "Vencimento", "Pagamento", "Status"]],
      body: filtered.map((r) => [
        nomeCliente(r), r.processo_id ?? "—", r.numero_documento ?? "—",
        BRL(r.valor_bruto ?? r.valor), BRL(r.valor_liquido ?? r.valor),
        fmtDate(r.data_vencimento), fmtDate(r.data_pagamento), r.status,
      ]),
      styles: { fontSize: 7 },
    });
    doc.save(`${tab}-${new Date().toISOString().slice(0, 10)}.pdf`);
  }
  function exportarExcel() {
    const ws = XLSX.utils.json_to_sheet(filtered.map((r) => ({
      Cliente: nomeCliente(r), Processo: r.processo_id ?? "", "Nº Documento": r.numero_documento ?? "",
      Beneficiário: r.beneficiario ?? "", "Ente devedor": r.ente_devedor ?? "", Banco: r.banco ?? "",
      "Valor Bruto": Number(r.valor_bruto ?? r.valor ?? 0),
      "Honor. Contratuais": Number(r.honorarios_contratuais ?? 0),
      "Honor. Sucumbenciais": Number(r.honorarios_sucumbenciais ?? 0),
      "Valor Líquido": Number(r.valor_liquido ?? r.valor ?? 0),
      Vencimento: r.data_vencimento ?? "", Pagamento: r.data_pagamento ?? "",
      Status: r.status, Responsável: r.responsavel ?? "", Origem: r.origem ?? "",
    })));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, label);
    XLSX.writeFile(wb, `${tab}-${new Date().toISOString().slice(0, 10)}.xlsx`);
  }
  function exportarCSV() {
    const header = ["Cliente","Processo","Nº Documento","Bruto","Líquido","Vencimento","Pagamento","Status"];
    const rows = filtered.map((r) => [
      nomeCliente(r), r.processo_id ?? "", r.numero_documento ?? "",
      String(r.valor_bruto ?? r.valor ?? 0), String(r.valor_liquido ?? r.valor ?? 0),
      r.data_vencimento ?? "", r.data_pagamento ?? "", r.status,
    ]);
    const csv = [header, ...rows].map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(";")).join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `${tab}-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
    URL.revokeObjectURL(url);
  }

  const KpiCard = ({ title, value, color }: { title: string; value: string | number; color?: string }) => (
    <div className="rounded-xl border bg-card shadow-sm px-3 py-2.5 flex flex-col justify-center min-h-[68px]">
      <div className="text-[13px] font-medium text-muted-foreground truncate">{title}</div>
      <div className={`text-[22px] leading-tight font-semibold tracking-tight ${color ?? "text-foreground"}`}>{value}</div>
    </div>
  );

  return (
    <div className="space-y-4 text-[14px]">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        <KpiCard title="Quantidade" value={kpis.qtd} />
        <KpiCard title="Valor Bruto" value={BRL(kpis.bruto)} />
        <KpiCard title="Honorários" value={BRL(kpis.hon)} />
        <KpiCard title="Valor Líquido" value={BRL(kpis.liquido)} />
        <KpiCard title="Recebido" value={BRL(kpis.recebido)} color="text-emerald-600" />
        <KpiCard title="Pendente" value={BRL(kpis.pendente)} color="text-amber-600" />
      </div>

      <Card className="rounded-2xl shadow-sm">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input className="pl-8 h-9 text-[14px]" placeholder="Pesquisar cliente, processo, beneficiário…"
                value={filters.busca} onChange={(e) => setFilters({ ...filters, busca: e.target.value })} />
            </div>

            <Select value={filters.status} onValueChange={(v) => setFilters({ ...filters, status: v })}>
              <SelectTrigger className="w-[150px] h-9 text-[13px]"><SelectValue placeholder="Status" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos os status</SelectItem>
                {statusOptions.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
              </SelectContent>
            </Select>

            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" size="sm" className="h-9 text-[13px]">
                  <SlidersHorizontal className="h-4 w-4 mr-1.5" />
                  Filtros {activeFilterCount > 0 && <Badge variant="secondary" className="ml-1.5 h-5 px-1.5 text-[11px]">{activeFilterCount}</Badge>}
                </Button>
              </PopoverTrigger>
              <PopoverContent align="start" className="w-[360px] p-3 space-y-2.5">
                <div className="text-[13px] font-semibold mb-1">Filtros avançados</div>
                <Select value={filters.origem} onValueChange={(v) => setFilters({ ...filters, origem: v })}>
                  <SelectTrigger className="h-9 text-[13px]"><SelectValue placeholder="Origem" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todos">Todas origens</SelectItem>
                    {origens.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Input className="h-9 text-[13px]" placeholder="Responsável" value={filters.responsavel} onChange={(e) => setFilters({ ...filters, responsavel: e.target.value })} />
                <Input className="h-9 text-[13px]" placeholder="Banco" value={filters.banco} onChange={(e) => setFilters({ ...filters, banco: e.target.value })} />
                <Input className="h-9 text-[13px]" placeholder="Ente devedor" value={filters.ente_devedor} onChange={(e) => setFilters({ ...filters, ente_devedor: e.target.value })} />
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] text-muted-foreground">Data inicial</label>
                    <Input className="h-9 text-[13px]" type="date" value={filters.data_ini} onChange={(e) => setFilters({ ...filters, data_ini: e.target.value })} />
                  </div>
                  <div>
                    <label className="text-[11px] text-muted-foreground">Data final</label>
                    <Input className="h-9 text-[13px]" type="date" value={filters.data_fim} onChange={(e) => setFilters({ ...filters, data_fim: e.target.value })} />
                  </div>
                  <Input className="h-9 text-[13px]" type="number" placeholder="Valor mínimo" value={filters.valor_min} onChange={(e) => setFilters({ ...filters, valor_min: e.target.value })} />
                  <Input className="h-9 text-[13px]" type="number" placeholder="Valor máximo" value={filters.valor_max} onChange={(e) => setFilters({ ...filters, valor_max: e.target.value })} />
                </div>
                <label className="flex items-center gap-2 text-[13px] text-muted-foreground pt-1">
                  <input type="checkbox" checked={filters.incluir_excluidos}
                    onChange={(e) => setFilters({ ...filters, incluir_excluidos: e.target.checked })} />
                  <Archive className="h-3.5 w-3.5" /> Mostrar excluídos
                </label>
              </PopoverContent>
            </Popover>

            <Button variant="ghost" size="sm" className="h-9 text-[13px]" onClick={() => setFilters(emptyFilters)} disabled={activeFilterCount === 0}>
              <X className="h-3.5 w-3.5 mr-1" /> Limpar
            </Button>

            <div className="flex-1" />

            {canEdit && (
              <Button size="sm" className="h-9 text-[13px]" onClick={() => { setEditing(null); setFormOpen(true); }}>
                <Plus className="h-4 w-4 mr-1" /> Novo Registro
              </Button>
            )}
            {canExport && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" className="h-9 text-[13px]" disabled={!filtered.length}>
                    <Download className="h-4 w-4 mr-1.5" /> Exportar
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={exportarPDF}><FileText className="h-4 w-4 mr-2" /> Exportar PDF</DropdownMenuItem>
                  <DropdownMenuItem onClick={exportarExcel}><FileSpreadsheet className="h-4 w-4 mr-2" /> Exportar Excel</DropdownMenuItem>
                  <DropdownMenuItem onClick={exportarCSV}><FileDown className="h-4 w-4 mr-2" /> Exportar CSV</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}
            </div>
          ) : filtered.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">Nenhum {label.toLowerCase()} encontrado.</p>
          ) : (
            <>
              <div className="overflow-auto">
                <Table>
                  <TableHeader className="sticky top-0 bg-background z-10">
                    <TableRow>
                      <TableHead>Cliente</TableHead>
                      <TableHead>Processo</TableHead>
                      <TableHead>Nº Doc</TableHead>
                      <TableHead className="text-right">Bruto</TableHead>
                      <TableHead className="text-right">Líquido</TableHead>
                      <TableHead>Vencimento</TableHead>
                      <TableHead>Pagamento</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right sticky right-0 bg-background">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pageRows.map((r) => {
                      const st = (r.status || "").toLowerCase();
                      const isDeleted = !!r.deleted_at;
                      return (
                        <TableRow key={r.id} className={isDeleted ? "opacity-50" : ""}>
                          <TableCell className="font-medium">{nomeCliente(r)}{!(r.cliente_nome ?? "").toString().trim() && nomeCliente(r) !== "—" && <Badge variant="outline" className="ml-2 text-[10px] text-muted-foreground">da descrição</Badge>}{isDeleted && <Badge variant="outline" className="ml-2 text-[10px]">excluído</Badge>}</TableCell>
                          <TableCell className="text-xs">{r.processo_id ?? "—"}</TableCell>
                          <TableCell className="text-xs">{r.numero_documento ?? "—"}</TableCell>
                          <TableCell className="text-right font-mono">{BRL(r.valor_bruto ?? r.valor)}</TableCell>
                          <TableCell className="text-right font-mono">{BRL(r.valor_liquido ?? r.valor)}</TableCell>
                          <TableCell>{fmtDate(r.data_vencimento)}</TableCell>
                          <TableCell>{fmtDate(r.data_pagamento)}</TableCell>
                          <TableCell><Badge variant={STATUS_VARIANT[st] ?? "outline"}>{r.status}</Badge></TableCell>
                          <TableCell className="text-right sticky right-0 bg-background">
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon" className="h-7 w-7"><MoreVertical className="h-4 w-4" /></Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem onClick={() => setViewing(r)}><Eye className="h-3.5 w-3.5 mr-2" /> Visualizar</DropdownMenuItem>
                                {canEdit && !isDeleted && (
                                  <DropdownMenuItem onClick={() => { setEditing(r); setFormOpen(true); }}>
                                    <Pencil className="h-3.5 w-3.5 mr-2" /> Editar
                                  </DropdownMenuItem>
                                )}
                                {canEdit && !isDeleted && (
                                  <DropdownMenuItem onClick={() => duplicate.mutate(r)}>
                                    <Copy className="h-3.5 w-3.5 mr-2" /> Duplicar
                                  </DropdownMenuItem>
                                )}
                                {canEdit && !isDeleted && (
                                  <>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem onClick={() => alterarStatus.mutate({ row: r, status: "recebido" })}>Marcar como recebido</DropdownMenuItem>
                                    <DropdownMenuItem onClick={() => alterarStatus.mutate({ row: r, status: "pendente" })}>Marcar como pendente</DropdownMenuItem>
                                    <DropdownMenuItem onClick={() => alterarStatus.mutate({ row: r, status: "cancelado" })}>Marcar como cancelado</DropdownMenuItem>
                                  </>
                                )}
                                <DropdownMenuSeparator />
                                <DropdownMenuItem onClick={() => setHistoryId(r.id)}>
                                  <HistoryIcon className="h-3.5 w-3.5 mr-2" /> Ver histórico
                                </DropdownMenuItem>
                                {canDelete && isDeleted && (
                                  <DropdownMenuItem onClick={() => restore.mutate(r)}>
                                    <RotateCcw className="h-3.5 w-3.5 mr-2" /> Restaurar
                                  </DropdownMenuItem>
                                )}
                                {canDelete && !isDeleted && (
                                  <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => setDeleteTarget(r)}>
                                    <Trash2 className="h-3.5 w-3.5 mr-2" /> Excluir
                                  </DropdownMenuItem>
                                )}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 text-sm">
                <div className="text-muted-foreground">
                  Mostrando {page * pageSize + 1}–{Math.min((page + 1) * pageSize, filtered.length)} de {filtered.length} registros
                </div>
                <div className="flex items-center gap-2">
                  <Select value={String(pageSize)} onValueChange={(v) => setPageSize(Number(v))}>
                    <SelectTrigger className="w-24"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="20">20</SelectItem>
                      <SelectItem value="50">50</SelectItem>
                      <SelectItem value="100">100</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage((p) => Math.max(0, p - 1))}>Anterior</Button>
                  <span className="text-xs">{page + 1}/{pageCount}</span>
                  <Button variant="outline" size="sm" disabled={page + 1 >= pageCount} onClick={() => setPage((p) => p + 1)}>Próxima</Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <PrecatorioFormDialog open={formOpen} onOpenChange={setFormOpen} tipoDefault={tipo} registro={editing} />
      <HistoricoDialog open={!!historyId} onOpenChange={(v) => !v && setHistoryId(null)} registroId={historyId} />
      <VerRegistroDialog open={!!viewing} onOpenChange={(v) => !v && setViewing(null)} registro={viewing} />
      <AlertDialog open={!!deleteTarget} onOpenChange={(v) => !v && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Tem certeza que deseja excluir este registro?</AlertDialogTitle>
            <AlertDialogDescription>
              O registro será marcado como excluído e poderá ser restaurado depois pelo administrador.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => deleteTarget && softDelete.mutate(deleteTarget)}>Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

const LS_KEY = "fin.precatoriosRpv.ultimaAba";

const LS_FONTE = "fin.precatoriosRpv.fonte";
type Fonte = "planilha" | "interno";

const MENU: Array<{ key: TabKey; label: string; categoria: "PRECATORIO" | "RPV" | "ALVARA" }> = [
  { key: "precatorios", label: "Precatórios", categoria: "PRECATORIO" },
  { key: "rpv", label: "RPV", categoria: "RPV" },
  { key: "alvaras", label: "Alvarás", categoria: "ALVARA" },
];

export default function PrecatoriosRpv() {
  const [params, setParams] = useSearchParams();
  const initial = (params.get("tab") as TabKey | null) ?? (localStorage.getItem(LS_KEY) as TabKey | null) ?? "precatorios";
  const [tab, setTab] = useState<TabKey>(initial);
  const [fonte, setFonte] = useState<Fonte>(
    ((params.get("fonte") as Fonte | null) ?? (localStorage.getItem(LS_FONTE) as Fonte | null) ?? "planilha")
  );
  const { data: syncState } = useSheetSyncState();

  useEffect(() => {
    localStorage.setItem(LS_KEY, tab);
    localStorage.setItem(LS_FONTE, fonte);
    if (params.get("tab") !== tab || params.get("fonte") !== fonte) {
      const next = new URLSearchParams(params);
      next.set("tab", tab);
      next.set("fonte", fonte);
      setParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, fonte]);

  const atual = MENU.find((m) => m.key === tab) ?? MENU[0];
  const contagem = (syncState?.por_categoria ?? {}) as Record<string, number>;

  return (
    <ModulePage title="Precatórios, RPV e Alvarás" description="Gestão separada por categoria de recebimento" icon={Landmark}>
      <div className="flex flex-col lg:flex-row gap-4 min-w-0">
        {/* Menu vertical interno (desktop) */}
        <nav aria-label="Categorias de recebimento" className="hidden lg:block w-[210px] shrink-0">
          <Card className="rounded-2xl p-2 space-y-1">
            {MENU.map((m) => {
              const ativo = m.key === tab;
              return (
                <button
                  key={m.key}
                  onClick={() => setTab(m.key)}
                  aria-current={ativo ? "page" : undefined}
                  className={`w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-[14px] font-medium transition-colors ${
                    ativo
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  }`}
                >
                  <span>{m.label}</span>
                  {fonte === "planilha" && contagem[m.categoria] != null && (
                    <span className={`text-[11px] tabular-nums ${ativo ? "opacity-90" : "opacity-70"}`}>
                      {contagem[m.categoria]}
                    </span>
                  )}
                </button>
              );
            })}
          </Card>

          <div className="mt-3 px-1 space-y-1.5">
            <div className="text-[11px] font-medium text-muted-foreground uppercase tracking-wide">Fonte dos dados</div>
            <div className="rounded-xl border p-1 space-y-1">
              <button onClick={() => setFonte("planilha")}
                className={`w-full text-left rounded-lg px-2.5 py-1.5 text-[13px] ${fonte === "planilha" ? "bg-muted font-medium" : "text-muted-foreground hover:bg-muted/60"}`}>
                Planilha oficial
              </button>
              <button onClick={() => setFonte("interno")}
                className={`w-full text-left rounded-lg px-2.5 py-1.5 text-[13px] ${fonte === "interno" ? "bg-muted font-medium" : "text-muted-foreground hover:bg-muted/60"}`}>
                Registros internos
              </button>
            </div>
          </div>
        </nav>

        {/* Seletor compacto (tablet/mobile) */}
        <div className="lg:hidden space-y-2">
          <div className="grid grid-cols-3 gap-2">
            {MENU.map((m) => (
              <button key={m.key} onClick={() => setTab(m.key)}
                className={`rounded-xl border px-2 py-2 text-[13px] font-medium ${
                  m.key === tab ? "bg-primary text-primary-foreground border-primary" : "bg-card text-muted-foreground"
                }`}>
                {m.label}
              </button>
            ))}
          </div>
          <Select value={fonte} onValueChange={(v) => setFonte(v as Fonte)}>
            <SelectTrigger className="h-9 text-[13px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="planilha">Planilha oficial (Google Drive)</SelectItem>
              <SelectItem value="interno">Registros internos</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Conteúdo da categoria selecionada */}
        <div className="flex-1 min-w-0">
          {fonte === "planilha"
            ? <PrecatoriosSheetPanel categoria={atual.categoria} label={atual.label} />
            : <TabPanel tab={atual.key} />}
        </div>
      </div>
    </ModulePage>
  );
}

