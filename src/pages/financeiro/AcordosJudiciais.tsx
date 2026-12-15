/**
 * Financeiro → Acordos Judiciais. CONTROLE de acordos e parcelas em tabelas próprias
 * (fin_acordos_judiciais / fin_acordos_judiciais_parcelas). Nada aqui cria, altera ou apaga
 * lançamentos de Transações, cobranças do Asaas ou registros do ADVBox.
 */
import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Scale, Plus, Search, Loader2, Pencil, Trash2, Download, CalendarDays, CheckCircle2, RotateCcw,
  Receipt, TrendingUp, Wallet, AlertTriangle,
} from "lucide-react";
import ModulePage from "@/components/layout/ModulePage";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import AcordoJudicialDialog from "@/components/financeiro/AcordoJudicialDialog";
import { useAcordosJudiciais, useAcordoMutations } from "@/hooks/useAcordosJudiciais";
import { useFinancialAccess } from "@/hooks/useFinancialAccess";
import {
  resumoAcordo, situacaoParcela, honorariosDoAcordo, acordoContaNosTotais, dataBR,
  STATUS_ACORDO_LABEL, SITUACAO_PARCELA_LABEL,
  type AcordoJudicial, type ParcelaAcordo, type StatusAcordo, type SituacaoParcela,
} from "@/lib/acordosJudiciais";
import { fmtBRL, normalize } from "@/lib/faturamentoCliente";
import { maskBRLInput, parseBRL, formatBRL } from "@/lib/currency-brl";
import { exportToCSV } from "@/lib/export-utils";
import { hojeFortaleza } from "@/lib/asaas-parcela";

function Kpi({ icon: Icon, label, value, destaque }: { icon: any; label: string; value: string; destaque?: boolean }) {
  return (
    <Card className="rounded-2xl shadow-sm border-border/60">
      <CardContent className="p-4">
        <Icon className="w-4 h-4 text-muted-foreground" />
        <p className="text-xs text-muted-foreground mt-3">{label}</p>
        <p className={`text-xl font-bold tracking-tight mt-0.5 ${destaque ? "text-destructive" : ""}`}>{value}</p>
      </CardContent>
    </Card>
  );
}

const COR_STATUS: Record<StatusAcordo, "default" | "secondary" | "destructive" | "outline"> = {
  ativo: "default", quitado: "secondary", descumprido: "destructive", cancelado: "outline",
};
const COR_SITUACAO: Record<SituacaoParcela, string> = {
  paga: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300",
  atrasada: "bg-red-100 text-red-800 dark:bg-red-950/50 dark:text-red-300",
  pendente: "bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300",
};

type EdicaoParcela = { id?: string; numero: string; data_vencimento: string; valor: string };
type Baixa = { parcela: ParcelaAcordo; data: string; valor: string };

