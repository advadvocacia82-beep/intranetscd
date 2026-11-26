// Painel de uma categoria (Precatórios / RPV / Alvarás).
// Fonte: Google Sheets → sincronização → Supabase → tela. Edições da intranet
// ficam em `overrides` e são preservadas em novas sincronizações.
import { useMemo, useState } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Search, RefreshCw, SlidersHorizontal, X, AlertTriangle, Download, FileSpreadsheet, FileDown,
  Eye, Pencil, Trash2, MoreVertical, Hash, Wallet, Scale, Banknote, CheckCircle2, Clock,
  Sheet as SheetIcon, PenLine, Plus,
} from "lucide-react";
import * as XLSX from "xlsx";
import {
  CategoriaSheet, SheetRegistro, useSheetDelete, useSheetRegistros, useSheetSync, useSheetSyncState,
} from "@/hooks/usePrecatoriosSheet";
import { useFinancialAccess } from "@/hooks/useFinancialAccess";
import PrecatorioSheetEditDialog from "./PrecatorioSheetEditDialog";
import PrecatorioManualDialog from "./PrecatorioManualDialog";

const BRL = (v: number) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const fmtDate = (s?: string | null) => {
  if (!s) return "—";
  const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : s;
};
const fmtDateTime = (s?: string | null) =>
  s ? new Date(s).toLocaleDateString("pt-BR") + " às " + new Date(s).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : "—";

const STATUS_LABEL: Record<string, string> = {
  recebido: "Recebido",
  pago: "Pago",
  pendente: "Pendente",
  aguardando_pagamento: "Aguardando pagamento",
  aguardando_expedicao: "Aguardando expedição",
  expedido: "Expedido",
  disponivel_saque: "Disponível para saque",
  cancelado: "Cancelado",
};
const STATUS_CLASS: Record<string, string> = {
  recebido: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30",
  pago: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30",
  aguardando_pagamento: "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30",
  aguardando_expedicao: "bg-muted text-muted-foreground border-border",
  expedido: "bg-sky-500/15 text-sky-700 dark:text-sky-400 border-sky-500/30",
  disponivel_saque: "bg-blue-500/15 text-blue-700 dark:text-blue-400 border-blue-500/30",
  pendente: "bg-muted text-muted-foreground border-border",
  cancelado: "bg-destructive/15 text-destructive border-destructive/30",
};
const RECEBIDOS = new Set(["recebido", "pago"]);

const clienteNaoIdentificado = (r: SheetRegistro) =>
  r.client_name_source === "unidentified" || (!r.cliente && !r.beneficiario);
const nome = (r: SheetRegistro) => r.cliente || r.beneficiario || "Cliente não identificado";
const origemCliente = (source?: SheetRegistro["client_name_source"]) => {
  const map: Record<string, string> = {
    manual: "Editado manualmente",
    sheet: "Planilha",
    beneficiario: "Beneficiário/Credor",
    advbox_lawsuit: "Processo ADVBox",
    advbox_client: "Cadastro ADVBox",
    processos: "Processos da intranet",
    fin_lancamento: "Financeiro",
    crm_cliente: "Cadastro CRM",
    portal_cliente: "Portal do Cliente",
    asaas_customer: "Cadastro Asaas",
    asaas_charge: "Cobrança Asaas",
    precat_related: "Precatório/RPV/Alvará relacionado",
    cpf_cnpj: "CPF/CNPJ",
    unidentified: "Cliente não identificado",
  };
  return source ? (map[source] ?? "Busca automática") : "Busca automática";
};

interface Filtros { busca: string; status: string; aba: string; data_ini: string; data_fim: string }
const vazio: Filtros = { busca: "", status: "todos", aba: "todas", data_ini: "", data_fim: "" };

