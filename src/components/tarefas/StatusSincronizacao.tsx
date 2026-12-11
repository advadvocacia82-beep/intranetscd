import { AlertTriangle, CheckCircle2, Loader2, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useUltimaSyncTarefas } from "@/hooks/useTarefasDados";
import { diaFortaleza, fmtDia } from "../../../supabase/functions/_shared/tarefas-painel-core";

const hora = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { timeZone: "America/Fortaleza", hour: "2-digit", minute: "2-digit" });

/** Faixa do topo: última coleta do ADVBox, Completa/Parcial, quantas tarefas, erro e "Sincronizar agora". */
export function StatusSincronizacao({ sincronizando, onSincronizar }: { sincronizando: boolean; onSincronizar: () => void }) {
  const { data: s } = useUltimaSyncTarefas();
  const p = s?.payload || {};
  const cat = p.por_categoria as { tarefa?: number; comentario?: number; alerta?: number } | undefined;
  const dia = s?.started_at ? diaFortaleza(s.started_at) : null;
  const quando = s?.started_at ? `${dia === diaFortaleza() ? "hoje" : fmtDia(dia!)} às ${hora(s.started_at)}` : null;
  const emAndamento = sincronizando || s?.status === "running";
  const erro = s && s.status !== "success" && s.status !== "running" ? s.error_message : null;
  return (
    <div className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg border px-3 py-2 text-xs ${s?.status === "error" ? "border-destructive/40 bg-destructive/5" : s?.status === "partial" ? "border-amber-500/40 bg-amber-500/5" : "border-border bg-card"}`}>
      <span className="flex items-center gap-1.5 text-muted-foreground">
        {s?.status === "success" ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> : s?.status === "error" || s?.status === "partial" ? <AlertTriangle className="h-3.5 w-3.5 text-amber-600" /> : <RefreshCw className="h-3.5 w-3.5" />}
        Última coleta do ADVBox: <b className="text-foreground">{quando ?? "ainda sem registro"}</b>
      </span>
      {emAndamento ? <Badge variant="outline">Em andamento…</Badge>
        : s?.status === "success" ? <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">Completa</Badge>
        : s?.status === "partial" ? <Badge className="bg-amber-500 text-white hover:bg-amber-500">Parcial</Badge>
        : s?.status === "error" ? <Badge variant="destructive">Falhou</Badge> : null}
      {s && s.status !== "running" && (
        <span className="text-muted-foreground">
          <b className="text-foreground">{p.received ?? s.records_synced ?? 0}</b> registro(s) recebidos
          {cat ? <> — <b className="text-foreground">{cat.tarefa ?? 0}</b> tarefas, {cat.comentario ?? 0} comentários, {cat.alerta ?? 0} alertas</> : null}
          {p.completed_marked ? <> · {p.completed_marked} fechada(s) nesta coleta</> : null}
        </span>
      )}
      {erro && (
        <span className="text-destructive break-words">
          {/muitas tentativas|429/i.test(erro) ? "O ADVBox recusou por excesso de requisições; tente de novo em alguns minutos." : erro}
        </span>
      )}
      <span className="ml-auto flex items-center gap-2">
        <span className="hidden sm:inline text-muted-foreground">Atualiza sozinha a cada hora</span>
        <Button size="sm" variant="outline" className="h-7 text-xs" onClick={onSincronizar} disabled={emAndamento}>
          {emAndamento ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="mr-1.5 h-3.5 w-3.5" />}
          Sincronizar agora
        </Button>
      </span>
    </div>
  );
}
