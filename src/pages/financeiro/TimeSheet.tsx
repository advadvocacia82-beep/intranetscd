import { useState } from "react";
import ModulePage from "@/components/layout/ModulePage";
import { Clock, Plus, Edit, Trash2, Download } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useTimesheetRegistros, useCreateTimesheet, useUpdateTimesheet, useDeleteTimesheet, TimesheetRegistro } from "@/hooks/useTimesheet";
import { useProcessos } from "@/hooks/useProcessos";
import { useCrmClientes } from "@/hooks/useCrmClientes";
import { useAuth } from "@/hooks/useAuth";
import { format, parseISO } from "date-fns";
import { toast } from "sonner";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";

export default function TimeSheet() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<TimesheetRegistro | null>(null);
  const [filtroCliente, setFiltroCliente] = useState("");
  const [filtroPeriodoInicio, setFiltroPeriodoInicio] = useState("");
  const [filtroPeriodoFim, setFiltroPeriodoFim] = useState("");

  const { data: registros, isLoading } = useTimesheetRegistros({
    clienteId: filtroCliente || undefined,
    dataInicio: filtroPeriodoInicio || undefined,
    dataFim: filtroPeriodoFim || undefined,
  });
  const { data: processos } = useProcessos();
  const { clientes } = useCrmClientes();
  const createMut = useCreateTimesheet();
  const updateMut = useUpdateTimesheet();
  const deleteMut = useDeleteTimesheet();

  const [form, setForm] = useState({ processo_id: "", cliente_id: "", descricao: "", data: format(new Date(), "yyyy-MM-dd"), hora_inicio: "09:00", hora_fim: "10:00", valor_hora: "0" });

  const resetForm = () => { setForm({ processo_id: "", cliente_id: "", descricao: "", data: format(new Date(), "yyyy-MM-dd"), hora_inicio: "09:00", hora_fim: "10:00", valor_hora: "0" }); setEditing(null); };

  const handleSubmit = () => {
    if (!form.descricao || !form.data || !form.hora_inicio || !form.hora_fim) { toast.error("Preencha os campos obrigatórios"); return; }
    const payload: any = {
      descricao: form.descricao,
      data: form.data,
      hora_inicio: form.hora_inicio,
      hora_fim: form.hora_fim,
      valor_hora: parseFloat(form.valor_hora) || 0,
      processo_id: form.processo_id || null,
      cliente_id: form.cliente_id || null,
    };
    if (editing) {
      updateMut.mutate({ id: editing.id, ...payload }, { onSuccess: () => { setOpen(false); resetForm(); } });
    } else {
      createMut.mutate(payload, { onSuccess: () => { setOpen(false); resetForm(); } });
    }
  };

  const handleEdit = (reg: TimesheetRegistro) => {
    setEditing(reg);
    setForm({ processo_id: reg.processo_id || "", cliente_id: reg.cliente_id || "", descricao: reg.descricao, data: reg.data, hora_inicio: reg.hora_inicio, hora_fim: reg.hora_fim, valor_hora: String(reg.valor_hora || 0) });
    setOpen(true);
  };

  const totalHoras = registros?.reduce((s, r) => s + Number(r.horas_calculadas || 0), 0) || 0;
  const totalValor = registros?.reduce((s, r) => s + (Number(r.horas_calculadas || 0) * Number(r.valor_hora || 0)), 0) || 0;

  const exportCSV = () => {
    if (!registros?.length) return;
    const headers = "Data,Descrição,Início,Fim,Horas,Valor/Hora,Total";
    const rows = registros.map((r) => `${r.data},"${r.descricao}",${r.hora_inicio},${r.hora_fim},${Number(r.horas_calculadas).toFixed(2)},${r.valor_hora},${(Number(r.horas_calculadas) * Number(r.valor_hora)).toFixed(2)}`).join("\n");
    const blob = new Blob([headers + "\n" + rows], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = "timesheet.csv"; a.click();
    URL.revokeObjectURL(url);
    toast.success("Exportado!");
  };

  return (
    <ModulePage title="Time Sheet" description="Controle de horas trabalhadas" icon={Clock}>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <Card><CardContent className="pt-6"><p className="text-sm text-muted-foreground">Total de Registros</p><p className="text-2xl font-bold">{registros?.length || 0}</p></CardContent></Card>
        <Card><CardContent className="pt-6"><p className="text-sm text-muted-foreground">Total de Horas</p><p className="text-2xl font-bold">{totalHoras.toFixed(1)}h</p></CardContent></Card>
        <Card><CardContent className="pt-6"><p className="text-sm text-muted-foreground">Valor Total</p><p className="text-2xl font-bold">R$ {totalValor.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</p></CardContent></Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Registros de Horas</CardTitle>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={exportCSV}><Download size={16} className="mr-2" />Exportar</Button>
            <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) resetForm(); }}>
              <DialogTrigger asChild><Button size="sm"><Plus size={16} className="mr-2" />Registrar Horas</Button></DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>{editing ? "Editar Registro" : "Registrar Horas"}</DialogTitle></DialogHeader>
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div><Label>Data *</Label><Input type="date" value={form.data} onChange={(e) => setForm({ ...form, data: e.target.value })} /></div>
                    <div><Label>Valor/Hora (R$)</Label><Input type="number" step="0.01" value={form.valor_hora} onChange={(e) => setForm({ ...form, valor_hora: e.target.value })} /></div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div><Label>Hora Início *</Label><Input type="time" value={form.hora_inicio} onChange={(e) => setForm({ ...form, hora_inicio: e.target.value })} /></div>
                    <div><Label>Hora Fim *</Label><Input type="time" value={form.hora_fim} onChange={(e) => setForm({ ...form, hora_fim: e.target.value })} /></div>
                  </div>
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
                  <div><Label>Descrição *</Label><Textarea value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} placeholder="Descreva a atividade..." /></div>
                  <Button onClick={handleSubmit} className="w-full" disabled={createMut.isPending || updateMut.isPending}>{editing ? "Atualizar" : "Registrar"}</Button>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex gap-4 mb-4 flex-wrap">
            <div><Label className="text-xs">Cliente</Label>
              <Select value={filtroCliente || "__all__"} onValueChange={(v) => setFiltroCliente(v === "__all__" ? "" : v)}>
                <SelectTrigger className="w-[200px]"><SelectValue placeholder="Todos" /></SelectTrigger>
                <SelectContent><SelectItem value="__all__">Todos</SelectItem>{clientes?.map((c) => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div><Label className="text-xs">De</Label><Input type="date" className="w-[160px]" value={filtroPeriodoInicio} onChange={(e) => setFiltroPeriodoInicio(e.target.value)} /></div>
            <div><Label className="text-xs">Até</Label><Input type="date" className="w-[160px]" value={filtroPeriodoFim} onChange={(e) => setFiltroPeriodoFim(e.target.value)} /></div>
          </div>
          <Table>
            <TableHeader>
              <TableRow><TableHead>Data</TableHead><TableHead>Descrição</TableHead><TableHead>Início</TableHead><TableHead>Fim</TableHead><TableHead className="text-right">Horas</TableHead><TableHead className="text-right">Valor</TableHead><TableHead>Ações</TableHead></TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">Carregando...</TableCell></TableRow> :
                registros?.length === 0 ? <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">Nenhum registro encontrado</TableCell></TableRow> :
                registros?.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell>{format(parseISO(r.data), "dd/MM/yyyy")}</TableCell>
                    <TableCell className="max-w-[200px] truncate">{r.descricao}</TableCell>
                    <TableCell>{r.hora_inicio?.slice(0, 5)}</TableCell>
                    <TableCell>{r.hora_fim?.slice(0, 5)}</TableCell>
                    <TableCell className="text-right">{Number(r.horas_calculadas).toFixed(1)}h</TableCell>
                    <TableCell className="text-right">R$ {(Number(r.horas_calculadas) * Number(r.valor_hora)).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</TableCell>
                    <TableCell>
                      <div className="flex gap-1">
                        <Button variant="ghost" size="icon" onClick={() => handleEdit(r)}><Edit size={14} /></Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild><Button variant="ghost" size="icon"><Trash2 size={14} className="text-destructive" /></Button></AlertDialogTrigger>
                          <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Excluir registro?</AlertDialogTitle><AlertDialogDescription>Esta ação não pode ser desfeita.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancelar</AlertDialogCancel><AlertDialogAction onClick={() => deleteMut.mutate(r.id)}>Excluir</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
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
