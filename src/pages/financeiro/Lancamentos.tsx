import { useMemo, useState } from "react";
import HowToUseCard from "@/components/financeiro/HowToUseCard";
import { Receipt, Plus, Loader2, Search, ArrowUpCircle, ArrowDownCircle, AlertCircle, Pencil, Trash2, RefreshCw } from "lucide-react";
import ModulePage from "@/components/layout/ModulePage";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { useFinLancamentos } from "@/hooks/useFinanceiroLocal";
import { format, parseISO } from "date-fns";
import FinancePeriodFilter, { type PeriodType, getPeriodRange } from "@/components/financeiro/FinancePeriodFilter";
import { FinanceiroFiltrosAvancados } from "@/components/financeiro/FinanceiroFiltrosAvancados";
import { SUBTIPO_RECEITA_LABELS, SUBTIPO_DESPESA_LABELS, type FinFilters } from "@/hooks/useFinanceiroLocal";
import { Eye, EyeOff } from "lucide-react";
import NovoLancamentoDialog from "@/components/financeiro/NovoLancamentoDialog";
import EditarLancamentoDialog from "@/components/financeiro/EditarLancamentoDialog";
import AsaasChargeActions from "@/components/financeiro/AsaasChargeActions";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { useCustomerNameMaps } from "@/hooks/useCustomerNameMaps";
import { resolveCustomerName } from "@/lib/customer-name";

const STATUS_VARIANT: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  pago: "default",
  recebido: "default",
  pendente: "secondary",
  atrasado: "destructive",
  cancelado: "outline",
};

const STATUS_LABEL: Record<string, string> = {
  pago: "Pago",
  recebido: "Recebido",
  pendente: "Pendente",
  atrasado: "Em atraso",
  cancelado: "Cancelado",
};

/**
 * Normaliza status conforme tipo:
 * - Receita quitada → "recebido"
 * - Despesa quitada → "pago"
 */
function normalizeStatus(tipo: string, status: string): string {
  if (!status) return status;
  const quitado = status === "pago" || status === "recebido";
  if (!quitado) return status;
  return tipo === "receita" ? "recebido" : "pago";
}

/**
 * Competência financeira:
 * - recebido/pago → data_pagamento (regime de caixa)
 * - pendente/atrasado/cancelado → data_vencimento
 * - fallback → created_at
 */
function calcCompetencia(
  status: string,
  dataPagamento?: string | null,
  dataVencimento?: string | null,
  createdAt?: string | null,
): string | null {
  if (status === "recebido" || status === "pago") {
    return dataPagamento || dataVencimento || (createdAt ? createdAt.slice(0, 10) : null);
  }
  return dataVencimento || (createdAt ? createdAt.slice(0, 10) : null) || dataPagamento || null;
}

