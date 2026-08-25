// Painel de uma categoria (Precatórios / RPV / Alvarás) alimentado pela planilha oficial.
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
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Search, RefreshCw, SlidersHorizontal, X, AlertTriangle, Download, FileSpreadsheet, FileDown, Eye,
} from "lucide-react";
import * as XLSX from "xlsx";
import { toast } from "sonner";
import {
  CategoriaSheet, SheetRegistro, useSheetRegistros, useSheetSync, useSheetSyncState,
} from "@/hooks/usePrecatoriosSheet";
import { useFinancialAccess } from "@/hooks/useFinancialAccess";

const BRL = (v: number) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const fmtDate = (s?: string | null) => {
  if (!s) return "—";
  const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : s;
};
const fmtDateTime = (s?: string | null) =>
  s ? new Date(s).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";

const STATUS_LABEL: Record<string, string> = {
  recebido: "Recebido",
  pago: "Pago",
  pendente: "Pendente",
  aguardando_pagamento: "Aguardando pagamento",
  cancelado: "Cancelado",
};
const STATUS_CLASS: Record<string, string> = {
  recebido: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30",
  pago: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30",
  aguardando_pagamento: "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30",
  pendente: "bg-muted text-muted-foreground border-border",
  cancelado: "bg-destructive/15 text-destructive border-destructive/30",
};
const RECEBIDOS = new Set(["recebido", "pago"]);

const nome = (r: SheetRegistro) => r.beneficiario || r.cliente || "—";

interface Filtros {
  busca: string;
  status: string;
  aba: string;
  data_ini: string;
  data_fim: string;
}
const vazio: Filtros = { busca: "", status: "todos", aba: "todas", data_ini: "", data_fim: "" };

