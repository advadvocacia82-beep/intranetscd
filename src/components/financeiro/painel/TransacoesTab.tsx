// Aba "Transações" — listagem consolidada (local + advbox + asaas) sem duplicação.
// Usa fin_lancamentos como fonte unificada + enriquecimento via asaas_charges.

import { useMemo, useState } from "react";
import { RefreshCw, Loader2, ExternalLink, CreditCard, QrCode } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Card, CardContent } from "@/components/ui/card";
import {
  useSyncAdvboxTransactions,
  useSyncAdvboxCadastros,
} from "@/hooks/useAdvboxCache";
import { usePainelAdvboxData } from "@/hooks/usePainelAdvboxData";
import { useCustomerNameMaps } from "@/hooks/useCustomerNameMaps";
import { resolveNomeExibicaoLancamento } from "@/lib/customer-name";
import {
  computeRange,
  filtrarLancamentos,
  calcTotais,
  getConsolidationDiagnostics,
  type DateField,
  type Periodo,
} from "./consolidarLancamentos";
import { STATUS_META } from "./statusLancamento";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

const BRL = (v: number) =>
  Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

function fmtDate(s?: string | null) {
  if (!s) return "—";
  const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  return String(s);
}

function fmtCompetencia(s?: string | null) {
  if (!s) return "—";
  const m = String(s).match(/^(\d{4})-(\d{2})/);
  if (m) return `${m[2]}/${m[1]}`;
  return String(s);
}

const ORIGEM_CLS: Record<string, string> = {
  local: "bg-secondary text-secondary-foreground",
  advbox: "bg-primary/15 text-primary border-primary/30",
  asaas: "bg-accent text-accent-foreground",
  manual: "bg-secondary text-secondary-foreground",
  "local+advbox": "bg-primary/15 text-primary border-primary/30",
  "local+asaas": "bg-accent text-accent-foreground",
  "advbox+asaas": "bg-primary/15 text-primary border-primary/30",
};

