import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CalendarDays, ChevronDown, ChevronRight, List, MessageSquareText, UserCheck } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { TarefasDados } from "@/hooks/useTarefasDados";
import {
  type BlocoPrazo, categoriaDe, estaConcluida, fmtDia, intervaloProximos3, nomeDoDia, segundaDaSemana, separarPorBloco, somarDias,
  tarefasDe,
} from "../../../supabase/functions/_shared/tarefas-painel-core";
import { TarefaCartao } from "./TarefaCartao";
import { CalendarioTarefas } from "./CalendarioTarefas";
import { AssistenteIaCard } from "./AssistenteIa";

const curto = (d: string) => fmtDia(d).slice(0, 5);

interface DefBloco { chave: BlocoPrazo; titulo: string; sub: string; cor: string; recolhido?: boolean }

/** Tela padrão do menu: o que o colaborador tem para hoje, amanhã e os próximos dias. */
export function MinhasTarefas({ dados, onVerComentarios }: { dados: TarefasDados; onVerComentarios?: () => void }) {
  const { hoje, tarefas, colaboradores, meuColaborador, isAdmin, carregando } = dados;
  const [colabSel, setColabSel] = useState<string>("");
  const [visao, setVisao] = useState<"lista" | "calendario">("lista");
  const [abertos, setAbertos] = useState<Set<BlocoPrazo>>(new Set());

  // Abre sempre na visão do usuário logado; só o administrador pode trocar de colaborador.
  useEffect(() => { if (!colabSel && meuColaborador) setColabSel(meuColaborador.id); }, [meuColaborador, colabSel]);
  const alvo = isAdmin ? colaboradores.find((c) => c.id === colabSel) ?? meuColaborador : meuColaborador;

  const minhas = useMemo(() => (alvo ? tarefasDe(tarefas, alvo) : []), [tarefas, alvo]);
  const blocos = useMemo(() => separarPorBloco(minhas, hoje), [minhas, hoje]);
  const comentarios = useMemo(() => minhas.filter((t) => categoriaDe(t) === "comentario" && !estaConcluida(t)).length, [minhas]);
  const p3 = intervaloProximos3(hoje);
  const domingo = somarDias(segundaDaSemana(hoje), 6);

  const defs: DefBloco[] = [
    { chave: "atrasadas", titulo: "ATRASADAS", sub: "prazo já passou", cor: "text-destructive border-destructive/40 bg-destructive/10" },
    { chave: "hoje", titulo: "HOJE", sub: `${nomeDoDia(hoje)}, ${curto(hoje)}`, cor: "text-amber-700 dark:text-amber-400 border-amber-500/40 bg-amber-500/10" },
    { chave: "amanha", titulo: "AMANHÃ", sub: `${nomeDoDia(somarDias(hoje, 1))}, ${curto(somarDias(hoje, 1))}`, cor: "text-primary border-primary/40 bg-primary/10" },
    { chave: "proximos3", titulo: "PRÓXIMOS 3 DIAS", sub: `${curto(p3.de)} a ${curto(p3.ate)}`, cor: "text-foreground border-border bg-muted/60" },
    { chave: "semana", titulo: "ESTA SEMANA", sub: `restante, até domingo ${curto(domingo)}`, cor: "text-foreground border-border bg-muted/60" },
    { chave: "depois", titulo: "DEPOIS", sub: "prazo além desta semana", cor: "text-muted-foreground border-border bg-muted/40", recolhido: true },
    { chave: "sem_prazo", titulo: "SEM PRAZO", sub: "sem data de vencimento no ADVBox", cor: "text-muted-foreground border-border bg-muted/40", recolhido: true },
  ];
  const alternar = (b: BlocoPrazo) => setAbertos((s) => { const n = new Set(s); n.has(b) ? n.delete(b) : n.add(b); return n; });

  if (!alvo && !carregando) {
    return (
      <Card className="mt-3"><CardContent className="p-6 text-sm text-muted-foreground space-y-3">
        <p>
          {isAdmin
            ? "Seu usuário não está vinculado a um colaborador do ADVBox. Escolha um colaborador para ver as tarefas dele."
            : "Seu usuário ainda não está vinculado a um colaborador do ADVBox, por isso não há tarefas para mostrar. Peça a um administrador para conferir o vínculo em Configurações."}
        </p>
        {isAdmin && colaboradores.length > 0 && (
          <Select value={colabSel} onValueChange={setColabSel}>
            <SelectTrigger className="w-[280px] h-9"><SelectValue placeholder="Escolha um colaborador" /></SelectTrigger>
            <SelectContent>{colaboradores.map((c) => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}</SelectContent>
          </Select>
        )}
      </CardContent></Card>
    );
  }

  return (
    <div className="space-y-4 mt-3">
      {/* quem + alternância */}
      <div className="flex flex-wrap items-center gap-2">
        <UserCheck className="h-4 w-4 text-primary" />
        {isAdmin ? (
          <Select value={alvo?.id ?? ""} onValueChange={setColabSel}>
            <SelectTrigger className="w-[280px] h-9" aria-label="Colaborador"><SelectValue placeholder="Colaborador" /></SelectTrigger>
            <SelectContent>{colaboradores.map((c) => <SelectItem key={c.id} value={c.id}>{c.nome}{c.id === meuColaborador?.id ? " (você)" : ""}</SelectItem>)}</SelectContent>
          </Select>
        ) : (
          <span className="text-sm font-medium">{alvo?.nome}</span>
        )}
        <div className="ml-auto inline-flex rounded-md border border-border p-0.5">
          <button type="button" onClick={() => setVisao("lista")} className={`inline-flex items-center gap-1 rounded px-3 py-1 text-xs font-medium ${visao === "lista" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>
            <List className="h-3.5 w-3.5" />Lista
          </button>
          <button type="button" onClick={() => setVisao("calendario")} className={`inline-flex items-center gap-1 rounded px-3 py-1 text-xs font-medium ${visao === "calendario" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>
            <CalendarDays className="h-3.5 w-3.5" />Calendário
          </button>
        </div>
      </div>

      {/* resumo de 5 segundos */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {defs.slice(0, 4).map((d) => (
          <a key={d.chave} href={`#bloco-${d.chave}`} className={`rounded-lg border p-3 ${d.cor} hover:opacity-90`}>
            <div className="text-3xl font-bold leading-none">{carregando ? "–" : blocos[d.chave].length}</div>
            <div className="mt-1 text-xs font-semibold">{d.titulo}</div>
            <div className="text-[11px] opacity-80">{d.sub}</div>
          </a>
        ))}
      </div>

      {alvo && <AssistenteIaCard escopo="colaborador" colaboradorId={alvo.id} nome={alvo.nome || ""} isAdmin={isAdmin} />}

      {comentarios > 0 && (
        <button type="button" onClick={onVerComentarios} className="flex w-full items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-left text-sm hover:bg-muted">
          <MessageSquareText className="h-4 w-4 text-primary" />
          <span><b>{comentarios}</b> comentário(s)/menção(ões) do ADVBox aguardando resposta</span>
          <ChevronRight className="ml-auto h-4 w-4 text-muted-foreground" />
        </button>
      )}

      {carregando ? (
        <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-20 w-full" />)}</div>
      ) : visao === "calendario" ? (
        <CalendarioTarefas tarefas={minhas} hoje={hoje} />
      ) : (
        <div className="space-y-4">
          {defs.map((d) => {
            const lista = blocos[d.chave];
            const aberto = d.recolhido ? abertos.has(d.chave) : !abertos.has(d.chave);
            if (!lista.length && (d.recolhido || d.chave === "semana")) return null;
            return (
              <section key={d.chave} id={`bloco-${d.chave}`} className="scroll-mt-4">
                <button type="button" onClick={() => alternar(d.chave)} className={`flex w-full items-center gap-2 rounded-md border px-3 py-2 text-left ${d.cor}`}>
                  {aberto ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                  {d.chave === "atrasadas" && <AlertTriangle className="h-4 w-4" />}
                  <span className="text-sm font-bold tracking-wide">{d.titulo}</span>
                  <span className="text-xs opacity-80">{d.sub}</span>
                  <Badge variant="outline" className="ml-auto bg-background text-foreground">{lista.length}</Badge>
                </button>
                {aberto && (
                  lista.length === 0 ? (
                    <p className="px-3 py-2 text-xs text-muted-foreground">Nada aqui. 👍</p>
                  ) : (
                    <div className="mt-2 grid grid-cols-1 lg:grid-cols-2 gap-2">
                      {lista.map((t) => <TarefaCartao key={t.id} tarefa={t} hoje={hoje} />)}
                    </div>
                  )
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
