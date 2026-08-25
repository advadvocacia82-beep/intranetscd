// Edição de um registro de Precatório / RPV / Alvará dentro da intranet.
// As alterações são persistidas em `precat_sheet_registros.overrides` e nunca
// são sobrescritas por novas sincronizações da planilha.
import { useEffect, useState } from "react";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, Info } from "lucide-react";
import { maskBRLInput, parseBRL, formatBRL } from "@/lib/currency-brl";
import { SheetOverrides, SheetRegistro, useSheetUpdate } from "@/hooks/usePrecatoriosSheet";

const STATUS_OPCOES = [
  { value: "recebido", label: "Recebido" },
  { value: "pago", label: "Pago" },
  { value: "pendente", label: "Pendente" },
  { value: "aguardando_pagamento", label: "Aguardando pagamento" },
  { value: "cancelado", label: "Cancelado" },
];

interface Form {
  cliente: string;
  beneficiario: string;
  numero_processo: string;
  numero_documento: string;
  tipo_beneficio: string;
  valor_bruto: string;
  honorarios: string;
  valor_liquido: string;
  data_vencimento: string;
  data_pagamento: string;
  status: string;
  observacoes: string;
}

const doForm = (r: SheetRegistro): Form => ({
  cliente: r.cliente ?? "",
  beneficiario: r.beneficiario ?? "",
  numero_processo: r.numero_processo ?? "",
  numero_documento: r.numero_documento ?? "",
  tipo_beneficio: r.tipo_beneficio ?? "",
  valor_bruto: r.valor_bruto != null ? formatBRL(r.valor_bruto) : "",
  honorarios: r.honorarios != null ? formatBRL(r.honorarios) : "",
  valor_liquido: r.valor_liquido != null ? formatBRL(r.valor_liquido) : "",
  data_vencimento: r.data_vencimento ?? "",
  data_pagamento: r.data_pagamento ?? "",
  status: r.status || "pendente",
  observacoes: r.observacoes ?? "",
});

