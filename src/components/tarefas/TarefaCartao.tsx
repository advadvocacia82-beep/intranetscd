import { useState } from "react";
import { CalendarClock, ExternalLink, FileText, Reply, User, UserPen } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  type TarefaPainel, blocoDe, diaConclusao, diaDoPrazo, fmtDia, instanteAdvbox, linkAdvbox, textoPrazo,
} from "../../../supabase/functions/_shared/tarefas-painel-core";
import { ResponderTarefaDialog } from "./ResponderTarefaDialog";

const COR_BLOCO: Record<string, string> = {
  atrasadas: "border-l-destructive bg-destructive/5",
  hoje: "border-l-amber-500 bg-amber-500/5",
  amanha: "border-l-primary bg-primary/5",
};

interface Props {
  tarefa: TarefaPainel;
  hoje: string;
  /** mostra quem é o responsável (visão da gestão) */
  responsavel?: string;
  /** cartão menor, para colunas estreitas (agenda/calendário) — o texto continua inteiro, só quebra linha */
  compacto?: boolean;
}

/** Cartão de tarefa: tudo legível, sem texto cortado. */
export function TarefaCartao({ tarefa: t, hoje, responsavel, compacto }: Props) {
  const [respondendo, setRespondendo] = useState(false);
  const bloco = blocoDe(t, hoje);
  const prazo = diaDoPrazo(t.date_deadline);
  const concl = diaConclusao(t);
  const cliente = String(t.customers_display ?? "").trim();
  const criada = instanteAdvbox(t.created_at_advbox);
  const autor = String(t.author ?? "").trim();
  const descricao = String(t.local ?? "").trim();
  return (
    <div className={`rounded-lg border border-border border-l-4 ${COR_BLOCO[bloco ?? ""] ?? "border-l-muted-foreground/30 bg-card"} ${compacto ? "p-2 text-xs" : "p-3 text-sm"} space-y-1.5`}>
      <div className="flex items-start justify-between gap-2">
        <p className={`font-semibold text-foreground break-words ${compacto ? "" : "text-[15px]"} leading-snug`}>{t.task || "Tarefa"}</p>
        {concl ? (
          <Badge variant="secondary" className="shrink-0">Concluída {fmtDia(concl).slice(0, 5)}</Badge>
        ) : bloco === "atrasadas" ? (
          <Badge variant="destructive" className="shrink-0">{textoPrazo(t, hoje)}</Badge>
        ) : bloco === "hoje" ? (
          <Badge className="shrink-0 bg-amber-500 text-white hover:bg-amber-500">vence hoje</Badge>
        ) : null}
      </div>
      {cliente && (
        <p className="flex items-start gap-1.5 text-foreground break-words"><User className="h-3.5 w-3.5 mt-0.5 shrink-0 text-muted-foreground" />{cliente}</p>
      )}
      {t.process_number && (
        <p className="flex items-start gap-1.5 font-mono text-xs text-muted-foreground break-all"><FileText className="h-3.5 w-3.5 mt-0.5 shrink-0" />{t.process_number}</p>
      )}
      {!concl && (
        <p className="flex items-start gap-1.5 text-foreground">
          <CalendarClock className="h-3.5 w-3.5 mt-0.5 shrink-0 text-muted-foreground" />
          {prazo ? <span><b>{fmtDia(prazo)}</b> · {textoPrazo(t, hoje)}</span> : <span className="text-muted-foreground">Sem prazo</span>}
        </p>
      )}
      {descricao && !compacto && <p className="text-xs text-muted-foreground whitespace-pre-line break-words line-clamp-4" title={descricao}>{descricao}</p>}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 pt-0.5">
        <span className="flex items-center gap-1.5 text-xs text-muted-foreground break-words">
          <UserPen className="h-3.5 w-3.5 shrink-0" />
          {autor ? `Criada por ${autor}` : "Criada"}{criada ? ` em ${fmtDia(criada.slice(0, 10))}` : ""}
          {responsavel ? <> · Resp.: <b className="text-foreground font-medium">{responsavel}</b></> : null}
        </span>
        <span className="flex flex-wrap items-center gap-1.5">
          {!!t.advbox_task_id && !String(t.id).startsWith("int-") && (
            <button
              type="button" onClick={() => setRespondendo(true)}
              className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2 py-1 text-xs font-medium text-foreground hover:bg-muted"
            >
              <Reply className="h-3 w-3" /> Responder
            </button>
          )}
        <a
          href={linkAdvbox(t)} target="_blank" rel="noopener noreferrer"
          className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2 py-1 text-xs font-medium text-primary hover:bg-primary/10"
        >
          <ExternalLink className="h-3 w-3" /> {concl ? "Abrir no ADVBox" : "Abrir / concluir no ADVBox"}
        </a>
        </span>
      </div>
      {respondendo && <ResponderTarefaDialog tarefa={t} onClose={() => setRespondendo(false)} />}
    </div>
  );
}
