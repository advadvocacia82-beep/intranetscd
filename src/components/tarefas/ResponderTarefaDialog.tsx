import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Loader2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { useAdvboxCreatePost, useAdvboxSettings } from "@/hooks/useAdvbox";
import { isColaboradorValido } from "@/hooks/useColaboradoresAdvbox";
import { useMeuColaborador } from "@/hooks/useTarefasDados";
import { type TarefaPainel, diaFortaleza, normalizar } from "../../../supabase/functions/_shared/tarefas-painel-core";

/** Corpo do POST /posts do ADVBox para a resposta (função pura, testada). */
export function corpoDaResposta(o: {
  tarefa: Pick<TarefaPainel, "task" | "advbox_task_id" | "lawsuit_id">;
  de: number; para: number; tipoId: string; texto: string; prazo?: string; hoje: string;
}) {
  return {
    from: String(o.de),
    guests: [o.para],
    tasks_id: String(o.tipoId),
    lawsuits_id: String(o.tarefa.lawsuit_id),
    start_date: o.hoje,
    ...(o.prazo ? { date_deadline: o.prazo } : {}),
    comments: `Resposta à tarefa "${String(o.tarefa.task ?? "").trim()}"${o.tarefa.advbox_task_id ? ` (nº ${o.tarefa.advbox_task_id})` : ""}: ${o.texto.trim()}`,
  };
}

/**
 * "Responder" uma tarefa. A API do ADVBox não tem resposta/comentário em tarefa existente nem conclusão;
 * o que ela permite é CRIAR uma tarefa. Então a resposta vira uma tarefa nova, no mesmo processo, para
 * quem a pessoa escolher. Só grava depois do clique em "Criar no ADVBox" — e não dá para apagar por aqui.
 */
export function ResponderTarefaDialog({ tarefa, onClose }: { tarefa: TarefaPainel; onClose: () => void }) {
  const { meu, colaboradores } = useMeuColaborador();
  const { data: settings, isLoading: carregandoTipos } = useAdvboxSettings();
  const criar = useAdvboxCreatePost();
  const [para, setPara] = useState("");
  const [tipoId, setTipoId] = useState("");
  const [prazo, setPrazo] = useState("");
  const [texto, setTexto] = useState("");

  const pessoas = useMemo(() => colaboradores.filter((c) => isColaboradorValido(c) && c.advbox_user_id), [colaboradores]);
  const tipos: Array<{ id: number; task: string }> = (settings as any)?.tasks || (settings as any)?.data?.tasks || [];

  // Sugestões: responder a quem criou (quando o ADVBox informou) e usar o tipo "COMENTÁRIO", se existir.
  useEffect(() => {
    if (!para && tarefa.author) {
      const autor = pessoas.find((c) => normalizar(c.nome) === normalizar(tarefa.author));
      if (autor) setPara(String(autor.advbox_user_id));
    }
  }, [para, tarefa.author, pessoas]);
  useEffect(() => {
    if (!tipoId && tipos.length) {
      const comentario = tipos.find((t) => normalizar(t.task).startsWith("comentario"));
      if (comentario) setTipoId(String(comentario.id));
    }
  }, [tipoId, tipos]);

  const semProcesso = !Number(tarefa.lawsuit_id);
  const semVinculo = !meu?.advbox_user_id;
  const pronto = !semProcesso && !semVinculo && !!para && !!tipoId && texto.trim().length >= 3;

  const enviar = () => {
    if (!pronto) return;
    const corpo = corpoDaResposta({ tarefa, de: Number(meu!.advbox_user_id), para: Number(para), tipoId, texto, prazo, hoje: diaFortaleza() });
    criar.mutate(corpo, {
      onSuccess: () => { toast.success("Resposta criada no ADVBox. Ela aparece aqui na próxima sincronização."); onClose(); },
      onError: (e: any) => toast.error(/already exists|duplicate/i.test(String(e?.message))
        ? "O ADVBox recusou: já existe uma tarefa desse tipo, nesse processo, com a data de hoje. Escolha outro tipo de tarefa."
        : (e?.message || "O ADVBox recusou a criação.")),
    });
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Responder: {tarefa.task}</DialogTitle>
          <DialogDescription>
            {String(tarefa.customers_display ?? "").split(",")[0]}{tarefa.process_number ? ` · ${tarefa.process_number}` : ""}
          </DialogDescription>
        </DialogHeader>
        <div className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-xs">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
          <span>
            O ADVBox não permite responder nem concluir uma tarefa por fora. A resposta será criada como uma <b>tarefa nova</b> no mesmo
            processo, para a pessoa escolhida. Depois de criada, só dá para apagar dentro do ADVBox.
          </span>
        </div>
        {semProcesso && <p className="text-sm text-destructive">Esta tarefa não está ligada a um processo no ADVBox, e a API só cria tarefa dentro de um processo.</p>}
        {semVinculo && <p className="text-sm text-destructive">Seu usuário não está vinculado a um colaborador do ADVBox; sem isso não há como identificar quem responde.</p>}
        {!semProcesso && !semVinculo && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">Para quem *</Label>
                <Select value={para} onValueChange={setPara}>
                  <SelectTrigger className="h-9" aria-label="Para quem"><SelectValue placeholder="Escolha a pessoa" /></SelectTrigger>
                  <SelectContent>{pessoas.map((c) => <SelectItem key={c.id} value={String(c.advbox_user_id)}>{c.nome}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">Tipo de tarefa no ADVBox *</Label>
                <Select value={tipoId} onValueChange={setTipoId}>
                  <SelectTrigger className="h-9" aria-label="Tipo de tarefa"><SelectValue placeholder={carregandoTipos ? "Carregando…" : "Escolha o tipo"} /></SelectTrigger>
                  <SelectContent>{tipos.map((t) => <SelectItem key={t.id} value={String(t.id)}>{t.task}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label className="text-xs">Resposta *</Label>
              <Textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={4} maxLength={1500} placeholder="Escreva a resposta…" />
            </div>
            <div className="w-48">
              <Label className="text-xs">Prazo (opcional)</Label>
              <Input type="date" className="h-9" value={prazo} onChange={(e) => setPrazo(e.target.value)} />
            </div>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button onClick={enviar} disabled={!pronto || criar.isPending}>
            {criar.isPending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Send className="mr-1.5 h-3.5 w-3.5" />}
            Criar no ADVBox
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
