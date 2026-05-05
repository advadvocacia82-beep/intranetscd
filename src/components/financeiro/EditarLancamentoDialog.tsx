import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Pencil } from "lucide-react";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  lancamento: any | null;
}

export default function EditarLancamentoDialog({ open, onOpenChange, lancamento }: Props) {
  const qc = useQueryClient();
  const [saving, setSaving] = useState(false);

  const [tipo, setTipo] = useState<"receita" | "despesa">("receita");
  const [valor, setValor] = useState("");
  const [dataVenc, setDataVenc] = useState("");
  const [dataPag, setDataPag] = useState("");
  const [status, setStatus] = useState<"pago" | "pendente" | "atrasado" | "cancelado">("pendente");
  const [categoria, setCategoria] = useState("");
  const [clienteNome, setClienteNome] = useState("");
  const [descricao, setDescricao] = useState("");
  const [observacoes, setObservacoes] = useState("");
  const [formaPagamento, setFormaPagamento] = useState<string>("pix");

  useEffect(() => {
    if (!lancamento) return;
    setTipo(lancamento.tipo);
    setValor(String(lancamento.valor ?? ""));
    setDataVenc(lancamento.data_vencimento ?? "");
    setDataPag(lancamento.data_pagamento ?? "");
    setStatus(lancamento.status);
    setCategoria(lancamento.categoria ?? "");
    setClienteNome(lancamento.cliente_nome ?? "");
    setDescricao(lancamento.descricao ?? "");
    setObservacoes(lancamento.observacoes ?? "");
    setFormaPagamento(lancamento.forma_pagamento ?? "pix");
  }, [lancamento]);

  async function submit() {
    if (!lancamento) return;
    const v = parseFloat(String(valor).replace(",", "."));
    if (!v || v <= 0) { toast.error("Informe um valor válido"); return; }
    if (!descricao.trim()) { toast.error("Informe uma descrição"); return; }

    setSaving(true);
    try {
      const updates: any = {
        tipo,
        valor: v,
        data_vencimento: dataVenc || null,
        data_pagamento: status === "pago" ? (dataPag || null) : null,
        status,
        categoria: categoria || null,
        cliente_nome: clienteNome || null,
        descricao,
        observacoes: observacoes || null,
        forma_pagamento: formaPagamento,
      };

      // Se já existe no ADVBox, marca para re-sincronizar
      if (lancamento.advbox_transaction_id) {
        updates.pendente_sync_advbox = true;
      }

      const { error } = await supabase.from("fin_lancamentos").update(updates).eq("id", lancamento.id);
      if (error) throw error;

      toast.success("Lançamento atualizado!");

      // Re-push para ADVBox se já estava lá
      if (lancamento.advbox_transaction_id) {
        try {
          const { data, error: e2 } = await supabase.functions.invoke("push-advbox-transaction", {
            body: { lancamento_ids: [lancamento.id] },
          });
          if (e2) toast.warning(`ADVBox: ${e2.message}`);
          else if (data?.pending > 0) toast.warning("Atualização não refletiu no ADVBox (mapeamento faltando).");
          else toast.success("ADVBox atualizado.");
        } catch (err: any) {
          toast.warning(`ADVBox: ${err?.message || "erro ao re-sincronizar"}`);
        }
      }

      qc.invalidateQueries({ queryKey: ["fin_lancamentos"] });
      onOpenChange(false);
    } catch (e: any) {
      toast.error(e.message || "Erro ao salvar");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Pencil className="h-5 w-5" /> Editar Lançamento</DialogTitle>
          <DialogDescription>Alterações são refletidas no ADVBox quando o lançamento já estiver sincronizado.</DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>Tipo</Label>
            <Select value={tipo} onValueChange={(v) => setTipo(v as any)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="receita">Receita</SelectItem>
                <SelectItem value="despesa">Despesa</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Valor (R$)</Label>
            <Input type="number" step="0.01" value={valor} onChange={(e) => setValor(e.target.value)} />
          </div>
          <div>
            <Label>Vencimento</Label>
            <Input type="date" value={dataVenc} onChange={(e) => setDataVenc(e.target.value)} />
          </div>
          <div>
            <Label>Status</Label>
            <Select value={status} onValueChange={(v) => setStatus(v as any)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="pendente">Pendente</SelectItem>
                <SelectItem value="pago">Pago</SelectItem>
                <SelectItem value="atrasado">Atrasado</SelectItem>
                <SelectItem value="cancelado">Cancelado</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {status === "pago" && (
            <div>
              <Label>Data do pagamento</Label>
              <Input type="date" value={dataPag} onChange={(e) => setDataPag(e.target.value)} />
            </div>
          )}
          <div>
            <Label>Forma de pagamento</Label>
            <Select value={formaPagamento} onValueChange={setFormaPagamento}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="pix">PIX</SelectItem>
                <SelectItem value="boleto">Boleto</SelectItem>
                <SelectItem value="carne">Carnê</SelectItem>
                <SelectItem value="cartao_credito">Cartão</SelectItem>
                <SelectItem value="dinheiro">Dinheiro</SelectItem>
                <SelectItem value="transferencia">Transferência</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="col-span-2">
            <Label>Pessoa</Label>
            <Input value={clienteNome} onChange={(e) => setClienteNome(e.target.value)} />
          </div>
          <div className="col-span-2">
            <Label>Categoria</Label>
            <Input value={categoria} onChange={(e) => setCategoria(e.target.value)} />
          </div>
          <div className="col-span-2">
            <Label>Descrição</Label>
            <Input value={descricao} onChange={(e) => setDescricao(e.target.value)} />
          </div>
          <div className="col-span-2">
            <Label>Observações</Label>
            <Textarea value={observacoes} onChange={(e) => setObservacoes(e.target.value)} rows={2} />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>Cancelar</Button>
          <Button onClick={submit} disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
