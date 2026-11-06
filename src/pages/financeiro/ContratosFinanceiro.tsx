/**
 * Financeiro → Contratos. Agrupa lançamentos EXISTENTES de receita em contratos.
 * Nunca cria, altera ou apaga lançamentos — só grava fin_contratos / fin_contrato_lancamentos.
 */
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FileSignature, Plus, Search, Loader2, Link2, Unlink, Trash2, AlertTriangle, Receipt, TrendingUp, Wallet } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { ModulePage } from "@/components/layout/ModulePage";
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
  fetchContratosEVinculos, fetchLancamentosPorIds, isRecebido, isCancelado, resumoContrato,
  type Contrato, type LancVinculado,
} from "@/lib/faturamentoContratos";

const fmtData = (d: string | null) => (d ? d.split("-").reverse().join("/") : "—");
const STATUS_LABEL: Record<string, string> = { ativo: "Ativo", encerrado: "Encerrado", cancelado: "Cancelado" };

type Form = { cliente_nome: string; descricao: string; valor_total: string; data_contrato: string; observacoes: string; status: Contrato["status"] };
const emptyForm = (): Form => ({ cliente_nome: "", descricao: "", valor_total: "", data_contrato: new Date().toISOString().slice(0, 10), observacoes: "", status: "ativo" });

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
  const ids = useMemo(() => Array.from(new Set((data?.vinculos || []).map((v) => v.lancamento_id))).sort(), [data]);
  const { data: lancs = [] } = useQuery({
    queryKey: ["fin-contratos-lancs", ids],
    queryFn: () => fetchLancamentosPorIds(ids),
    enabled: !!data,
    staleTime: 0,
    refetchOnMount: "always",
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

  const lancMap = useMemo(() => new Map(lancs.map((l) => [l.id, l])), [lancs]);
  const porContrato = useMemo(() => {
    const m = new Map<string, LancVinculado[]>();
    for (const v of data?.vinculos || []) {
      const l = lancMap.get(v.lancamento_id);
      if (!l) continue;
      if (!m.has(v.contrato_id)) m.set(v.contrato_id, []);
      m.get(v.contrato_id)!.push(l);
    }
    return m;
  }, [data, lancMap]);

  const linhas = useMemo(() => {
    const q = normalize(busca);
    return (data?.contratos || [])
      .filter((c) => (statusF === "__all__" || c.status === statusF) && (!q || normalize(c.cliente_nome).includes(q)))
      .map((c) => ({ c, r: resumoContrato(c, porContrato.get(c.id) || []) }));
  }, [data, busca, statusF, porContrato]);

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
    if (!(valor > 0)) return toast.error("Informe um valor total maior que zero");
    if (!form.data_contrato) return toast.error("Informe a data do contrato");
    setSaving(true);
    const payload = {
      cliente_nome: form.cliente_nome.trim(), descricao: form.descricao.trim() || null,
      valor_total: Math.round(valor * 100) / 100, data_contrato: form.data_contrato,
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

      <Card className="rounded-2xl border-border/60 mb-4">
        <CardContent className="p-3 flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 absolute left-2.5 top-2.5 text-muted-foreground" />
            <Input className="pl-8" placeholder="Buscar por cliente" value={busca} onChange={(e) => setBusca(e.target.value)} />
          </div>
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
          {isLoading ? (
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
                    <TableCell className="text-xs text-right font-semibold">{fmtBRL(Number(c.valor_total))}</TableCell>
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
              <div className="grid grid-cols-2 gap-3">
                <div><Label>Valor total (R$)</Label><Input inputMode="decimal" placeholder="6.500,00" value={form.valor_total} onChange={(e) => setForm({ ...form, valor_total: e.target.value })} /></div>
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
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          {aberto && abertoResumo && (
            <>
              <DialogHeader><DialogTitle>{aberto.cliente_nome}</DialogTitle></DialogHeader>
              <div className="text-sm space-y-1">
                <p><span className="text-muted-foreground">Descrição:</span> {aberto.descricao || "—"}</p>
                <p><span className="text-muted-foreground">Data:</span> {fmtData(aberto.data_contrato)} · <span className="text-muted-foreground">Status:</span> {STATUS_LABEL[aberto.status]}</p>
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
                    <TableHead />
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
                      <TableCell><Button size="sm" variant="ghost" onClick={() => desvincular(l.id)}><Unlink className="w-3.5 h-3.5 mr-1" /> Desvincular</Button></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <DialogFooter className="gap-2 flex-wrap">
                <Button variant="outline" className="text-destructive" onClick={() => setExcluir(aberto)}><Trash2 className="w-4 h-4 mr-1" /> Excluir contrato</Button>
                <Button variant="outline" onClick={() => {
                  setEditId(aberto.id);
                  setForm({ cliente_nome: aberto.cliente_nome, descricao: aberto.descricao || "", valor_total: String(aberto.valor_total).replace(".", ","), data_contrato: aberto.data_contrato, observacoes: aberto.observacoes || "", status: aberto.status });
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
          vinculados={new Set((data?.vinculos || []).map((v) => v.lancamento_id))}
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

function VincularDialog({ contrato, vinculados, onClose, onDone }: {
  contrato: Contrato; vinculados: Set<string>; onClose: () => void; onDone: () => void;
}) {
  const [termo, setTermo] = useState(contrato.cliente_nome);
  const [busca, setBusca] = useState(contrato.cliente_nome);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);

  const { data = [], isLoading } = useQuery({
    queryKey: ["fin-contratos-busca", busca],
    queryFn: async () => {
      const t = busca.trim().replace(/[%,()]/g, " ");
      let q = (supabase as any).from("fin_lancamentos")
        .select("id,descricao,valor,status,data_vencimento,data_pagamento,cliente_nome,deleted_at")
        .eq("tipo", "receita").is("deleted_at", null)
        .order("data_vencimento", { ascending: true }).limit(200);
      if (t) q = q.or(`cliente_nome.ilike.%${t}%,descricao.ilike.%${t}%`);
      const { data, error } = await q;
      if (error) throw error;
      return (data || []) as LancVinculado[];
    },
    staleTime: 0,
  });
  const livres = data.filter((l) => !vinculados.has(l.id));
  const soma = livres.filter((l) => sel.has(l.id)).reduce((a, l) => a + Math.abs(Number(l.valor || 0)), 0);

  const vincular = async () => {
    if (sel.size === 0) return;
    setSaving(true);
    const rows = Array.from(sel).map((lancamento_id) => ({ contrato_id: contrato.id, lancamento_id }));
    const { error } = await (supabase as any).from("fin_contrato_lancamentos").insert(rows);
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
        <p className="text-xs text-muted-foreground">Mostra só receitas que ainda não estão em nenhum contrato.</p>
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
