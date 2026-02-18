import { useState, useEffect } from "react";
import ModulePage from "@/components/layout/ModulePage";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Plus, Mail, Search, Trash2, Download, Pencil, Eye } from "lucide-react";
import { useCartasNotificacoes } from "@/hooks/useDocumentosExtras";
import { useProfile } from "@/hooks/useProfile";
import { fetchAddressByCEP } from "@/lib/cep";
import { maskCEP } from "@/lib/masks";
import { format } from "date-fns";

const TEMPLATES: Record<string, { label: string; conteudo: string }> = {
  notificacao_extrajudicial: {
    label: "Notificação Extrajudicial",
    conteudo: `NOTIFICAÇÃO EXTRAJUDICIAL

Prezado(a) Sr(a). [DESTINATÁRIO],

Por meio da presente NOTIFICAÇÃO EXTRAJUDICIAL, vimos, na qualidade de advogado(a) constituído(a) pelo(a) Sr(a). [REMETENTE], notificar V.Sa. do seguinte:

[DESCREVA AQUI O OBJETO DA NOTIFICAÇÃO]

Caso não seja atendida a presente notificação no prazo de 10 (dez) dias úteis contados do recebimento desta, nos reservamos o direito de adotar as medidas legais cabíveis.

Atenciosamente,
ScD Advocacia`,
  },
  carta_cobranca: {
    label: "Carta de Cobrança",
    conteudo: `CARTA DE COBRANÇA

Prezado(a) Sr(a). [DESTINATÁRIO],

Informamos que V.Sa. possui débito(s) em aberto com o(a) Sr(a). [REMETENTE], conforme detalhamento a seguir:

[DESCREVA OS DÉBITOS AQUI]

Solicitamos a regularização do(s) débito(s) no prazo de 5 (cinco) dias úteis, sob pena de adoção das medidas legais cabíveis.

Atenciosamente,
ScD Advocacia`,
  },
  interpelacao: {
    label: "Interpelação",
    conteudo: `INTERPELAÇÃO

Senhor(a) [DESTINATÁRIO],

Vimos interpelá-lo(a) formalmente, em nome do(a) Sr(a). [REMETENTE], para que, no prazo de [PRAZO] dias úteis, providencie:

[DESCREVA O QUE DEVE SER PROVIDENCIADO]

O não atendimento desta interpelação ensejará as medidas judiciais e extrajudiciais pertinentes.

Atenciosamente,
ScD Advocacia`,
  },
};

const emptyForm = {
  titulo: "",
  template_tipo: "notificacao_extrajudicial",
  destinatario_nome: "",
  destinatario_cpf_cnpj: "",
  destinatario_cep: "",
  destinatario_endereco: "",
  remetente_nome: "",
  processo_referencia: "",
  conteudo: "",
};

