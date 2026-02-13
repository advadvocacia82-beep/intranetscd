import ModulePage from "@/components/layout/ModulePage";
import { FileText, ArrowLeft, CheckCircle, Send, Printer } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useFaturaById, useFaturaItens, useUpdateFatura } from "@/hooks/useFaturas";
import { useParams, Link } from "react-router-dom";
import { format, parseISO } from "date-fns";
import { Separator } from "@/components/ui/separator";
import { toast } from "sonner";

const STATUS_COLORS: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  pendente: "secondary",
  pago: "default",
  cancelado: "destructive",
  enviado: "outline",
};

export default function FaturaDetalhe() {
  const { id } = useParams<{ id: string }>();
  const { data: fatura, isLoading } = useFaturaById(id!);
  const { data: itens } = useFaturaItens(id!);
  const updateMut = useUpdateFatura();

  if (isLoading) return <ModulePage title="Carregando..." description="Aguarde..." icon={FileText}><p className="text-muted-foreground">Carregando fatura...</p></ModulePage>;
  if (!fatura) return <ModulePage title="Fatura não encontrada" description="Não foi possível localizar" icon={FileText}><Link to="/financeiro/faturamento"><Button variant="outline"><ArrowLeft size={16} className="mr-2" />Voltar</Button></Link></ModulePage>;

  const marcarPago = () => updateMut.mutate({ id: fatura.id, status: "pago" });
  const marcarEnviado = () => { updateMut.mutate({ id: fatura.id, status: "enviado" }); toast.success("Fatura marcada como enviada"); };

  return (
    <ModulePage title={`Fatura ${fatura.numero}`} description="Detalhes da fatura" icon={FileText}>
      <div className="flex gap-2 mb-6">
        <Link to="/financeiro/faturamento"><Button variant="outline" size="sm"><ArrowLeft size={16} className="mr-2" />Voltar</Button></Link>
        {(fatura.status === "pendente" || fatura.status === "enviado") && <Button variant="outline" size="sm" onClick={marcarPago}><CheckCircle size={16} className="mr-2" />Marcar como Pago</Button>}
        {fatura.status === "pendente" && <Button variant="outline" size="sm" onClick={marcarEnviado}><Send size={16} className="mr-2" />Marcar como Enviado</Button>}
        <Button variant="outline" size="sm" onClick={() => window.print()}><Printer size={16} className="mr-2" />Imprimir</Button>
      </div>

      <Card className="print:shadow-none">
        <CardContent className="pt-6">
          <div className="flex justify-between items-start mb-8">
            <div>
              <h2 className="text-2xl font-bold">ScD Advocacia</h2>
              <p className="text-muted-foreground">Nota de Honorários</p>
            </div>
            <div className="text-right">
              <p className="text-lg font-mono font-bold">{fatura.numero}</p>
              <Badge variant={STATUS_COLORS[fatura.status] || "secondary"} className="mt-1">{fatura.status}</Badge>
            </div>
          </div>

          <Separator className="mb-6" />

          <div className="grid grid-cols-2 gap-8 mb-8">
            <div>
              <p className="text-sm text-muted-foreground mb-1">Cliente</p>
              <p className="font-semibold text-lg">{fatura.cliente_nome}</p>
            </div>
            <div className="text-right">
              <div className="grid grid-cols-2 gap-2 text-sm">
                <p className="text-muted-foreground">Emissão:</p><p className="font-medium">{format(parseISO(fatura.data_emissao), "dd/MM/yyyy")}</p>
                <p className="text-muted-foreground">Vencimento:</p><p className="font-medium">{format(parseISO(fatura.data_vencimento), "dd/MM/yyyy")}</p>
                <p className="text-muted-foreground">Tipo:</p><p className="font-medium">{fatura.tipo_faturamento === "por_horas" ? "Por Horas" : fatura.tipo_faturamento === "por_contrato" ? "Por Contrato" : "Avulso"}</p>
              </div>
            </div>
          </div>

          <Table>
            <TableHeader>
              <TableRow><TableHead>Descrição</TableHead><TableHead className="text-right">Qtd</TableHead><TableHead className="text-right">Valor Unit.</TableHead><TableHead className="text-right">Total</TableHead></TableRow>
            </TableHeader>
            <TableBody>
              {itens?.length === 0 ? (
                <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground">Sem itens detalhados</TableCell></TableRow>
              ) : (
                itens?.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell>{item.descricao}</TableCell>
                    <TableCell className="text-right">{Number(item.quantidade).toFixed(1)}</TableCell>
                    <TableCell className="text-right">R$ {Number(item.valor_unitario).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</TableCell>
                    <TableCell className="text-right font-medium">R$ {Number(item.valor_total).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>

          <div className="flex justify-end mt-6">
            <div className="w-64 space-y-2">
              <Separator />
              <div className="flex justify-between text-lg font-bold">
                <span>Total</span>
                <span className="text-primary">R$ {Number(fatura.valor_total).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</span>
              </div>
            </div>
          </div>

          {fatura.observacoes && (
            <div className="mt-8 p-4 bg-muted/50 rounded-lg">
              <p className="text-sm text-muted-foreground mb-1">Observações</p>
              <p>{fatura.observacoes}</p>
            </div>
          )}
        </CardContent>
      </Card>
    </ModulePage>
  );
}