export default function TransacoesTab() {
  const { data: allRows = [], isLoading, refetch } = usePainelAdvboxData();
  const {
    asaasMap, asaasChargeMap, advboxMap, advboxLawsuitMap, processosLocaisMap,
    advboxTransactionMap, centroCustoMap, contaMap, isLoading: nomesLoading,
  } = useCustomerNameMaps();

  const allRowsEnriched = useMemo(() => allRows.map((r) => ({
    ...r,
    cliente_nome: resolveNomeExibicaoLancamento({
      saved: r.cliente_nome,
      cliente: (r as any).cliente,
      customerName: (r as any).customer_name,
      personName: (r as any).person_name,
      nomeCliente: (r as any).nome_cliente,
      pagadorNome: (r as any).pagador_nome,
      responsavelNome: (r as any).responsavel_nome,
      contraparte: (r as any).contraparte,
      funcionarioNome: r.funcionario_nome,
      asaasCustomerId: r.asaas_customer_id,
      asaasChargeId: r.asaas_charge_id,
      advboxCustomerId: r.cliente_advbox_id ?? r.advbox_customer_id,
      advboxTransactionId: r.advbox_transaction_id,
      lawsuitAdvboxId: r.lawsuit_advbox_id,
      processoId: r.processo_id,
      tipo: r.tipo,
      categoria: r.categoria,
      descricao: r.descricao,
      centroCustoId: (r as any).centro_custo_id,
      contaId: (r as any).conta_origem_id,
      asaasCustomerNames: asaasMap,
      asaasChargeNames: asaasChargeMap,
      advboxCustomerNames: advboxMap,
      advboxTransactionNames: advboxTransactionMap,
      advboxLawsuitNames: advboxLawsuitMap,
      processosLocaisNames: processosLocaisMap,
      centroCustoNames: centroCustoMap,
      contaNames: contaMap,
    }).name,
  })), [allRows, asaasMap, asaasChargeMap, advboxMap, advboxLawsuitMap, processosLocaisMap, advboxTransactionMap, centroCustoMap, contaMap]);

  const [tipo, setTipo] = useState<"todos" | "receita" | "despesa">("todos");
  const [origem, setOrigem] = useState<string>("todos");
  const [status, setStatus] = useState<string>("todos");
  const [search, setSearch] = useState("");
  const [dateField, setDateField] = useState<DateField>("data_vencimento");
  const [periodo, setPeriodo] = useState<Periodo>("mes_atual");
  const [customFrom, setCustomFrom] = useState<string>("");
  const [customTo, setCustomTo] = useState<string>("");

  const syncTx = useSyncAdvboxTransactions();
  const syncCad = useSyncAdvboxCadastros();

  const range = useMemo(() => computeRange(periodo, customFrom, customTo), [periodo, customFrom, customTo]);

  const list = useMemo(
    () => filtrarLancamentos(allRowsEnriched, { tipo, origem, status, dateField, from: range.from, to: range.to, search }),
    [allRowsEnriched, tipo, origem, status, dateField, range.from, range.to, search],
  );

  const totais = useMemo(() => calcTotais(list), [list]);

  const debug = useMemo(() => {
    const byOrigem = { local: 0, advbox: 0, asaas: 0 };
    for (const r of allRowsEnriched) {
      if (r.origem.includes("advbox")) byOrigem.advbox++;
      else if (r.origem.includes("asaas")) byOrigem.asaas++;
      else byOrigem.local++;
    }
    return { ...byOrigem, consolidado: allRowsEnriched.length, aposFiltros: list.length, dedupe: getConsolidationDiagnostics() };
  }, [allRowsEnriched, list]);

  async function handleSyncTx() {
    try {
      const r: any = await syncTx.mutateAsync();
      toast.success(`ADVBOX: +${r?.inserted ?? 0} novas, ${r?.updated ?? 0} atualizadas`);
      refetch();
    } catch (e: any) { toast.error(e?.message || "Falha"); }
  }
  async function handleSyncCad() {
    try {
      await syncCad.mutateAsync("all");
      toast.success("Cadastros sincronizados");
    } catch (e: any) { toast.error(e?.message || "Falha"); }
  }

  return (
    <div className="space-y-4">
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold">Transações</h3>
          <p className="text-sm text-muted-foreground">Consolidado Local + ADVBOX + Asaas, sem duplicidade.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={handleSyncCad} disabled={syncCad.isPending} className="gap-2">
            {syncCad.isPending ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
            Sincronizar cadastros
          </Button>
          <Button size="sm" onClick={handleSyncTx} disabled={syncTx.isPending} className="gap-2">
            {syncTx.isPending ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
            Sincronizar ADVBOX
          </Button>
        </div>
      </div>

      {/* Contadores de diagnóstico (Etapa 6) */}
      <Card className="border-dashed">
        <CardContent className="flex flex-wrap items-center gap-x-6 gap-y-1 p-3 text-xs">
          <span className="font-medium text-muted-foreground">Diagnóstico:</span>
          <span>Local: <strong className="text-foreground">{debug.local}</strong></span>
          <span>ADVBOX: <strong className="text-foreground">{debug.advbox}</strong></span>
          <span>Asaas: <strong className="text-foreground">{debug.asaas}</strong></span>
          <span>Consolidado: <strong className="text-foreground">{debug.consolidado}</strong></span>
          <span>Pais ocultos: <strong className="text-foreground">{debug.dedupe.paisParcelasRemovidos}</strong></span>
          <span>Mesmo valor ocultos: <strong className="text-foreground">{debug.dedupe.duplicidadesMesmoValorRemovidas}</strong></span>
          <span>Após filtros: <strong className={cn(debug.aposFiltros === 0 ? "text-destructive" : "text-success")}>{debug.aposFiltros}</strong></span>
          {(isLoading || nomesLoading) && <span className="text-muted-foreground">(carregando…)</span>}
        </CardContent>
      </Card>

      {/* Filtros rápidos Todos/Receitas/Despesas */}
      <div className="flex gap-2">
        {([
          { v: "todos", label: "Todos" },
          { v: "receita", label: "Receitas" },
          { v: "despesa", label: "Despesas" },
        ] as const).map((b) => (
          <Button
            key={b.v}
            size="sm"
            variant={tipo === b.v ? "default" : "outline"}
            onClick={() => setTipo(b.v)}
          >
            {b.label}
          </Button>
        ))}
      </div>

      {/* Filtros avançados */}
      <Card>
        <CardContent className="flex flex-wrap items-end gap-3 p-4">
          <div className="min-w-[180px] flex-1">
            <label className="mb-1 block text-xs text-muted-foreground">Buscar</label>
            <Input placeholder="Pessoa, descrição…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <div className="w-40">
            <label className="mb-1 block text-xs text-muted-foreground">Base de data</label>
            <Select value={dateField} onValueChange={(v) => setDateField(v as DateField)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="data_vencimento">Vencimento</SelectItem>
                <SelectItem value="data_pagamento">Pagamento</SelectItem>
                <SelectItem value="competencia">Competência</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="w-40">
            <label className="mb-1 block text-xs text-muted-foreground">Período</label>
            <Select value={periodo} onValueChange={(v) => setPeriodo(v as Periodo)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="mes_atual">Mês atual</SelectItem>
                <SelectItem value="mes_anterior">Mês anterior</SelectItem>
                <SelectItem value="ultimos_30">Últimos 30 dias</SelectItem>
                <SelectItem value="ano_atual">Ano atual</SelectItem>
                <SelectItem value="todos">Todos</SelectItem>
                <SelectItem value="custom">Personalizado</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {periodo === "custom" && (
            <>
              <div className="w-36">
                <label className="mb-1 block text-xs text-muted-foreground">De</label>
                <Input type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} />
              </div>
              <div className="w-36">
                <label className="mb-1 block text-xs text-muted-foreground">Até</label>
                <Input type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} />
              </div>
            </>
          )}
          <div className="w-36">
            <label className="mb-1 block text-xs text-muted-foreground">Origem</label>
            <Select value={origem} onValueChange={setOrigem}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todas</SelectItem>
                <SelectItem value="local">Local</SelectItem>
                <SelectItem value="advbox">ADVBOX</SelectItem>
                <SelectItem value="asaas">Asaas</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="w-36">
            <label className="mb-1 block text-xs text-muted-foreground">Status</label>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos</SelectItem>
                <SelectItem value="pendente">Pendente</SelectItem>
                <SelectItem value="vencido">Vencido</SelectItem>
                <SelectItem value="recebido">Recebido</SelectItem>
                <SelectItem value="pago">Pago</SelectItem>
                <SelectItem value="boleto_gerado">Boleto gerado</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Totalizadores */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <Card><CardContent className="p-4">
          <p className="text-xs text-muted-foreground">Receitas</p>
          <p className="text-xl font-semibold text-success tabular-nums">{BRL(totais.receitas)}</p>
          <p className="text-xs text-muted-foreground mt-1">Recebido: {BRL(totais.recebidas)}</p>
        </CardContent></Card>
        <Card><CardContent className="p-4">
          <p className="text-xs text-muted-foreground">Despesas</p>
          <p className="text-xl font-semibold text-destructive tabular-nums">{BRL(totais.despesas)}</p>
          <p className="text-xs text-muted-foreground mt-1">Pago: {BRL(totais.pagas)}</p>
        </CardContent></Card>
        <Card><CardContent className="p-4">
          <p className="text-xs text-muted-foreground">Saldo (recebido − pago)</p>
          <p className={cn("text-xl font-semibold tabular-nums", totais.saldo >= 0 ? "text-success" : "text-destructive")}>
            {BRL(totais.saldo)}
          </p>
        </CardContent></Card>
      </div>

      {/* Tabela */}
      <Card>
        <CardContent className="p-0">
          <div className="flex items-center justify-between px-4 py-3 text-sm">
            <span className="text-muted-foreground">{list.length} transações</span>
            <span className="text-muted-foreground">
              Filtro: <strong className="text-foreground">{dateField === "data_vencimento" ? "Vencimento" : dateField === "data_pagamento" ? "Pagamento" : "Competência"}</strong>
              {range.from && <> • {fmtDate(range.from)} → {fmtDate(range.to)}</>}
            </span>
          </div>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Vencimento</TableHead>
                  <TableHead>Pagamento</TableHead>
                  <TableHead>Competência</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Pessoa</TableHead>
                  <TableHead>Descrição</TableHead>
                  <TableHead>Categoria</TableHead>
                  <TableHead>Origem</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Valor</TableHead>
                  <TableHead>Boleto/Pix</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(isLoading || nomesLoading) && (
                  <TableRow><TableCell colSpan={11} className="py-6 text-center text-muted-foreground">Carregando…</TableCell></TableRow>
                )}
                {!isLoading && !nomesLoading && list.length === 0 && (
                  <TableRow><TableCell colSpan={11} className="py-6 text-center text-muted-foreground">Nenhuma transação encontrada</TableCell></TableRow>
                )}
                {!isLoading && !nomesLoading && list.map((r) => {
                  const overdue = r.status === "vencido";
                  const meta = STATUS_META[r.status];
                  return (
                    <TableRow key={r.id} className={cn(overdue && "bg-destructive/5")}>
                      <TableCell className={cn(overdue && "text-destructive font-medium")}>{fmtDate(r.data_vencimento)}</TableCell>
                      <TableCell className={cn(r.data_pagamento && "text-success font-medium")}>{fmtDate(r.data_pagamento)}</TableCell>
                      <TableCell>{fmtCompetencia(r.competencia)}</TableCell>
                      <TableCell className="capitalize text-xs">{r.tipo}</TableCell>
                      <TableCell className="max-w-[180px] truncate font-medium" title={r.cliente_nome || ""}>{r.cliente_nome}</TableCell>
                      <TableCell className="max-w-[220px] truncate">{r.descricao || "—"}</TableCell>
                      <TableCell className="max-w-[140px] truncate text-xs">{r.categoria || "—"}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className={ORIGEM_CLS[r.origem] ?? ""}>{r.origemLabel}</Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className={meta.badgeClass}>{meta.label}</Badge>
                      </TableCell>
                      <TableCell className={cn(
                        "text-right tabular-nums font-mono",
                        r.tipo === "despesa" ? "text-destructive" : r.tipo === "receita" ? "text-success" : "",
                      )}>
                        {r.tipo === "despesa" ? "-" : ""}{BRL(r.valor)}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1.5">
                          {r.boleto_url && (
                            <a href={r.boleto_url} target="_blank" rel="noreferrer"
                               className="inline-flex items-center gap-1 text-primary hover:underline" title="Abrir boleto">
                              <CreditCard size={14} /> <ExternalLink size={11} />
                            </a>
                          )}
                          {r.pix_payload && (
                            <QrCode size={14} className="text-primary" aria-label="Pix disponível" />
                          )}
                          {!r.boleto_url && !r.pix_payload && "—"}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
