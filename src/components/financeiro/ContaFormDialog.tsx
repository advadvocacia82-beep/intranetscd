import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCreateConta, useUpdateConta, useCentrosCusto, type ContaFinanceira } from "@/hooks/useFinanceiro";
import { useCrmClientes } from "@/hooks/useCrmClientes";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tipoDefault?: "receita" | "despesa";
  conta?: ContaFinanceira | null;
}

export default function ContaFormDialog({ open, onOpenChange, tipoDefault = "despesa", conta }: Props) {
  const createConta = useCreateConta();
  const updateConta = useUpdateConta();
  const { data: centros } = useCentrosCusto();
  const { clientes } = useCrmClientes();

  const [form, setForm] = useState({
    tipo: tipoDefault,
    descricao: "",
    valor: "",
    data_vencimento: "",
    data_pagamento: "",
    status: "aberto",
    cliente_fornecedor: "",
    cliente_id: "",
    centro_custo_id: "",
    observacoes: "",
  });

  useEffect(() => {
    if (conta) {
      setForm({
        tipo: conta.tipo,
        descricao: conta.descricao,
        valor: String(conta.valor),
        data_vencimento: conta.data_vencimento,
        data_pagamento: conta.data_pagamento || "",
        status: conta.status,
        cliente_fornecedor: conta.cliente_fornecedor || "",
        cliente_id: conta.cliente_id || "",
        centro_custo_id: conta.centro_custo_id || "",
        observacoes: conta.observacoes || "",
      });
    } else {
      setForm({
        tipo: tipoDefault,
        descricao: "",
        valor: "",
        data_vencimento: "",
        data_pagamento: "",
        status: "aberto",
        cliente_fornecedor: "",
        cliente_id: "",
        centro_custo_id: "",
        observacoes: "",
      });
    }
  }, [conta, tipoDefault, open]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      tipo: form.tipo,
      descricao: form.descricao,
      valor: parseFloat(form.valor) || 0,
      data_vencimento: form.data_vencimento,
      data_pagamento: form.data_pagamento || null,
      status: form.status,
      cliente_fornecedor: form.cliente_fornecedor || null,
      cliente_id: form.cliente_id || null,
      centro_custo_id: form.centro_custo_id || null,
      observacoes: form.observacoes || null,
    };

    if (conta) {
      updateConta.mutate({ id: conta.id, ...payload } as any, { onSuccess: () => onOpenChange(false) });
    } else {
      createConta.mutate(payload as any, { onSuccess: () => onOpenChange(false) });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{conta ? "Editar Conta" : "Nova Conta"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>Tipo</Label>
              <Select value={form.tipo} onValueChange={(v) => setForm({ ...form, tipo: v as "receita" | "despesa" })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="receita">Receita</SelectItem>
                  <SelectItem value="despesa">Despesa</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Status</Label>
              <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="aberto">Aberto</SelectItem>
                  <SelectItem value="pago">Pago</SelectItem>
                  <SelectItem value="vencido">Vencido</SelectItem>
                  <SelectItem value="cancelado">Cancelado</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div>
            <Label>Descrição *</Label>
            <Input value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} required />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>Valor (R$) *</Label>
              <Input type="number" step="0.01" value={form.valor} onChange={(e) => setForm({ ...form, valor: e.target.value })} required />
            </div>
            <div>
              <Label>Vencimento *</Label>
              <Input type="date" value={form.data_vencimento} onChange={(e) => setForm({ ...form, data_vencimento: e.target.value })} required />
            </div>
          </div>

          <div>
            <Label>Data de Pagamento</Label>
            <Input type="date" value={form.data_pagamento} onChange={(e) => setForm({ ...form, data_pagamento: e.target.value })} />
          </div>

          <div>
            <Label>Cliente / Fornecedor</Label>
            <Select value={form.cliente_id || "__none__"} onValueChange={(v) => setForm({ ...form, cliente_id: v === "__none__" ? "" : v })}>
              <SelectTrigger><SelectValue placeholder="Selecionar cliente..." /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">Nenhum</SelectItem>
                {clientes?.map((c) => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label>Ou nome livre</Label>
            <Input value={form.cliente_fornecedor} onChange={(e) => setForm({ ...form, cliente_fornecedor: e.target.value })} placeholder="Nome do fornecedor..." />
          </div>

          <div>
            <Label>Centro de Custo</Label>
            <Select value={form.centro_custo_id || "__none__"} onValueChange={(v) => setForm({ ...form, centro_custo_id: v === "__none__" ? "" : v })}>
              <SelectTrigger><SelectValue placeholder="Selecionar..." /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">Nenhum</SelectItem>
                {centros?.filter((c) => c.ativo).map((c) => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label>Observações</Label>
            <Textarea value={form.observacoes} onChange={(e) => setForm({ ...form, observacoes: e.target.value })} />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
            <Button type="submit" disabled={createConta.isPending || updateConta.isPending}>Salvar</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