export default function PrecatoriosSheetPanel({
  categoria, label,
}: { categoria: CategoriaSheet; label: string }) {
  const { canExport, canEdit, canDelete } = useFinancialAccess();
  const { data = [], isLoading, isError, error, refetch } = useSheetRegistros(categoria);
  const { data: state } = useSheetSyncState();
  const sync = useSheetSync();
  const remover = useSheetDelete();

  const [f, setF] = useState<Filtros>(vazio);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(20);
  const [detalhe, setDetalhe] = useState<SheetRegistro | null>(null);
  const [editar, setEditar] = useState<SheetRegistro | null>(null);
  const [excluir, setExcluir] = useState<SheetRegistro | null>(null);
  const [manual, setManual] = useState(false);

  const abas = useMemo(() => [...new Set(data.map((r) => r.aba))].sort(), [data]);
  const statusList = useMemo(() => [...new Set(data.map((r) => r.status))].sort(), [data]);

  const filtrados = useMemo(() => {
    let list = data;
    const q = f.busca.trim().toLowerCase();
    if (q) {
      list = list.filter((r) =>
        [r.beneficiario, r.cliente, r.numero_processo, r.numero_documento, r.cpf]
          .some((s) => (s || "").toString().toLowerCase().includes(q)));
    }
    if (f.status !== "todos") list = list.filter((r) => r.status === f.status);
    if (f.aba !== "todas") list = list.filter((r) => r.aba === f.aba);
    if (f.data_ini || f.data_fim) {
      list = list.filter((r) => {
        const d = r.data_pagamento || r.data_vencimento;
        if (!d) return false;
        if (f.data_ini && d < f.data_ini) return false;
        if (f.data_fim && d > f.data_fim) return false;
        return true;
      });
    }
    return list;
  }, [data, f]);

  const kpis = useMemo(() => {
    let bruto = 0, hon = 0, liquido = 0, recebido = 0, pendente = 0, comValor = 0;
    let qtdRecebido = 0, qtdPendente = 0;
    let qtdAtivos = 0;
    for (const r of filtrados) {
      if (r.status === "cancelado") continue; // cancelado não é crédito: fora de Quantidade, Bruto, Honorários, Líquido, Recebido e Pendente
      qtdAtivos++;
      const b = Number(r.valor_bruto ?? 0);
      const h = Number(r.honorarios ?? 0);
      const l = Number(r.valor_liquido ?? (r.valor_bruto != null ? b - h : 0));
      if (r.valor_bruto != null || r.valor_liquido != null) comValor++;
      bruto += b; hon += h; liquido += l;
      if (RECEBIDOS.has(r.status)) { recebido += l; qtdRecebido++; }
      else if (r.status !== "cancelado") { pendente += l; qtdPendente++; }
    }
    return { qtd: qtdAtivos, bruto, hon, liquido, recebido, pendente, comValor, qtdRecebido, qtdPendente };
  }, [filtrados]);

  const filtrosAtivos = [
    f.busca, f.status !== "todos" ? f.status : "", f.aba !== "todas" ? f.aba : "", f.data_ini, f.data_fim,
  ].filter(Boolean).length;

  const pageCount = Math.max(1, Math.ceil(filtrados.length / pageSize));
  const rows = filtrados.slice(page * pageSize, (page + 1) * pageSize);

  const linhasExport = () => filtrados.map((r) => ({
    Categoria: r.categoria,
    Aba: r.aba,
    Cliente: r.cliente ?? "",
    Beneficiário: r.beneficiario ?? "",
    Processo: r.numero_processo ?? "",
    "Nº Documento": r.numero_documento ?? "",
    CPF: r.cpf ?? "",
    "Órgão julgador": r.orgao_julgador ?? "",
    "Tipo/Benefício": r.tipo_beneficio ?? "",
    "Valor Bruto": r.valor_bruto ?? "",
    Honorários: r.honorarios ?? "",
    "Valor Líquido": r.valor_liquido ?? "",
    Vencimento: r.data_vencimento ?? "",
    Pagamento: r.data_pagamento ?? r.data_pagamento_texto ?? "",
    Status: STATUS_LABEL[r.status] ?? r.status,
    "Origem do cliente": origemCliente(r.client_name_source),
    "Auditoria da identificação": r.client_name_resolution_reason ?? "",
    Situação: r.situacao ?? "",
    Observações: r.observacoes ?? "",
    "Editado na intranet": r.editado ? "Sim" : "Não",
  }));

  function exportarExcel() {
    const ws = XLSX.utils.json_to_sheet(linhasExport());
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, label.slice(0, 28));
    XLSX.writeFile(wb, `${categoria.toLowerCase()}-${new Date().toISOString().slice(0, 10)}.xlsx`);
  }
  function exportarCSV() {
    const linhas = linhasExport();
    if (!linhas.length) return;
    const head = Object.keys(linhas[0]);
    const csv = [head, ...linhas.map((l) => head.map((k) => (l as any)[k]))]
      .map((l) => l.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(";")).join("\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url; a.download = `${categoria.toLowerCase()}-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
    URL.revokeObjectURL(url);
  }

  const semValores = kpis.comValor === 0;

  const KpiCard = ({
    title, value, hint, icon: Icon, tone,
  }: { title: string; value: string | number; hint?: string; icon: any; tone?: "green" | "amber" | "primary" }) => (
    <div className="group rounded-2xl border bg-card px-4 py-3.5 shadow-sm hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between gap-2">
        <span className="text-[12px] font-medium uppercase tracking-wide text-muted-foreground leading-tight">{title}</span>
        <span className={`shrink-0 rounded-lg p-1.5 ${
          tone === "green" ? "bg-emerald-500/10 text-emerald-600"
          : tone === "amber" ? "bg-amber-500/10 text-amber-600"
          : "bg-primary/10 text-primary"}`}>
          <Icon className="h-4 w-4" />
        </span>
      </div>
      <div className={`mt-2 text-[22px] leading-none font-semibold tracking-tight tabular-nums ${
        tone === "green" ? "text-emerald-600" : tone === "amber" ? "text-amber-600" : "text-foreground"}`}>
        {value}
      </div>
      {hint && <div className="mt-1 text-[11px] text-muted-foreground">{hint}</div>}
    </div>
  );

  if (isError) {
    return (
      <Card className="rounded-2xl">
        <CardContent className="py-12 flex flex-col items-center gap-3 text-center">
          <AlertTriangle className="h-8 w-8 text-amber-500" />
          <div>
            <p className="font-medium">Não foi possível carregar os dados</p>
            <p className="text-sm text-muted-foreground mt-1">{(error as Error)?.message}</p>
          </div>
          <Button variant="outline" onClick={() => refetch()}>Tentar novamente</Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4 text-[14px] min-w-0">
      {/* Fonte discreta + atualizar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-muted-foreground">
          <SheetIcon className="h-3.5 w-3.5" />
          <span>Fonte: CLIENTES.csv + PROCESSOS.csv{state?.file_name ? ` · ${state.file_name}` : ""}</span>
          <span className="opacity-40">|</span>
          <span>Última sincronização: {fmtDateTime(state?.last_sync_at)}</span>
          {state?.ultimo_erro && <span className="text-destructive">| Último erro: {state.ultimo_erro}</span>}
        </div>
        <Button size="sm" variant="outline" className="h-8 text-[13px]" disabled={sync.isPending}
          onClick={() => sync.mutate(undefined, { onSuccess: () => setPage(0) })}>
          <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${sync.isPending ? "animate-spin" : ""}`} />
          {sync.isPending ? "Atualizando…" : "Atualizar dados"}
        </Button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
        <KpiCard title="Quantidade" value={isLoading ? "—" : kpis.qtd} icon={Hash} hint="registros" />
        <KpiCard title="Valor Bruto" value={semValores ? "—" : BRL(kpis.bruto)} icon={Wallet}
          hint={semValores ? "sem valores na planilha" : undefined} />
        <KpiCard title="Honorários" value={semValores ? "—" : BRL(kpis.hon)} icon={Scale} />
        <KpiCard title="Valor Líquido" value={semValores ? "—" : BRL(kpis.liquido)} icon={Banknote} />
        <KpiCard title="Recebido" tone="green" icon={CheckCircle2}
          value={semValores ? kpis.qtdRecebido : BRL(kpis.recebido)}
          hint={semValores ? "registros recebidos" : `${kpis.qtdRecebido} registros`} />
        <KpiCard title="Pendente" tone="amber" icon={Clock}
          value={semValores ? kpis.qtdPendente : BRL(kpis.pendente)}
          hint={semValores ? "registros pendentes" : `${kpis.qtdPendente} registros`} />
      </div>

      <Card className="rounded-2xl shadow-sm overflow-hidden">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[210px] max-w-md">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input className="pl-8 h-9 text-[14px]" placeholder="Pesquisar cliente, beneficiário, processo ou documento…"
                value={f.busca} onChange={(e) => { setF({ ...f, busca: e.target.value }); setPage(0); }} />
            </div>

            <Select value={f.status} onValueChange={(v) => { setF({ ...f, status: v }); setPage(0); }}>
              <SelectTrigger className="w-[185px] h-9 text-[13px]"><SelectValue placeholder="Status" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos os status</SelectItem>
                {statusList.map((s) => <SelectItem key={s} value={s}>{STATUS_LABEL[s] ?? s}</SelectItem>)}
              </SelectContent>
            </Select>

            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" size="sm" className="h-9 text-[13px]">
                  <SlidersHorizontal className="h-4 w-4 mr-1.5" /> Filtros
                  {filtrosAtivos > 0 && <Badge variant="secondary" className="ml-1.5 h-5 px-1.5 text-[11px]">{filtrosAtivos}</Badge>}
                </Button>
              </PopoverTrigger>
              <PopoverContent align="start" className="w-[320px] p-3 space-y-2.5">
                <div className="text-[13px] font-semibold">Filtros avançados</div>
                <div>
                  <label className="text-[11px] text-muted-foreground">Situação (aba de origem)</label>
                  <Select value={f.aba} onValueChange={(v) => { setF({ ...f, aba: v }); setPage(0); }}>
                    <SelectTrigger className="h-9 text-[13px]"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="todas">Todas as situações</SelectItem>
                      {abas.map((a) => <SelectItem key={a} value={a}>{a.trim()}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] text-muted-foreground">Período de</label>
                    <Input className="h-9 text-[13px]" type="date" value={f.data_ini} onChange={(e) => setF({ ...f, data_ini: e.target.value })} />
                  </div>
                  <div>
                    <label className="text-[11px] text-muted-foreground">até</label>
                    <Input className="h-9 text-[13px]" type="date" value={f.data_fim} onChange={(e) => setF({ ...f, data_fim: e.target.value })} />
                  </div>
                </div>
              </PopoverContent>
            </Popover>

            <Button variant="ghost" size="sm" className="h-9 text-[13px]" disabled={!filtrosAtivos} onClick={() => setF(vazio)}>
              <X className="h-3.5 w-3.5 mr-1" /> Limpar
            </Button>

            <div className="flex-1" />

            {canEdit && (
              <Button size="sm" className="h-9 text-[13px]" onClick={() => setManual(true)}>
                <Plus className="h-4 w-4 mr-1.5" /> Lançamento Manual
              </Button>
            )}

            {canExport && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" className="h-9 text-[13px]" disabled={!filtrados.length}>
                    <Download className="h-4 w-4 mr-1.5" /> Exportar
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={exportarExcel}><FileSpreadsheet className="h-4 w-4 mr-2" /> Exportar Excel</DropdownMenuItem>
                  <DropdownMenuItem onClick={exportarCSV}><FileDown className="h-4 w-4 mr-2" /> Exportar CSV</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-4 space-y-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-11 w-full" />)}</div>
          ) : filtrados.length === 0 ? (
            <div className="text-center py-12 px-4 space-y-3">
              <p className="text-muted-foreground">
                {data.length === 0
                  ? `Nenhum registro de ${label.toLowerCase()} sincronizado ainda.`
                  : "Nenhum registro encontrado com os filtros aplicados."}
              </p>
              {data.length === 0 ? (
                <Button variant="outline" size="sm" onClick={() => sync.mutate()} disabled={sync.isPending}>
                  <RefreshCw className={`h-4 w-4 mr-1.5 ${sync.isPending ? "animate-spin" : ""}`} /> Atualizar dados
                </Button>
              ) : (
                <Button variant="outline" size="sm" onClick={() => setF(vazio)}>Limpar filtros</Button>
              )}
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/60 hover:bg-muted/60">
                      <TableHead className="h-11 text-[12px] font-semibold uppercase tracking-wide text-muted-foreground">Cliente</TableHead>
                      <TableHead className="h-11 text-[12px] font-semibold uppercase tracking-wide text-muted-foreground">Processo</TableHead>
                      <TableHead className="h-11 text-[12px] font-semibold uppercase tracking-wide text-muted-foreground">Documento</TableHead>
                      <TableHead className="h-11 text-right text-[12px] font-semibold uppercase tracking-wide text-muted-foreground">Bruto</TableHead>
                      <TableHead className="h-11 text-right text-[12px] font-semibold uppercase tracking-wide text-muted-foreground">Honorários</TableHead>
                      <TableHead className="h-11 text-right text-[12px] font-semibold uppercase tracking-wide text-muted-foreground">Líquido</TableHead>
                      <TableHead className="h-11 text-[12px] font-semibold uppercase tracking-wide text-muted-foreground">Vencimento</TableHead>
                      <TableHead className="h-11 text-[12px] font-semibold uppercase tracking-wide text-muted-foreground">Pagamento</TableHead>
                      <TableHead className="h-11 text-[12px] font-semibold uppercase tracking-wide text-muted-foreground">Status</TableHead>
                      <TableHead className="h-11 w-[60px] text-right text-[12px] font-semibold uppercase tracking-wide text-muted-foreground">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((r) => (
                      <TableRow key={r.id} className="h-[52px] hover:bg-muted/40 transition-colors">
                        <TableCell className="max-w-[260px]">
                          <div className="flex items-center gap-1.5">
                            {clienteNaoIdentificado(r) ? (
                              <Badge variant="outline" className="shrink-0 border-destructive/30 bg-destructive/10 text-destructive text-[11px]">
                                Cliente não identificado
                              </Badge>
                            ) : (
                              <span className="font-medium text-foreground truncate" title={nome(r)}>{nome(r)}</span>
                            )}
                            {r.editado && (
                              <span title="Editado na intranet" className="shrink-0 inline-flex">
                                <PenLine className="h-3 w-3 text-primary" />
                              </span>
                            )}
                            {r.origem === "manual" && (
                              <Badge variant="outline" className="shrink-0 text-[10px] font-normal text-muted-foreground">
                                Manual
                              </Badge>
                            )}
                          </div>
                          {r.beneficiario && r.cliente && r.beneficiario !== r.cliente && (
                            <div className="text-[11px] text-muted-foreground truncate" title={r.beneficiario}>
                              Benef.: {r.beneficiario}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="text-[12px] whitespace-nowrap">{r.numero_processo ?? "—"}</TableCell>
                        <TableCell className="text-[12px] max-w-[120px] truncate" title={r.numero_documento ?? ""}>{r.numero_documento ?? "—"}</TableCell>
                        <TableCell className="text-right font-mono text-[12px] tabular-nums">{r.valor_bruto != null ? BRL(r.valor_bruto) : "—"}</TableCell>
                        <TableCell className="text-right font-mono text-[12px] tabular-nums">{r.honorarios != null ? BRL(r.honorarios) : "—"}</TableCell>
                        <TableCell className="text-right font-mono text-[12px] tabular-nums font-medium">{r.valor_liquido != null ? BRL(r.valor_liquido) : "—"}</TableCell>
                        <TableCell className="text-[12px] whitespace-nowrap">{fmtDate(r.data_vencimento)}</TableCell>
                        <TableCell className="text-[12px] max-w-[150px] truncate" title={r.data_pagamento_texto ?? ""}>
                          {r.data_pagamento ? fmtDate(r.data_pagamento) : (r.data_pagamento_texto ?? "—")}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className={`text-[11px] font-medium ${STATUS_CLASS[r.status] ?? ""}`}>
                            {STATUS_LABEL[r.status] ?? r.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Ações do registro">
                                <MoreVertical className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-44">
                              {canEdit && (
                                <DropdownMenuItem onClick={() => setEditar(r)}>
                                  <Pencil className="h-4 w-4 mr-2" /> Editar
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuItem onClick={() => setDetalhe(r)}>
                                <Eye className="h-4 w-4 mr-2" /> Visualizar detalhes
                              </DropdownMenuItem>
                              {canDelete && (
                                <>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => setExcluir(r)}>
                                    <Trash2 className="h-4 w-4 mr-2" /> Excluir
                                  </DropdownMenuItem>
                                </>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-t text-sm">
                <div className="text-muted-foreground text-[13px]">
                  Mostrando {page * pageSize + 1}–{Math.min((page + 1) * pageSize, filtrados.length)} de {filtrados.length} registros
                </div>
                <div className="flex items-center gap-2">
                  <Select value={String(pageSize)} onValueChange={(v) => { setPageSize(Number(v)); setPage(0); }}>
                    <SelectTrigger className="w-[84px] h-9 text-[13px]"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="20">20</SelectItem>
                      <SelectItem value="50">50</SelectItem>
                      <SelectItem value="100">100</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage((p) => Math.max(0, p - 1))}>Anterior</Button>
                  <span className="text-xs tabular-nums">{page + 1}/{pageCount}</span>
                  <Button variant="outline" size="sm" disabled={page + 1 >= pageCount} onClick={() => setPage((p) => p + 1)}>Próxima</Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Detalhes */}
      <Dialog open={!!detalhe} onOpenChange={(v) => !v && setDetalhe(null)}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Detalhes do registro</DialogTitle></DialogHeader>
          {detalhe && (
            <dl className="text-sm divide-y">
              {([
                ["Cliente", detalhe.cliente],
                ["Beneficiário", detalhe.beneficiario],
                ["Origem do cliente", origemCliente(detalhe.client_name_source)],
                ["Auditoria da identificação", detalhe.client_name_resolution_reason],
                ["Processo", detalhe.numero_processo],
                ["Categoria", detalhe.categoria === "PRECATORIO" ? "Precatório" : detalhe.categoria === "RPV" ? "RPV" : "Alvará"],
                ["Documento", detalhe.numero_documento],
                ["CPF", detalhe.cpf],
                ["Órgão julgador", detalhe.orgao_julgador],
                ["Tipo / benefício", detalhe.tipo_beneficio],
                ["Valor bruto", detalhe.valor_bruto != null ? BRL(detalhe.valor_bruto) : null],
                ["Honorários", detalhe.honorarios != null ? BRL(detalhe.honorarios) : null],
                ["Valor líquido", detalhe.valor_liquido != null ? BRL(detalhe.valor_liquido) : null],
                ["Vencimento", detalhe.data_vencimento ? fmtDate(detalhe.data_vencimento) : null],
                ["Pagamento", detalhe.data_pagamento ? fmtDate(detalhe.data_pagamento) : detalhe.data_pagamento_texto],
                ["Status", STATUS_LABEL[detalhe.status] ?? detalhe.status],
                ["Situação (planilha)", detalhe.situacao],
                ["Observações", detalhe.observacoes],
                ["Dados bancários", detalhe.dados_bancarios],
                ["Chave PIX", detalhe.chave_pix],
                ["Origem", detalhe.origem === "manual" ? "Manual (lançado na intranet)" : "Automático (planilha)"],
                ["Tribunal", detalhe.tribunal],
                ["Vara", detalhe.vara],
                ["Honorários contratuais", detalhe.honorarios_contratuais != null ? BRL(detalhe.honorarios_contratuais) : null],
                ["Honorários sucumbenciais", detalhe.honorarios_sucumbenciais != null ? BRL(detalhe.honorarios_sucumbenciais) : null],
                ["Percentual de honorários", detalhe.percentual_honorarios != null ? `${detalhe.percentual_honorarios}%` : null],
                ["Data de expedição", detalhe.data_expedicao ? fmtDate(detalhe.data_expedicao) : null],
                ["Forma de recebimento", detalhe.forma_recebimento],
                ["Telefone", detalhe.telefone],
                ["Origem do dado", detalhe.origem === "manual" ? "Lançamento manual da intranet" : `Google Sheets · ${detalhe.aba.trim()}${detalhe.linha ? ` (linha ${detalhe.linha})` : ""}${detalhe.editado ? " · editado na intranet" : ""}`],
                ["Última atualização", detalhe.edited_at ? fmtDateTime(detalhe.edited_at) : fmtDateTime(detalhe.synced_at)],
              ] as Array<[string, any]>).map(([k, v]) => (
                <div key={k} className="grid grid-cols-3 py-1.5 gap-2">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="col-span-2 font-medium break-words">{v || "—"}</dd>
                </div>
              ))}
            </dl>
          )}
        </DialogContent>
      </Dialog>

      {/* Lançamento manual */}
      <PrecatorioManualDialog open={manual} onOpenChange={setManual} categoriaPadrao={categoria} />

      {/* Edição */}
      <PrecatorioSheetEditDialog
        registro={editar}
        open={!!editar}
        onOpenChange={(v) => !v && setEditar(null)}
      />

      {/* Exclusão */}
      <AlertDialog open={!!excluir} onOpenChange={(v) => !v && setExcluir(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir registro?</AlertDialogTitle>
            <AlertDialogDescription>
              O registro de <strong>{excluir ? nome(excluir) : ""}</strong> deixará de aparecer na intranet.
              O histórico é preservado e a linha original permanece na planilha.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => { if (excluir) remover.mutate(excluir.id); setExcluir(null); }}>
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
