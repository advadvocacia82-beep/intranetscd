// Formulário unificado para cadastrar/editar Precatórios, RPVs e Alvarás.
import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";

export type TipoRec = "PRECATORIO" | "RPV" | "ALVARA";

const STATUSES = ["pendente", "a_vencer", "atrasado", "recebido", "cancelado"];

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  tipoDefault: TipoRec;
  registro?: any | null;
  onSaved?: () => void;
}

const empty = (tipo: TipoRec) => ({
  tipo_recebimento: tipo,
  cliente_nome: "",
  processo_id: "",
  beneficiario: "",
  ente_devedor: "",
  banco: "",
  numero_documento: "",
  descricao: "",
  valor_bruto: "",
  honorarios_contratuais: "",
  honorarios_sucumbenciais: "",
  valor_liquido: "",
  data_vencimento: "",
  data_pagamento: "",
  status: "pendente",
  responsavel: "",
  observacoes: "",
});

export default function PrecatorioFormDialog({ open, onOpenChange, tipoDefault, registro, onSaved }: Props) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [f, setF] = useState(empty(tipoDefault));

  useEffect(() => {
    if (registro) {
      setF({
        tipo_recebimento: registro.tipo_recebimento || tipoDefault,
        cliente_nome: registro.cliente_nome ?? "",
        processo_id: registro.processo_id ?? "",
        beneficiario: registro.beneficiario ?? "",
        ente_devedor: registro.ente_devedor ?? "",
        banco: registro.banco ?? "",
        numero_documento: registro.numero_documento ?? "",
        descricao: registro.descricao ?? "",
        valor_bruto: registro.valor_bruto != null ? String(registro.valor_bruto) : "",
        honorarios_contratuais: registro.honorarios_contratuais != null ? String(registro.honorarios_contratuais) : "",
        honorarios_sucumbenciais: registro.honorarios_sucumbenciais != null ? String(registro.honorarios_sucumbenciais) : "",
        valor_liquido: registro.valor_liquido != null ? String(registro.valor_liquido) : String(registro.valor ?? ""),
        data_vencimento: registro.data_vencimento ?? "",
        data_pagamento: registro.data_pagamento ?? "",
        status: registro.status ?? "pendente",
        responsavel: registro.responsavel ?? "",
        observacoes: registro.observacoes ?? "",
      });
    } else {
      setF(empty(tipoDefault));
    }
  }, [registro, tipoDefault, open]);

  const save = useMutation({
    mutationFn: async () => {
      if (!f.cliente_nome.trim()) throw new Error("Informe o cliente");
      if (!f.valor_bruto && !f.valor_liquido) throw new Error("Informe ao menos um valor");
      const bruto = parseFloat(f.valor_bruto || "0") || 0;
      const hc = parseFloat(f.honorarios_contratuais || "0") || 0;
      const hs = parseFloat(f.honorarios_sucumbenciais || "0") || 0;
      const liquido = f.valor_liquido ? parseFloat(f.valor_liquido) : Math.max(0, bruto - hc - hs);
      const payload: any = {
        tipo: "receita",
        tipo_recebimento: f.tipo_recebimento,
        cliente_nome: f.cliente_nome.trim(),
        processo_id: f.processo_id || null,
        beneficiario: f.beneficiario || null,
        ente_devedor: f.ente_devedor || null,
        banco: f.banco || null,
        numero_documento: f.numero_documento || null,
        descricao: f.descricao || `${f.tipo_recebimento} — ${f.cliente_nome}`,
        valor_bruto: bruto || null,
        honorarios_contratuais: hc || null,
        honorarios_sucumbenciais: hs || null,
        valor_liquido: liquido || null,
        valor: liquido || bruto,
        data_vencimento: f.data_vencimento || null,
        data_pagamento: f.data_pagamento || null,
        status: f.status,
        responsavel: f.responsavel || null,
        observacoes: f.observacoes || null,
        origem: registro?.origem ?? "manual",
      };
      if (registro?.id) {
        const { error } = await supabase.from("fin_lancamentos").update(payload).eq("id", registro.id);
        if (error) throw error;
      } else {
        payload.created_by = user?.id ?? null;
        const { error } = await supabase.from("fin_lancamentos").insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success(registro ? "Registro atualizado" : "Registro criado");
      qc.invalidateQueries({ queryKey: ["fin-precat-rpv-alvara"] });
      onSaved?.();
      onOpenChange(false);
    },
    onError: (e: any) => toast.error(e.message || "Erro ao salvar"),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{registro ? "Editar" : "Novo"} registro</DialogTitle>
          <DialogDescription>Preencha os dados de {f.tipo_recebimento.toLowerCase()}.</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => { e.preventDefault(); save.mutate(); }}
          className="space-y-3"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Tipo *</Label>
              <Select value={f.tipo_recebimento} onValueChange={(v) => setF({ ...f, tipo_recebimento: v as TipoRec })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="PRECATORIO">Precatório</SelectItem>
                  <SelectItem value="RPV">RPV</SelectItem>
                  <SelectItem value="ALVARA">Alvará</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Status</Label>
              <Select value={f.status} onValueChange={(v) => setF({ ...f, status: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div>
            <Label>Cliente *</Label>
            <Input value={f.cliente_nome} onChange={(e) => setF({ ...f, cliente_nome: e.target.value })} required />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Processo</Label>
              <Input value={f.processo_id} onChange={(e) => setF({ ...f, processo_id: e.target.value })} />
            </div>
            <div>
              <Label>Nº {f.tipo_recebimento === "ALVARA" ? "do Alvará" : f.tipo_recebimento === "RPV" ? "da RPV" : "do Precatório"}</Label>
              <Input value={f.numero_documento} onChange={(e) => setF({ ...f, numero_documento: e.target.value })} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Beneficiário</Label>
              <Input value={f.beneficiario} onChange={(e) => setF({ ...f, beneficiario: e.target.value })} />
            </div>
            <div>
              <Label>Ente devedor</Label>
              <Input value={f.ente_devedor} onChange={(e) => setF({ ...f, ente_devedor: e.target.value })} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Banco</Label>
              <Input value={f.banco} onChange={(e) => setF({ ...f, banco: e.target.value })} />
            </div>
            <div>
              <Label>Responsável</Label>
              <Input value={f.responsavel} onChange={(e) => setF({ ...f, responsavel: e.target.value })} />
            </div>
          </div>

          <div>
            <Label>Descrição</Label>
            <Input value={f.descricao} onChange={(e) => setF({ ...f, descricao: e.target.value })} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Valor bruto (R$)</Label>
              <Input type="number" step="0.01" value={f.valor_bruto} onChange={(e) => setF({ ...f, valor_bruto: e.target.value })} />
            </div>
            <div>
              <Label>Valor líquido (R$)</Label>
              <Input type="number" step="0.01" value={f.valor_liquido} onChange={(e) => setF({ ...f, valor_liquido: e.target.value })} />
            </div>
            <div>
              <Label>Honor. contratuais (R$)</Label>
              <Input type="number" step="0.01" value={f.honorarios_contratuais} onChange={(e) => setF({ ...f, honorarios_contratuais: e.target.value })} />
            </div>
            <div>
              <Label>Honor. sucumbenciais (R$)</Label>
              <Input type="number" step="0.01" value={f.honorarios_sucumbenciais} onChange={(e) => setF({ ...f, honorarios_sucumbenciais: e.target.value })} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Vencimento</Label>
              <Input type="date" value={f.data_vencimento} onChange={(e) => setF({ ...f, data_vencimento: e.target.value })} />
            </div>
            <div>
              <Label>Data de pagamento</Label>
              <Input type="date" value={f.data_pagamento} onChange={(e) => setF({ ...f, data_pagamento: e.target.value })} />
            </div>
          </div>

          <div>
            <Label>Observações</Label>
            <Textarea value={f.observacoes} onChange={(e) => setF({ ...f, observacoes: e.target.value })} rows={2} />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
            <Button type="submit" disabled={save.isPending}>{save.isPending ? "Salvando…" : "Salvar"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
