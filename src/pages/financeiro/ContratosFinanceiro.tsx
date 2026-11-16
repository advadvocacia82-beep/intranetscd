/**
 * Financeiro → Contratos. Agrupa lançamentos EXISTENTES de receita em contratos.
 * Nunca cria, altera ou apaga lançamentos — só grava fin_contratos / fin_contrato_lancamentos.
 */
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FileSignature, Plus, Search, Loader2, Link2, Unlink, Trash2, AlertTriangle, Receipt, TrendingUp, Wallet } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import ModulePage from "@/components/layout/ModulePage";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { fmtBRL, normalize } from "@/lib/faturamentoCliente";
import {
  fetchContratosEVinculos, fetchReceitasContratos, atribuirLancamentos, contarExitoIndefinido, todayISO, isRecebido, isCancelado, resumoContrato,
  type Contrato, type LancVinculado, type Vinculo,
} from "@/lib/faturamentoContratos";

const fmtData = (d: string | null) => (d ? d.split("-").reverse().join("/") : "—");
/** Vencimento crescente; sem vencimento vai para o fim; empate resolvido pela data de pagamento. */
const porVencimento = (a: LancVinculado, b: LancVinculado) =>
  (a.data_vencimento || "\uffff").localeCompare(b.data_vencimento || "\uffff") ||
  (a.data_pagamento || "\uffff").localeCompare(b.data_pagamento || "\uffff");
const STATUS_LABEL: Record<string, string> = { ativo: "Ativo", encerrado: "Encerrado", cancelado: "Cancelado" };

type Form = { cliente_nome: string; descricao: string; valor_total: string; data_contrato: string; observacoes: string; status: Contrato["status"]; tipo_honorario: "fixo" | "percentual" | "misto"; percentual: string; base_percentual: string };
const emptyForm = (): Form => ({ cliente_nome: "", descricao: "", valor_total: "", data_contrato: todayISO(), observacoes: "", status: "ativo", tipo_honorario: "fixo", percentual: "", base_percentual: "" });

function Kpi({ icon: Icon, label, value }: { icon: any; label: string; value: string }) {
  return (
    <Card className="rounded-2xl shadow-sm border-border/60">
      <CardContent className="p-4">
        <Icon className="w-4 h-4 text-muted-foreground" />
        <p className="text-xs text-muted-foreground mt-3">{label}</p>
        <p className="text-xl font-bold tracking-tight mt-0.5">{value}</p>
      </CardContent>
    </Card>
  );
}

function parseValor(v: string) {
  const s = v.trim().replace(/\s|R\$/g, "");
  const n = s.includes(",") ? Number(s.replace(/\./g, "").replace(",", ".")) : Number(s);
  return Number.isFinite(n) ? n : NaN;
}

