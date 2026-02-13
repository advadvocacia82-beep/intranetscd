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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Plus, FileText, Search, Trash2, Download, Eye } from "lucide-react";
import { useSubstabelecimentos } from "@/hooks/useDocumentosJuridicos";
import { useCrmClientes } from "@/hooks/useCrmClientes";
import { format } from "date-fns";

export default function Substabelecimentos() {
  const { substabelecimentos, isLoading, createSubstabelecimento, deleteSubstabelecimento } = useSubstabelecimentos();
  const { clientes } = useCrmClientes();
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [tipo, setTipo] = useState("com_reserva");
  const [form, setForm] = useState({
    substabelecente_nome: "",
    substabelecente_oab: "",
    substabelecido_nome: "",
    substabelecido_oab: "",
    numero_processo: "",
    vara: "",
    comarca: "",
    cliente_nome: "",
    cliente_id: "",
    poderes_especificos: "",
    data_revogacao: "",
  });

  const handleClienteSelect = (id: string) => {
    const c = clientes.find((cl) => cl.id === id);
    if (c) setForm((f) => ({ ...f, cliente_id: c.id, cliente_nome: c.nome }));
  };

  const gerarTexto = (data: any, tipoDoc: string) => {
    const comReserva = tipoDoc === "com_reserva";
    return `SUBSTABELECIMENTO ${comReserva ? "COM" : "SEM"} RESERVA DE PODERES

Pelo presente instrumento particular de substabelecimento, eu, ${data.substabelecente_nome}, inscrito(a) na OAB sob o nº ${data.substabelecente_oab}, na qualidade de advogado(a) constituído(a) por ${data.cliente_nome || "_______________"}, ${comReserva ? "COM RESERVA DE PODERES" : "SEM RESERVA DE PODERES"}, SUBSTABELEÇO ao(à) Dr(a). ${data.substabelecido_nome}, inscrito(a) na OAB sob o nº ${data.substabelecido_oab}, os poderes que me foram conferidos na procuração outorgada pelo(a) cliente acima mencionado(a).

${data.numero_processo ? `Processo nº: ${data.numero_processo}` : ""}
${data.vara ? `Vara: ${data.vara}` : ""}
${data.comarca ? `Comarca: ${data.comarca}` : ""}
${comReserva && data.poderes_especificos ? `\nPoderes Específicos: ${data.poderes_especificos}` : ""}
${!comReserva && data.data_revogacao ? `\nData de Revogação: ${data.data_revogacao}` : ""}

Local e Data: ________________, ${format(new Date(), "dd/MM/yyyy")}

_________________________
${data.substabelecente_nome}
OAB nº ${data.substabelecente_oab}`;
  };

  const handlePreview = () => setPreview(gerarTexto(form, tipo));

  const handleSave = () => {
    if (!form.substabelecente_nome.trim() || !form.substabelecente_oab.trim() || !form.substabelecido_nome.trim() || !form.substabelecido_oab.trim()) return;
    createSubstabelecimento.mutate(
      { ...form, tipo, cliente_id: form.cliente_id || null },
      {
        onSuccess: () => {
          setOpen(false);
          setForm({ substabelecente_nome: "", substabelecente_oab: "", substabelecido_nome: "", substabelecido_oab: "", numero_processo: "", vara: "", comarca: "", cliente_nome: "", cliente_id: "", poderes_especificos: "", data_revogacao: "" });
        },
      }
    );
  };

  const downloadDoc = (s: any) => {
    const content = gerarTexto(s, s.tipo);
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `substabelecimento_${s.substabelecido_nome.replace(/\s+/g, "_")}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filtered = substabelecimentos.filter((s: any) =>
    s.substabelecido_nome?.toLowerCase().includes(search.toLowerCase()) ||
    s.substabelecente_nome?.toLowerCase().includes(search.toLowerCase()) ||
    s.cliente_nome?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <ModulePage title="Substabelecimentos" description="Gere substabelecimentos com ou sem reserva de poderes" icon={FileText}>
      <div className="flex items-center justify-between gap-4 mb-6">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Buscar..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
        </div>
        <Dialog open={open} onOpenChange={(v) => { setOpen(v); setPreview(null); }}>
          <DialogTrigger asChild>
            <Button><Plus className="mr-2 h-4 w-4" /> Novo Substabelecimento</Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Novo Substabelecimento</DialogTitle>
            </DialogHeader>
            {preview ? (
              <div className="space-y-4">
                <pre className="whitespace-pre-wrap text-sm bg-muted p-4 rounded-lg font-mono">{preview}</pre>
                <div className="flex gap-2 justify-end">
                  <Button variant="outline" onClick={() => setPreview(null)}>Voltar</Button>
                  <Button onClick={handleSave} disabled={createSubstabelecimento.isPending}>Salvar e Gerar</Button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <Tabs value={tipo} onValueChange={setTipo}>
                  <TabsList className="grid w-full grid-cols-2">
                    <TabsTrigger value="com_reserva">Com Reserva de Poderes</TabsTrigger>
                    <TabsTrigger value="sem_reserva">Sem Reserva de Poderes</TabsTrigger>
                  </TabsList>
                </Tabs>
                <div className="grid grid-cols-2 gap-4">
                  <div><Label>Nome do Substabelecente *</Label><Input value={form.substabelecente_nome} onChange={(e) => setForm((f) => ({ ...f, substabelecente_nome: e.target.value }))} /></div>
                  <div><Label>OAB do Substabelecente *</Label><Input value={form.substabelecente_oab} onChange={(e) => setForm((f) => ({ ...f, substabelecente_oab: e.target.value }))} placeholder="Ex: SP 123.456" /></div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div><Label>Nome do Substabelecido *</Label><Input value={form.substabelecido_nome} onChange={(e) => setForm((f) => ({ ...f, substabelecido_nome: e.target.value }))} /></div>
                  <div><Label>OAB do Substabelecido *</Label><Input value={form.substabelecido_oab} onChange={(e) => setForm((f) => ({ ...f, substabelecido_oab: e.target.value }))} placeholder="Ex: SP 654.321" /></div>
                </div>
                <div>
                  <Label>Cliente</Label>
                  <Select onValueChange={handleClienteSelect}>
                    <SelectTrigger><SelectValue placeholder="Selecionar cliente..." /></SelectTrigger>
                    <SelectContent>{clientes.map((c) => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="grid grid-cols-3 gap-4">
                  <div><Label>Nº do Processo</Label><Input value={form.numero_processo} onChange={(e) => setForm((f) => ({ ...f, numero_processo: e.target.value }))} /></div>
                  <div><Label>Vara</Label><Input value={form.vara} onChange={(e) => setForm((f) => ({ ...f, vara: e.target.value }))} /></div>
                  <div><Label>Comarca</Label><Input value={form.comarca} onChange={(e) => setForm((f) => ({ ...f, comarca: e.target.value }))} /></div>
                </div>
                {tipo === "com_reserva" && (
                  <div><Label>Poderes Específicos</Label><Textarea value={form.poderes_especificos} onChange={(e) => setForm((f) => ({ ...f, poderes_especificos: e.target.value }))} /></div>
                )}
                {tipo === "sem_reserva" && (
                  <div><Label>Data de Revogação (opcional)</Label><Input type="date" value={form.data_revogacao} onChange={(e) => setForm((f) => ({ ...f, data_revogacao: e.target.value }))} /></div>
                )}
                <div className="flex gap-2 justify-end">
                  <Button variant="outline" onClick={handlePreview}><Eye className="mr-2 h-4 w-4" /> Pré-visualizar</Button>
                  <Button onClick={handleSave} disabled={createSubstabelecimento.isPending}>Gerar Substabelecimento</Button>
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><FileText className="h-5 w-5" /> Substabelecimentos</CardTitle></CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="text-muted-foreground text-center py-8">Carregando...</p>
          ) : filtered.length === 0 ? (
            <p className="text-muted-foreground text-center py-8">Nenhum substabelecimento encontrado</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Substabelecente</TableHead>
                  <TableHead>Substabelecido</TableHead>
                  <TableHead>Cliente</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Data</TableHead>
                  <TableHead>Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((s: any) => (
                  <TableRow key={s.id}>
                    <TableCell className="font-medium">{s.substabelecente_nome}</TableCell>
                    <TableCell>{s.substabelecido_nome}</TableCell>
                    <TableCell>{s.cliente_nome || "—"}</TableCell>
                    <TableCell><Badge variant={s.tipo === "com_reserva" ? "default" : "secondary"}>{s.tipo === "com_reserva" ? "Com Reserva" : "Sem Reserva"}</Badge></TableCell>
                    <TableCell>{format(new Date(s.created_at), "dd/MM/yyyy")}</TableCell>
                    <TableCell>
                      <div className="flex gap-1">
                        <Button variant="ghost" size="icon" onClick={() => downloadDoc(s)}><Download className="h-4 w-4" /></Button>
                        <Button variant="ghost" size="icon" onClick={() => deleteSubstabelecimento.mutate(s.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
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
