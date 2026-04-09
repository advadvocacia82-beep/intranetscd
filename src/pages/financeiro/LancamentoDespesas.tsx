import { useState } from "react";
import ModulePage from "@/components/layout/ModulePage";
import { Receipt, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { useCentrosCusto, useContasFinanceiras, useCreateConta } from "@/hooks/useFinanceiro";
import { format, parseISO } from "date-fns";

const CATEGORIAS = [
  "Aluguel", "Água/Luz", "Internet/Telefone", "Material de escritório",
  "Honorários", "Transporte", "Alimentação", "Marketing",
  "Software/Licenças", "Impostos", "Manutenção", "Outros",
];

const FORMAS_PAGAMENTO = [
  "Dinheiro", "PIX", "Cartão de Crédito", "Cartão de Débito",
  "Transferência", "Boleto", "Cheque",
];

const fmt = (v: number) => `R$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`;

export default function LancamentoDespesas() {
  const { data: centros } = useCentrosCusto();
  const { data: despesas, isLoading } = useContasFinanceiras("despesa");
  const createConta = useCreateConta();

  const [form, setForm] = useState({
    descricao: "",
    valor: "",
    data_vencimento: format(new Date(), "yyyy-MM-dd"),
    cliente_fornecedor: "",
    centro_custo_id: "",
    observacoes: "",
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.descricao || !form.valor || !form.data_vencimento) return;
    createConta.mutate({
      tipo: "despesa",
      descricao: form.descricao,
      valor: parseFloat(form.valor),
      data_vencimento: form.data_vencimento,
      cliente_fornecedor: form.cliente_fornecedor || null,
      centro_custo_id: form.centro_custo_id || null,
      observacoes: form.observacoes || null,
      status: "aberto",
    } as any, {
      onSuccess: () => {
        setForm({
          descricao: "",
          valor: "",
          data_vencimento: format(new Date(), "yyyy-MM-dd"),
          cliente_fornecedor: "",
          centro_custo_id: "",
          observacoes: "",
        });
      },
    });
  };

  const recentDespesas = despesas?.slice(0, 20) || [];

  return (
    <ModulePage title="Lançamento de Despesas" description="Cadastre despesas manualmente" icon={Receipt}>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Form */}
        <Card className="rounded-2xl shadow-sm">
          <CardHeader><CardTitle>Nova Despesa</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <Label>Descrição *</Label>
                <Input value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} placeholder="Ex: Aluguel do escritório" required />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Valor (R$) *</Label>
                  <Input type="number" step="0.01" min="0.01" value={form.valor} onChange={(e) => setForm({ ...form, valor: e.target.value })} placeholder="0,00" required />
                </div>
                <div>
                  <Label>Data de Vencimento *</Label>
                  <Input type="date" value={form.data_vencimento} onChange={(e) => setForm({ ...form, data_vencimento: e.target.value })} required />
                </div>
              </div>
              <div>
                <Label>Categoria / Fornecedor</Label>
                <Select value={form.cliente_fornecedor} onValueChange={(v) => setForm({ ...form, cliente_fornecedor: v })}>
                  <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
                  <SelectContent>
                    {CATEGORIAS.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Centro de Custo</Label>
                <Select value={form.centro_custo_id || "__none__"} onValueChange={(v) => setForm({ ...form, centro_custo_id: v === "__none__" ? "" : v })}>
                  <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">Nenhum</SelectItem>
                    {centros?.filter((c) => c.ativo).map((c) => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Observações</Label>
                <Textarea value={form.observacoes} onChange={(e) => setForm({ ...form, observacoes: e.target.value })} placeholder="Informações adicionais..." rows={3} />
              </div>
              <Button type="submit" className="w-full" disabled={createConta.isPending}>
                {createConta.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                Lançar Despesa
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Recent list */}
        <Card className="rounded-2xl shadow-sm">
          <CardHeader><CardTitle>Últimas Despesas Lançadas</CardTitle></CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Descrição</TableHead>
                  <TableHead>Data</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Valor</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow><TableCell colSpan={4} className="text-center py-8 text-muted-foreground">Carregando...</TableCell></TableRow>
                ) : recentDespesas.length === 0 ? (
                  <TableRow><TableCell colSpan={4} className="text-center py-8 text-muted-foreground">Nenhuma despesa lançada</TableCell></TableRow>
                ) : recentDespesas.map((d) => (
                  <TableRow key={d.id}>
                    <TableCell className="font-medium text-sm">{d.descricao}</TableCell>
                    <TableCell className="text-xs">{format(parseISO(d.data_vencimento), "dd/MM/yyyy")}</TableCell>
                    <TableCell>
                      <Badge variant={d.status === "pago" ? "default" : d.status === "vencido" ? "destructive" : "secondary"} className="text-xs">
                        {d.status === "pago" ? "Pago" : d.status === "vencido" ? "Vencido" : d.status === "cancelado" ? "Cancelado" : "Aberto"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right font-mono text-destructive">{fmt(Number(d.valor))}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </ModulePage>
  );
}
