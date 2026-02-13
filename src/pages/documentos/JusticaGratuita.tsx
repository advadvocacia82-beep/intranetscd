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
import { useDeclaracoesJusticaGratuita } from "@/hooks/useDocumentosJuridicos";
import { useCrmClientes } from "@/hooks/useCrmClientes";
import { format } from "date-fns";

export default function JusticaGratuita() {
  const { declaracoes, isLoading, createDeclaracao, deleteDeclaracao } = useDeclaracoesJusticaGratuita();
  const { clientes } = useCrmClientes();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [form, setForm] = useState({
    cliente_id: "",
    cliente_nome: "",
    cliente_cpf: "",
    cliente_endereco: "",
    informacoes_adicionais: "",
  });

  const handleClienteSelect = (clienteId: string) => {
    const cliente = clientes.find((c) => c.id === clienteId);
    if (cliente) {
      setForm((f) => ({
        ...f,
        cliente_id: cliente.id,
        cliente_nome: cliente.nome,
        cliente_cpf: cliente.cpf_cnpj || "",
        cliente_endereco: cliente.endereco || "",
      }));
    }
  };

  const handleSave = () => {
    if (!form.cliente_nome.trim()) return;
    createDeclaracao.mutate(form, {
      onSuccess: () => {
        setOpen(false);
        setForm({ cliente_id: "", cliente_nome: "", cliente_cpf: "", cliente_endereco: "", informacoes_adicionais: "" });
      },
    });
  };

  const gerarPDF = (decl: any) => {
    const content = `
DECLARAÇÃO DE HIPOSSUFICIÊNCIA
(Para fins de concessão dos benefícios da Justiça Gratuita)

Eu, ${decl.cliente_nome}, inscrito(a) no CPF sob o nº ${decl.cliente_cpf || "_______________"}, residente e domiciliado(a) em ${decl.cliente_endereco || "_______________"}, DECLARO, para os devidos fins de direito, sob as penas da lei, que não possuo condições financeiras para arcar com as custas processuais e honorários advocatícios sem prejuízo do sustento próprio e de minha família.

${decl.informacoes_adicionais ? `Informações adicionais: ${decl.informacoes_adicionais}` : ""}

Declaro, ainda, estar ciente de que a falsidade desta declaração configura crime previsto no art. 299 do Código Penal Brasileiro, sujeito às penas de reclusão de 1 (um) a 5 (cinco) anos e multa.

Por ser expressão da verdade, firmo a presente declaração.

Local e Data: ________________, ${format(new Date(decl.created_at), "dd/MM/yyyy")}

_________________________
${decl.cliente_nome}
CPF: ${decl.cliente_cpf || "_______________"}
    `;
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `declaracao_justica_gratuita_${decl.cliente_nome.replace(/\s+/g, "_")}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filtered = declaracoes.filter((d: any) => d.cliente_nome?.toLowerCase().includes(search.toLowerCase()));

  return (
    <ModulePage title="Justiça Gratuita" description="Gere declarações de hipossuficiência para seus clientes" icon={FileText}>
      <div className="flex items-center justify-between gap-4 mb-6">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Buscar por cliente..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button><Plus className="mr-2 h-4 w-4" /> Nova Declaração</Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>Nova Declaração de Justiça Gratuita</DialogTitle>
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
              <div><Label>Nome do Cliente *</Label><Input value={form.cliente_nome} onChange={(e) => setForm((f) => ({ ...f, cliente_nome: e.target.value }))} /></div>
              <div><Label>CPF</Label><Input value={form.cliente_cpf} onChange={(e) => setForm((f) => ({ ...f, cliente_cpf: e.target.value }))} /></div>
              <div><Label>Endereço</Label><Input value={form.cliente_endereco} onChange={(e) => setForm((f) => ({ ...f, cliente_endereco: e.target.value }))} /></div>
              <div><Label>Informações Adicionais</Label><Textarea value={form.informacoes_adicionais} onChange={(e) => setForm((f) => ({ ...f, informacoes_adicionais: e.target.value }))} placeholder="Informações complementares..." /></div>
              <div className="flex gap-2 justify-end">
                <Button onClick={handleSave} disabled={createDeclaracao.isPending}>Gerar Declaração</Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><FileText className="h-5 w-5" /> Declarações</CardTitle></CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="text-muted-foreground text-center py-8">Carregando...</p>
          ) : filtered.length === 0 ? (
            <p className="text-muted-foreground text-center py-8">Nenhuma declaração encontrada</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Cliente</TableHead>
                  <TableHead>CPF</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Data</TableHead>
                  <TableHead>Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((d: any) => (
                  <TableRow key={d.id}>
                    <TableCell className="font-medium">{d.cliente_nome}</TableCell>
                    <TableCell>{d.cliente_cpf || "—"}</TableCell>
                    <TableCell><Badge>Gerada</Badge></TableCell>
                    <TableCell>{format(new Date(d.created_at), "dd/MM/yyyy")}</TableCell>
                    <TableCell>
                      <div className="flex gap-1">
                        <Button variant="ghost" size="icon" onClick={() => gerarPDF(d)} title="Download"><Download className="h-4 w-4" /></Button>
                        <Button variant="ghost" size="icon" onClick={() => deleteDeclaracao.mutate(d.id)} title="Excluir"><Trash2 className="h-4 w-4 text-destructive" /></Button>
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
