// Painel Financeiro — espelho ADVBOX
// Rota: /financeiro/painel-advbox

import { useMemo, useState } from "react";
import {
  ChevronDown,
  Plus,
  CreditCard,
  TrendingUp,
  TrendingDown,
  Wallet,
  LayoutDashboard,
} from "lucide-react";
import ModulePage from "@/components/layout/ModulePage";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from "recharts";
import { useAdvboxAllTransactions } from "@/hooks/useAdvbox";
import NovoLancamentoAdvboxDialog from "@/components/financeiro/painel/NovoLancamentoAdvboxDialog";
import TransacoesTab from "@/components/financeiro/painel/TransacoesTab";
import SincronizacaoTab from "@/components/financeiro/painel/SincronizacaoTab";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  getStatusLancamento,
  STATUS_META,
  type StatusLanc,
} from "@/components/financeiro/painel/statusLancamento";
import { cn } from "@/lib/utils";

const MONTHS = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];

const BRL = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

function toDate(s?: string | null): Date | null {
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return new Date(s);
  const m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (m) return new Date(+m[3], +m[2] - 1, +m[1]);
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

function fmtDate(s?: string | null): string {
  const d = toDate(s);
  if (!d) return "—";
  return d.toLocaleDateString("pt-BR");
}

function pickAmount(t: any): number {
  return Number(t.amount ?? t.value ?? t.valor ?? 0) || 0;
}
function pickType(t: any): "RECEITA" | "DESPESA" | "TRANSFERÊNCIA" {
  const v = String(t.type ?? t.tipo ?? "").toUpperCase();
  if (v.startsWith("REC")) return "RECEITA";
  if (v.startsWith("TRA")) return "TRANSFERÊNCIA";
  return "DESPESA";
}

export default function PainelAdvbox() {
  const [openDialog, setOpenDialog] = useState(false);
  const [regime, setRegime] = useState<"vencimento" | "competencia">("vencimento");
  const now = new Date();
  const [mes, setMes] = useState<string>(String(now.getMonth() + 1));
  const [ano, setAno] = useState<string>(String(now.getFullYear()));
  const [tipoFiltro, setTipoFiltro] = useState<string>("todos");
  const [statusFiltro, setStatusFiltro] = useState<string>("todos");
  const [busca, setBusca] = useState("");
  const [apenasInterno, setApenasInterno] = useState(false);
  const [arquivados, setArquivados] = useState(false);
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set());
  const [pagina, setPagina] = useState(1);
  const POR_PAGINA = 20;

  const { data: txRes, isLoading } = useAdvboxAllTransactions();
  const transactions: any[] = txRes?.data || [];

  // Filtros
  const filtered = useMemo(() => {
    return transactions.filter((t) => {
      const tipo = pickType(t);
      const dateField = regime === "vencimento" ? (t.date_due ?? t.due_date) : (t.competence ?? t.date_due);
      const d = toDate(dateField);
      if (d) {
        if (Number(mes) && d.getMonth() + 1 !== Number(mes)) return false;
        if (Number(ano) && d.getFullYear() !== Number(ano)) return false;
      }
      if (tipoFiltro !== "todos" && tipo !== tipoFiltro.toUpperCase()) return false;
      if (apenasInterno && !(t.is_internal ?? t.isInternal)) return false;
      if (!arquivados && (t.archived || t.is_archived)) return false;
      if (statusFiltro !== "todos") {
        const st = getStatusLancamento({
          tipo,
          dataVencimento: t.date_due ?? t.due_date,
          dataPagamento: t.date_payment ?? t.payment_date,
          enableTicket: t.enable_ticket,
          asaasStatus: t.asaas_status,
        });
        if (st !== statusFiltro) return false;
      }
      if (busca) {
        const blob = [
          t.description, t.cliente_nome,
          t.customers?.[0]?.name, t.customer_name,
        ].filter(Boolean).join(" ").toLowerCase();
        if (!blob.includes(busca.toLowerCase())) return false;
      }
      return true;
    });
  }, [transactions, regime, mes, ano, tipoFiltro, statusFiltro, apenasInterno, arquivados, busca]);

  const totalPaginas = Math.max(1, Math.ceil(filtered.length / POR_PAGINA));
  const paginados = filtered.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA);

  // KPIs do mês atual
  const kpis = useMemo(() => {
    const mesAtual = now.getMonth();
    const anoAtual = now.getFullYear();
    const mesAnterior = mesAtual === 0 ? 11 : mesAtual - 1;
    const anoAnterior = mesAtual === 0 ? anoAtual - 1 : anoAtual;

    let receita = 0, despesa = 0, receitaAnt = 0, despesaAnt = 0;
    let receitaPrevista = 0, receitaRealizada = 0;
    let despesaPrevista = 0, despesaRealizada = 0;

    transactions.forEach((t) => {
      const tipo = pickType(t);
      const val = pickAmount(t);
      const d = toDate(t.date_due ?? t.due_date);
      const pago = t.date_payment ?? t.payment_date;
      if (!d) return;
      const isMesAtual = d.getMonth() === mesAtual && d.getFullYear() === anoAtual;
      const isMesAnt = d.getMonth() === mesAnterior && d.getFullYear() === anoAnterior;

      if (tipo === "RECEITA") {
        if (isMesAtual) {
          receitaPrevista += val;
          if (pago) { receita += val; receitaRealizada += val; }
        }
        if (isMesAnt && pago) receitaAnt += val;
      } else if (tipo === "DESPESA") {
        if (isMesAtual) {
          despesaPrevista += val;
          if (pago) { despesa += val; despesaRealizada += val; }
        }
        if (isMesAnt && pago) despesaAnt += val;
      }
    });

    const saldo = receita - despesa;
    const saldoAnt = receitaAnt - despesaAnt;
    const variacaoSaldo = saldoAnt !== 0 ? ((saldo - saldoAnt) / Math.abs(saldoAnt)) * 100 : 0;

    return {
      saldo, variacaoSaldo,
      receitaPrevista, receitaRealizada,
      despesaPrevista, despesaRealizada,
    };
  }, [transactions]);

  // Dados gráfico (6 meses)
  const chartData = useMemo(() => {
    const buckets: Record<string, { mes: string; receita: number; despesa: number }> = {};
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${d.getMonth()}`;
      buckets[key] = { mes: MONTHS[d.getMonth()].slice(0, 3), receita: 0, despesa: 0 };
    }
    transactions.forEach((t) => {
      const d = toDate(t.date_due ?? t.due_date);
      if (!d) return;
      const key = `${d.getFullYear()}-${d.getMonth()}`;
      if (!buckets[key]) return;
      const v = pickAmount(t);
      if (pickType(t) === "RECEITA") buckets[key].receita += v;
      else if (pickType(t) === "DESPESA") buckets[key].despesa += v;
    });
    return Object.values(buckets);
  }, [transactions]);

  function toggleSelecionado(id: string) {
    setSelecionados((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  return (
    <ModulePage
      title="Painel Financeiro (ADVBOX)"
      description="Consolidado ADVBOX + Asaas + Local, com cobrança opcional e sincronização manual"
      icon={LayoutDashboard}
    >
      <Tabs defaultValue="dashboard" className="space-y-4">
        <TabsList>
          <TabsTrigger value="dashboard">Dashboard</TabsTrigger>
          <TabsTrigger value="novo">Novo lançamento</TabsTrigger>
          <TabsTrigger value="transacoes">Transações</TabsTrigger>
          <TabsTrigger value="sync">Sincronização</TabsTrigger>
        </TabsList>

        <TabsContent value="dashboard" className="space-y-4">
          <div className="flex justify-end">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button>
                  <Plus size={16} /> Adicionar
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => setOpenDialog(true)}>
                  Nova receita/despesa
                </DropdownMenuItem>
                <DropdownMenuItem disabled>Nova tarefa</DropdownMenuItem>
                <DropdownMenuItem disabled>Novo contato</DropdownMenuItem>
                <DropdownMenuItem disabled>Novo processo</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <KpiCard icon={Wallet} label="Saldo" value={BRL(kpis.saldo)} variacao={kpis.variacaoSaldo} />
            <KpiCard icon={TrendingUp} label="Receita mensal prevista" value={BRL(kpis.receitaPrevista)} sub={`vs realizada: ${BRL(kpis.receitaRealizada)}`} tone="success" />
            <KpiCard icon={TrendingDown} label="Despesa mensal prevista" value={`- ${BRL(kpis.despesaPrevista)}`} sub={`vs realizada: ${BRL(kpis.despesaRealizada)}`} tone="destructive" />
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Receitas x Despesas — com base no vencimento</CardTitle>
            </CardHeader>
            <CardContent className="h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="mes" className="text-xs" />
                  <YAxis className="text-xs" tickFormatter={(v) => `R$ ${(v / 1000).toFixed(0)}k`} />
                  <Tooltip formatter={(v: any) => BRL(Number(v))} />
                  <Legend />
                  <Bar dataKey="receita" name="Receita" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="despesa" name="Despesa" fill="hsl(var(--destructive))" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="grid grid-cols-2 gap-3 p-4 md:grid-cols-6">
              <Select value={regime} onValueChange={(v) => setRegime(v as any)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="vencimento">Vencimento</SelectItem>
                  <SelectItem value="competencia">Competência</SelectItem>
                </SelectContent>
              </Select>
              <Select value={mes} onValueChange={setMes}>
                <SelectTrigger><SelectValue placeholder="Mês" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="0">Todos os meses</SelectItem>
                  {MONTHS.map((m, i) => (<SelectItem key={i} value={String(i + 1)}>{m}</SelectItem>))}
                </SelectContent>
              </Select>
              <Select value={ano} onValueChange={setAno}>
                <SelectTrigger><SelectValue placeholder="Ano" /></SelectTrigger>
                <SelectContent>
                  {[now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1].map((a) => (<SelectItem key={a} value={String(a)}>{a}</SelectItem>))}
                </SelectContent>
              </Select>
              <Select value={tipoFiltro} onValueChange={setTipoFiltro}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos os tipos</SelectItem>
                  <SelectItem value="receita">Receita</SelectItem>
                  <SelectItem value="despesa">Despesa</SelectItem>
                  <SelectItem value="transferência">Transferência</SelectItem>
                </SelectContent>
              </Select>
              <Select value={statusFiltro} onValueChange={setStatusFiltro}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos os status</SelectItem>
                  <SelectItem value="pendente">Pendente</SelectItem>
                  <SelectItem value="vencido">Vencido</SelectItem>
                  <SelectItem value="recebido">Recebido</SelectItem>
                  <SelectItem value="pago">Pago</SelectItem>
                  <SelectItem value="boleto_gerado">Boleto gerado</SelectItem>
                </SelectContent>
              </Select>
              <Input placeholder="Buscar cliente/descrição..." value={busca} onChange={(e) => setBusca(e.target.value)} />
              <div className="col-span-2 md:col-span-6 flex flex-wrap gap-4 pt-1">
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox checked={apenasInterno} onCheckedChange={(c) => setApenasInterno(c === true)} />
                  Apenas registro interno
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox checked={arquivados} onCheckedChange={(c) => setArquivados(c === true)} />
                  Mostrar arquivados
                </label>
                <span className="ml-auto text-xs text-muted-foreground self-center">
                  {filtered.length} lançamento(s)
                </span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-10"></TableHead>
                    <TableHead>Vencimento</TableHead>
                    <TableHead>Pagamento</TableHead>
                    <TableHead>Competência</TableHead>
                    <TableHead>Lançamento</TableHead>
                    <TableHead>Categoria</TableHead>
                    <TableHead className="text-right">Valor</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isLoading && (<TableRow><TableCell colSpan={8} className="text-center py-8 text-muted-foreground">Carregando...</TableCell></TableRow>)}
                  {!isLoading && paginados.length === 0 && (<TableRow><TableCell colSpan={8} className="text-center py-8 text-muted-foreground">Nenhum lançamento encontrado</TableCell></TableRow>)}
                  {paginados.map((t) => {
                    const tipo = pickType(t);
                    const val = pickAmount(t);
                    const vencDate = toDate(t.date_due ?? t.due_date);
                    const isVencida = vencDate && vencDate.getTime() < Date.now() && !(t.date_payment ?? t.payment_date);
                    const status = getStatusLancamento({
                      tipo,
                      dataVencimento: t.date_due ?? t.due_date,
                      dataPagamento: t.date_payment ?? t.payment_date,
                      enableTicket: t.enable_ticket,
                      asaasStatus: t.asaas_status,
                    });
                    const meta = STATUS_META[status];
                    const id = String(t.id);
                    const lanc = t.description || t.cliente_nome || t.customers?.[0]?.name || `${tipo}`;
                    const cat = t.category?.name || t.categoria?.nome || "—";
                    return (
                      <TableRow key={id} className={cn(isVencida && "bg-destructive/5")}>
                        <TableCell>
                          <Checkbox checked={selecionados.has(id)} onCheckedChange={() => toggleSelecionado(id)} />
                        </TableCell>
                        <TableCell className={cn(isVencida && "text-destructive font-medium")}>{fmtDate(t.date_due ?? t.due_date)}</TableCell>
                        <TableCell>{fmtDate(t.date_payment ?? t.payment_date)}</TableCell>
                        <TableCell>{t.competence || "—"}</TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1.5">
                            {t.enable_ticket && (<CreditCard size={14} className="text-primary shrink-0" aria-label="Cobrança Asaas" />)}
                            <span className="truncate max-w-[260px]" title={lanc}>{lanc}</span>
                          </div>
                        </TableCell>
                        <TableCell className="text-muted-foreground text-xs">{cat}</TableCell>
                        <TableCell className={cn("text-right font-mono", tipo === "RECEITA" ? "text-success" : tipo === "DESPESA" ? "text-destructive" : "")}>
                          {tipo === "DESPESA" ? "-" : ""}{BRL(val)}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className={meta.badgeClass}>{meta.label}</Badge>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              {totalPaginas > 1 && (
                <div className="flex items-center justify-between border-t p-3 text-sm">
                  <span className="text-muted-foreground">Página {pagina} de {totalPaginas}</span>
                  <div className="flex gap-1">
                    <Button size="sm" variant="outline" disabled={pagina === 1} onClick={() => setPagina((p) => p - 1)}>Anterior</Button>
                    <Button size="sm" variant="outline" disabled={pagina === totalPaginas} onClick={() => setPagina((p) => p + 1)}>Próxima</Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="novo">
          <Card>
            <CardContent className="flex flex-col items-center gap-3 p-8">
              <p className="text-sm text-muted-foreground">Abrir o formulário de lançamento financeiro.</p>
              <Button onClick={() => setOpenDialog(true)} className="gap-2">
                <Plus size={16} /> Novo lançamento
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="transacoes">
          <TransacoesTab />
        </TabsContent>

        <TabsContent value="sync">
          <SincronizacaoTab />
        </TabsContent>
      </Tabs>

      <NovoLancamentoAdvboxDialog open={openDialog} onOpenChange={setOpenDialog} />
    </ModulePage>
  );
}

function KpiCard({
  icon: Icon, label, value, sub, tone = "default", variacao,
}: {
  icon: any; label: string; value: string; sub?: string;
  tone?: "default" | "success" | "destructive";
  variacao?: number;
}) {
  const toneClass =
    tone === "success" ? "text-success" :
    tone === "destructive" ? "text-destructive" : "text-foreground";
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-xs font-medium text-muted-foreground">{label}</CardTitle>
        <Icon size={14} className="text-muted-foreground" />
      </CardHeader>
      <CardContent>
        <div className={cn("text-2xl font-bold font-mono", toneClass)}>{value}</div>
        {variacao !== undefined && (
          <p className={cn("text-xs mt-1", variacao >= 0 ? "text-success" : "text-destructive")}>
            {variacao >= 0 ? "+" : ""}{variacao.toFixed(1)}% vs mês anterior
          </p>
        )}
        {sub && <p className="text-xs text-muted-foreground mt-1">{sub}</p>}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="sm" className="h-6 px-2 -ml-2 mt-1 text-xs text-muted-foreground">
              Detalhes <ChevronDown size={12} />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem disabled>Por conta/cartão</DropdownMenuItem>
            <DropdownMenuItem disabled>Por categoria</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </CardContent>
    </Card>
  );
}
