import { useState } from "react";
import ModulePage from "@/components/layout/ModulePage";
import { FileText, Plus, Eye, CheckCircle, Send, Trash2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useFaturas, useUpdateFatura, useDeleteFatura } from "@/hooks/useFaturas";
import { format, parseISO } from "date-fns";
import { toast } from "sonner";
import { Link } from "react-router-dom";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";

const STATUS_COLORS: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  pendente: "secondary",
  pago: "default",
  cancelado: "destructive",
  enviado: "outline",
};

export default function Faturamento() {
  const [filtroStatus, setFiltroStatus] = useState("");
  const { data: faturas, isLoading } = useFaturas({ status: filtroStatus || undefined });
  const updateMut = useUpdateFatura();
  const deleteMut = useDeleteFatura();

  const totalPendente = faturas?.filter(f => f.status === "pendente").reduce((s, f) => s + Number(f.valor_total), 0) || 0;
  const totalPago = faturas?.filter(f => f.status === "pago").reduce((s, f) => s + Number(f.valor_total), 0) || 0;

  const marcarPago = (id: string) => updateMut.mutate({ id, status: "pago" });
  const marcarEnviado = (id: string) => { updateMut.mutate({ id, status: "enviado" }); toast.success("Fatura marcada como enviada"); };

  return (
    <ModulePage title="Faturamento" description="Gestão de faturas e cobranças" icon={FileText}>
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <Card><CardContent className="pt-6"><p className="text-sm text-muted-foreground">Total de Faturas</p><p className="text-2xl font-bold">{faturas?.length || 0}</p></CardContent></Card>
        <Card><CardContent className="pt-6"><p className="text-sm text-muted-foreground">Pendente</p><p className="text-2xl font-bold text-yellow-600">R$ {totalPendente.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</p></CardContent></Card>
        <Card><CardContent className="pt-6"><p className="text-sm text-muted-foreground">Recebido</p><p className="text-2xl font-bold text-green-600">R$ {totalPago.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</p></CardContent></Card>
        <Card><CardContent className="pt-6 flex justify-center"><Link to="/financeiro/faturamento/gerar"><Button><Plus size={16} className="mr-2" />Gerar Nova Fatura</Button></Link></CardContent></Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Faturas</CardTitle>
          <Select value={filtroStatus || "__all__"} onValueChange={(v) => setFiltroStatus(v === "__all__" ? "" : v)}>
            <SelectTrigger className="w-[160px]"><SelectValue placeholder="Todos os status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">Todos</SelectItem>
              <SelectItem value="pendente">Pendente</SelectItem>
              <SelectItem value="pago">Pago</SelectItem>
              <SelectItem value="enviado">Enviado</SelectItem>
              <SelectItem value="cancelado">Cancelado</SelectItem>
            </SelectContent>
          </Select>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow><TableHead>Número</TableHead><TableHead>Cliente</TableHead><TableHead>Tipo</TableHead><TableHead>Emissão</TableHead><TableHead>Vencimento</TableHead><TableHead className="text-right">Valor</TableHead><TableHead>Status</TableHead><TableHead>Ações</TableHead></TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? <TableRow><TableCell colSpan={8} className="text-center py-8 text-muted-foreground">Carregando...</TableCell></TableRow> :
                faturas?.length === 0 ? <TableRow><TableCell colSpan={8} className="text-center py-8 text-muted-foreground">Nenhuma fatura encontrada</TableCell></TableRow> :
                faturas?.map((f) => (
                  <TableRow key={f.id}>
                    <TableCell className="font-mono text-sm">{f.numero}</TableCell>
                    <TableCell>{f.cliente_nome}</TableCell>
                    <TableCell><Badge variant="outline">{f.tipo_faturamento === "por_horas" ? "Por Horas" : f.tipo_faturamento === "por_contrato" ? "Por Contrato" : "Avulso"}</Badge></TableCell>
                    <TableCell>{format(parseISO(f.data_emissao), "dd/MM/yyyy")}</TableCell>
                    <TableCell>{format(parseISO(f.data_vencimento), "dd/MM/yyyy")}</TableCell>
                    <TableCell className="text-right font-medium">R$ {Number(f.valor_total).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</TableCell>
                    <TableCell><Badge variant={STATUS_COLORS[f.status] || "secondary"}>{f.status}</Badge></TableCell>
                    <TableCell>
                      <div className="flex gap-1">
                        <Link to={`/financeiro/faturamento/${f.id}`}><Button variant="ghost" size="icon"><Eye size={14} /></Button></Link>
                        {f.status === "pendente" && <Button variant="ghost" size="icon" onClick={() => marcarEnviado(f.id)} title="Marcar como enviado"><Send size={14} /></Button>}
                        {(f.status === "pendente" || f.status === "enviado") && <Button variant="ghost" size="icon" onClick={() => marcarPago(f.id)} title="Marcar como pago"><CheckCircle size={14} className="text-green-600" /></Button>}
                        <AlertDialog>
                          <AlertDialogTrigger asChild><Button variant="ghost" size="icon"><Trash2 size={14} className="text-destructive" /></Button></AlertDialogTrigger>
                          <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Excluir fatura?</AlertDialogTitle><AlertDialogDescription>Esta ação não pode ser desfeita.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancelar</AlertDialogCancel><AlertDialogAction onClick={() => deleteMut.mutate(f.id)}>Excluir</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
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
