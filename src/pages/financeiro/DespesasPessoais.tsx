import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Loader2, Lock, Pencil, Plus, Search, Trash2, Wallet } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import ModulePage from "@/components/layout/ModulePage";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { hojeFortaleza } from "@/lib/inssJudicial";
import {
  CATEGORIAS_PESSOAIS, FORMAS_PAGAMENTO, brl, dataBr, lerValor, limitesDoMes, mesDeslocado, resumirMes, rotuloMes,
  type DespesaPessoal,
} from "@/lib/despesasPessoais";

const TABELA = "fin_despesas_pessoais" as const;

type Form = {
  id: string | null;
  descricao: string;
  valor: string;
  data: string;
  categoria: string;
  forma_pagamento: string;
  pago: boolean;
  observacao: string;
};

const formVazio = (): Form => ({
  id: null, descricao: "", valor: "", data: hojeFortaleza(), categoria: "Outros", forma_pagamento: "Pix", pago: true, observacao: "",
});

/**
 * Despesa pessoal: controle PRIVADO de cada usuário. Só a própria pessoa vê os seus lançamentos (garantido pelo
 * banco). Nada daqui entra nos números do escritório.
 */
export default function DespesasPessoais() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [mes, setMes] = useState(() => hojeFortaleza().slice(0, 7));
  const [busca, setBusca] = useState("");
  const [categoria, setCategoria] = useState("todas");
  const [form, setForm] = useState<Form | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [excluir, setExcluir] = useState<DespesaPessoal | null>(null);

  const { inicio, fim } = limitesDoMes(mes);
  const { data: despesas = [], isLoading, error } = useQuery<DespesaPessoal[]>({
    queryKey: ["despesas-pessoais", user?.id, mes],
    enabled: !!user,
    refetchOnMount: "always",
    queryFn: async () => {
      const out: DespesaPessoal[] = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await (supabase as any)
          .from(TABELA)
          .select("id, descricao, valor, data, categoria, forma_pagamento, pago, observacao")
          .gte("data", inicio)
          .lte("data", fim)
          .order("data", { ascending: false })
          .order("id", { ascending: true })
          .range(from, from + 999);
        if (error) throw error;
        out.push(...((data || []) as DespesaPessoal[]).map((d) => ({ ...d, valor: Number(d.valor) })));
        if (!data || data.length < 1000) break;
      }
      return out;
    },
  });

  const resumo = useMemo(() => resumirMes(despesas), [despesas]);
  const lista = useMemo(() => {
    const q = busca.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
    return despesas.filter((d) => {
      if (categoria !== "todas" && d.categoria !== categoria) return false;
      if (!q) return true;
      return [d.descricao, d.categoria, d.forma_pagamento, d.observacao].join(" ")
        .normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().includes(q);
    });
  }, [despesas, busca, categoria]);

  const salvar = async () => {
    if (!form) return;
    const valor = lerValor(form.valor);
    if (!form.descricao.trim()) return toast.error("Informe a descrição.");
    if (valor === null) return toast.error("Informe um valor maior que zero (ex.: 150,90).");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.data)) return toast.error("Informe a data.");
    const payload = {
      descricao: form.descricao.trim(),
      valor,
      data: form.data,
      categoria: form.categoria || "Outros",
      forma_pagamento: form.forma_pagamento || null,
      pago: form.pago,
      observacao: form.observacao.trim() || null,
    };
    setSalvando(true);
    try {
      const q = form.id
        ? (supabase as any).from(TABELA).update(payload).eq("id", form.id).select("id")
        : (supabase as any).from(TABELA).insert({ ...payload, user_id: user!.id }).select("id");
      const { data, error } = await q;
      if (error) throw error;
      if (!data || data.length === 0) throw new Error("Não foi possível salvar (sem permissão).");
      toast.success(form.id ? "Despesa atualizada." : "Despesa lançada.");
      // Se a data caiu em outro mês, vai para ele para a pessoa ver o lançamento.
      if (form.data.slice(0, 7) !== mes) setMes(form.data.slice(0, 7));
      setForm(null);
      qc.invalidateQueries({ queryKey: ["despesas-pessoais"] });
    } catch (e) {
      toast.error(`Erro ao salvar: ${(e as Error).message}`);
    } finally {
      setSalvando(false);
    }
  };

  const confirmarExclusao = async () => {
    if (!excluir) return;
    const alvo = excluir;
    setExcluir(null);
    const { data, error } = await (supabase as any).from(TABELA).delete().eq("id", alvo.id).select("id");
    if (error || !data?.length) return toast.error(`Não foi possível excluir: ${error?.message ?? "sem permissão"}`);
    toast.success("Despesa excluída.");
    qc.invalidateQueries({ queryKey: ["despesas-pessoais"] });
  };

  const alternarPago = async (d: DespesaPessoal) => {
    const { error } = await (supabase as any).from(TABELA).update({ pago: !d.pago }).eq("id", d.id);
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["despesas-pessoais"] });
  };

  return (
    <ModulePage
      title="Despesa pessoal"
      description="Seu controle de gastos pessoais. Só você vê estes lançamentos e eles não entram nas contas do escritório."
      icon={Wallet}
      headerAction={<Button onClick={() => setForm(formVazio())}><Plus className="mr-1 h-4 w-4" />Nova despesa</Button>}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <Button size="icon" variant="outline" onClick={() => setMes(mesDeslocado(mes, -1))} aria-label="Mês anterior"><ChevronLeft className="h-4 w-4" /></Button>
          <div className="min-w-[170px] text-center font-semibold capitalize">{rotuloMes(mes)}</div>
          <Button size="icon" variant="outline" onClick={() => setMes(mesDeslocado(mes, 1))} aria-label="Próximo mês"><ChevronRight className="h-4 w-4" /></Button>
          {mes !== hojeFortaleza().slice(0, 7) && (
            <Button size="sm" variant="ghost" onClick={() => setMes(hojeFortaleza().slice(0, 7))}>Mês atual</Button>
          )}
        </div>
        <p className="flex items-center gap-1 text-xs text-muted-foreground"><Lock className="h-3.5 w-3.5" /> Privado: visível só para você</p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card><CardContent className="p-4"><p className="text-xs uppercase text-muted-foreground">Total do mês</p><p className="mt-1 text-2xl font-bold tabular-nums">{brl(resumo.total)}</p><p className="text-xs text-muted-foreground">{resumo.quantidade} lançamento(s)</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs uppercase text-muted-foreground">Pago</p><p className="mt-1 text-2xl font-bold tabular-nums text-emerald-600">{brl(resumo.pago)}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs uppercase text-muted-foreground">A pagar</p><p className="mt-1 text-2xl font-bold tabular-nums text-amber-600">{brl(resumo.aPagar)}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs uppercase text-muted-foreground">Maior categoria</p><p className="mt-1 truncate text-lg font-semibold">{resumo.porCategoria[0]?.categoria ?? "—"}</p><p className="text-xs text-muted-foreground">{resumo.porCategoria[0] ? `${brl(resumo.porCategoria[0].valor)} · ${resumo.porCategoria[0].percentual}%` : "Sem lançamentos"}</p></CardContent></Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <Card className="min-w-0">
          <CardHeader className="space-y-3 pb-3">
            <CardTitle className="text-base">Lançamentos</CardTitle>
            <div className="flex flex-wrap gap-2">
              <div className="relative min-w-[200px] flex-1">
                <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar descrição" className="pl-8" />
              </div>
              <Select value={categoria} onValueChange={setCategoria}>
                <SelectTrigger className="w-[200px]"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="todas">Todas as categorias</SelectItem>
                  {CATEGORIAS_PESSOAIS.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {isLoading ? (
              <div className="flex items-center gap-2 p-6 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Carregando…</div>
            ) : error ? (
              <p className="p-6 text-sm text-destructive">Não foi possível carregar: {(error as Error).message}</p>
            ) : lista.length === 0 ? (
              <p className="p-8 text-center text-sm text-muted-foreground">{despesas.length ? "Nenhuma despesa neste filtro." : "Nenhuma despesa lançada neste mês."}</p>
            ) : (
              <ul className="divide-y">
                {lista.map((d) => (
                  <li key={d.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                    <div className="w-20 shrink-0 text-sm tabular-nums text-muted-foreground">{dataBr(d.data)}</div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{d.descricao}</p>
                      <p className="truncate text-xs text-muted-foreground">{[d.categoria, d.forma_pagamento].filter(Boolean).join(" · ")}</p>
                    </div>
                    <p className="w-28 text-right font-semibold tabular-nums">{brl(d.valor)}</p>
                    <button onClick={() => alternarPago(d)} title="Clique para alternar pago / a pagar">
                      <Badge variant={d.pago ? "secondary" : "outline"} className={d.pago ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300" : "text-amber-700"}>
                        {d.pago ? "Pago" : "A pagar"}
                      </Badge>
                    </button>
                    <div className="flex gap-1">
                      <Button size="icon" variant="ghost" aria-label="Editar" onClick={() => setForm({
                        id: d.id, descricao: d.descricao, valor: String(d.valor).replace(".", ","), data: d.data, categoria: d.categoria,
                        forma_pagamento: d.forma_pagamento ?? "", pago: d.pago, observacao: d.observacao ?? "",
                      })}><Pencil className="h-4 w-4" /></Button>
                      <Button size="icon" variant="ghost" className="text-destructive" aria-label="Excluir" onClick={() => setExcluir(d)}><Trash2 className="h-4 w-4" /></Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Por categoria</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {resumo.porCategoria.length === 0 && <p className="text-sm text-muted-foreground">Sem gastos neste mês.</p>}
            {resumo.porCategoria.map((c) => (
              <div key={c.categoria} className="space-y-1">
                <div className="flex justify-between gap-2 text-sm"><span className="truncate">{c.categoria}</span><span className="tabular-nums">{brl(c.valor)}</span></div>
                <div className="h-2 rounded-full bg-muted"><div className="h-2 rounded-full bg-primary" style={{ width: `${Math.max(2, c.percentual)}%` }} /></div>
                <p className="text-[11px] text-muted-foreground">{c.percentual}% do mês</p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <Dialog open={!!form} onOpenChange={(v) => !v && !salvando && setForm(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{form?.id ? "Editar despesa" : "Nova despesa pessoal"}</DialogTitle></DialogHeader>
          {form && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2"><Label>Descrição *</Label><Input value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} placeholder="Ex.: Conta de luz" autoFocus /></div>
              <div className="space-y-1.5"><Label>Valor (R$) *</Label><Input inputMode="decimal" value={form.valor} onChange={(e) => setForm({ ...form, valor: e.target.value })} placeholder="0,00" /></div>
              <div className="space-y-1.5"><Label>Data *</Label><Input type="date" value={form.data} onChange={(e) => setForm({ ...form, data: e.target.value })} /></div>
              <div className="space-y-1.5"><Label>Categoria</Label>
                <Select value={form.categoria} onValueChange={(v) => setForm({ ...form, categoria: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{CATEGORIAS_PESSOAIS.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5"><Label>Forma de pagamento</Label>
                <Select value={form.forma_pagamento} onValueChange={(v) => setForm({ ...form, forma_pagamento: v })}>
                  <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                  <SelectContent>{FORMAS_PAGAMENTO.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="flex items-center justify-between rounded-md border p-3 sm:col-span-2">
                <Label htmlFor="pago-switch" className="cursor-pointer">Já foi pago</Label>
                <Switch id="pago-switch" checked={form.pago} onCheckedChange={(v) => setForm({ ...form, pago: v })} />
              </div>
              <div className="space-y-1.5 sm:col-span-2"><Label>Observação</Label><Textarea rows={2} value={form.observacao} onChange={(e) => setForm({ ...form, observacao: e.target.value })} /></div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setForm(null)} disabled={salvando}>Cancelar</Button>
            <Button onClick={salvar} disabled={salvando}>{salvando && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!excluir} onOpenChange={(v) => !v && setExcluir(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir despesa?</AlertDialogTitle>
            <AlertDialogDescription>{excluir?.descricao} — {excluir ? brl(excluir.valor) : ""} em {excluir ? dataBr(excluir.data) : ""}. Esta ação não pode ser desfeita.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={confirmarExclusao}>Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ModulePage>
  );
}
