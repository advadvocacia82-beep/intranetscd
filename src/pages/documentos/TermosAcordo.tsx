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
import { Plus, FileCheck, Search, Trash2, Download, Pencil, Calculator } from "lucide-react";
import { useTermosAcordo } from "@/hooks/useDocumentosExtras";
import { format } from "date-fns";

const TIPOS_TERMO: Record<string, string> = {
  acordo: "Termo de Acordo",
  quitacao: "Termo de Quitação",
  transacao: "Termo de Transação",
};

const emptyForm = {
  tipo_termo: "acordo",
  credor_nome: "",
  credor_cpf_cnpj: "",
  devedor_nome: "",
  devedor_cpf_cnpj: "",
  valor_principal: "",
  juros_percentual: "",
  juros_tipo: "personalizado",
  multa_valor: "",
  data_calculo: "",
  condicao_pagamento: "a_vista",
  num_parcelas: "1",
  valor_parcela: "",
  data_primeiro_vencimento: "",
  clausulas_adicionais: "",
};

function calcularTotal(
  valorPrincipal: number,
  jurosPerc: number,
  multa: number
): number {
  const jurosValor = valorPrincipal * (jurosPerc / 100);
  return valorPrincipal + jurosValor + multa;
}

export default function TermosAcordo() {
  const { termos, isLoading, createTermo, updateTermo, deleteTermo } = useTermosAcordo();
  const [open, setOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState("todos");
  const [form, setForm] = useState({ ...emptyForm });

  const valorTotal = calcularTotal(
    parseFloat(form.valor_principal) || 0,
    parseFloat(form.juros_percentual) || 0,
    parseFloat(form.multa_valor) || 0
  );

  const valorParcelaCalculado =
    form.condicao_pagamento === "parcelado" && parseInt(form.num_parcelas) > 0
      ? valorTotal / parseInt(form.num_parcelas)
      : valorTotal;

  const handleSave = (status: string) => {
    if (!form.credor_nome.trim() || !form.devedor_nome.trim()) return;
    const payload = {
      tipo_termo: form.tipo_termo,
      credor_nome: form.credor_nome,
      credor_cpf_cnpj: form.credor_cpf_cnpj,
      devedor_nome: form.devedor_nome,
      devedor_cpf_cnpj: form.devedor_cpf_cnpj,
      valor_principal: parseFloat(form.valor_principal) || 0,
      juros_percentual: parseFloat(form.juros_percentual) || 0,
      juros_tipo: form.juros_tipo,
      multa_valor: parseFloat(form.multa_valor) || 0,
      data_calculo: form.data_calculo || null,
      valor_total: valorTotal,
      condicao_pagamento: form.condicao_pagamento,
      num_parcelas: parseInt(form.num_parcelas) || 1,
      valor_parcela: valorParcelaCalculado,
      data_primeiro_vencimento: form.data_primeiro_vencimento || null,
      clausulas_adicionais: form.clausulas_adicionais,
      status,
    };

    if (editingId) {
      updateTermo.mutate({ id: editingId, ...payload }, { onSuccess: () => { setOpen(false); resetForm(); } });
    } else {
      createTermo.mutate(payload, { onSuccess: () => { setOpen(false); resetForm(); } });
    }
  };

  const resetForm = () => {
    setForm({ ...emptyForm });
    setEditingId(null);
  };

  const handleEdit = (termo: any) => {
    setForm({
      tipo_termo: termo.tipo_termo,
      credor_nome: termo.credor_nome,
      credor_cpf_cnpj: termo.credor_cpf_cnpj || "",
      devedor_nome: termo.devedor_nome,
      devedor_cpf_cnpj: termo.devedor_cpf_cnpj || "",
      valor_principal: String(termo.valor_principal || ""),
      juros_percentual: String(termo.juros_percentual || ""),
      juros_tipo: termo.juros_tipo || "personalizado",
      multa_valor: String(termo.multa_valor || ""),
      data_calculo: termo.data_calculo || "",
      condicao_pagamento: termo.condicao_pagamento || "a_vista",
      num_parcelas: String(termo.num_parcelas || "1"),
      valor_parcela: String(termo.valor_parcela || ""),
      data_primeiro_vencimento: termo.data_primeiro_vencimento || "",
      clausulas_adicionais: termo.clausulas_adicionais || "",
    });
    setEditingId(termo.id);
    setOpen(true);
  };

  const downloadTxt = (termo: any) => {
    const parcelas =
      termo.condicao_pagamento === "parcelado"
        ? `${termo.num_parcelas}x de R$ ${Number(termo.valor_parcela).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`
        : "À Vista";

    const content = `${TIPOS_TERMO[termo.tipo_termo] || "TERMO DE ACORDO"}

CREDOR: ${termo.credor_nome}${termo.credor_cpf_cnpj ? ` - CPF/CNPJ: ${termo.credor_cpf_cnpj}` : ""}
DEVEDOR: ${termo.devedor_nome}${termo.devedor_cpf_cnpj ? ` - CPF/CNPJ: ${termo.devedor_cpf_cnpj}` : ""}

VALORES:
Valor Principal: R$ ${Number(termo.valor_principal).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
Juros: ${Number(termo.juros_percentual)}% (${termo.juros_tipo})
Multa: R$ ${Number(termo.multa_valor).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
VALOR TOTAL ATUALIZADO: R$ ${Number(termo.valor_total).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}

CONDIÇÕES DE PAGAMENTO: ${parcelas}
${termo.data_primeiro_vencimento ? `Primeiro Vencimento: ${format(new Date(termo.data_primeiro_vencimento), "dd/MM/yyyy")}` : ""}

${termo.clausulas_adicionais ? `CLÁUSULAS ADICIONAIS:\n${termo.clausulas_adicionais}` : ""}

Data: ${format(new Date(termo.created_at), "dd/MM/yyyy")}

_________________________          _________________________
        CREDOR                              DEVEDOR
`;
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${TIPOS_TERMO[termo.tipo_termo]?.replace(/\s+/g, "_")}_${termo.devedor_nome.replace(/\s+/g, "_")}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filtered = termos.filter((t: any) => {
    const matchSearch =
      t.credor_nome?.toLowerCase().includes(search.toLowerCase()) ||
      t.devedor_nome?.toLowerCase().includes(search.toLowerCase());
    const matchStatus = filterStatus === "todos" || t.status === filterStatus;
    return matchSearch && matchStatus;
  });

  const f = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 2 });

  return (
    <ModulePage title="Termos de Acordo e Transação" description="Gere termos de acordo, quitação e transação com cálculo automático de valores" icon={FileCheck}>
      <div className="flex items-center justify-between gap-4 mb-6 flex-wrap">
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <div className="relative flex-1 max-w-xs">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Buscar por credor ou devedor..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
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
          <Plus className="mr-2 h-4 w-4" /> Novo Termo
        </Button>
      </div>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><FileCheck className="h-5 w-5" /> Meus Termos de Acordo</CardTitle></CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="text-muted-foreground text-center py-8">Carregando...</p>
          ) : filtered.length === 0 ? (
            <p className="text-muted-foreground text-center py-8">Nenhum termo encontrado</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Credor</TableHead>
                  <TableHead>Devedor</TableHead>
                  <TableHead>Valor Total</TableHead>
                  <TableHead>Data</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((t: any) => (
                  <TableRow key={t.id}>
                    <TableCell>{TIPOS_TERMO[t.tipo_termo] || t.tipo_termo}</TableCell>
                    <TableCell className="font-medium">{t.credor_nome}</TableCell>
                    <TableCell>{t.devedor_nome}</TableCell>
                    <TableCell className="font-mono">R$ {f(Number(t.valor_total))}</TableCell>
                    <TableCell>{format(new Date(t.created_at), "dd/MM/yyyy")}</TableCell>
                    <TableCell>
                      <Badge variant={t.status === "finalizado" ? "default" : "secondary"}>
                        {t.status === "finalizado" ? "Finalizado" : "Rascunho"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-1">
                        <Button variant="ghost" size="icon" onClick={() => handleEdit(t)} title="Editar"><Pencil className="h-4 w-4" /></Button>
                        <Button variant="ghost" size="icon" onClick={() => downloadTxt(t)} title="Download"><Download className="h-4 w-4" /></Button>
                        <Button variant="ghost" size="icon" onClick={() => setDeleteId(t.id)} title="Excluir"><Trash2 className="h-4 w-4 text-destructive" /></Button>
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
            <DialogTitle>{editingId ? "Editar" : "Novo"} Termo de Acordo / Transação</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Tipo de Termo</Label>
              <Select value={form.tipo_termo} onValueChange={(v) => setForm((f) => ({ ...f, tipo_termo: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(TIPOS_TERMO).map(([k, v]) => (
                    <SelectItem key={k} value={k}>{v}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Parties */}
            <div className="grid grid-cols-2 gap-4 border rounded-lg p-4">
              <p className="col-span-2 text-sm font-semibold text-muted-foreground uppercase tracking-wider">Partes Envolvidas</p>
              <div>
                <Label>Credor / Outorgante *</Label>
                <Input value={form.credor_nome} onChange={(e) => setForm((f) => ({ ...f, credor_nome: e.target.value }))} />
              </div>
              <div>
                <Label>CPF/CNPJ do Credor</Label>
                <Input value={form.credor_cpf_cnpj} onChange={(e) => setForm((f) => ({ ...f, credor_cpf_cnpj: e.target.value }))} />
              </div>
              <div>
                <Label>Devedor / Outorgado *</Label>
                <Input value={form.devedor_nome} onChange={(e) => setForm((f) => ({ ...f, devedor_nome: e.target.value }))} />
              </div>
              <div>
                <Label>CPF/CNPJ do Devedor</Label>
                <Input value={form.devedor_cpf_cnpj} onChange={(e) => setForm((f) => ({ ...f, devedor_cpf_cnpj: e.target.value }))} />
              </div>
            </div>

            {/* Values */}
            <div className="border rounded-lg p-4 space-y-3">
              <p className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Valores</p>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <Label>Valor Principal (R$)</Label>
                  <Input type="number" step="0.01" min="0" value={form.valor_principal} onChange={(e) => setForm((f) => ({ ...f, valor_principal: e.target.value }))} />
                </div>
                <div>
                  <Label>Juros (%)</Label>
                  <Input type="number" step="0.01" min="0" value={form.juros_percentual} onChange={(e) => setForm((f) => ({ ...f, juros_percentual: e.target.value }))} />
                </div>
                <div>
                  <Label>Tipo de Juros</Label>
                  <Select value={form.juros_tipo} onValueChange={(v) => setForm((f) => ({ ...f, juros_tipo: v }))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="selic">Selic</SelectItem>
                      <SelectItem value="cdi">CDI</SelectItem>
                      <SelectItem value="personalizado">Personalizado</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Multa (R$)</Label>
                  <Input type="number" step="0.01" min="0" value={form.multa_valor} onChange={(e) => setForm((f) => ({ ...f, multa_valor: e.target.value }))} />
                </div>
                <div>
                  <Label>Data de Cálculo</Label>
                  <Input type="date" value={form.data_calculo} onChange={(e) => setForm((f) => ({ ...f, data_calculo: e.target.value }))} />
                </div>
              </div>

              {/* Auto-calculated total */}
              <div className="bg-primary/5 border border-primary/20 rounded-lg p-3 flex items-center gap-3">
                <Calculator className="h-5 w-5 text-primary shrink-0" />
                <div>
                  <p className="text-xs text-muted-foreground">Valor Total Atualizado</p>
                  <p className="text-xl font-bold text-primary">R$ {f(valorTotal)}</p>
                  <p className="text-xs text-muted-foreground">
                    Principal R$ {f(parseFloat(form.valor_principal) || 0)} + Juros R$ {f((parseFloat(form.valor_principal) || 0) * ((parseFloat(form.juros_percentual) || 0) / 100))} + Multa R$ {f(parseFloat(form.multa_valor) || 0)}
                  </p>
                </div>
              </div>
            </div>

            {/* Payment */}
            <div className="border rounded-lg p-4 space-y-3">
              <p className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Condições de Pagamento</p>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <Label>Forma de Pagamento</Label>
                  <Select value={form.condicao_pagamento} onValueChange={(v) => setForm((f) => ({ ...f, condicao_pagamento: v }))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="a_vista">À Vista</SelectItem>
                      <SelectItem value="parcelado">Parcelado</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {form.condicao_pagamento === "parcelado" && (
                  <>
                    <div>
                      <Label>Nº de Parcelas</Label>
                      <Input type="number" min="1" value={form.num_parcelas} onChange={(e) => setForm((f) => ({ ...f, num_parcelas: e.target.value }))} />
                    </div>
                    <div>
                      <Label>Valor da Parcela</Label>
                      <Input value={`R$ ${f(valorParcelaCalculado)}`} readOnly className="bg-muted" />
                    </div>
                    <div>
                      <Label>Primeiro Vencimento</Label>
                      <Input type="date" value={form.data_primeiro_vencimento} onChange={(e) => setForm((f) => ({ ...f, data_primeiro_vencimento: e.target.value }))} />
                    </div>
                  </>
                )}
              </div>
            </div>

            <div>
              <Label>Cláusulas Adicionais</Label>
              <Textarea
                value={form.clausulas_adicionais}
                onChange={(e) => setForm((f) => ({ ...f, clausulas_adicionais: e.target.value }))}
                rows={6}
                placeholder="Insira aqui cláusulas adicionais ou observações sobre o acordo..."
              />
            </div>

            <div className="flex gap-2 justify-end pt-2">
              <Button variant="outline" onClick={() => { resetForm(); setOpen(false); }}>Cancelar</Button>
              <Button variant="outline" onClick={() => handleSave("rascunho")} disabled={createTermo.isPending || updateTermo.isPending}>
                Salvar Rascunho
              </Button>
              <Button onClick={() => handleSave("finalizado")} disabled={createTermo.isPending || updateTermo.isPending}>
                Finalizar Termo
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
            <AlertDialogDescription>Esta ação não pode ser desfeita. O termo será removido permanentemente.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => { if (deleteId) deleteTermo.mutate(deleteId); setDeleteId(null); }} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ModulePage>
  );
}