export default function Lancamentos() {
  const qc = useQueryClient();
  const [period, setPeriod] = useState<PeriodType>("mes_atual");
  const [tipoTab, setTipoTab] = useState<"todos" | "receita" | "despesa">("todos");
  const [statusFilter, setStatusFilter] = useState<string>("__all__");
  const [busca, setBusca] = useState("");

  // customRange continua local (datas custom não fazem sentido persistir entre sessões)
  const [customRange, setCustomRange] = useState<{ from?: Date; to?: Date }>({});

  // Nesta tela os filtros avançados ficam somente na sessão atual para não esconder
  // lançamentos involuntariamente quando o usuário volta ao menu.
  const [advFilters, setAdvFilters] = useState<FinFilters>({});

  // Mostrar/ocultar valores sigilosos (toggle visual — backend já filtra via RLS para não-admins)
  const [mostrarSigilosos, setMostrarSigilosos] = useState(true);

  const [openNew, setOpenNew] = useState(false);
  const [defaultTipoNew, setDefaultTipoNew] = useState<"receita" | "despesa">("despesa");

  const [editing, setEditing] = useState<any | null>(null);
  const [deleting, setDeleting] = useState<any | null>(null);
  const [resending, setResending] = useState<string | null>(null);
  const [confirmDel, setConfirmDel] = useState(false);

  const range = useMemo(() => getPeriodRange(period, customRange), [period, customRange]);
  const { data: rows = [], isLoading } = useFinLancamentos({
    tipo: tipoTab === "todos" ? undefined : tipoTab,
    fonte: "lancamento",
    ...advFilters,
  });

  const { asaasMap, advboxMap } = useCustomerNameMaps();

  // Enriquecemos cada row com status_norm + competencia + cliente_nome resolvido
  const enriched = useMemo(() => {
    return rows.map((r: any) => {
      const status_norm = normalizeStatus(r.tipo, r.status);
      const competencia = calcCompetencia(status_norm, r.data_pagamento, r.data_vencimento, r.created_at);
      const cliente_nome_resolved = resolveCustomerName({
        saved: r.cliente_nome,
        asaasCustomerId: r.asaas_customer_id ?? r.raw?.asaas_customer_id ?? null,
        advboxCustomerId: r.cliente_advbox_id,
        asaasCustomerNames: asaasMap,
        advboxCustomerNames: advboxMap,
      });
      return { ...r, status_norm, competencia, cliente_nome_resolved };
    });
  }, [rows, asaasMap, advboxMap]);

  const periodStart = format(range.start, "yyyy-MM-dd");
  const periodEnd = format(range.end, "yyyy-MM-dd");

  const filtered = useMemo(() => {
      let out = enriched.filter((r: any) => {
      const inRange = (d?: string | null) => !!d && d >= periodStart && d <= periodEnd;
      const createdAtDate = r.created_at?.slice(0, 10) ?? null;

      // "Mês Atual" mostra o lançamento se QUALQUER uma destas datas
      // cair no período: data de criação (lançamento), vencimento ou pagamento.
      if (
        !inRange(createdAtDate) &&
        !inRange(r.data_vencimento) &&
        !inRange(r.data_pagamento)
      ) {
        return false;
      }
      return true;
    });

    // Filtro de status (separa receita recebida de despesa paga)
    if (statusFilter !== "__all__") {
      out = out.filter((r: any) => {
        if (statusFilter === "recebido") return r.tipo === "receita" && r.status_norm === "recebido";
        if (statusFilter === "pago") return r.tipo === "despesa" && r.status_norm === "pago";
        return r.status_norm === statusFilter;
      });
    }

    if (busca.trim()) {
      const q = busca.toLowerCase();
      out = out.filter(
        (r) =>
          r.cliente_nome_resolved?.toLowerCase().includes(q) ||
          r.cliente_nome?.toLowerCase().includes(q) ||
          r.descricao?.toLowerCase().includes(q) ||
          r.categoria?.toLowerCase().includes(q),
      );
    }
    if (!mostrarSigilosos) {
      out = out.filter((r: any) => !r.sigilo);
    }
    return [...out].sort((a: any, b: any) => {
      const primaryA = a.created_at?.slice(0, 10) || a.data_vencimento || a.created_at || "";
      const primaryB = b.created_at?.slice(0, 10) || b.data_vencimento || b.created_at || "";
      if (primaryA !== primaryB) return primaryB.localeCompare(primaryA);

      const dueA = a.data_vencimento || "";
      const dueB = b.data_vencimento || "";
      if (dueA !== dueB) return dueB.localeCompare(dueA);

      return (b.created_at || "").localeCompare(a.created_at || "");
    });
  }, [enriched, busca, mostrarSigilosos, statusFilter, periodStart, periodEnd]);

  // KPIs: somam apenas o que foi de fato recebido/pago DENTRO do período
  // selecionado (data_pagamento no intervalo). Isso evita inflar os totais
  // com lançamentos cujo created_at ou vencimento caíram no mês mas que ainda
  // estão pendentes (ou foram pagos em outro mês).
  const paidInRange = (r: any) =>
    !!r.data_pagamento && r.data_pagamento >= periodStart && r.data_pagamento <= periodEnd;

  const totalRecebido = filtered
    .filter((r: any) => r.tipo === "receita" && r.status_norm === "recebido" && paidInRange(r))
    .reduce((s, r) => s + Number(r.valor), 0);
  const totalPago = filtered
    .filter((r: any) => r.tipo === "despesa" && r.status_norm === "pago" && paidInRange(r))
    .reduce((s, r) => s + Number(r.valor), 0);
  const saldo = totalRecebido - totalPago;
  const pendingSync = filtered.filter((r: any) => r.pendente_sync_advbox).length;

  function handleNew(tipo: "receita" | "despesa") {
    setDefaultTipoNew(tipo);
    setOpenNew(true);
  }

  async function handleResend(id: string) {
    setResending(id);
    try {
      const { data, error } = await supabase.functions.invoke("push-advbox-transaction", {
        body: { lancamento_ids: [id] },
      });
      if (error) throw error;
      if (data?.pending > 0) {
        const m = (data?.missing_summary ?? []).slice(0, 2).join(" • ");
        toast.warning(`Pendente no ADVBox. ${m ? "Faltando: " + m : ""}`, { duration: 7000 });
      } else if (data?.pushed > 0 || data?.updated > 0) {
        toast.success("Sincronizado com ADVBox.");
      } else {
        toast.info("Sem ação.");
      }
      qc.invalidateQueries({ queryKey: ["fin_lancamentos"] });
    } catch (e: any) {
      toast.error(e.message || "Falha ao reenviar");
    } finally {
      setResending(null);
    }
  }

  async function handleDelete() {
    if (!deleting) return;
    try {
      // Hard delete: remove definitivamente o lançamento
      const { error, count } = await supabase
        .from("fin_lancamentos")
        .delete({ count: "exact" })
        .eq("id", deleting.id);
      if (error) throw error;
      if (!count) {
        throw new Error("Sem permissão para excluir este lançamento.");
      }

      if (deleting.advbox_transaction_id) {
        toast.success("Excluído do Intranet. Exclua manualmente no ADVBox se necessário.");
      } else {
        toast.success("Lançamento excluído.");
      }
      qc.invalidateQueries({ queryKey: ["fin_lancamentos"] });
    } catch (e: any) {
      toast.error(e.message || "Erro ao excluir");
    } finally {
      setConfirmDel(false);
      setDeleting(null);
    }
  }

  return (
    <ModulePage
      icon={Receipt}
      title="Lançamentos"
      description="Lançamentos internos para cobrança, boletos e controle financeiro"
    >
      <HowToUseCard bullets={[
        "Lançamento = uma conta a receber ou a pagar registrada no sistema.",
        "Use 'Nova Receita' para registrar honorários, parcelas e recebíveis.",
        "Use 'Nova Despesa' para custas, fornecedores, salários e reembolsos.",
        "Ao digitar valores use só números — o sistema formata automaticamente (250000 = R$ 2.500,00).",
        "Para emitir boleto/PIX/carnê, marque 'A receber' dentro do formulário.",
      ]} />
      {/* Ações primárias — alinhadas à direita */}
      <div className="flex flex-wrap justify-end gap-2 mb-4">
        <Button onClick={() => handleNew("despesa")} variant="outline" className="gap-2">
          <ArrowDownCircle className="h-4 w-4" /> Nova Despesa
        </Button>
        <Button onClick={() => handleNew("receita")} className="gap-2">
          <ArrowUpCircle className="h-4 w-4" /> Nova Receita
        </Button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 mb-4">
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">Total Recebido (entradas)</div>
            <div className="text-xl font-semibold text-green-600">
              R$ {totalRecebido.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">Total Pago (saídas)</div>
            <div className="text-xl font-semibold text-red-600">
              R$ {totalPago.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">Saldo do período</div>
            <div className={`text-xl font-semibold ${saldo >= 0 ? "text-green-600" : "text-red-600"}`}>
              R$ {saldo.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground flex items-center gap-1">
              <AlertCircle className="h-3 w-3" /> Pendentes sync ADVBox
            </div>
            <div className="text-xl font-semibold">{pendingSync}</div>
          </CardContent>
        </Card>
      </div>


      {/* Filtros */}
      <Card className="mb-4">
        <CardContent className="p-4 space-y-3">
          <FinancePeriodFilter period={period} onPeriodChange={setPeriod} customRange={customRange} onCustomRangeChange={setCustomRange} />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <Tabs value={tipoTab} onValueChange={(v) => setTipoTab(v as any)}>
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="todos">Todos</TabsTrigger>
                <TabsTrigger value="receita">Receitas</TabsTrigger>
                <TabsTrigger value="despesa">Despesas</TabsTrigger>
              </TabsList>
            </Tabs>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger><SelectValue placeholder="Status" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">Todos os status</SelectItem>
                <SelectItem value="pendente">Pendente</SelectItem>
                <SelectItem value="pago">Pago</SelectItem>
                <SelectItem value="recebido">Recebido</SelectItem>
                <SelectItem value="atrasado">Atrasado</SelectItem>
                <SelectItem value="cancelado">Cancelado</SelectItem>
              </SelectContent>
            </Select>
            <div className="relative">
              <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input className="pl-8" placeholder="Buscar pessoa, categoria, descrição..." value={busca} onChange={(e) => setBusca(e.target.value)} />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <FinanceiroFiltrosAvancados value={advFilters} onChange={setAdvFilters} tipoAtivo={tipoTab} />
            <Button
              variant="outline"
              size="sm"
              className="gap-2"
              onClick={() => setMostrarSigilosos((v) => !v)}
              title="Toggle visibilidade de lançamentos sigilosos (retiradas de sócios)"
            >
              {mostrarSigilosos ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
              {mostrarSigilosos ? "Mostrando sigilosos" : "Ocultando sigilosos"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Tabela */}
      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              Nenhum lançamento no período. Clique em "Nova Receita" ou "Nova Despesa".
            </div>
          ) : (
            <div className="overflow-x-auto">
              <TooltipProvider>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Tipo</TableHead>
                      <TableHead>Competência</TableHead>
                      <TableHead>Vencimento</TableHead>
                      <TableHead>Pagamento</TableHead>
                      <TableHead>Lançamento</TableHead>
                      <TableHead>Pessoa</TableHead>
                      <TableHead>Categoria</TableHead>
                      <TableHead>Descrição</TableHead>
                      <TableHead className="text-right">Valor</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Sync</TableHead>
                      <TableHead>Cobrança</TableHead>
                      <TableHead className="text-right">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filtered.map((r: any) => (
                      <TableRow key={r.id}>
                        <TableCell>
                          {r.tipo === "receita" ? (
                            <Badge className="bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300">Receita</Badge>
                          ) : (
                            <Badge className="bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300">Despesa</Badge>
                          )}
                        </TableCell>
                        <TableCell className="whitespace-nowrap font-medium">
                          {r.competencia ? format(parseISO(r.competencia), "dd/MM/yyyy") : "—"}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {r.data_vencimento ? format(parseISO(r.data_vencimento), "dd/MM/yyyy") : "—"}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {r.data_pagamento ? format(parseISO(r.data_pagamento), "dd/MM/yyyy") : "—"}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                          {r.created_at ? format(parseISO(r.created_at), "dd/MM/yyyy") : "—"}
                        </TableCell>
                        <TableCell>{r.cliente_nome_resolved}</TableCell>
                        <TableCell>{r.categoria || "—"}</TableCell>
                        <TableCell className="max-w-xs truncate">{r.descricao || "—"}</TableCell>
                        <TableCell className="text-right font-medium">
                          R$ {Number(r.valor).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                        </TableCell>
                        <TableCell>
                          <Badge variant={STATUS_VARIANT[r.status_norm] || "outline"}>
                            {STATUS_LABEL[r.status_norm] || r.status_norm}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {r.pendente_sync_advbox ? (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Badge variant="outline" className="text-amber-600 border-amber-300 cursor-help">Pendente</Badge>
                              </TooltipTrigger>
                              <TooltipContent className="max-w-xs">
                                <p className="text-xs">{r.sync_error || "Aguardando sincronização"}</p>
                              </TooltipContent>
                            </Tooltip>
                          ) : r.advbox_transaction_id ? (
                            <Badge variant="outline" className="text-green-600 border-green-300">OK</Badge>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <AsaasChargeActions row={r} />
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            {r.pendente_sync_advbox && (
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => handleResend(r.id)}
                                    disabled={resending === r.id}
                                    className="h-8 w-8"
                                  >
                                    {resending === r.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent><p className="text-xs">Reenviar para ADVBox</p></TooltipContent>
                              </Tooltip>
                            )}
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button variant="ghost" size="icon" onClick={() => setEditing(r)} className="h-8 w-8">
                                  <Pencil className="h-4 w-4" />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent><p className="text-xs">Editar</p></TooltipContent>
                            </Tooltip>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => { setDeleting(r); setConfirmDel(true); }}
                                  className="h-8 w-8 text-destructive hover:text-destructive"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent><p className="text-xs">Cancelar/Excluir</p></TooltipContent>
                            </Tooltip>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TooltipProvider>
            </div>
          )}
        </CardContent>
      </Card>

      <NovoLancamentoDialog open={openNew} onOpenChange={setOpenNew} defaultTipo={defaultTipoNew} />
      <EditarLancamentoDialog open={!!editing} onOpenChange={(v) => !v && setEditing(null)} lancamento={editing} />

      <AlertDialog open={confirmDel} onOpenChange={setConfirmDel}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancelar este lançamento?</AlertDialogTitle>
            <AlertDialogDescription>
              O lançamento será marcado como <strong>cancelado</strong> (mantém histórico para auditoria).
              {deleting?.advbox_transaction_id && (
                <span className="block mt-2 text-amber-600">
                  ⚠️ Este lançamento já existe no ADVBox. Cancelá-lo aqui não remove de lá — exclua manualmente no ADVBox se necessário.
                </span>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setDeleting(null)}>Voltar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Confirmar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ModulePage>
  );
}
