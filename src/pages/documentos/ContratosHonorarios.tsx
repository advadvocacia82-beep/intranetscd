import { useState } from "react";
import ModulePage from "@/components/layout/ModulePage";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Plus, FileText, Search, Trash2, Download } from "lucide-react";
import { useContratosHonorarios } from "@/hooks/useDocumentosJuridicos";
import { useCrmClientes } from "@/hooks/useCrmClientes";
import { format } from "date-fns";

const CLAUSULAS_PADRAO = [
  "O(A) CONTRATANTE constitui o(a) CONTRATADO(A) como seu(sua) advogado(a) para representá-lo(a) judicial e extrajudicialmente.",
  "Os honorários advocatícios serão pagos conforme estipulado neste contrato.",
  "O presente contrato tem prazo indeterminado, podendo ser rescindido por qualquer das partes mediante notificação prévia de 30 dias.",
  "O(A) CONTRATADO(A) manterá sigilo profissional sobre todas as informações recebidas.",
  "As despesas processuais e custas judiciais correrão por conta do(a) CONTRATANTE.",
];

export default function ContratosHonorarios() {
  const { contratos, isLoading, createContrato, deleteContrato } = useContratosHonorarios();
  const { clientes } = useCrmClientes();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [form, setForm] = useState({
    cliente_id: "",
    cliente_nome: "",
    cliente_cpf_cnpj: "",
    cliente_endereco: "",
    modelo: "padrao",
    clausulas: CLAUSULAS_PADRAO,
    valor_honorarios: 0,
    forma_pagamento: "a_vista",
    observacoes: "",
  });

  const handleClienteSelect = (clienteId: string) => {
    const cliente = clientes.find((c) => c.id === clienteId);
    if (cliente) {
      setForm((f) => ({
        ...f,
        cliente_id: cliente.id,
        cliente_nome: cliente.nome,
        cliente_cpf_cnpj: cliente.cpf_cnpj || "",
        cliente_endereco: cliente.endereco || "",
      }));
    }
  };

  const addClausula = () => setForm((f) => ({ ...f, clausulas: [...f.clausulas, ""] }));
  const removeClausula = (i: number) => setForm((f) => ({ ...f, clausulas: f.clausulas.filter((_, idx) => idx !== i) }));
  const updateClausula = (i: number, val: string) =>
    setForm((f) => ({ ...f, clausulas: f.clausulas.map((c, idx) => (idx === i ? val : c)) }));

  const handleSave = (status: string) => {
    if (!form.cliente_nome.trim()) return;
    createContrato.mutate(
      {
        ...form,
        clausulas: JSON.stringify(form.clausulas),
        valor_honorarios: Number(form.valor_honorarios),
        status,
      },
      {
        onSuccess: () => {
          setOpen(false);
          setForm({
            cliente_id: "",
            cliente_nome: "",
            cliente_cpf_cnpj: "",
            cliente_endereco: "",
            modelo: "padrao",
            clausulas: CLAUSULAS_PADRAO,
            valor_honorarios: 0,
            forma_pagamento: "a_vista",
            observacoes: "",
          });
        },
      }
    );
  };

  const gerarPDF = (contrato: any) => {
    const clausulas = typeof contrato.clausulas === "string" ? JSON.parse(contrato.clausulas) : contrato.clausulas || [];
    const content = `
CONTRATO DE HONORÁRIOS ADVOCATÍCIOS

CONTRATANTE: ${contrato.cliente_nome}
CPF/CNPJ: ${contrato.cliente_cpf_cnpj || "Não informado"}
Endereço: ${contrato.cliente_endereco || "Não informado"}

CONTRATADO(A): ScD Advocacia

CLÁUSULAS:
${clausulas.map((c: string, i: number) => `${i + 1}. ${c}`).join("\n\n")}

VALOR DOS HONORÁRIOS: R$ ${Number(contrato.valor_honorarios).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
FORMA DE PAGAMENTO: ${contrato.forma_pagamento === "a_vista" ? "À Vista" : contrato.forma_pagamento === "parcelado" ? "Parcelado" : "Mensal"}

${contrato.observacoes ? `OBSERVAÇÕES: ${contrato.observacoes}` : ""}

Data: ${format(new Date(contrato.created_at), "dd/MM/yyyy")}

_________________________          _________________________
     CONTRATANTE                        CONTRATADO(A)
    `;
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `contrato_honorarios_${contrato.cliente_nome.replace(/\s+/g, "_")}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filtered = contratos.filter((c: any) =>
    c.cliente_nome?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <ModulePage title="Contratos de Honorários" description="Crie e gerencie contratos de honorários advocatícios" icon={FileText}>
      <div className="flex items-center justify-between gap-4 mb-6">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Buscar por cliente..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button><Plus className="mr-2 h-4 w-4" /> Novo Contrato</Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Novo Contrato de Honorários</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label>Cliente (autocomplete)</Label>
                <Select onValueChange={handleClienteSelect}>
                  <SelectTrigger><SelectValue placeholder="Selecionar cliente existente..." /></SelectTrigger>
                  <SelectContent>
                    {clientes.map((c) => (
                      <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div><Label>Nome do Cliente *</Label><Input value={form.cliente_nome} onChange={(e) => setForm((f) => ({ ...f, cliente_nome: e.target.value }))} /></div>
                <div><Label>CPF/CNPJ</Label><Input value={form.cliente_cpf_cnpj} onChange={(e) => setForm((f) => ({ ...f, cliente_cpf_cnpj: e.target.value }))} /></div>
              </div>
              <div><Label>Endereço</Label><Input value={form.cliente_endereco} onChange={(e) => setForm((f) => ({ ...f, cliente_endereco: e.target.value }))} /></div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Valor dos Honorários (R$)</Label>
                  <Input type="number" step="0.01" value={form.valor_honorarios} onChange={(e) => setForm((f) => ({ ...f, valor_honorarios: parseFloat(e.target.value) || 0 }))} />
                </div>
                <div>
                  <Label>Forma de Pagamento</Label>
                  <Select value={form.forma_pagamento} onValueChange={(v) => setForm((f) => ({ ...f, forma_pagamento: v }))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="a_vista">À Vista</SelectItem>
                      <SelectItem value="parcelado">Parcelado</SelectItem>
                      <SelectItem value="mensal">Mensal</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between mb-2">
                  <Label>Cláusulas</Label>
                  <Button variant="outline" size="sm" onClick={addClausula}><Plus className="h-3 w-3 mr-1" /> Adicionar</Button>
                </div>
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {form.clausulas.map((c, i) => (
                    <div key={i} className="flex gap-2">
                      <Textarea value={c} onChange={(e) => updateClausula(i, e.target.value)} rows={2} className="flex-1 text-sm" />
                      <Button variant="ghost" size="icon" onClick={() => removeClausula(i)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                    </div>
                  ))}
                </div>
              </div>
              <div><Label>Observações</Label><Textarea value={form.observacoes} onChange={(e) => setForm((f) => ({ ...f, observacoes: e.target.value }))} /></div>
              <div className="flex gap-2 justify-end">
                <Button variant="outline" onClick={() => handleSave("rascunho")} disabled={createContrato.isPending}>Salvar Rascunho</Button>
                <Button onClick={() => handleSave("finalizado")} disabled={createContrato.isPending}>Gerar Contrato</Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><FileText className="h-5 w-5" /> Contratos</CardTitle></CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="text-muted-foreground text-center py-8">Carregando...</p>
          ) : filtered.length === 0 ? (
            <p className="text-muted-foreground text-center py-8">Nenhum contrato encontrado</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Cliente</TableHead>
                  <TableHead>Valor</TableHead>
                  <TableHead>Pagamento</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Data</TableHead>
                  <TableHead>Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((c: any) => (
                  <TableRow key={c.id}>
                    <TableCell className="font-medium">{c.cliente_nome}</TableCell>
                    <TableCell>R$ {Number(c.valor_honorarios).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</TableCell>
                    <TableCell>{c.forma_pagamento === "a_vista" ? "À Vista" : c.forma_pagamento === "parcelado" ? "Parcelado" : "Mensal"}</TableCell>
                    <TableCell>
                      <Badge variant={c.status === "finalizado" ? "default" : "secondary"}>
                        {c.status === "finalizado" ? "Finalizado" : "Rascunho"}
                      </Badge>
                    </TableCell>
                    <TableCell>{format(new Date(c.created_at), "dd/MM/yyyy")}</TableCell>
                    <TableCell>
                      <div className="flex gap-1">
                        <Button variant="ghost" size="icon" onClick={() => gerarPDF(c)} title="Download"><Download className="h-4 w-4" /></Button>
                        <Button variant="ghost" size="icon" onClick={() => deleteContrato.mutate(c.id)} title="Excluir"><Trash2 className="h-4 w-4 text-destructive" /></Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </ModulePage>
  );
}
