// Cancelamento de NFS-e com motivo obrigatório. O pedido vai à prefeitura pelo Asaas e é irreversível.
// No modo "substituir", ao aceitar o pedido a tela abre a emissão da nota substituta.
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { NotaLike } from "@/lib/nfse";
import { chamar, fmtBRL } from "./comum";

export const MOTIVO_MIN = 15;

export default function CancelarNotaDialog({
  nota, nomeCliente, substituir, onClose, onCancelada,
}: {
  nota: NotaLike; nomeCliente: string | null; substituir: boolean;
  onClose: () => void; onCancelada: (statusNovo: string) => void;
}) {
  const qc = useQueryClient();
  const [motivo, setMotivo] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const faltam = Math.max(0, MOTIVO_MIN - motivo.trim().length);

  const confirmar = async () => {
    setOcupado(true);
    try {
      const r = await chamar("asaas-invoices", { action: "cancelar", nota_id: nota.id, motivo: motivo.trim() });
      toast.success("Cancelamento pedido à prefeitura.");
      qc.invalidateQueries({ queryKey: ["notas-fiscais"] });
      qc.invalidateQueries({ queryKey: ["nf-eventos", nota.id] });
      onCancelada(String(r?.status ?? "PROCESSING_CANCELLATION"));
    } catch (e: any) {
      toast.error(e.message);
      qc.invalidateQueries({ queryKey: ["nf-eventos", nota.id] });
    } finally { setOcupado(false); }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !ocupado && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{substituir ? "Cancelar e emitir nova nota" : "Cancelar nota fiscal"}</DialogTitle>
          <DialogDescription>
            {substituir ? "Primeiro a nota atual é cancelada; depois você confere e emite a substituta." : "O pedido de cancelamento é enviado à prefeitura."}
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-xl border p-3 text-sm">
          <p className="font-medium">NFS-e nº {nota.numero ?? "sem número"}</p>
          <p>{nomeCliente ?? "Cliente não identificado"}</p>
          <p className="text-lg font-bold">{fmtBRL(nota.valor)}</p>
        </div>

        <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-3 text-sm flex gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-destructive" />
          <div>
            <p className="font-medium text-destructive">O cancelamento não pode ser desfeito.</p>
            <p>A cobrança do cliente não é alterada: continua como está no Asaas.</p>
          </div>
        </div>

        <div>
          <Label htmlFor="motivo-canc">Motivo do cancelamento *</Label>
          <Textarea id="motivo-canc" rows={3} value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={1000}
            placeholder="Ex.: valor informado errado; a nota será emitida de novo com o valor correto." />
          <p className={`text-xs mt-1 ${faltam ? "text-muted-foreground" : "text-emerald-700 dark:text-emerald-400"}`}>
            {faltam ? `Escreva pelo menos ${MOTIVO_MIN} caracteres (faltam ${faltam}).` : "O motivo fica registrado na nota e no histórico."}
          </p>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={ocupado}>Voltar</Button>
          <Button variant="destructive" onClick={confirmar} disabled={ocupado || faltam > 0}>
            {ocupado && <Loader2 className="h-4 w-4 animate-spin mr-1" />}
            {substituir ? "Cancelar nota e continuar" : "Cancelar nota"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
