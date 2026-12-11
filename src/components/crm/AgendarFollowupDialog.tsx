import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useRespostasRapidas } from "@/hooks/useRespostasRapidas";
import { diaMais, isoFortaleza } from "@/lib/crm/followups";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";

/** Agenda um follow-up para o lead (lembrete na hora + envio em 1 clique). */
export function AgendarFollowupDialog({ lead, onClose }: { lead: { id: string; nome: string | null }; onClose: () => void }) {
  const qc = useQueryClient();
  const { user } = useAuth();
  const { respostas } = useRespostasRapidas("comercial");
  const [dia, setDia] = useState(diaMais(1));
  const [hora, setHora] = useState("09:00");
  const [respostaId, setRespostaId] = useState<string>("livre");
  const [mensagem, setMensagem] = useState("");
  const [observacao, setObservacao] = useState("");
  const [salvando, setSalvando] = useState(false);
  const ativas = respostas.filter((r) => r.ativo);

  const salvar = async () => {
    if (respostaId === "livre" && !mensagem.trim() && !observacao.trim()) {
      return toast.error("Escolha uma resposta rápida, escreva a mensagem ou ao menos uma observação.");
    }
    setSalvando(true);
    const { error } = await (supabase.from("crm_followups" as any) as any).insert({
      lead_id: lead.id,
      agendado_para: isoFortaleza(dia, hora),
      resposta_id: respostaId === "livre" ? null : respostaId,
      mensagem: respostaId === "livre" ? mensagem.trim() || null : null,
      observacao: observacao.trim() || null,
      origem: "manual",
      responsavel_id: user?.id,
      criado_por: user?.id,
    });
    setSalvando(false);
    if (error) return toast.error(error.message);
    toast.success("Follow-up agendado. Você recebe um aviso no horário.");
    qc.invalidateQueries({ queryKey: ["crm-followups"] });
    onClose();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>Agendar follow-up · {lead.nome || "lead"}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div><Label className="text-xs">Dia</Label><Input type="date" className="h-9 mt-1" value={dia} onChange={(e) => setDia(e.target.value)} /></div>
            <div><Label className="text-xs">Hora</Label><Input type="time" className="h-9 mt-1" value={hora} onChange={(e) => setHora(e.target.value)} /></div>
          </div>
          <div>
            <Label className="text-xs">Mensagem</Label>
            <Select value={respostaId} onValueChange={setRespostaId}>
              <SelectTrigger className="h-9 mt-1"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="livre">Escrever a mensagem</SelectItem>
                {ativas.map((r) => (
                  <SelectItem key={r.id} value={r.id}>/{r.codigo}{r.titulo ? ` · ${r.titulo}` : ""}{r.tipo === "audio" ? " 🎤" : ""}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {respostaId === "livre" && (
            <Textarea rows={3} placeholder="Olá, {primeiro_nome}! Conseguiu separar os documentos?" value={mensagem} onChange={(e) => setMensagem(e.target.value)} />
          )}
          <div>
            <Label className="text-xs">Observação interna (não vai para o cliente)</Label>
            <Input className="h-9 mt-1" value={observacao} onChange={(e) => setObservacao(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button onClick={salvar} disabled={salvando}>{salvando && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}Agendar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
