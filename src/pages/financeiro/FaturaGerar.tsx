import { useState } from "react";
import ModulePage from "@/components/layout/ModulePage";
import { FileText, ArrowLeft } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useCrmClientes } from "@/hooks/useCrmClientes";
import { useCreateFatura } from "@/hooks/useFaturas";
import { useTimesheetRegistros } from "@/hooks/useTimesheet";
import { useNavigate, Link } from "react-router-dom";
import { format } from "date-fns";
import { toast } from "sonner";
import { Trash2, Plus } from "lucide-react";

interface ItemFatura {
  descricao: string;
  quantidade: number;
  valor_unitario: number;
}

export default function FaturaGerar() {
  const navigate = useNavigate();
  const { clientes } = useCrmClientes();
  const createMut = useCreateFatura();

  const [form, setForm] = useState({
    cliente_id: "",
    cliente_nome: "",
    tipo_faturamento: "avulso",
    data_vencimento: "",
    observacoes: "",
    periodo_inicio: "",
    periodo_fim: "",
    valor_hora: "200",
  });

  const [itens, setItens] = useState<ItemFatura[]>([{ descricao: "", quantidade: 1, valor_unitario: 0 }]);

  // Filter timesheet by selected client and period
  const { data: timesheetData } = useTimesheetRegistros({
    clienteId: form.cliente_id || undefined,
    dataInicio: form.periodo_inicio || undefined,
    dataFim: form.periodo_fim || undefined,
  });

  const handleClienteChange = (clienteId: string) => {
    const cliente = clientes?.find((c) => c.id === clienteId);
    setForm({ ...form, cliente_id: clienteId, cliente_nome: cliente?.nome || "" });
  };

  const addItem = () => setItens([...itens, { descricao: "", quantidade: 1, valor_unitario: 0 }]);
  const removeItem = (idx: number) => setItens(itens.filter((_, i) => i !== idx));
  const updateItem = (idx: number, field: keyof ItemFatura, value: string | number) => {
    const updated = [...itens];
    (updated[idx] as any)[field] = value;
    setItens(updated);
  };

  const calcularValorTotal = () => {
    if (form.tipo_faturamento === "por_horas") {
      const totalHoras = timesheetData?.reduce((s, r) => s + Number(r.horas_calculadas || 0), 0) || 0;
      return totalHoras * parseFloat(form.valor_hora || "0");
    }
    return itens.reduce((s, item) => s + item.quantidade * item.valor_unitario, 0);
  };

  const handleSubmit = () => {
    if (!form.cliente_nome || !form.data_vencimento) { toast.error("Preencha cliente e data de vencimento"); return; }
    const valorTotal = calcularValorTotal();
    if (valorTotal <= 0) { toast.error("O valor total deve ser maior que zero"); return; }

    let faturaItens: Partial<{ descricao: string; quantidade: number; valor_unitario: number }>[] = [];
    if (form.tipo_faturamento === "por_horas" && timesheetData) {
      faturaItens = timesheetData.map((r) => ({
        descricao: `${r.data} - ${r.descricao} (${Number(r.horas_calculadas).toFixed(1)}h)`,
        quantidade: Number(r.horas_calculadas),
        valor_unitario: parseFloat(form.valor_hora),
      }));
    } else {
      faturaItens = itens.filter((i) => i.descricao && i.valor_unitario > 0).map((i) => ({
        descricao: i.descricao,
        quantidade: i.quantidade,
        valor_unitario: i.valor_unitario,
      }));
    }

    createMut.mutate(
      {
        cliente_id: form.cliente_id || null,
        cliente_nome: form.cliente_nome,
        tipo_faturamento: form.tipo_faturamento,
        valor_total: valorTotal,
        data_vencimento: form.data_vencimento,
        observacoes: form.observacoes || null,
        itens: faturaItens,
      } as any,
      { onSuccess: () => navigate("/financeiro/faturamento") }
    );
  };

  return (
    <ModulePage title="Gerar Fatura" description="Criar nova fatura para cliente" icon={FileText}>
      <Link to="/financeiro/faturamento"><Button variant="outline" size="sm" className="mb-4"><ArrowLeft size={16} className="mr-2" />Voltar</Button></Link>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardHeader><CardTitle>Dados da Fatura</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div><Label>Cliente *</Label>
                  <Select value={form.cliente_id} onValueChange={handleClienteChange}>
                    <SelectTrigger><SelectValue placeholder="Selecione o cliente" /></SelectTrigger>
                    <SelectContent>{clientes?.map((c) => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div><Label>Tipo de Faturamento *</Label>
                  <Select value={form.tipo_faturamento} onValueChange={(v) => setForm({ ...form, tipo_faturamento: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="avulso">Avulso</SelectItem>
                      <SelectItem value="por_horas">Por Horas Trabalhadas</SelectItem>
                      <SelectItem value="por_contrato">Por Contrato</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div><Label>Data de Vencimento *</Label><Input type="date" value={form.data_vencimento} onChange={(e) => setForm({ ...form, data_vencimento: e.target.value })} /></div>
                {form.tipo_faturamento === "por_horas" && (
                  <div><Label>Valor/Hora (R$)</Label><Input type="number" step="0.01" value={form.valor_hora} onChange={(e) => setForm({ ...form, valor_hora: e.target.value })} /></div>
                )}
              </div>
              {form.tipo_faturamento === "por_horas" && (
                <div className="grid grid-cols-2 gap-4">
                  <div><Label>Período Início</Label><Input type="date" value={form.periodo_inicio} onChange={(e) => setForm({ ...form, periodo_inicio: e.target.value })} /></div>
                  <div><Label>Período Fim</Label><Input type="date" value={form.periodo_fim} onChange={(e) => setForm({ ...form, periodo_fim: e.target.value })} /></div>
                </div>
              )}
              <div><Label>Observações</Label><Textarea value={form.observacoes} onChange={(e) => setForm({ ...form, observacoes: e.target.value })} placeholder="Observações da fatura..." /></div>
            </CardContent>
          </Card>

          {form.tipo_faturamento === "por_horas" ? (
            <Card>
              <CardHeader><CardTitle>Horas Registradas ({timesheetData?.length || 0} registros)</CardTitle></CardHeader>
              <CardContent>
                <Table>
                  <TableHeader><TableRow><TableHead>Data</TableHead><TableHead>Descrição</TableHead><TableHead className="text-right">Horas</TableHead><TableHead className="text-right">Valor</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {timesheetData?.length === 0 ? <TableRow><TableCell colSpan={4} className="text-center py-4 text-muted-foreground">Nenhum registro encontrado para o período</TableCell></TableRow> :
                      timesheetData?.map((r) => (
                        <TableRow key={r.id}>
                          <TableCell>{r.data}</TableCell>
                          <TableCell>{r.descricao}</TableCell>
                          <TableCell className="text-right">{Number(r.horas_calculadas).toFixed(1)}h</TableCell>
                          <TableCell className="text-right">R$ {(Number(r.horas_calculadas) * parseFloat(form.valor_hora || "0")).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</TableCell>
                        </TableRow>
                      ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between"><CardTitle>Itens da Fatura</CardTitle><Button variant="outline" size="sm" onClick={addItem}><Plus size={16} className="mr-2" />Adicionar Item</Button></CardHeader>
              <CardContent>
                <Table>
                  <TableHeader><TableRow><TableHead>Descrição</TableHead><TableHead className="w-[100px]">Qtd</TableHead><TableHead className="w-[140px]">Valor Unit.</TableHead><TableHead className="w-[140px] text-right">Total</TableHead><TableHead className="w-[40px]"></TableHead></TableRow></TableHeader>
                  <TableBody>
                    {itens.map((item, idx) => (
                      <TableRow key={idx}>
                        <TableCell><Input value={item.descricao} onChange={(e) => updateItem(idx, "descricao", e.target.value)} placeholder="Descrição do item" /></TableCell>
                        <TableCell><Input type="number" min="1" value={item.quantidade} onChange={(e) => updateItem(idx, "quantidade", parseInt(e.target.value) || 1)} /></TableCell>
                        <TableCell><Input type="number" step="0.01" value={item.valor_unitario} onChange={(e) => updateItem(idx, "valor_unitario", parseFloat(e.target.value) || 0)} /></TableCell>
                        <TableCell className="text-right font-medium">R$ {(item.quantidade * item.valor_unitario).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</TableCell>
                        <TableCell>{itens.length > 1 && <Button variant="ghost" size="icon" onClick={() => removeItem(idx)}><Trash2 size={14} className="text-destructive" /></Button>}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </div>

        <div>
          <Card className="sticky top-4">
            <CardHeader><CardTitle>Resumo</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="flex justify-between"><span className="text-muted-foreground">Cliente</span><span className="font-medium">{form.cliente_nome || "—"}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Tipo</span><span className="font-medium">{form.tipo_faturamento === "por_horas" ? "Por Horas" : form.tipo_faturamento === "por_contrato" ? "Por Contrato" : "Avulso"}</span></div>
              {form.tipo_faturamento === "por_horas" && <div className="flex justify-between"><span className="text-muted-foreground">Total Horas</span><span className="font-medium">{(timesheetData?.reduce((s, r) => s + Number(r.horas_calculadas || 0), 0) || 0).toFixed(1)}h</span></div>}
              <div className="border-t pt-4 flex justify-between text-lg"><span className="font-semibold">Total</span><span className="font-bold text-primary">R$ {calcularValorTotal().toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</span></div>
              <Button onClick={handleSubmit} className="w-full" disabled={createMut.isPending}>{createMut.isPending ? "Gerando..." : "Gerar Fatura"}</Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </ModulePage>
  );
}
