import { useState } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { MessageSquare, Send, Clock, CheckCircle2, AlertTriangle, Star, Plus, Trash2, Loader2 } from "lucide-react";
import { useTarefaHistorico } from "@/hooks/useTarefaHistorico";
import { useTarefaObservacoes, useAddObservacao, useDeleteObservacao } from "@/hooks/useTarefaObservacoes";
import { useTarefaEnvios, useEnviarTarefaWhatsapp } from "@/hooks/useTarefaWhatsapp";
import type { ColaboradorAdvbox } from "@/hooks/useColaboradoresAdvbox";
import { format } from "date-fns";
import { isPastSaoPaulo } from "@/lib/dateUtils";

interface TarefaDetalheDrawerProps {
  open: boolean;
  onClose: () => void;
  tarefa: any;
  colaboradores: ColaboradorAdvbox[];
}

export default function TarefaDetalheDrawer({ open, onClose, tarefa, colaboradores }: TarefaDetalheDrawerProps) {
  const [obsTexto, setObsTexto] = useState("");
  const postId = tarefa?.id;

  const { data: historico = [] } = useTarefaHistorico(postId);
  const { data: observacoes = [] } = useTarefaObservacoes(postId);
  const { data: envios = [] } = useTarefaEnvios(postId);
  const addObs = useAddObservacao();
  const deleteObs = useDeleteObservacao();
  const enviarWpp = useEnviarTarefaWhatsapp();

  if (!tarefa) return null;

  const users = Array.isArray(tarefa.users) ? tarefa.users : [];
  const isOverdue = !tarefa.done && isPastSaoPaulo(tarefa.deadline);

  const getColaboradorForUser = (advboxUser: any) => {
    const uid = advboxUser?.id || advboxUser?.user_id;
    return colaboradores.find((c) => c.advbox_user_id === uid);
  };

  const handleEnviarWhatsapp = (colaborador: ColaboradorAdvbox) => {
    if (!colaborador.whatsapp) return;
    const msg = `📋 *Nova Tarefa*\n\n*Tarefa:* ${tarefa.title || tarefa.task_type_name || "Tarefa"}\n*Processo:* ${tarefa.process_number || "N/A"}\n*Prazo:* ${tarefa.deadline || "Sem prazo"}\n*Prioridade:* ${tarefa.urgent ? "🔴 Urgente" : tarefa.important ? "🟡 Importante" : "Normal"}\n\n${tarefa.notes ? `*Descrição:* ${tarefa.notes}` : ""}\n\nAcesse o sistema para acompanhar.`;

    enviarWpp.mutate({
      advboxPostId: postId,
      colaboradorId: colaborador.id,
      whatsapp: colaborador.whatsapp,
      mensagem: msg,
    });
  };

  const handleAddObs = () => {
    if (!obsTexto.trim()) return;
    addObs.mutate({ advbox_post_id: postId, texto: obsTexto }, { onSuccess: () => setObsTexto("") });
  };

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full sm:max-w-xl overflow-hidden flex flex-col">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            {tarefa.done ? <CheckCircle2 className="w-5 h-5 text-emerald-500" /> : <Clock className="w-5 h-5 text-muted-foreground" />}
            {tarefa.title || tarefa.task_type_name || "Tarefa"}
          </SheetTitle>
        </SheetHeader>

        <ScrollArea className="flex-1 pr-4">
          <div className="space-y-6 pb-6">
            {/* Info */}
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div><span className="text-muted-foreground">Processo:</span> <span className="font-mono">{tarefa.process_number || "—"}</span></div>
              <div><span className="text-muted-foreground">Status:</span> <Badge variant={tarefa.done ? "default" : "outline"}>{tarefa.done ? "Concluída" : "Pendente"}</Badge></div>
              <div><span className="text-muted-foreground">Início:</span> {tarefa.date_start || "—"}</div>
              <div className="flex items-center gap-1">
                <span className="text-muted-foreground">Prazo:</span>
                <span className={isOverdue ? "text-destructive font-semibold" : ""}>{tarefa.deadline || tarefa.date_end || "—"}</span>
                {isOverdue && <AlertTriangle className="w-3.5 h-3.5 text-destructive" />}
              </div>
              <div className="flex items-center gap-1">
                <span className="text-muted-foreground">Flags:</span>
                {tarefa.urgent && <Badge variant="destructive" className="text-xs">Urgente</Badge>}
                {tarefa.important && <Badge className="text-xs bg-amber-500">Importante</Badge>}
                {!tarefa.urgent && !tarefa.important && <span>—</span>}
              </div>
              {tarefa.task_type_name && <div><span className="text-muted-foreground">Tipo:</span> {tarefa.task_type_name}</div>}
            </div>

            {tarefa.notes && (
              <div className="text-sm"><span className="text-muted-foreground font-medium">Descrição:</span><p className="mt-1 whitespace-pre-wrap">{tarefa.notes}</p></div>
            )}

            {/* Responsáveis + WhatsApp */}
            <div>
              <h4 className="text-sm font-semibold mb-2">Responsáveis</h4>
              {users.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum responsável</p> : (
                <div className="space-y-2">
                  {users.map((u: any, i: number) => {
                    const colab = getColaboradorForUser(u);
                    return (
                      <div key={i} className="flex items-center justify-between p-2 rounded-md border text-sm">
                        <div className="flex items-center gap-2">
                          <Badge variant={u.done ? "default" : "outline"} className="text-xs">{u.name || u.user_name}{u.done ? " ✓" : ""}</Badge>
                          {colab?.whatsapp && <span className="text-xs text-muted-foreground">{colab.whatsapp}</span>}
                        </div>
                        {colab?.whatsapp ? (
                          <Button size="sm" variant="outline" onClick={() => handleEnviarWhatsapp(colab)} disabled={enviarWpp.isPending}>
                            <Send className="w-3.5 h-3.5 mr-1" />WhatsApp
                          </Button>
                        ) : (
                          <span className="text-xs text-muted-foreground">Sem WhatsApp</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <Separator />

            {/* Observações */}
            <div>
              <h4 className="text-sm font-semibold mb-2 flex items-center gap-1"><MessageSquare className="w-4 h-4" /> Observações</h4>
              <div className="flex gap-2 mb-3">
                <Textarea placeholder="Adicionar observação..." value={obsTexto} onChange={(e) => setObsTexto(e.target.value)} className="min-h-[60px]" />
                <Button size="sm" onClick={handleAddObs} disabled={addObs.isPending || !obsTexto.trim()}>
                  {addObs.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                </Button>
              </div>
              {observacoes.length === 0 ? <p className="text-xs text-muted-foreground">Nenhuma observação</p> : (
                <div className="space-y-2">
                  {observacoes.map((o) => (
                    <div key={o.id} className="p-2 rounded border text-sm flex items-start justify-between gap-2">
                      <div>
                        <p className="whitespace-pre-wrap">{o.texto}</p>
                        <span className="text-xs text-muted-foreground">{format(new Date(o.created_at), "dd/MM/yyyy HH:mm")}</span>
                      </div>
                      <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => deleteObs.mutate(o.id)}>
                        <Trash2 className="w-3 h-3" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <Separator />

            {/* Histórico WhatsApp */}
            <div>
              <h4 className="text-sm font-semibold mb-2 flex items-center gap-1"><Send className="w-4 h-4" /> Envios WhatsApp</h4>
              {envios.length === 0 ? <p className="text-xs text-muted-foreground">Nenhum envio registrado</p> : (
                <div className="space-y-2">
                  {envios.map((e) => (
                    <div key={e.id} className="p-2 rounded border text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-mono">{e.numero_whatsapp}</span>
                        <Badge variant={e.status_envio === "enviado" ? "default" : "destructive"} className="text-xs">{e.status_envio}</Badge>
                      </div>
                      <span className="text-muted-foreground">{format(new Date(e.sent_at), "dd/MM/yyyy HH:mm")}</span>
                      {e.erro_envio && <p className="text-destructive">{e.erro_envio}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <Separator />

            {/* Timeline */}
            <div>
              <h4 className="text-sm font-semibold mb-2 flex items-center gap-1"><Clock className="w-4 h-4" /> Histórico</h4>
              {historico.length === 0 ? <p className="text-xs text-muted-foreground">Nenhum evento registrado</p> : (
                <div className="space-y-2">
                  {historico.map((h) => (
                    <div key={h.id} className="flex items-start gap-2 text-xs">
                      <div className="w-2 h-2 rounded-full bg-primary mt-1 shrink-0" />
                      <div>
                        <span className="font-medium">{h.tipo_evento}</span>
                        {h.descricao && <span className="text-muted-foreground"> — {h.descricao}</span>}
                        <div className="text-muted-foreground">{format(new Date(h.created_at), "dd/MM/yyyy HH:mm")}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </ScrollArea>
      </SheetContent>
    </Sheet>
  );
}
