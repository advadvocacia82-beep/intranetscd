import { useState } from "react";
import ModulePage from "@/components/layout/ModulePage";
import { Receipt, Plus, Edit, Trash2, Download } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { useCustasDespesas, useCreateCustaDespesa, useUpdateCustaDespesa, useDeleteCustaDespesa, CustaDespesa } from "@/hooks/useCustasDespesas";
import { useProcessos } from "@/hooks/useProcessos";
import { useCrmClientes } from "@/hooks/useCrmClientes";
import { format, parseISO } from "date-fns";
import { toast } from "sonner";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";

const TIPOS = [
  { value: "custas_processuais", label: "Custas Processuais" },
  { value: "despesa_reembolsavel", label: "Despesa Reembolsável" },
  { value: "adiantamento", label: "Adiantamento" },
];

export default function CustasDespesas() {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<CustaDespesa | null>(null);
  const [filtroTipo, setFiltroTipo] = useState("");
  const [filtroCliente, setFiltroCliente] = useState("");

  const { data: lancamentos, isLoading } = useCustasDespesas({ tipo: filtroTipo || undefined, clienteId: filtroCliente || undefined });
  const { data: processos } = useProcessos();
  const { clientes } = useCrmClientes();
  const createMut = useCreateCustaDespesa();
  const updateMut = useUpdateCustaDespesa();
  const deleteMut = useDeleteCustaDespesa();

  const [form, setForm] = useState({ tipo: "custas_processuais", processo_id: "", cliente_id: "", descricao: "", valor: "", data: format(new Date(), "yyyy-MM-dd") });

  const resetForm = () => { setForm({ tipo: "custas_processuais", processo_id: "", cliente_id: "", descricao: "", valor: "", data: format(new Date(), "yyyy-MM-dd") }); setEditing(null); };

  const handleSubmit = () => {
    if (!form.descricao || !form.valor || !form.data) { toast.error("Preencha os campos obrigatórios"); return; }
    const payload: any = {
      tipo: form.tipo,
      descricao: form.descricao,
      valor: parseFloat(form.valor),
      data: form.data,
      processo_id: form.processo_id || null,
      cliente_id: form.cliente_id || null,
    };
    if (editing) {
      updateMut.mutate({ id: editing.id, ...payload }, { onSuccess: () => { setOpen(false); resetForm(); } });
    } else {
      createMut.mutate(payload, { onSuccess: () => { setOpen(false); resetForm(); } });
    }
  };

  const handleEdit = (l: CustaDespesa) => {
    setEditing(l);
    setForm({ tipo: l.tipo, processo_id: l.processo_id || "", cliente_id: l.cliente_id || "", descricao: l.descricao, valor: String(l.valor), data: l.data });
    setOpen(true);
  };

  const total = lancamentos?.reduce((s, l) => s + Number(l.valor), 0) || 0;

  const exportCSV = () => {
    if (!lancamentos?.length) return;
    const headers = "Data,Tipo,Descrição,Valor,Status";
    const rows = lancamentos.map((l) => `${l.data},"${TIPOS.find(t => t.value === l.tipo)?.label || l.tipo}","${l.descricao}",${l.valor},${l.status}`).join("\n");
    const blob = new Blob([headers + "\n" + rows], { type: "text/csv" });
    const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = "custas-despesas.csv"; a.click(); URL.revokeObjectURL(url);
    toast.success("Exportado!");
  };

  return (
    <ModulePage title="Custas e Despesas" description="Gestão de custas processuais e despesas" icon={Receipt}>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <Card><CardContent className="pt-6"><p className="text-sm text-muted-foreground">Total de Lançamentos</p><p className="text-2xl font-bold">{lancamentos?.length || 0}</p></CardContent></Card>
        <Card><CardContent className="pt-6"><p className="text-sm text-muted-foreground">Valor Total</p><p className="text-2xl font-bold text-destructive">R$ {total.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</p></CardContent></Card>
        <Card><CardContent className="pt-6"><p className="text-sm text-muted-foreground">Pendentes</p><p className="text-2xl font-bold">{lancamentos?.filter(l => l.status === "pendente").length || 0}</p></CardContent></Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Lançamentos</CardTitle>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={exportCSV}><Download size={16} className="mr-2" />Exportar</Button>
            <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) resetForm(); }}>
              <DialogTrigger asChild><Button size="sm"><Plus size={16} className="mr-2" />Novo Lançamento</Button></DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>{editing ? "Editar Lançamento" : "Novo Lançamento"}</DialogTitle></DialogHeader>
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div><Label>Tipo *</Label>
                      <Select value={form.tipo} onValueChange={(v) => setForm({ ...form, tipo: v })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>{TIPOS.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                    <div><Label>Data *</Label><Input type="date" value={form.data} onChange={(e) => setForm({ ...form, data: e.target.value })} /></div>
                  </div>
                  <div><Label>Valor (R$) *</Label><Input type="number" step="0.01" value={form.valor} onChange={(e) => setForm({ ...form, valor: e.target.value })} placeholder="0,00" /></div>
                  <div><Label>Cliente</Label>
                    <Select value={form.cliente_id} onValueChange={(v) => setForm({ ...form, cliente_id: v })}>
                      <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
                      <SelectContent>{clientes?.map((c) => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div><Label>Processo</Label>
                    <Select value={form.processo_id} onValueChange={(v) => setForm({ ...form, processo_id: v })}>
                      <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
                      <SelectContent>{processos?.map((p) => <SelectItem key={p.id} value={p.id}>{p.numero_processo} - {p.titulo}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div><Label>Descrição *</Label><Textarea value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} placeholder="Descreva a custa/despesa..." /></div>
                  <Button onClick={handleSubmit} className="w-full" disabled={createMut.isPending || updateMut.isPending}>{editing ? "Atualizar" : "Lançar"}</Button>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex gap-4 mb-4 flex-wrap">
            <div><Label className="text-xs">Tipo</Label>
              <Select value={filtroTipo || "__all__"} onValueChange={(v) => setFiltroTipo(v === "__all__" ? "" : v)}>
                <SelectTrigger className="w-[200px]"><SelectValue placeholder="Todos" /></SelectTrigger>
                <SelectContent><SelectItem value="__all__">Todos</SelectItem>{TIPOS.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div><Label className="text-xs">Cliente</Label>
              <Select value={filtroCliente || "__all__"} onValueChange={(v) => setFiltroCliente(v === "__all__" ? "" : v)}>
                <SelectTrigger className="w-[200px]"><SelectValue placeholder="Todos" /></SelectTrigger>
                <SelectContent><SelectItem value="__all__">Todos</SelectItem>{clientes?.map((c) => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <Table>
            <TableHeader>
              <TableRow><TableHead>Data</TableHead><TableHead>Tipo</TableHead><TableHead>Descrição</TableHead><TableHead className="text-right">Valor</TableHead><TableHead>Status</TableHead><TableHead>Ações</TableHead></TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? <TableRow><TableCell colSpan={6} className="text-center py-8 text-muted-foreground">Carregando...</TableCell></TableRow> :
                lancamentos?.length === 0 ? <TableRow><TableCell colSpan={6} className="text-center py-8 text-muted-foreground">Nenhum lançamento</TableCell></TableRow> :
                lancamentos?.map((l) => (
                  <TableRow key={l.id}>
                    <TableCell>{format(parseISO(l.data), "dd/MM/yyyy")}</TableCell>
                    <TableCell><Badge variant="outline">{TIPOS.find(t => t.value === l.tipo)?.label || l.tipo}</Badge></TableCell>
                    <TableCell className="max-w-[200px] truncate">{l.descricao}</TableCell>
                    <TableCell className="text-right font-medium">R$ {Number(l.valor).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</TableCell>
                    <TableCell><Badge variant={l.status === "pendente" ? "secondary" : "default"}>{l.status}</Badge></TableCell>
                    <TableCell>
                      <div className="flex gap-1">
                        <Button variant="ghost" size="icon" onClick={() => handleEdit(l)}><Edit size={14} /></Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild><Button variant="ghost" size="icon"><Trash2 size={14} className="text-destructive" /></Button></AlertDialogTrigger>
                          <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Excluir lançamento?</AlertDialogTitle><AlertDialogDescription>Esta ação não pode ser desfeita.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancelar</AlertDialogCancel><AlertDialogAction onClick={() => deleteMut.mutate(l.id)}>Excluir</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </ModulePage>
  );
}