export default function ContratosFinanceiro() {
  const qc = useQueryClient();
  const [busca, setBusca] = useState("");
  const [mesF, setMesF] = useState("");
  const [statusF, setStatusF] = useState("__all__");
  const [form, setForm] = useState<Form | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [abertoId, setAbertoId] = useState<string | null>(null);
  const [excluir, setExcluir] = useState<Contrato | null>(null);
  const [vincularOpen, setVincularOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["fin-contratos"],
    queryFn: fetchContratosEVinculos,
    staleTime: 0,
    refetchOnMount: "always",
  });
  const { data: lancs = [], isLoading: loadingLancs, error: erroLancs } = useQuery({
    queryKey: ["fin-contratos-lancs"], queryFn: fetchReceitasContratos,
    staleTime: 0, refetchOnMount: "always", refetchOnWindowFocus: false,
  });
  const { data: nomes = [] } = useQuery({
    queryKey: ["fin-contratos-nomes"],
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("fin_lancamentos").select("cliente_nome")
        .eq("tipo", "receita").is("deleted_at", null).not("cliente_nome", "is", null).limit(5000);
      if (error) throw error;
      return Array.from(new Set((data || []).map((r: any) => String(r.cliente_nome).trim()).filter(Boolean))).sort() as string[];
    },
    staleTime: 5 * 60_000,
  });

  const atribuicoes = useMemo(() => atribuirLancamentos(lancs, data?.contratos || [], data?.vinculos || []), [lancs, data]);
  const porContrato = useMemo(() => {
    const m = new Map<string, LancVinculado[]>();
    for (const l of lancs) {
      const a = atribuicoes.get(l.id); if (!a) continue;
      const lista = m.get(a.contrato_id) || []; lista.push(l); m.set(a.contrato_id, lista);
    }
    for (const lista of m.values()) lista.sort(porVencimento);
    return m;
  }, [lancs, atribuicoes]);

  const linhas = useMemo(() => {
    const q = normalize(busca);
    return (data?.contratos || [])
      .filter((c) => (!mesF || c.data_contrato.startsWith(mesF)) && (statusF === "__all__" || c.status === statusF) && (!q || normalize(c.cliente_nome).includes(q)))
      .map((c) => ({ c, r: resumoContrato(c, porContrato.get(c.id) || []) }));
  }, [data, busca, statusF, mesF, porContrato]);

  const totais = useMemo(() => linhas.reduce((a, { r }) => ({
    contratado: a.contratado + r.contratado, recebido: a.recebido + r.recebido,
    saldo: a.saldo + r.saldo, emAtraso: a.emAtraso + r.emAtraso,
  }), { contratado: 0, recebido: 0, saldo: 0, emAtraso: 0 }), [linhas]);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["fin-contratos"] });
    qc.invalidateQueries({ queryKey: ["fin-contratos-lancs"] });
    qc.invalidateQueries({ queryKey: ["faturamento-cliente"] });
  };

  const salvar = async () => {
    if (!form) return;
    const valor = parseValor(form.valor_total);
    if (!form.cliente_nome.trim()) return toast.error("Informe o cliente");
    if (form.tipo_honorario !== "percentual" && !(valor > 0)) return toast.error("Informe um valor total maior que zero");
    if (form.tipo_honorario !== "fixo" && !(parseValor(form.percentual) > 0)) return toast.error("Informe um percentual maior que zero");
    if (!form.data_contrato) return toast.error("Informe a data do contrato");
    setSaving(true);
    const payload = {
      cliente_nome: form.cliente_nome.trim(), descricao: form.descricao.trim() || null,
      valor_total: form.tipo_honorario === "percentual" ? null : Math.round(valor * 100) / 100,
      tipo_honorario: form.tipo_honorario, percentual: form.tipo_honorario === "fixo" ? null : parseValor(form.percentual), base_percentual: form.tipo_honorario === "fixo" ? null : form.base_percentual.trim() || null, data_contrato: form.data_contrato,
      observacoes: form.observacoes.trim() || null, status: form.status,
    };
    const q = editId
      ? (supabase as any).from("fin_contratos").update(payload).eq("id", editId)
      : (supabase as any).from("fin_contratos").insert(payload);
    const { error } = await q;
    setSaving(false);
    if (error) return toast.error("Não foi possível salvar: " + error.message);
    toast.success(editId ? "Contrato atualizado" : "Contrato cadastrado");
    setForm(null); setEditId(null); refresh();
  };

  const desvincular = async (lancamentoId: string) => {
    const { error } = await (supabase as any).from("fin_contrato_lancamentos").delete().eq("lancamento_id", lancamentoId);
    if (error) return toast.error("Erro ao desvincular: " + error.message);
    toast.success("Vínculo removido. O lançamento continua em Transações.");
    refresh();
  };

  const definirVinculo = async (lancamento_id: string, contrato_id: string | null) => {
    const { error } = await supabase.from("fin_contrato_lancamentos").upsert({ lancamento_id, contrato_id, modo: contrato_id ? "manual" : "excluido" }, { onConflict: "lancamento_id" });
    if (error) return toast.error(error.message);
    toast.success(contrato_id ? "Vínculo confirmado" : "Receita mantida como avulsa. Transações não foi alterada."); refresh();
  };

  const confirmarExclusao = async () => {
    if (!excluir) return;
    const { error: e1 } = await (supabase as any).from("fin_contrato_lancamentos").delete().eq("contrato_id", excluir.id);
    if (e1) return toast.error("Erro ao remover vínculos: " + e1.message);
    const { error } = await (supabase as any).from("fin_contratos").update({ deleted_at: new Date().toISOString() }).eq("id", excluir.id);
    if (error) return toast.error("Erro ao excluir: " + error.message);
    toast.success("Contrato excluído. Nenhum lançamento foi apagado.");
    setExcluir(null); setAbertoId(null); refresh();
  };

  const aberto = abertoId ? data?.contratos.find((c) => c.id === abertoId) || null : null;
  const abertoLancs = aberto ? porContrato.get(aberto.id) || [] : [];
  const abertoResumo = aberto ? resumoContrato(aberto, abertoLancs) : null;
  const diferenca = aberto && abertoResumo ? Math.round((Number(aberto.valor_total) - abertoResumo.somaVinculados) * 100) / 100 : 0;

  return (
    <ModulePage title="Contratos" description="Valor total de cada contrato e os lançamentos de Transações que pertencem a ele" icon={FileSignature}>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
        <Kpi icon={Receipt} label="Total contratado" value={fmtBRL(totais.contratado)} />
        <Kpi icon={TrendingUp} label="Total recebido" value={fmtBRL(totais.recebido)} />
        <Kpi icon={Wallet} label="Saldo a receber" value={fmtBRL(totais.saldo)} />
        <Kpi icon={AlertTriangle} label="Valores em atraso" value={fmtBRL(totais.emAtraso)} />
      </div>

      <p className="text-xs text-muted-foreground mb-4">{contarExitoIndefinido(linhas.map(l => l.c), lancs, data?.vinculos || [])} contrato(s) de êxito com valor a definir</p>
      <Card className="rounded-2xl border-border/60 mb-4">
        <CardContent className="p-3 flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 absolute left-2.5 top-2.5 text-muted-foreground" />
            <Input className="pl-8" placeholder="Buscar por cliente" value={busca} onChange={(e) => setBusca(e.target.value)} />
          </div>
          <Input type="month" aria-label="Mês e ano do contrato" className="w-[180px]" value={mesF} onChange={e => setMesF(e.target.value)} />
          <Button variant="outline" onClick={() => setMesF("")}>Todos os períodos</Button>
          <Select value={statusF} onValueChange={setStatusF}>
            <SelectTrigger className="w-[160px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">Todos os status</SelectItem>
              <SelectItem value="ativo">Ativo</SelectItem>
              <SelectItem value="encerrado">Encerrado</SelectItem>
              <SelectItem value="cancelado">Cancelado</SelectItem>
            </SelectContent>
          </Select>
          <Button onClick={() => { setEditId(null); setForm(emptyForm()); }}><Plus className="w-4 h-4 mr-1" /> Novo contrato</Button>
        </CardContent>
      </Card>

      <Card className="rounded-2xl border-border/60">
        <CardContent className="p-0 overflow-x-auto">
          {erroLancs ? <p className="p-8 text-destructive">Não foi possível carregar os lançamentos. <Button variant="outline" onClick={refresh}>Tentar novamente</Button></p> : isLoading || loadingLancs ? (
            <div className="p-8 flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="w-4 h-4 animate-spin" /> Carregando contratos...</div>
          ) : linhas.length === 0 ? (
            <p className="p-8 text-sm text-muted-foreground text-center">Nenhum contrato cadastrado.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-xs">Cliente</TableHead>
                  <TableHead className="text-xs">Descrição</TableHead>
                  <TableHead className="text-xs">Data</TableHead>
                  <TableHead className="text-xs text-right">Valor total</TableHead>
                  <TableHead className="text-xs text-right">Recebido</TableHead>
                  <TableHead className="text-xs text-right">Saldo</TableHead>
                  <TableHead className="text-xs text-right">Em atraso</TableHead>
                  <TableHead className="text-xs text-center">Lanç.</TableHead>
                  <TableHead className="text-xs">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {linhas.map(({ c, r }) => (
                  <TableRow key={c.id} className="cursor-pointer" onClick={() => setAbertoId(c.id)}>
                    <TableCell className="text-xs font-medium">{c.cliente_nome}</TableCell>
                    <TableCell className="text-xs max-w-[240px] truncate">{c.descricao || "—"}</TableCell>
                    <TableCell className="text-xs">{fmtData(c.data_contrato)}</TableCell>
                    <TableCell className="text-xs text-right font-semibold">{c.tipo_honorario === "percentual" && r.qtd === 0 ? `${c.percentual}% — valor a definir` : fmtBRL(r.contratado)}</TableCell>
                    <TableCell className="text-xs text-right">{fmtBRL(r.recebido)}</TableCell>
                    <TableCell className="text-xs text-right">{fmtBRL(r.saldo)}</TableCell>
                    <TableCell className="text-xs text-right text-destructive">{fmtBRL(r.emAtraso)}</TableCell>
                    <TableCell className="text-xs text-center">{r.qtd}</TableCell>
                    <TableCell><Badge variant={c.status === "ativo" ? "default" : "secondary"}>{STATUS_LABEL[c.status]}</Badge></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Novo / editar */}
      <Dialog open={!!form} onOpenChange={(o) => { if (!o) { setForm(null); setEditId(null); } }}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>{editId ? "Editar contrato" : "Novo contrato"}</DialogTitle></DialogHeader>
          {form && (
            <div className="space-y-3">
              <div>
                <Label>Cliente</Label>
                <Input list="fin-contratos-clientes" value={form.cliente_nome} onChange={(e) => setForm({ ...form, cliente_nome: e.target.value })} placeholder="Digite o nome do cliente" />
                <datalist id="fin-contratos-clientes">{nomes.map((n) => <option key={n} value={n} />)}</datalist>
              </div>
              <div><Label>Descrição (objeto do contrato)</Label><Input value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} /></div>
              <div><Label>Tipo de honorário</Label><Select value={form.tipo_honorario} onValueChange={v => setForm({ ...form, tipo_honorario: v as Form["tipo_honorario"] })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="fixo">Valor fixo</SelectItem><SelectItem value="percentual">Percentual (êxito)</SelectItem><SelectItem value="misto">Fixo + percentual</SelectItem></SelectContent></Select></div>
              {form.tipo_honorario !== "fixo" && <><div><Label>Percentual (%)</Label><Input inputMode="decimal" value={form.percentual} onChange={e => setForm({ ...form, percentual: e.target.value })} /></div><div><Label>Base do percentual</Label><Input value={form.base_percentual} onChange={e => setForm({ ...form, base_percentual: e.target.value })} /></div></>}
              <div className="grid grid-cols-2 gap-3">
                {form.tipo_honorario !== "percentual" && <div><Label>Valor total (R$)</Label><Input inputMode="decimal" placeholder="6.500,00" value={form.valor_total} onChange={(e) => setForm({ ...form, valor_total: e.target.value })} /></div>}
                <div><Label>Data do contrato</Label><Input type="date" value={form.data_contrato} onChange={(e) => setForm({ ...form, data_contrato: e.target.value })} /></div>
              </div>
              {editId && (
                <div>
                  <Label>Status</Label>
                  <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v as Form["status"] })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ativo">Ativo</SelectItem>
                      <SelectItem value="encerrado">Encerrado</SelectItem>
                      <SelectItem value="cancelado">Cancelado</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}
              <div><Label>Observações</Label><Textarea value={form.observacoes} onChange={(e) => setForm({ ...form, observacoes: e.target.value })} /></div>
              <p className="text-xs text-muted-foreground">Cadastrar o contrato não cria lançamento nem cobrança. Os recebimentos continuam em Transações.</p>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => { setForm(null); setEditId(null); }}>Cancelar</Button>
            <Button onClick={salvar} disabled={saving}>{saving && <Loader2 className="w-4 h-4 mr-1 animate-spin" />} Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Detalhe */}
      <Dialog open={!!aberto && !form && !vincularOpen && !excluir} onOpenChange={(o) => { if (!o) setAbertoId(null); }}>
        <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto">
          {aberto && abertoResumo && (
            <>
              <DialogHeader><DialogTitle>{aberto.cliente_nome}</DialogTitle></DialogHeader>
              <div className="text-sm space-y-1">
                <p><span className="text-muted-foreground">Descrição:</span> {aberto.descricao || "—"}</p>
                <p><span className="text-muted-foreground">Data:</span> {fmtData(aberto.data_contrato)} · <span className="text-muted-foreground">Status:</span> {STATUS_LABEL[aberto.status]}</p>
                {aberto.tipo_honorario !== "fixo" && aberto.percentual && <p>{aberto.percentual}% — {aberto.base_percentual || "êxito"}{aberto.tipo_honorario === "percentual" && !abertoResumo.qtd ? " — valor a definir" : ""}</p>}
                {aberto.observacoes && <p className="whitespace-pre-wrap"><span className="text-muted-foreground">Observações:</span> {aberto.observacoes}</p>}
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                <Kpi icon={Receipt} label="Contratado" value={fmtBRL(abertoResumo.contratado)} />
                <Kpi icon={TrendingUp} label="Recebido" value={fmtBRL(abertoResumo.recebido)} />
                <Kpi icon={Wallet} label="Saldo a receber" value={fmtBRL(abertoResumo.saldo)} />
                <Kpi icon={AlertTriangle} label="Em atraso" value={fmtBRL(abertoResumo.emAtraso)} />
              </div>
              {Math.abs(diferenca) >= 0.01 && (
                <div className="rounded-xl border border-border bg-muted/50 p-3 text-sm flex gap-2">
                  <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                  Diferença de {fmtBRL(Math.abs(diferenca))} entre o contrato e os lançamentos vinculados.
                </div>
              )}
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-xs">Vencimento</TableHead>
                    <TableHead className="text-xs">Descrição</TableHead>
                    <TableHead className="text-xs text-right">Valor</TableHead>
                    <TableHead className="text-xs">Status</TableHead>
                    <TableHead className="text-xs">Pagamento</TableHead>
                    <TableHead className="text-xs min-w-[240px]">Origem / vínculo</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {abertoLancs.length === 0 ? (
                    <TableRow><TableCell colSpan={6} className="text-xs text-muted-foreground text-center">Nenhum lançamento vinculado.</TableCell></TableRow>
                  ) : abertoLancs.map((l) => (
                    <TableRow key={l.id}>
                      <TableCell className="text-xs">{fmtData(l.data_vencimento)}</TableCell>
                      <TableCell className="text-xs max-w-[260px] truncate">{l.descricao || "—"}</TableCell>
                      <TableCell className="text-xs text-right">{fmtBRL(Math.abs(Number(l.valor || 0)))}</TableCell>
                      <TableCell className="text-xs">{isCancelado(l) ? "Cancelado" : isRecebido(l) ? "Recebido" : "Pendente"}</TableCell>
                      <TableCell className="text-xs">{fmtData(l.data_pagamento)}</TableCell>
                      <TableCell className="min-w-[240px] max-w-[320px]">
                        <p className="text-xs">{atribuicoes.get(l.id)?.origem === "manual" ? "Vinculado" : "Automático (cliente + data)"}</p>
                        {atribuicoes.get(l.id)?.origem === "manual" ? (
                          <Button size="sm" variant="ghost" className="h-auto whitespace-normal text-left py-1.5 leading-tight" onClick={() => desvincular(l.id)}><Unlink className="w-3.5 h-3.5 mr-1" />Desvincular</Button>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            <Button size="sm" variant="outline" className="h-auto whitespace-normal text-left py-1.5 leading-tight" onClick={() => definirVinculo(l.id, aberto.id)}>Confirmar vínculo</Button>
                            <Button size="sm" variant="ghost" className="h-auto whitespace-normal text-left py-1.5 leading-tight" onClick={() => definirVinculo(l.id, null)}>Não pertence a este contrato</Button>
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <DialogFooter className="gap-2 flex-wrap">
                <Button variant="outline" className="text-destructive" onClick={() => setExcluir(aberto)}><Trash2 className="w-4 h-4 mr-1" /> Excluir contrato</Button>
                <Button variant="outline" onClick={() => {
                  setEditId(aberto.id);
                  setForm({ cliente_nome: aberto.cliente_nome, descricao: aberto.descricao || "", valor_total: String(aberto.valor_total || "").replace(".", ","), data_contrato: aberto.data_contrato, observacoes: aberto.observacoes || "", status: aberto.status, tipo_honorario: aberto.tipo_honorario || "fixo", percentual: String(aberto.percentual || "").replace(".", ","), base_percentual: aberto.base_percentual || "" });
                }}>Editar dados</Button>
                <Button onClick={() => setVincularOpen(true)}><Link2 className="w-4 h-4 mr-1" /> Vincular lançamentos</Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {aberto && vincularOpen && (
        <VincularDialog
          contrato={aberto}
          vinculos={data?.vinculos || []}
          receitas={lancs}
          automaticos={new Set(abertoLancs.filter(l => atribuicoes.get(l.id)?.origem === "automatico").map(l => l.id))}
          onClose={() => setVincularOpen(false)}
          onDone={() => { setVincularOpen(false); refresh(); }}
        />
      )}

      <AlertDialog open={!!excluir} onOpenChange={(o) => { if (!o) setExcluir(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir este contrato?</AlertDialogTitle>
            <AlertDialogDescription>
              O contrato de {excluir?.cliente_nome} sai da lista e os vínculos são removidos. Nenhum lançamento de Transações é apagado ou alterado.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={confirmarExclusao}>Excluir contrato</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ModulePage>
  );
}

function VincularDialog({ contrato, vinculos, receitas, automaticos, onClose, onDone }: {
  contrato: Contrato; vinculos: Vinculo[]; receitas: LancVinculado[]; automaticos: Set<string>; onClose: () => void; onDone: () => void;
}) {
  const [termo, setTermo] = useState(contrato.cliente_nome);
  const [busca, setBusca] = useState(contrato.cliente_nome);
  const [sel, setSel] = useState<Set<string>>(new Set(automaticos));
  const [saving, setSaving] = useState(false);
  const isLoading = false;
  const bloqueados = new Set(vinculos.filter(v => v.modo !== "excluido" && v.contrato_id !== contrato.id).map(v => v.lancamento_id));
  const proprios = new Set(vinculos.filter(v => v.modo !== "excluido" && v.contrato_id === contrato.id).map(v => v.lancamento_id));
  const livres = receitas.filter(l => !isCancelado(l) && !bloqueados.has(l.id) && !proprios.has(l.id) && (automaticos.has(l.id) || normalize(`${l.cliente_nome} ${l.descricao}`).includes(normalize(busca))));
  const soma = livres.filter(l => sel.has(l.id)).reduce((a,l) => a + Math.abs(Number(l.valor || 0)),0);

  const vincular = async () => {
    if (sel.size === 0) return;
    setSaving(true);
    const rows = Array.from(sel).map((lancamento_id) => ({ contrato_id: contrato.id, lancamento_id, modo: "manual" }));
    const { error } = await (supabase as any).from("fin_contrato_lancamentos").upsert(rows, { onConflict: "lancamento_id" });
    setSaving(false);
    if (error) {
      return toast.error(error.code === "23505" ? "Um dos lançamentos já está em outro contrato. Atualize e tente de novo." : "Erro ao vincular: " + error.message);
    }
    toast.success(`${rows.length} lançamento(s) vinculado(s)`);
    onDone();
  };

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Vincular lançamentos — {contrato.cliente_nome}</DialogTitle></DialogHeader>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); setBusca(termo); }}>
          <Input value={termo} onChange={(e) => setTermo(e.target.value)} placeholder="Nome do cliente ou descrição" />
          <Button type="submit" variant="outline"><Search className="w-4 h-4" /></Button>
        </form>
        <p className="text-xs text-muted-foreground">Receitas atribuídas automaticamente a este contrato aparecem selecionadas.</p>
        {isLoading ? (
          <div className="p-6 flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="w-4 h-4 animate-spin" /> Buscando...</div>
        ) : livres.length === 0 ? (
          <p className="p-6 text-sm text-muted-foreground text-center">Nenhum lançamento disponível.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-8" />
                <TableHead className="text-xs">Cliente</TableHead>
                <TableHead className="text-xs">Vencimento</TableHead>
                <TableHead className="text-xs">Descrição</TableHead>
                <TableHead className="text-xs text-right">Valor</TableHead>
                <TableHead className="text-xs">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {livres.map((l) => (
                <TableRow key={l.id}>
                  <TableCell>
                    <Checkbox checked={sel.has(l.id)} onCheckedChange={(c) => {
                      const n = new Set(sel); if (c) n.add(l.id); else n.delete(l.id); setSel(n);
                    }} />
                  </TableCell>
                  <TableCell className="text-xs max-w-[160px] truncate">{l.cliente_nome}</TableCell>
                  <TableCell className="text-xs">{fmtData(l.data_vencimento)}</TableCell>
                  <TableCell className="text-xs max-w-[220px] truncate">{l.descricao || "—"}</TableCell>
                  <TableCell className="text-xs text-right">{fmtBRL(Math.abs(Number(l.valor || 0)))}</TableCell>
                  <TableCell className="text-xs">{isCancelado(l) ? "Cancelado" : isRecebido(l) ? "Recebido" : "Pendente"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        <DialogFooter className="items-center gap-3">
          <span className="text-sm mr-auto">{sel.size} selecionado(s) · {fmtBRL(soma)}</span>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button onClick={vincular} disabled={saving || sel.size === 0}>{saving && <Loader2 className="w-4 h-4 mr-1 animate-spin" />} Vincular</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