export default function PrecatoriosSheetPanel({
  categoria, label,
}: { categoria: CategoriaSheet; label: string }) {
  const { canExport } = useFinancialAccess();
  const { data = [], isLoading, isError, error, refetch } = useSheetRegistros(categoria);
  const { data: state } = useSheetSyncState();
  const sync = useSheetSync();

  const [f, setF] = useState<Filtros>(vazio);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(20);
  const [detalhe, setDetalhe] = useState<SheetRegistro | null>(null);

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
    for (const r of filtrados) {
      const b = Number(r.valor_bruto ?? 0);
      const h = Number(r.honorarios ?? 0);
      const l = Number(r.valor_liquido ?? (r.valor_bruto != null ? b - h : 0));
      if (r.valor_bruto != null || r.valor_liquido != null) comValor++;
      bruto += b; hon += h; liquido += l;
      if (RECEBIDOS.has(r.status)) recebido += l; else if (r.status !== "cancelado") pendente += l;
    }
    return { qtd: filtrados.length, bruto, hon, liquido, recebido, pendente, comValor };
  }, [filtrados]);

  const filtrosAtivos = [
    f.busca, f.status !== "todos" ? f.status : "", f.aba !== "todas" ? f.aba : "", f.data_ini, f.data_fim,
  ].filter(Boolean).length;

  const pageCount = Math.max(1, Math.ceil(filtrados.length / pageSize));
  const rows = filtrados.slice(page * pageSize, (page + 1) * pageSize);

  const linhasExport = () => filtrados.map((r) => ({
    Categoria: r.categoria,
    Aba: r.aba,
    "Cliente/Beneficiário": nome(r),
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
    Situação: r.situacao ?? "",
    Observações: r.observacoes ?? "",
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

  const KpiCard = ({ title, value, color, hint }: { title: string; value: string | number; color?: string; hint?: string }) => (
    <div className="rounded-xl border bg-card shadow-sm px-3 py-2.5 flex flex-col justify-center min-h-[68px]">
      <div className="text-[13px] font-medium text-muted-foreground truncate">{title}</div>
      <div className={`text-[20px] leading-tight font-semibold tracking-tight ${color ?? "text-foreground"}`}>{value}</div>
      {hint && <div className="text-[11px] text-muted-foreground">{hint}</div>}
    </div>
  );

  if (isError) {
    return (
      <Card className="rounded-2xl">
        <CardContent className="py-12 flex flex-col items-center gap-3 text-center">
          <AlertTriangle className="h-8 w-8 text-amber-500" />
          <div>
            <p className="font-medium">Não foi possível carregar os dados da planilha</p>
            <p className="text-sm text-muted-foreground mt-1">{(error as Error)?.message}</p>
          </div>
          <Button variant="outline" onClick={() => refetch()}>Tentar novamente</Button>
        </CardContent>
      </Card>
    );
  }

  const semValores = kpis.comValor === 0;

  return (
    <div className="space-y-4 text-[14px] min-w-0">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        <KpiCard title="Quantidade" value={isLoading ? "—" : kpis.qtd} />
        <KpiCard title="Valor Bruto" value={semValores ? "—" : BRL(kpis.bruto)} hint={semValores ? "sem valores na planilha" : undefined} />
        <KpiCard title="Honorários" value={semValores ? "—" : BRL(kpis.hon)} />
        <KpiCard title="Valor Líquido" value={semValores ? "—" : BRL(kpis.liquido)} />
        <KpiCard title="Recebido" value={semValores ? String(filtrados.filter((r) => RECEBIDOS.has(r.status)).length) : BRL(kpis.recebido)} color="text-emerald-600" hint={semValores ? "registros" : undefined} />
        <KpiCard title="Pendente" value={semValores ? String(filtrados.filter((r) => !RECEBIDOS.has(r.status) && r.status !== "cancelado").length) : BRL(kpis.pendente)} color="text-amber-600" hint={semValores ? "registros" : undefined} />
      </div>

      <Card className="rounded-2xl shadow-sm">
        <CardHeader className="pb-3 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px] max-w-md">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input className="pl-8 h-9 text-[14px]" placeholder="Pesquisar cliente, beneficiário, processo ou documento…"
                value={f.busca} onChange={(e) => { setF({ ...f, busca: e.target.value }); setPage(0); }} />
            </div>

            <Select value={f.status} onValueChange={(v) => { setF({ ...f, status: v }); setPage(0); }}>
              <SelectTrigger className="w-[190px] h-9 text-[13px]"><SelectValue placeholder="Status" /></SelectTrigger>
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
                  <label className="text-[11px] text-muted-foreground">Aba de origem (situação)</label>
                  <Select value={f.aba} onValueChange={(v) => { setF({ ...f, aba: v }); setPage(0); }}>
                    <SelectTrigger className="h-9 text-[13px]"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="todas">Todas as abas</SelectItem>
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

            <Button size="sm" className="h-9 text-[13px]" disabled={sync.isPending}
              onClick={() => sync.mutate(undefined, { onSuccess: () => setPage(0), onError: () => toast.error("Google Drive indisponível. Tente novamente em instantes.") })}>
              <RefreshCw className={`h-4 w-4 mr-1.5 ${sync.isPending ? "animate-spin" : ""}`} />
              {sync.isPending ? "Atualizando…" : "Atualizar dados"}
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-muted-foreground">
            <span>Fonte oficial: planilha do Google Drive{state?.file_name ? ` — ${state.file_name}` : ""}</span>
            <span>·</span>
            <span>Última atualização: {fmtDateTime(state?.last_sync_at)}</span>
            {state?.ultimo_erro && (
              <span className="text-destructive">· Último erro: {state.ultimo_erro}</span>
            )}
          </div>
        </CardHeader>

        <CardContent>
          {isLoading ? (
            <div className="space-y-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
          ) : filtrados.length === 0 ? (
            <div className="text-center py-10 space-y-3">
              <p className="text-muted-foreground">Nenhum registro de {label.toLowerCase()} encontrado na planilha.</p>
              <Button variant="outline" size="sm" onClick={() => sync.mutate()} disabled={sync.isPending}>
                <RefreshCw className={`h-4 w-4 mr-1.5 ${sync.isPending ? "animate-spin" : ""}`} /> Atualizar dados
              </Button>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader className="sticky top-0 bg-background z-10">
                    <TableRow>
                      <TableHead>Cliente / Beneficiário</TableHead>
                      <TableHead>Processo</TableHead>
                      <TableHead>Nº Documento</TableHead>
                      <TableHead className="text-right">Bruto</TableHead>
                      <TableHead className="text-right">Honorários</TableHead>
                      <TableHead className="text-right">Líquido</TableHead>
                      <TableHead>Vencimento</TableHead>
                      <TableHead>Pagamento</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell className="font-medium max-w-[240px] truncate" title={nome(r)}>{nome(r)}</TableCell>
                        <TableCell className="text-xs whitespace-nowrap">{r.numero_processo ?? "—"}</TableCell>
                        <TableCell className="text-xs">{r.numero_documento ?? "—"}</TableCell>
                        <TableCell className="text-right font-mono text-xs">{r.valor_bruto != null ? BRL(r.valor_bruto) : "—"}</TableCell>
                        <TableCell className="text-right font-mono text-xs">{r.honorarios != null ? BRL(r.honorarios) : "—"}</TableCell>
                        <TableCell className="text-right font-mono text-xs">{r.valor_liquido != null ? BRL(r.valor_liquido) : "—"}</TableCell>
                        <TableCell className="whitespace-nowrap">{fmtDate(r.data_vencimento)}</TableCell>
                        <TableCell className="text-xs max-w-[160px] truncate" title={r.data_pagamento_texto ?? ""}>
                          {r.data_pagamento ? fmtDate(r.data_pagamento) : (r.data_pagamento_texto ?? "—")}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className={STATUS_CLASS[r.status] ?? ""}>{STATUS_LABEL[r.status] ?? r.status}</Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setDetalhe(r)} title="Visualizar">
                            <Eye className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 text-sm">
                <div className="text-muted-foreground">
                  Mostrando {page * pageSize + 1}–{Math.min((page + 1) * pageSize, filtrados.length)} de {filtrados.length} registros
                </div>
                <div className="flex items-center gap-2">
                  <Select value={String(pageSize)} onValueChange={(v) => { setPageSize(Number(v)); setPage(0); }}>
                    <SelectTrigger className="w-24 h-9"><SelectValue /></SelectTrigger>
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

      <Dialog open={!!detalhe} onOpenChange={(v) => !v && setDetalhe(null)}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Detalhes do registro</DialogTitle></DialogHeader>
          {detalhe && (
            <dl className="text-sm divide-y">
              {([
                ["Categoria", detalhe.categoria],
                ["Aba de origem", detalhe.aba.trim()],
                ["Linha na planilha", detalhe.linha],
                ["Cliente / Beneficiário", nome(detalhe)],
                ["Processo", detalhe.numero_processo],
                ["Nº documento", detalhe.numero_documento],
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
    </div>
  );
}