export default function AcordosJudiciais() {
  const { data, isLoading, isError, refetch } = useAcordosJudiciais();
  const { excluir, salvarParcela, removerParcela } = useAcordoMutations();
  const { canEdit, canDelete } = useFinancialAccess();
  const hoje = hojeFortaleza();

  const [busca, setBusca] = useState("");
  const [statusF, setStatusF] = useState("__all__");
  const [situacaoF, setSituacaoF] = useState("__all__");
  const [mesF, setMesF] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editar, setEditar] = useState<AcordoJudicial | null>(null);
  // A Agenda abre direto um acordo por ?acordo=<id>.
  const [params] = useSearchParams();
  const [abertoId, setAbertoId] = useState<string | null>(params.get("acordo"));
  const [aExcluir, setAExcluir] = useState<AcordoJudicial | null>(null);
  const [baixa, setBaixa] = useState<Baixa | null>(null);
  const [edicao, setEdicao] = useState<EdicaoParcela | null>(null);
  const [parcelaARemover, setParcelaARemover] = useState<ParcelaAcordo | null>(null);

  const porAcordo = useMemo(() => {
    const m = new Map<string, ParcelaAcordo[]>();
    for (const p of data?.parcelas ?? []) {
      const l = m.get(p.acordo_id);
      if (l) l.push(p); else m.set(p.acordo_id, [p]);
    }
    for (const l of m.values()) l.sort((a, b) => a.numero - b.numero);
    return m;
  }, [data]);

  const linhas = useMemo(() => {
    const q = normalize(busca);
    return (data?.acordos ?? [])
      .map((a) => ({ a, ps: porAcordo.get(a.id) ?? [], r: resumoAcordo(a, porAcordo.get(a.id) ?? [], hoje) }))
      .filter(({ a, ps, r }) => {
        if (statusF !== "__all__" && a.status !== statusF) return false;
        if (situacaoF === "atraso" && !(r.emAtraso > 0)) return false;
        if (situacaoF === "a_receber" && !(r.aReceber > 0)) return false;
        if (mesF && !ps.some((p) => p.data_vencimento.startsWith(mesF))) return false;
        if (!q) return true;
        return [a.cliente_nome, a.parte_contraria, a.numero_processo, a.cliente_documento].some((x) => normalize(x).includes(q));
      });
  }, [data, porAcordo, busca, statusF, situacaoF, mesF, hoje]);

  const totais = useMemo(() => {
    const t = { acordado: 0, recebido: 0, aReceber: 0, emAtraso: 0 };
    for (const { a, r } of linhas) {
      if (!acordoContaNosTotais(a)) continue;
      t.acordado += a.valor_total; t.recebido += r.recebido; t.aReceber += r.aReceber; t.emAtraso += r.emAtraso;
    }
    return t;
  }, [linhas]);

  const aberto = abertoId ? data?.acordos.find((a) => a.id === abertoId) ?? null : null;
  const abertoParcelas = aberto ? porAcordo.get(aberto.id) ?? [] : [];
  const abertoResumo = aberto ? resumoAcordo(aberto, abertoParcelas, hoje) : null;
  const abertoHonorarios = aberto ? honorariosDoAcordo(aberto) : null;

  function exportar() {
    const rows = linhas.flatMap(({ a, ps }) =>
      ps.map((p) => ({
        cliente: a.cliente_nome, processo: a.numero_processo ?? "", parte: a.parte_contraria ?? "",
        data_acordo: dataBR(a.data_acordo), valor_acordo: formatBRL(a.valor_total), status: STATUS_ACORDO_LABEL[a.status],
        parcela: `${p.numero}/${ps.length}`, vencimento: dataBR(p.data_vencimento), valor: formatBRL(p.valor),
        situacao: SITUACAO_PARCELA_LABEL[situacaoParcela(p, hoje)],
        pagamento: p.data_pagamento ? dataBR(p.data_pagamento) : "", valor_pago: p.valor_pago == null ? "" : formatBRL(p.valor_pago),
      })),
    );
    exportToCSV(rows, [
      { key: "cliente", label: "Cliente" }, { key: "processo", label: "Processo" }, { key: "parte", label: "Parte contrária" },
      { key: "data_acordo", label: "Data do acordo" }, { key: "valor_acordo", label: "Valor do acordo" }, { key: "status", label: "Situação do acordo" },
      { key: "parcela", label: "Parcela" }, { key: "vencimento", label: "Vencimento" }, { key: "valor", label: "Valor da parcela" },
      { key: "situacao", label: "Situação da parcela" }, { key: "pagamento", label: "Pago em" }, { key: "valor_pago", label: "Valor pago" },
    ], `acordos-judiciais-${hoje}`);
  }

  function confirmarBaixa() {
    if (!baixa || !baixa.data) return;
    salvarParcela.mutate(
      { id: baixa.parcela.id, acordo_id: baixa.parcela.acordo_id, dados: { data_pagamento: baixa.data, valor_pago: baixa.valor ? parseBRL(baixa.valor) : baixa.parcela.valor } },
      { onSuccess: () => setBaixa(null) },
    );
  }

  function salvarEdicao() {
    if (!edicao || !aberto) return;
    const numero = Number(edicao.numero);
    const valor = edicao.valor ? parseBRL(edicao.valor) : 0;
    if (!Number.isInteger(numero) || numero < 1 || !edicao.data_vencimento || !(valor > 0)) return;
    salvarParcela.mutate(
      { id: edicao.id, acordo_id: aberto.id, dados: { numero, data_vencimento: edicao.data_vencimento, valor } },
      { onSuccess: () => setEdicao(null) },
    );
  }

  const edicaoInvalida = !!edicao && (!(Number(edicao.numero) >= 1) || !edicao.data_vencimento || !(parseBRL(edicao.valor) > 0));
  const numeroRepetido = !!edicao && abertoParcelas.some((p) => p.numero === Number(edicao.numero) && p.id !== edicao.id);

  return (
    <ModulePage
      title="Acordos Judiciais"
      description="Controle dos acordos e das parcelas — não entra em Transações nem no ADVBox"
      icon={Scale}
      headerAction={
        <Button variant="outline" asChild>
          <Link to="/financeiro/agenda"><CalendarDays className="w-4 h-4 mr-1" /> Agenda do Financeiro</Link>
        </Button>
      }
    >
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Kpi icon={Receipt} label="Total acordado" value={fmtBRL(totais.acordado)} />
        <Kpi icon={TrendingUp} label="Recebido" value={fmtBRL(totais.recebido)} />
        <Kpi icon={Wallet} label="A receber" value={fmtBRL(totais.aReceber)} />
        <Kpi icon={AlertTriangle} label="Parcelas em atraso" value={fmtBRL(totais.emAtraso)} destaque={totais.emAtraso > 0} />
      </div>

      <Card className="rounded-2xl border-border/60">
        <CardContent className="p-3 flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 absolute left-2.5 top-2.5 text-muted-foreground" />
            <Input className="pl-8" placeholder="Buscar por cliente, parte contrária ou processo" value={busca} onChange={(e) => setBusca(e.target.value)} />
          </div>
          <Select value={statusF} onValueChange={setStatusF}>
            <SelectTrigger className="w-[170px]" aria-label="Situação do acordo"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">Todos os acordos</SelectItem>
              {(Object.keys(STATUS_ACORDO_LABEL) as StatusAcordo[]).map((s) => <SelectItem key={s} value={s}>{STATUS_ACORDO_LABEL[s]}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={situacaoF} onValueChange={setSituacaoF}>
            <SelectTrigger className="w-[170px]" aria-label="Situação das parcelas"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">Todas as parcelas</SelectItem>
              <SelectItem value="atraso">Com parcela em atraso</SelectItem>
              <SelectItem value="a_receber">Com saldo a receber</SelectItem>
            </SelectContent>
          </Select>
          <Input type="month" aria-label="Mês de vencimento" className="w-[170px]" value={mesF} onChange={(e) => setMesF(e.target.value)} />
          {mesF && <Button variant="ghost" onClick={() => setMesF("")}>Limpar mês</Button>}
          <Button variant="outline" onClick={exportar} disabled={linhas.length === 0}><Download className="w-4 h-4 mr-1" /> Exportar</Button>
          {canEdit && <Button onClick={() => { setEditar(null); setFormOpen(true); }}><Plus className="w-4 h-4 mr-1" /> Novo acordo</Button>}
        </CardContent>
      </Card>

      <Card className="rounded-2xl border-border/60">
        <CardContent className="p-0 overflow-x-auto">
          {isError ? (
            <p className="p-8 text-sm text-destructive">Não foi possível carregar os acordos. <Button variant="outline" size="sm" onClick={() => refetch()}>Tentar novamente</Button></p>
          ) : isLoading ? (
            <div className="p-8 flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="w-4 h-4 animate-spin" /> Carregando acordos...</div>
          ) : linhas.length === 0 ? (
            <p className="p-8 text-sm text-muted-foreground text-center">
              {(data?.acordos.length ?? 0) === 0 ? "Nenhum acordo cadastrado. Use “Novo acordo” para começar." : "Nenhum acordo encontrado com estes filtros."}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-xs">Cliente</TableHead>
                  <TableHead className="text-xs">Processo</TableHead>
                  <TableHead className="text-xs">Parte contrária</TableHead>
                  <TableHead className="text-xs text-right">Valor do acordo</TableHead>
                  <TableHead className="text-xs text-center">Parcelas</TableHead>
                  <TableHead className="text-xs text-right">Recebido</TableHead>
                  <TableHead className="text-xs text-right">A receber</TableHead>
                  <TableHead className="text-xs">Próx. vencimento</TableHead>
                  <TableHead className="text-xs">Situação</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {linhas.map(({ a, r }) => (
                  <TableRow key={a.id} className="cursor-pointer" onClick={() => setAbertoId(a.id)}>
                    <TableCell className="text-xs font-medium">{a.cliente_nome}</TableCell>
                    <TableCell className="text-xs">{a.numero_processo || "—"}</TableCell>
                    <TableCell className="text-xs max-w-[200px] truncate">{a.parte_contraria || "—"}</TableCell>
                    <TableCell className="text-xs text-right font-semibold">{fmtBRL(a.valor_total)}</TableCell>
                    <TableCell className="text-xs text-center">{r.pagas}/{r.qtd}</TableCell>
                    <TableCell className="text-xs text-right">{fmtBRL(r.recebido)}</TableCell>
                    <TableCell className="text-xs text-right">
                      {fmtBRL(r.aReceber)}
                      {r.emAtraso > 0 && <span className="block text-[11px] text-destructive">{fmtBRL(r.emAtraso)} em atraso</span>}
                    </TableCell>
                    <TableCell className="text-xs">{dataBR(r.proximoVencimento)}</TableCell>
                    <TableCell><Badge variant={COR_STATUS[a.status]}>{STATUS_ACORDO_LABEL[a.status]}</Badge></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <AcordoJudicialDialog open={formOpen} onOpenChange={setFormOpen} acordo={editar} />

      {/* Detalhe do acordo + parcelas */}
      <Dialog open={!!aberto} onOpenChange={(o) => { if (!o) setAbertoId(null); }}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          {aberto && abertoResumo && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 flex-wrap">
                  {aberto.cliente_nome}
                  <Badge variant={COR_STATUS[aberto.status]}>{STATUS_ACORDO_LABEL[aberto.status]}</Badge>
                </DialogTitle>
                <DialogDescription>
                  {[aberto.numero_processo && `Processo ${aberto.numero_processo}`, aberto.parte_contraria && `contra ${aberto.parte_contraria}`, aberto.vara, aberto.data_acordo && `acordo em ${dataBR(aberto.data_acordo)}`]
                    .filter(Boolean).join(" • ") || "Sem dados do processo"}
                </DialogDescription>
              </DialogHeader>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div className="rounded-xl border border-border/60 p-2.5"><p className="text-muted-foreground">Valor do acordo</p><p className="font-semibold text-sm">{fmtBRL(aberto.valor_total)}</p></div>
                <div className="rounded-xl border border-border/60 p-2.5"><p className="text-muted-foreground">Recebido</p><p className="font-semibold text-sm">{fmtBRL(abertoResumo.recebido)}</p></div>
                <div className="rounded-xl border border-border/60 p-2.5"><p className="text-muted-foreground">A receber</p><p className="font-semibold text-sm">{fmtBRL(abertoResumo.aReceber)}</p></div>
                <div className="rounded-xl border border-border/60 p-2.5">
                  <p className="text-muted-foreground">Honorários</p>
                  <p className="font-semibold text-sm">
                    {abertoHonorarios == null ? "—" : fmtBRL(abertoHonorarios)}
                    {aberto.honorarios_valor == null && aberto.honorarios_percentual != null ? ` (${String(aberto.honorarios_percentual).replace(".", ",")}%)` : ""}
                  </p>
                </div>
              </div>

              {abertoResumo.diferenca !== 0 && (
                <p className="text-xs text-amber-700 dark:text-amber-400 flex items-start gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  A soma das parcelas ({fmtBRL(abertoResumo.somaParcelas)}) é diferente do valor do acordo ({fmtBRL(aberto.valor_total)}).
                </p>
              )}
              {(aberto.forma_pagamento || aberto.observacoes) && (
                <p className="text-xs text-muted-foreground whitespace-pre-wrap">
                  {[aberto.forma_pagamento && `Forma de pagamento: ${aberto.forma_pagamento}`, aberto.observacoes].filter(Boolean).join("\n")}
                </p>
              )}

              <div className="rounded-xl border border-border/60 overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-xs">Parcela</TableHead>
                      <TableHead className="text-xs">Vencimento</TableHead>
                      <TableHead className="text-xs text-right">Valor</TableHead>
                      <TableHead className="text-xs">Situação</TableHead>
                      <TableHead className="text-xs">Pago em</TableHead>
                      <TableHead className="text-xs text-right">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {abertoParcelas.length === 0 && (
                      <TableRow><TableCell colSpan={6} className="text-xs text-center text-muted-foreground py-6">Nenhuma parcela.</TableCell></TableRow>
                    )}
                    {abertoParcelas.map((p) => {
                      const sit = situacaoParcela(p, hoje);
                      return (
                        <TableRow key={p.id}>
                          <TableCell className="text-xs">{p.numero}/{abertoParcelas.length}</TableCell>
                          <TableCell className="text-xs">{dataBR(p.data_vencimento)}</TableCell>
                          <TableCell className="text-xs text-right font-medium">{fmtBRL(p.valor)}</TableCell>
                          <TableCell><span className={`text-[11px] font-medium rounded-full px-2 py-0.5 ${COR_SITUACAO[sit]}`}>{SITUACAO_PARCELA_LABEL[sit]}</span></TableCell>
                          <TableCell className="text-xs">
                            {p.data_pagamento ? `${dataBR(p.data_pagamento)}${p.valor_pago != null && p.valor_pago !== p.valor ? ` • ${fmtBRL(p.valor_pago)}` : ""}` : "—"}
                          </TableCell>
                          <TableCell className="text-right whitespace-nowrap">
                            {canEdit && (p.data_pagamento ? (
                              <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" disabled={salvarParcela.isPending}
                                onClick={() => salvarParcela.mutate({ id: p.id, acordo_id: p.acordo_id, dados: { data_pagamento: null, valor_pago: null } })}>
                                <RotateCcw className="w-3.5 h-3.5 mr-1" /> Desfazer baixa
                              </Button>
                            ) : (
                              <>
                                <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => setBaixa({ parcela: p, data: hoje, valor: formatBRL(p.valor) })}>
                                  <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> Dar baixa
                                </Button>
                                <Button size="icon" variant="ghost" className="h-7 w-7" title="Editar parcela"
                                  onClick={() => setEdicao({ id: p.id, numero: String(p.numero), data_vencimento: p.data_vencimento, valor: formatBRL(p.valor) })}>
                                  <Pencil className="w-3.5 h-3.5" />
                                </Button>
                                <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive hover:text-destructive" title="Remover parcela" onClick={() => setParcelaARemover(p)}>
                                  <Trash2 className="w-3.5 h-3.5" />
                                </Button>
                              </>
                            ))}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>

              <DialogFooter className="gap-2 sm:justify-between">
                <div className="flex gap-2">
                  {canDelete && (
                    <Button variant="outline" className="text-destructive hover:text-destructive" onClick={() => setAExcluir(aberto)}>
                      <Trash2 className="w-4 h-4 mr-1" /> Excluir acordo
                    </Button>
                  )}
                </div>
                {canEdit && (
                  <div className="flex gap-2">
                    <Button variant="outline" onClick={() => setEdicao({ numero: String((abertoParcelas[abertoParcelas.length - 1]?.numero ?? 0) + 1), data_vencimento: "", valor: "" })}>
                      <Plus className="w-4 h-4 mr-1" /> Parcela
                    </Button>
                    <Button onClick={() => { setEditar(aberto); setFormOpen(true); }}><Pencil className="w-4 h-4 mr-1" /> Editar acordo</Button>
                  </div>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Baixa da parcela */}
      <Dialog open={!!baixa} onOpenChange={(o) => { if (!o) setBaixa(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Dar baixa na parcela {baixa?.parcela.numero}</DialogTitle>
            <DialogDescription>Registra o pagamento só neste controle — não cria lançamento em Transações.</DialogDescription>
          </DialogHeader>
          {baixa && (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="bx-data" className="text-xs text-muted-foreground">Data do pagamento</Label>
                <Input id="bx-data" type="date" max={hoje} value={baixa.data} onChange={(e) => setBaixa({ ...baixa, data: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bx-valor" className="text-xs text-muted-foreground">Valor pago (R$)</Label>
                <Input id="bx-valor" inputMode="numeric" value={baixa.valor} onChange={(e) => setBaixa({ ...baixa, valor: maskBRLInput(e.target.value) })} />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setBaixa(null)}>Cancelar</Button>
            <Button onClick={confirmarBaixa} disabled={!baixa?.data || salvarParcela.isPending}>
              {salvarParcela.isPending && <Loader2 className="w-4 h-4 mr-1 animate-spin" />} Confirmar baixa
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Incluir / editar parcela */}
      <Dialog open={!!edicao} onOpenChange={(o) => { if (!o) setEdicao(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>{edicao?.id ? "Editar parcela" : "Nova parcela"}</DialogTitle></DialogHeader>
          {edicao && (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="ep-num" className="text-xs text-muted-foreground">Nº da parcela</Label>
                <Input id="ep-num" type="number" min={1} value={edicao.numero} onChange={(e) => setEdicao({ ...edicao, numero: e.target.value })} />
                {numeroRepetido && <p className="text-[11px] text-destructive">Já existe uma parcela com este número.</p>}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ep-venc" className="text-xs text-muted-foreground">Vencimento</Label>
                <Input id="ep-venc" type="date" value={edicao.data_vencimento} onChange={(e) => setEdicao({ ...edicao, data_vencimento: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ep-valor" className="text-xs text-muted-foreground">Valor (R$)</Label>
                <Input id="ep-valor" inputMode="numeric" value={edicao.valor} onChange={(e) => setEdicao({ ...edicao, valor: maskBRLInput(e.target.value) })} />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEdicao(null)}>Cancelar</Button>
            <Button onClick={salvarEdicao} disabled={edicaoInvalida || numeroRepetido || salvarParcela.isPending}>
              {salvarParcela.isPending && <Loader2 className="w-4 h-4 mr-1 animate-spin" />} Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!parcelaARemover} onOpenChange={(o) => { if (!o) setParcelaARemover(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover a parcela {parcelaARemover?.numero}?</AlertDialogTitle>
            <AlertDialogDescription>
              Vencimento {dataBR(parcelaARemover?.data_vencimento)} • {fmtBRL(parcelaARemover?.valor ?? 0)}. A parcela sai deste acordo e da Agenda do Financeiro.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => { if (parcelaARemover) removerParcela.mutate({ id: parcelaARemover.id, acordo_id: parcelaARemover.acordo_id }); setParcelaARemover(null); }}>
              Remover
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!aExcluir} onOpenChange={(o) => { if (!o) setAExcluir(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir o acordo de {aExcluir?.cliente_nome}?</AlertDialogTitle>
            <AlertDialogDescription>
              O acordo e todas as parcelas saem deste controle e da Agenda do Financeiro. Nada é alterado em Transações nem no ADVBox.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => { if (aExcluir) excluir.mutate(aExcluir.id, { onSuccess: () => setAbertoId(null) }); setAExcluir(null); }}>
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ModulePage>
  );
}
