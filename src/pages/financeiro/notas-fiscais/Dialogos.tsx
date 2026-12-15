/** Diálogos de cancelamento (com motivo) e de envio ao cliente pelo WhatsApp do escritório. */
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { montarMensagem } from "../../../../supabase/functions/_shared/nfse-regras";
import { chamar, fmtBRL, invalidarNotas, sbAny } from "./comum";

export function CancelarDialog({ nota, nome, modo, onClose, onCancelada }: {
  nota: any; nome: string | null; modo: "cancelar" | "substituir"; onClose: () => void; onCancelada: (status: string) => void;
}) {
  const qc = useQueryClient();
  const [motivo, setMotivo] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const falta = Math.max(0, 15 - motivo.trim().length);
  const confirmar = async () => {
    setOcupado(true);
    try {
      const r = await chamar("asaas-invoices", { action: "cancelar", nota_id: nota.id, motivo: motivo.trim() });
      invalidarNotas(qc, nota.id);
      if (r?.status === "CANCELLATION_DENIED") toast.error("A prefeitura negou o cancelamento. Fale com a contabilidade; pode ser necessário fazer a substituição direto no Portal Nacional da NFS-e.");
      else toast.success("Cancelamento solicitado à prefeitura.");
      onCancelada(r?.status ?? "PROCESSING_CANCELLATION");
    } catch (e: any) { toast.error(e.message); } finally { setOcupado(false); }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && !ocupado && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{modo === "substituir" ? "Cancelar e emitir nova nota" : "Cancelar esta nota fiscal?"}</DialogTitle>
          <DialogDescription>NFS-e nº {nota.numero ?? "—"} · {nome ?? "Cliente não identificado"} · {fmtBRL(nota.valor)}</DialogDescription>
        </DialogHeader>
        <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-3 text-sm flex gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-destructive" />
          <p>O cancelamento é <b>irreversível</b>: o pedido vai para a prefeitura e não pode ser desfeito. A cobrança não é alterada.
            {modo === "substituir" && " Depois que a prefeitura confirmar, você emite a nota nova já preenchida com os mesmos dados."}</p>
        </div>
        <div>
          <Label htmlFor="nf-motivo">Motivo do cancelamento *</Label>
          <Textarea id="nf-motivo" rows={3} value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={500} placeholder="Explique por que a nota está sendo cancelada" />
          <p className="mt-1 text-xs text-muted-foreground">{falta > 0 ? `Faltam ${falta} caracteres (mínimo de 15).` : "O motivo fica guardado na nota e no histórico."}</p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={ocupado}>Voltar</Button>
          <Button variant="destructive" onClick={confirmar} disabled={ocupado || falta > 0}>
            {ocupado && <Loader2 className="h-4 w-4 animate-spin mr-1" />}{modo === "substituir" ? "Cancelar nota e continuar" : "Cancelar nota"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function EnviarDialog({ nota, nome, cfg, onClose }: { nota: any; nome: string | null; cfg: any; onClose: () => void }) {
  const qc = useQueryClient();
  const clienteId = nota.asaas_customer_id ?? nota.payload?.customer ?? null;
  const { data: cliente } = useQuery({
    queryKey: ["nf-clientes", "detalhe", clienteId], enabled: !!clienteId,
    queryFn: async () => (await sbAny.from("asaas_customers").select("asaas_id, name, cpf_cnpj, phone, mobile_phone, raw_payload, nf_envio_bloqueado").eq("asaas_id", clienteId).maybeSingle()).data ?? null,
  });
  const cadastrado = cliente?.mobile_phone || cliente?.phone || "";
  const [outro, setOutro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const primeiro = String(nome ?? "").trim().split(/\s+/)[0] ?? "";
  const previa = montarMensagem(cfg?.envio_mensagem_modelo, {
    nome: primeiro ? primeiro.charAt(0).toUpperCase() + primeiro.slice(1).toLowerCase() : null,
    numero: nota.numero, valor: Number(nota.valor ?? 0), data: nota.data_efetiva, descricao: nota.descricao_servico,
  });
  const enviar = async () => {
    setOcupado(true);
    try {
      await chamar("asaas-invoices", { action: "enviar_cliente", nota_id: nota.id, telefone: outro.trim() || null });
      toast.success("Nota colocada na fila do WhatsApp do escritório.");
      invalidarNotas(qc, nota.id); onClose();
    } catch (e: any) { toast.error(e.message); invalidarNotas(qc, nota.id); } finally { setOcupado(false); }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && !ocupado && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{nota.envio_status === "enviada" ? "Reenviar a nota ao cliente" : "Enviar a nota ao cliente"}</DialogTitle>
          <DialogDescription>NFS-e nº {nota.numero ?? "—"} · {nome ?? "Cliente não identificado"} · {fmtBRL(nota.valor)}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3 text-sm">
          <p>Telefone do cadastro: <b>{cadastrado || "não informado"}</b></p>
          <div><Label htmlFor="nf-fone">Enviar para outro número (opcional)</Label>
            <Input id="nf-fone" inputMode="tel" value={outro} onChange={(e) => setOutro(e.target.value)} placeholder="(98) 90000-0000" /></div>
          <div><p className="text-xs text-muted-foreground mb-1">Mensagem que acompanha o PDF</p>
            <p className="whitespace-pre-wrap rounded-xl bg-muted/60 p-3">{previa}</p></div>
          <p className="text-xs text-muted-foreground">O número é conferido no WhatsApp antes do envio. A mensagem sai pelo WhatsApp do escritório, com o PDF oficial da nota.</p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={ocupado}>Fechar</Button>
          <Button onClick={enviar} disabled={ocupado || (!cadastrado && !outro.trim())}>{ocupado && <Loader2 className="h-4 w-4 animate-spin mr-1" />}Enviar ao cliente</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
