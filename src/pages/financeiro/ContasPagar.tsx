import { useState } from "react";
import ModulePage from "@/components/layout/ModulePage";
import { DollarSign, Plus, Search, Pencil, Trash2, CheckCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useContasFinanceiras, useUpdateConta, useDeleteConta, type ContaFinanceira } from "@/hooks/useFinanceiro";
import ContaFormDialog from "@/components/financeiro/ContaFormDialog";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

export default function ContasPagar() {
  const { data: contas, isLoading } = useContasFinanceiras("despesa");
  const updateConta = useUpdateConta();
  const deleteConta = useDeleteConta();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("todos");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<ContaFinanceira | null>(null);

  const filtered = contas?.filter((c) => {
    const matchSearch = c.descricao.toLowerCase().includes(search.toLowerCase()) || (c.cliente_fornecedor || "").toLowerCase().includes(search.toLowerCase());
    const matchStatus = statusFilter === "todos" || c.status === statusFilter;
    return matchSearch && matchStatus;
  }) || [];

  const total = filtered.reduce((s, c) => s + Number(c.valor), 0);
  const totalAberto = filtered.filter((c) => c.status === "aberto").reduce((s, c) => s + Number(c.valor), 0);
  const totalVencido = filtered.filter((c) => c.status === "vencido").reduce((s, c) => s + Number(c.valor), 0);

  const statusBadge = (status: string) => {
    const map: Record<string, string> = { aberto: "bg-yellow-100 text-yellow-800", pago: "bg-green-100 text-green-800", vencido: "bg-red-100 text-red-800", cancelado: "bg-muted text-muted-foreground" };
    return <Badge className={map[status] || ""}>{status.charAt(0).toUpperCase() + status.slice(1)}</Badge>;
  };

  return (
    <ModulePage title="Contas a Pagar" description="Gerencie suas despesas e pagamentos" icon={DollarSign}>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <Card><CardContent className="pt-6"><p className="text-sm text-muted-foreground">Total</p><p className="text-2xl font-bold text-foreground">R$ {total.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</p></CardContent></Card>
        <Card><CardContent className="pt-6"><p className="text-sm text-muted-foreground">Em Aberto</p><p className="text-2xl font-bold text-yellow-600">R$ {totalAberto.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</p></CardContent></Card>
        <Card><CardContent className="pt-6"><p className="text-sm text-muted-foreground">Vencido</p><p className="text-2xl font-bold text-destructive">R$ {totalVencido.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</p></CardContent></Card>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={16} />
          <Input placeholder="Buscar..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos</SelectItem>
            <SelectItem value="aberto">Aberto</SelectItem>
            <SelectItem value="pago">Pago</SelectItem>
            <SelectItem value="vencido">Vencido</SelectItem>
          </SelectContent>
        </Select>
        <Button onClick={() => { setEditing(null); setDialogOpen(true); }}><Plus size={16} className="mr-1" /> Nova Conta</Button>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Descrição</TableHead>
                <TableHead>Fornecedor</TableHead>
                <TableHead>Valor</TableHead>
                <TableHead>Vencimento</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow><TableCell colSpan={6} className="text-center py-8 text-muted-foreground">Carregando...</TableCell></TableRow>
              ) : filtered.length === 0 ? (
                <TableRow><TableCell colSpan={6} className="text-center py-8 text-muted-foreground">Nenhuma conta encontrada</TableCell></TableRow>
              ) : (
                filtered.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="font-medium">{c.descricao}</TableCell>
                    <TableCell>{c.cliente_fornecedor || "—"}</TableCell>
                    <TableCell>R$ {Number(c.valor).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</TableCell>
                    <TableCell>{format(new Date(c.data_vencimento), "dd/MM/yyyy")}</TableCell>
                    <TableCell>{statusBadge(c.status)}</TableCell>
                    <TableCell className="text-right space-x-1">
                      {c.status === "aberto" && (
                        <Button size="icon" variant="ghost" title="Marcar como pago" onClick={() => updateConta.mutate({ id: c.id, status: "pago", data_pagamento: new Date().toISOString().split("T")[0] } as any)}>
                          <CheckCircle size={16} className="text-green-600" />
                        </Button>
                      )}
                      <Button size="icon" variant="ghost" onClick={() => { setEditing(c); setDialogOpen(true); }}><Pencil size={16} /></Button>
                      <Button size="icon" variant="ghost" onClick={() => deleteConta.mutate(c.id)}><Trash2 size={16} className="text-destructive" /></Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <ContaFormDialog open={dialogOpen} onOpenChange={setDialogOpen} tipoDefault="despesa" conta={editing} />
    </ModulePage>
  );
}
