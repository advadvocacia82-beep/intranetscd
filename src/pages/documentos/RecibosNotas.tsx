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
import { useRecibosNotas } from "@/hooks/useDocumentosJuridicos";
import { format } from "date-fns";

export default function RecibosNotas() {
  const { recibos, isLoading, createRecibo, deleteRecibo } = useRecibosNotas();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const [tipoDoc, setTipoDoc] = useState("recibo");
  const [form, setForm] = useState({
    nome_pagador: "",
    cpf_cnpj_pagador: "",
    valor: 0,
    referente: "",
    data_emissao: format(new Date(), "yyyy-MM-dd"),
    numero_oab: "",
  });

  const gerarTexto = (data: any, tipo: string) => {
    const valorFormatado = Number(data.valor).toLocaleString("pt-BR", { minimumFractionDigits: 2 });
    if (tipo === "recibo") {
      return `RECIBO DE PAGAMENTO

Recebi de ${data.nome_pagador}${data.cpf_cnpj_pagador ? `, inscrito(a) no CPF/CNPJ sob o nº ${data.cpf_cnpj_pagador}` : ""}, a importância de R$ ${valorFormatado} (${valorFormatado} reais), referente a:

${data.referente || "_______________"}

Para maior clareza, firmo o presente recibo, dando plena, rasa e irrevogável quitação.

Data: ${data.data_emissao ? format(new Date(data.data_emissao + "T12:00:00"), "dd/MM/yyyy") : format(new Date(), "dd/MM/yyyy")}

_________________________
ScD Advocacia
${data.numero_oab ? `OAB nº ${data.numero_oab}` : ""}`;
    }
    return `NOTA DE HONORÁRIOS

CLIENTE: ${data.nome_pagador}
CPF/CNPJ: ${data.cpf_cnpj_pagador || "Não informado"}

SERVIÇOS PRESTADOS:
${data.referente || "_______________"}

VALOR DOS HONORÁRIOS: R$ ${valorFormatado}

DATA DE EMISSÃO: ${data.data_emissao ? format(new Date(data.data_emissao + "T12:00:00"), "dd/MM/yyyy") : format(new Date(), "dd/MM/yyyy")}

_________________________
ScD Advocacia
${data.numero_oab ? `OAB nº ${data.numero_oab}` : ""}`;
  };

  const handlePreview = () => setPreview(gerarTexto(form, tipoDoc));

  const handleSave = () => {
    if (!form.nome_pagador.trim()) return;
    createRecibo.mutate(
      { ...form, tipo: tipoDoc, valor: Number(form.valor) },
      {
        onSuccess: () => {
          setOpen(false);
          setPreview(null);
          setForm({ nome_pagador: "", cpf_cnpj_pagador: "", valor: 0, referente: "", data_emissao: format(new Date(), "yyyy-MM-dd"), numero_oab: "" });
        },
      }
    );
  };

  const downloadDoc = (r: any) => {
    const content = gerarTexto(r, r.tipo);
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${r.tipo}_${r.nome_pagador.replace(/\s+/g, "_")}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filtered = recibos.filter((r: any) => r.nome_pagador?.toLowerCase().includes(search.toLowerCase()));

  return (
    <ModulePage title="Recibos e Notas" description="Emita recibos de pagamento e notas de honorários" icon={FileText}>
      <div className="flex items-center justify-between gap-4 mb-6">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Buscar por nome..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
        </div>
        <Dialog open={open} onOpenChange={(v) => { setOpen(v); setPreview(null); }}>
          <DialogTrigger asChild>
            <Button><Plus className="mr-2 h-4 w-4" /> Novo Documento</Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Novo Recibo / Nota</DialogTitle>
            </DialogHeader>
            {preview ? (
              <div className="space-y-4">
                <pre className="whitespace-pre-wrap text-sm bg-muted p-4 rounded-lg font-mono">{preview}</pre>
                <div className="flex gap-2 justify-end">
                  <Button variant="outline" onClick={() => setPreview(null)}>Voltar</Button>
                  <Button onClick={handleSave} disabled={createRecibo.isPending}>Salvar e Gerar</Button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <Tabs value={tipoDoc} onValueChange={setTipoDoc}>
                  <TabsList className="grid w-full grid-cols-2">
                    <TabsTrigger value="recibo">Recibo de Pagamento</TabsTrigger>
                    <TabsTrigger value="nota">Nota de Honorários</TabsTrigger>
                  </TabsList>
                </Tabs>
                <div><Label>{tipoDoc === "recibo" ? "Nome do Pagador *" : "Nome do Cliente *"}</Label><Input value={form.nome_pagador} onChange={(e) => setForm((f) => ({ ...f, nome_pagador: e.target.value }))} /></div>
                <div><Label>CPF/CNPJ</Label><Input value={form.cpf_cnpj_pagador} onChange={(e) => setForm((f) => ({ ...f, cpf_cnpj_pagador: e.target.value }))} /></div>
                <div className="grid grid-cols-2 gap-4">
                  <div><Label>Valor (R$) *</Label><Input type="number" step="0.01" value={form.valor} onChange={(e) => setForm((f) => ({ ...f, valor: parseFloat(e.target.value) || 0 }))} /></div>
                  <div><Label>Data de Emissão</Label><Input type="date" value={form.data_emissao} onChange={(e) => setForm((f) => ({ ...f, data_emissao: e.target.value }))} /></div>
                </div>
                <div><Label>{tipoDoc === "recibo" ? "Referente a" : "Serviços Prestados"}</Label><Textarea value={form.referente} onChange={(e) => setForm((f) => ({ ...f, referente: e.target.value }))} /></div>
                <div><Label>Nº OAB (opcional)</Label><Input value={form.numero_oab} onChange={(e) => setForm((f) => ({ ...f, numero_oab: e.target.value }))} /></div>
                <div className="flex gap-2 justify-end">
                  <Button variant="outline" onClick={handlePreview}><Eye className="mr-2 h-4 w-4" /> Pré-visualizar</Button>
                  <Button onClick={handleSave} disabled={createRecibo.isPending}>Gerar {tipoDoc === "recibo" ? "Recibo" : "Nota"}</Button>
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><FileText className="h-5 w-5" /> Documentos Emitidos</CardTitle></CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="text-muted-foreground text-center py-8">Carregando...</p>
          ) : filtered.length === 0 ? (
            <p className="text-muted-foreground text-center py-8">Nenhum documento encontrado</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nome</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Valor</TableHead>
                  <TableHead>Data</TableHead>
                  <TableHead>Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((r: any) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-medium">{r.nome_pagador}</TableCell>
                    <TableCell><Badge variant={r.tipo === "recibo" ? "default" : "secondary"}>{r.tipo === "recibo" ? "Recibo" : "Nota"}</Badge></TableCell>
                    <TableCell>R$ {Number(r.valor).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</TableCell>
                    <TableCell>{format(new Date(r.created_at), "dd/MM/yyyy")}</TableCell>
                    <TableCell>
                      <div className="flex gap-1">
                        <Button variant="ghost" size="icon" onClick={() => downloadDoc(r)}><Download className="h-4 w-4" /></Button>
                        <Button variant="ghost" size="icon" onClick={() => deleteRecibo.mutate(r.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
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
