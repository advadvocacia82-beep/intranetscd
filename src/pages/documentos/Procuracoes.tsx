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
import { useProcuracoes } from "@/hooks/useDocumentosJuridicos";
import { useCrmClientes } from "@/hooks/useCrmClientes";
import { format } from "date-fns";

const TIPOS_PROCURACAO = [
  { value: "ad_judicia", label: "Ad Judicia" },
  { value: "ad_judicia_extra", label: "Ad Judicia et Extra" },
  { value: "especifica", label: "Específica" },
  { value: "publica", label: "Pública" },
];

const PODERES_PADRAO: Record<string, string> = {
  ad_judicia:
    "poderes para o foro em geral, conforme o art. 105 do CPC, podendo propor ações, contestar, recorrer, transigir, desistir, dar e receber quitação e firmar compromissos",
  ad_judicia_extra:
    "poderes para o foro em geral e extrajudicialmente, podendo representar o outorgante perante quaisquer repartições públicas, órgãos, autarquias, além dos poderes do art. 105 do CPC",
  especifica: "",
  publica: "poderes amplos para representar o outorgante em todos os atos da vida civil",
};

export default function Procuracoes() {
  const { procuracoes, isLoading, createProcuracao, deleteProcuracao } = useProcuracoes();
  const { clientes } = useCrmClientes();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [form, setForm] = useState({
    cliente_id: "",
    cliente_nome: "",
    cliente_cpf: "",
    cliente_endereco: "",
    tipo: "ad_judicia",
    poderes: PODERES_PADRAO["ad_judicia"],
    foro: "",
    observacoes: "",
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

  const handleTipoChange = (tipo: string) => {
    setForm((f) => ({ ...f, tipo, poderes: PODERES_PADRAO[tipo] || f.poderes }));
  };

  const handleSave = () => {
    if (!form.cliente_nome.trim()) return;
    createProcuracao.mutate(
      { ...form, status: "finalizada" },
      {
        onSuccess: () => {
          setOpen(false);
          setForm({ cliente_id: "", cliente_nome: "", cliente_cpf: "", cliente_endereco: "", tipo: "ad_judicia", poderes: PODERES_PADRAO["ad_judicia"], foro: "", observacoes: "" });
        },
      }
    );
  };

  const gerarPDF = (proc: any) => {
    const tipoLabel = TIPOS_PROCURACAO.find((t) => t.value === proc.tipo)?.label || proc.tipo;
    const content = `
PROCURAÇÃO ${tipoLabel.toUpperCase()}

OUTORGANTE:
Nome: ${proc.cliente_nome}
CPF: ${proc.cliente_cpf || "Não informado"}
Endereço: ${proc.cliente_endereco || "Não informado"}

OUTORGADO(A):
ScD Advocacia
OAB/XX nº XXXXX

PODERES:
${proc.poderes || "Poderes para o foro em geral."}

${proc.foro ? `FORO: ${proc.foro}` : ""}
${proc.observacoes ? `OBSERVAÇÕES: ${proc.observacoes}` : ""}

Local e Data: ________________, ${format(new Date(proc.created_at), "dd/MM/yyyy")}

_________________________
       OUTORGANTE
    `;
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `procuracao_${proc.cliente_nome.replace(/\s+/g, "_")}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filtered = procuracoes.filter((p: any) => p.cliente_nome?.toLowerCase().includes(search.toLowerCase()));

  return (
    <ModulePage title="Procurações" description="Crie e gerencie procurações jurídicas" icon={FileText}>
      <div className="flex items-center justify-between gap-4 mb-6">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Buscar por cliente..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button><Plus className="mr-2 h-4 w-4" /> Nova Procuração</Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Nova Procuração</DialogTitle>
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
                <div><Label>CPF</Label><Input value={form.cliente_cpf} onChange={(e) => setForm((f) => ({ ...f, cliente_cpf: e.target.value }))} /></div>
              </div>
              <div><Label>Endereço</Label><Input value={form.cliente_endereco} onChange={(e) => setForm((f) => ({ ...f, cliente_endereco: e.target.value }))} /></div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Tipo de Procuração</Label>
                  <Select value={form.tipo} onValueChange={handleTipoChange}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {TIPOS_PROCURACAO.map((t) => (
                        <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div><Label>Foro</Label><Input value={form.foro} onChange={(e) => setForm((f) => ({ ...f, foro: e.target.value }))} placeholder="Ex: Comarca de São Paulo" /></div>
              </div>
              <div><Label>Poderes</Label><Textarea value={form.poderes} onChange={(e) => setForm((f) => ({ ...f, poderes: e.target.value }))} rows={4} /></div>
              <div><Label>Observações</Label><Textarea value={form.observacoes} onChange={(e) => setForm((f) => ({ ...f, observacoes: e.target.value }))} /></div>
              <div className="flex gap-2 justify-end">
                <Button onClick={handleSave} disabled={createProcuracao.isPending}>Gerar Procuração</Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><FileText className="h-5 w-5" /> Procurações</CardTitle></CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="text-muted-foreground text-center py-8">Carregando...</p>
          ) : filtered.length === 0 ? (
            <p className="text-muted-foreground text-center py-8">Nenhuma procuração encontrada</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Cliente</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Foro</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Data</TableHead>
                  <TableHead>Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((p: any) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-medium">{p.cliente_nome}</TableCell>
                    <TableCell>{TIPOS_PROCURACAO.find((t) => t.value === p.tipo)?.label || p.tipo}</TableCell>
                    <TableCell>{p.foro || "—"}</TableCell>
                    <TableCell><Badge>{p.status === "finalizada" ? "Finalizada" : "Rascunho"}</Badge></TableCell>
                    <TableCell>{format(new Date(p.created_at), "dd/MM/yyyy")}</TableCell>
                    <TableCell>
                      <div className="flex gap-1">
                        <Button variant="ghost" size="icon" onClick={() => gerarPDF(p)} title="Download"><Download className="h-4 w-4" /></Button>
                        <Button variant="ghost" size="icon" onClick={() => deleteProcuracao.mutate(p.id)} title="Excluir"><Trash2 className="h-4 w-4 text-destructive" /></Button>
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