export default function PrecatorioSheetEditDialog({
  registro, open, onOpenChange,
}: { registro: SheetRegistro | null; open: boolean; onOpenChange: (v: boolean) => void }) {
  const update = useSheetUpdate();
  const [f, setF] = useState<Form | null>(null);
  const [erros, setErros] = useState<Record<string, string>>({});

  useEffect(() => {
    if (registro && open) { setF(doForm(registro)); setErros({}); }
  }, [registro, open]);

  if (!registro || !f) return null;
  const set = <K extends keyof Form>(k: K, v: string) => setF({ ...f, [k]: v });

  function validar(): boolean {
    const e: Record<string, string> = {};
    if (!f.cliente.trim() && !f.beneficiario.trim()) e.cliente = "Informe o cliente ou o beneficiário";
    if (f.data_pagamento && f.data_vencimento && f.data_pagamento < f.data_vencimento && false) e.data_pagamento = "";
    const bruto = f.valor_bruto ? parseBRL(f.valor_bruto) : null;
    const hon = f.honorarios ? parseBRL(f.honorarios) : null;
    if (bruto != null && bruto < 0) e.valor_bruto = "Valor inválido";
    if (hon != null && hon < 0) e.honorarios = "Valor inválido";
    if (bruto != null && hon != null && hon > bruto) e.honorarios = "Honorários maiores que o valor bruto";
    if (["recebido", "pago"].includes(f.status) && !f.data_pagamento) {
      e.data_pagamento = "Informe a data de pagamento para este status";
    }
    setErros(e);
    return Object.keys(e).length === 0;
  }

  function salvar() {
    if (!validar()) return;
    const valores: SheetOverrides = {
      cliente: f.cliente.trim() || null,
      beneficiario: f.beneficiario.trim() || null,
      numero_processo: f.numero_processo.trim() || null,
      numero_documento: f.numero_documento.trim() || null,
      tipo_beneficio: f.tipo_beneficio.trim() || null,
      valor_bruto: f.valor_bruto ? parseBRL(f.valor_bruto) : null,
      honorarios: f.honorarios ? parseBRL(f.honorarios) : null,
      valor_liquido: f.valor_liquido ? parseBRL(f.valor_liquido) : null,
      data_vencimento: f.data_vencimento || null,
      data_pagamento: f.data_pagamento || null,
      status: f.status,
      observacoes: f.observacoes.trim() || null,
    };
    update.mutate({ registro: registro!, valores }, { onSuccess: () => onOpenChange(false) });
  }

  const liquidoSugerido = () => {
    const b = f.valor_bruto ? parseBRL(f.valor_bruto) : 0;
    const h = f.honorarios ? parseBRL(f.honorarios) : 0;
    set("valor_liquido", formatBRL(Math.max(0, b - h)));
  };

  const Campo = ({ id, label, children, erro }: { id: string; label: string; children: React.ReactNode; erro?: string }) => (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-[12px] text-muted-foreground">{label}</Label>
      {children}
      {erro && <p className="text-[11px] text-destructive">{erro}</p>}
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Editar registro</DialogTitle>
          <DialogDescription>
            {registro.categoria === "PRECATORIO" ? "Precatório" : registro.categoria === "RPV" ? "RPV" : "Alvará"}
            {registro.aba ? ` · planilha: ${registro.aba.trim()}` : ""}
            {registro.linha ? ` · linha ${registro.linha}` : ""}
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-lg bg-muted/50 border px-3 py-2 flex gap-2 text-[12px] text-muted-foreground">
          <Info className="h-4 w-4 shrink-0 mt-0.5" />
          <span>
            As alterações ficam salvas na intranet e são preservadas nas próximas sincronizações
            com a planilha do Google Drive.
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <Campo id="cliente" label="Cliente" erro={erros.cliente}>
            <Input id="cliente" value={f.cliente} onChange={(e) => set("cliente", e.target.value)} placeholder="Nome do cliente" />
          </Campo>
          <Campo id="beneficiario" label="Beneficiário">
            <Input id="beneficiario" value={f.beneficiario} onChange={(e) => set("beneficiario", e.target.value)} placeholder="Nome do beneficiário" />
          </Campo>
          <Campo id="processo" label="Processo">
            <Input id="processo" value={f.numero_processo} onChange={(e) => set("numero_processo", e.target.value)} placeholder="0000000-00.0000.0.00.0000" />
          </Campo>
          <Campo id="documento" label="Nº do documento">
            <Input id="documento" value={f.numero_documento} onChange={(e) => set("numero_documento", e.target.value)} />
          </Campo>
          <Campo id="tipo" label="Tipo / benefício">
            <Input id="tipo" value={f.tipo_beneficio} onChange={(e) => set("tipo_beneficio", e.target.value)} />
          </Campo>
          <Campo id="status" label="Status">
            <Select value={f.status} onValueChange={(v) => set("status", v)}>
              <SelectTrigger id="status"><SelectValue /></SelectTrigger>
              <SelectContent>
                {STATUS_OPCOES.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </Campo>
          <Campo id="bruto" label="Valor bruto (R$)" erro={erros.valor_bruto}>
            <Input id="bruto" inputMode="numeric" value={f.valor_bruto}
              onChange={(e) => set("valor_bruto", maskBRLInput(e.target.value))} placeholder="0,00" />
          </Campo>
          <Campo id="hon" label="Honorários (R$)" erro={erros.honorarios}>
            <Input id="hon" inputMode="numeric" value={f.honorarios}
              onChange={(e) => set("honorarios", maskBRLInput(e.target.value))} placeholder="0,00" />
          </Campo>
          <Campo id="liquido" label="Valor líquido (R$)">
            <div className="flex gap-2">
              <Input id="liquido" inputMode="numeric" value={f.valor_liquido}
                onChange={(e) => set("valor_liquido", maskBRLInput(e.target.value))} placeholder="0,00" />
              <Button type="button" variant="outline" size="sm" className="shrink-0" onClick={liquidoSugerido}>
                Calcular
              </Button>
            </div>
          </Campo>
          <Campo id="venc" label="Vencimento">
            <Input id="venc" type="date" value={f.data_vencimento} onChange={(e) => set("data_vencimento", e.target.value)} />
          </Campo>
          <Campo id="pag" label="Data de pagamento" erro={erros.data_pagamento}>
            <Input id="pag" type="date" value={f.data_pagamento} onChange={(e) => set("data_pagamento", e.target.value)} />
          </Campo>
          <div className="sm:col-span-2">
            <Campo id="obs" label="Observações">
              <Textarea id="obs" rows={3} value={f.observacoes} onChange={(e) => set("observacoes", e.target.value)} />
            </Campo>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={salvar} disabled={update.isPending}>
            {update.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            Salvar alterações
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
