import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { CrmClienteInsert } from "@/hooks/useCrmClientes";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (data: CrmClienteInsert) => void;
  isLoading?: boolean;
  defaultValues?: Partial<CrmClienteInsert>;
  title?: string;
}

export default function ClienteFormDialog({ open, onOpenChange, onSubmit, isLoading, defaultValues, title = "Novo Cliente" }: Props) {
  const [form, setForm] = useState<CrmClienteInsert>({
    nome: defaultValues?.nome || "",
    cpf_cnpj: defaultValues?.cpf_cnpj || "",
    email: defaultValues?.email || "",
    telefone: defaultValues?.telefone || "",
    endereco: defaultValues?.endereco || "",
    contato_principal: defaultValues?.contato_principal || "",
    cargo_contato: defaultValues?.cargo_contato || "",
    observacoes: defaultValues?.observacoes || "",
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.nome.trim()) return;
    onSubmit(form);
    if (!defaultValues) setForm({ nome: "", cpf_cnpj: "", email: "", telefone: "", endereco: "", contato_principal: "", cargo_contato: "", observacoes: "" });
  };

  const set = (field: keyof CrmClienteInsert, value: string) => setForm((p) => ({ ...p, [field]: value }));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <Label>Nome da Empresa/Cliente *</Label>
              <Input value={form.nome} onChange={(e) => set("nome", e.target.value)} required />
            </div>
            <div>
              <Label>CNPJ/CPF</Label>
              <Input value={form.cpf_cnpj} onChange={(e) => set("cpf_cnpj", e.target.value)} />
            </div>
            <div>
              <Label>Email</Label>
              <Input type="email" value={form.email} onChange={(e) => set("email", e.target.value)} />
            </div>
            <div>
              <Label>Telefone</Label>
              <Input value={form.telefone} onChange={(e) => set("telefone", e.target.value)} />
            </div>
            <div>
              <Label>Contato Principal</Label>
              <Input value={form.contato_principal} onChange={(e) => set("contato_principal", e.target.value)} />
            </div>
            <div>
              <Label>Cargo do Contato</Label>
              <Input value={form.cargo_contato} onChange={(e) => set("cargo_contato", e.target.value)} />
            </div>
            <div className="col-span-2">
              <Label>Endereço</Label>
              <Input value={form.endereco} onChange={(e) => set("endereco", e.target.value)} />
            </div>
            <div className="col-span-2">
              <Label>Observações</Label>
              <Textarea value={form.observacoes} onChange={(e) => set("observacoes", e.target.value)} rows={3} />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
            <Button type="submit" disabled={isLoading}>Salvar</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