export default function CartasNotificacoes() {
  const { cartas, isLoading, createCarta, updateCarta, deleteCarta } = useCartasNotificacoes();
  const { profile } = useProfile();
  const [open, setOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState("todos");
  const [form, setForm] = useState({ ...emptyForm });
  const [cepLoading, setCepLoading] = useState(false);

  useEffect(() => {
    if (profile?.full_name && !form.remetente_nome) {
      setForm((f) => ({ ...f, remetente_nome: profile.full_name || "" }));
    }
  }, [profile]);

  const handleTemplateChange = (tipo: string) => {
    setForm((f) => ({
      ...f,
      template_tipo: tipo,
      conteudo: TEMPLATES[tipo]?.conteudo || "",
    }));
  };

  const handleCepBlur = async (cep: string) => {
    const clean = cep.replace(/\D/g, "");
    if (clean.length !== 8) return;
    setCepLoading(true);
    const addr = await fetchAddressByCEP(clean);
    if (addr) {
      setForm((f) => ({
        ...f,
        destinatario_endereco: `${addr.address}, ${addr.neighborhood}, ${addr.city} - ${addr.state}`,
      }));
    }
    setCepLoading(false);
  };

  const handleSave = (status: string) => {
    if (!form.titulo.trim() || !form.destinatario_nome.trim()) return;
    const payload = {
      titulo: form.titulo,
      template_tipo: form.template_tipo,
      destinatario_nome: form.destinatario_nome,
      destinatario_cpf_cnpj: form.destinatario_cpf_cnpj,
      destinatario_endereco: form.destinatario_endereco,
      remetente_nome: form.remetente_nome,
      processo_referencia: form.processo_referencia,
      conteudo: form.conteudo,
      status,
    };
    if (editingId) {
      updateCarta.mutate({ id: editingId, ...payload }, { onSuccess: () => { setOpen(false); resetForm(); } });
    } else {
      createCarta.mutate(payload, { onSuccess: () => { setOpen(false); resetForm(); } });
    }
  };

  const resetForm = () => {
    setForm({ ...emptyForm, remetente_nome: profile?.full_name || "" });
    setEditingId(null);
  };

  const handleEdit = (carta: any) => {
    setForm({
      titulo: carta.titulo,
      template_tipo: carta.template_tipo,
      destinatario_nome: carta.destinatario_nome,
      destinatario_cpf_cnpj: carta.destinatario_cpf_cnpj || "",
      destinatario_cep: "",
      destinatario_endereco: carta.destinatario_endereco || "",
      remetente_nome: carta.remetente_nome || "",
      processo_referencia: carta.processo_referencia || "",
      conteudo: carta.conteudo || "",
    });
    setEditingId(carta.id);
    setOpen(true);
  };

  const downloadTxt = (carta: any) => {
    const blob = new Blob([carta.conteudo || ""], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${carta.titulo.replace(/\s+/g, "_")}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filtered = cartas.filter((c: any) => {
    const matchSearch =
      c.titulo?.toLowerCase().includes(search.toLowerCase()) ||
      c.destinatario_nome?.toLowerCase().includes(search.toLowerCase());
    const matchStatus = filterStatus === "todos" || c.status === filterStatus;
    return matchSearch && matchStatus;
  });

  return (
    <ModulePage title="Cartas e Notificações Extrajudiciais" description="Crie e gerencie cartas e notificações extrajudiciais com templates" icon={Mail}>
      <div className="flex items-center justify-between gap-4 mb-6 flex-wrap">
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <div className="relative flex-1 max-w-xs">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Buscar por título ou destinatário..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
          </div>
          <Select value={filterStatus} onValueChange={setFilterStatus}>
            <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos</SelectItem>
              <SelectItem value="rascunho">Rascunho</SelectItem>
              <SelectItem value="finalizado">Finalizado</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <Button onClick={() => { resetForm(); setOpen(true); }}>
          <Plus className="mr-2 h-4 w-4" /> Nova Carta/Notificação
        </Button>
      </div>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><Mail className="h-5 w-5" /> Minhas Cartas e Notificações</CardTitle></CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="text-muted-foreground text-center py-8">Carregando...</p>
          ) : filtered.length === 0 ? (
            <p className="text-muted-foreground text-center py-8">Nenhuma carta ou notificação encontrada</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Título/Assunto</TableHead>
                  <TableHead>Template</TableHead>
                  <TableHead>Destinatário</TableHead>
                  <TableHead>Data</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((c: any) => (
                  <TableRow key={c.id}>
                    <TableCell className="font-medium">{c.titulo}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{TEMPLATES[c.template_tipo]?.label || c.template_tipo}</TableCell>
                    <TableCell>{c.destinatario_nome}</TableCell>
                    <TableCell>{format(new Date(c.created_at), "dd/MM/yyyy")}</TableCell>
                    <TableCell>
                      <Badge variant={c.status === "finalizado" ? "default" : "secondary"}>
                        {c.status === "finalizado" ? "Finalizado" : "Rascunho"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-1">
                        <Button variant="ghost" size="icon" onClick={() => handleEdit(c)} title="Editar"><Pencil className="h-4 w-4" /></Button>
                        <Button variant="ghost" size="icon" onClick={() => downloadTxt(c)} title="Download"><Download className="h-4 w-4" /></Button>
                        <Button variant="ghost" size="icon" onClick={() => setDeleteId(c.id)} title="Excluir"><Trash2 className="h-4 w-4 text-destructive" /></Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Create/Edit Dialog */}
      <Dialog open={open} onOpenChange={(v) => { if (!v) resetForm(); setOpen(v); }}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingId ? "Editar" : "Nova"} Carta / Notificação</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2">
                <Label>Título / Assunto *</Label>
                <Input value={form.titulo} onChange={(e) => setForm((f) => ({ ...f, titulo: e.target.value }))} placeholder="Ex: Notificação Extrajudicial - João Silva" />
              </div>
              <div>
                <Label>Template</Label>
                <Select value={form.template_tipo} onValueChange={handleTemplateChange}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(TEMPLATES).map(([k, v]) => (
                      <SelectItem key={k} value={k}>{v.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Processo/Referência (opcional)</Label>
                <Input value={form.processo_referencia} onChange={(e) => setForm((f) => ({ ...f, processo_referencia: e.target.value }))} placeholder="Nº do processo ou referência" />
              </div>
            </div>

            <div className="border rounded-lg p-4 space-y-3">
              <p className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Dados do Destinatário</p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Nome *</Label>
                  <Input value={form.destinatario_nome} onChange={(e) => setForm((f) => ({ ...f, destinatario_nome: e.target.value }))} />
                </div>
                <div>
                  <Label>CPF/CNPJ</Label>
                  <Input value={form.destinatario_cpf_cnpj} onChange={(e) => setForm((f) => ({ ...f, destinatario_cpf_cnpj: e.target.value }))} />
                </div>
                <div>
                  <Label>CEP</Label>
                  <Input
                    value={maskCEP(form.destinatario_cep)}
                    onChange={(e) => setForm((f) => ({ ...f, destinatario_cep: e.target.value }))}
                    onBlur={(e) => handleCepBlur(e.target.value)}
                    placeholder="00000-000"
                    maxLength={9}
                  />
                  {cepLoading && <p className="text-xs text-muted-foreground mt-1">Buscando endereço...</p>}
                </div>
                <div>
                  <Label>Endereço completo</Label>
                  <Input value={form.destinatario_endereco} onChange={(e) => setForm((f) => ({ ...f, destinatario_endereco: e.target.value }))} />
                </div>
              </div>
            </div>

            <div className="border rounded-lg p-4 space-y-3">
              <p className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Dados do Remetente</p>
              <div>
                <Label>Nome do Remetente / Advogado</Label>
                <Input value={form.remetente_nome} onChange={(e) => setForm((f) => ({ ...f, remetente_nome: e.target.value }))} />
              </div>
            </div>

            <div>
              <Label>Corpo da Carta</Label>
              <Textarea
                value={form.conteudo}
                onChange={(e) => setForm((f) => ({ ...f, conteudo: e.target.value }))}
                rows={12}
                className="font-mono text-sm"
                placeholder="O conteúdo do template será carregado automaticamente ao selecionar o tipo..."
              />
            </div>

            <div className="flex gap-2 justify-end pt-2">
              <Button variant="outline" onClick={() => { resetForm(); setOpen(false); }}>Cancelar</Button>
              <Button variant="outline" onClick={() => handleSave("rascunho")} disabled={createCarta.isPending || updateCarta.isPending}>
                Salvar Rascunho
              </Button>
              <Button onClick={() => handleSave("finalizado")} disabled={createCarta.isPending || updateCarta.isPending}>
                Finalizar
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Confirm */}
      <AlertDialog open={!!deleteId} onOpenChange={(v) => !v && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar exclusão</AlertDialogTitle>
            <AlertDialogDescription>Esta ação não pode ser desfeita. A carta será removida permanentemente.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => { if (deleteId) deleteCarta.mutate(deleteId); setDeleteId(null); }} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ModulePage>
  );
}
