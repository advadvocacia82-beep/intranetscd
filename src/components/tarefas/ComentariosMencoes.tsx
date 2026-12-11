import { useEffect, useMemo, useState } from "react";
import { MessageSquareText } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { TarefasDados } from "@/hooks/useTarefasDados";
import {
  type TarefaPainel, categoriaDe, estaConcluida, naoRespondidos, nomeCurto, pertenceA, tarefasDe,
} from "../../../supabase/functions/_shared/tarefas-painel-core";
import { TarefaCartao } from "./TarefaCartao";

const tempo = (h: number) => (h >= 48 ? `${Math.floor(h / 24)} dias` : `${h} h`);

/**
 * Comentários e menções do ADVBox (que o ADVBox grava como "tarefa") ficam aqui, fora dos indicadores.
 * "Sem resposta" = comentário ainda aberto para a pessoa há mais de 24 h; também lista tarefas com
 * pergunta/pendência no texto que estão sem nenhuma mudança há mais de 24 h.
 */
export function ComentariosMencoes({ dados }: { dados: TarefasDados }) {
  const { hoje, tarefas, colaboradores, meuColaborador, isAdmin } = dados;
  const [colabSel, setColabSel] = useState<string>("");
  useEffect(() => { if (!colabSel) setColabSel(isAdmin ? "todos" : meuColaborador?.id ?? ""); }, [colabSel, isAdmin, meuColaborador]);
  const alvo = isAdmin ? colaboradores.find((c) => c.id === colabSel) ?? null : meuColaborador;

  const doEscopo = useMemo<TarefaPainel[]>(() => {
    if (alvo) return tarefasDe(tarefas, alvo);
    return isAdmin ? tarefas.filter((t) => colaboradores.some((c) => pertenceA(t, c))) : [];
  }, [tarefas, alvo, isAdmin, colaboradores]);

  const nr = useMemo(() => naoRespondidos(doEscopo), [doEscopo]);
  const mencoes = nr.filter((x) => x.motivo === "mencao");
  const perguntas = nr.filter((x) => x.motivo === "pergunta");
  const recentes = useMemo(() => {
    const ja = new Set(mencoes.map((x) => x.tarefa.id));
    return doEscopo.filter((t) => categoriaDe(t) === "comentario" && !estaConcluida(t) && !ja.has(t.id));
  }, [doEscopo, mencoes]);
  const resp = (t: TarefaPainel) => (alvo ? undefined : colaboradores.filter((c) => pertenceA(t, c)).map((c) => nomeCurto(c.nome)).join(", ") || undefined);

  const Grupo = ({ titulo, ajuda, itens }: { titulo: string; ajuda: string; itens: Array<{ t: TarefaPainel; nota?: string }> }) => (
    <section className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-bold">{titulo}</h3>
        <Badge variant="outline">{itens.length}</Badge>
        <span className="text-xs text-muted-foreground">{ajuda}</span>
      </div>
      {itens.length === 0 ? <p className="text-xs text-muted-foreground">Nada aqui.</p> : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
          {itens.slice(0, 60).map(({ t, nota }) => (
            <div key={t.id} className="space-y-1">
              {nota && <div className="text-xs font-semibold text-amber-700 dark:text-amber-400">{nota}</div>}
              <TarefaCartao tarefa={t} hoje={hoje} responsavel={resp(t)} />
            </div>
          ))}
        </div>
      )}
      {itens.length > 60 && <p className="text-xs text-muted-foreground">Mostrando 60 de {itens.length}.</p>}
    </section>
  );

  return (
    <div className="space-y-5 mt-3">
      <div className="flex flex-wrap items-center gap-2">
        <MessageSquareText className="h-4 w-4 text-primary" />
        {isAdmin ? (
          <Select value={colabSel} onValueChange={setColabSel}>
            <SelectTrigger className="w-[260px] h-9" aria-label="Colaborador"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos os colaboradores</SelectItem>
              {colaboradores.map((c) => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}
            </SelectContent>
          </Select>
        ) : <span className="text-sm font-medium">{meuColaborador?.nome ?? "Sem vínculo com o ADVBox"}</span>}
        <span className="text-xs text-muted-foreground">Comentários e menções não contam como tarefa nos indicadores.</span>
      </div>
      {!alvo && !isAdmin ? (
        <Card><CardContent className="p-6 text-sm text-muted-foreground">Seu usuário ainda não está vinculado a um colaborador do ADVBox.</CardContent></Card>
      ) : (
        <>
          <Grupo titulo="Comentários e menções sem resposta" ajuda="abertos no ADVBox há mais de 24 h"
            itens={mencoes.map((x) => ({ t: x.tarefa, nota: `Sem resposta há ${tempo(x.horas)}` }))} />
          <Grupo titulo="Tarefas com pergunta ou pendência sem retorno" ajuda="texto com pergunta/pendência e nenhuma mudança há mais de 24 h"
            itens={perguntas.map((x) => ({ t: x.tarefa, nota: `Sem retorno há ${tempo(x.horas)}` }))} />
          <Grupo titulo="Comentários recentes" ajuda="chegaram nas últimas 24 h" itens={recentes.map((t) => ({ t }))} />
        </>
      )}
    </div>
  );
}
