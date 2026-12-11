import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  type TarefaPainel, agendaDaSemana, diaDoPrazo, ehTarefaReal, estaConcluida, fmtDia, nomeDoDia, segundaDaSemana, somarDias,
} from "../../../supabase/functions/_shared/tarefas-painel-core";
import { TarefaCartao } from "./TarefaCartao";

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

/** Calendário das tarefas reais pendentes: semana (cartões por dia) ou mês (contagem por dia + lista do dia escolhido). */
export function CalendarioTarefas({ tarefas, hoje }: { tarefas: TarefaPainel[]; hoje: string }) {
  const [modo, setModo] = useState<"semana" | "mes">("semana");
  const [ref, setRef] = useState(hoje);          // qualquer dia da semana/mês exibido
  const [diaSel, setDiaSel] = useState(hoje);

  const pendentes = useMemo(() => tarefas.filter((t) => ehTarefaReal(t) && !estaConcluida(t)), [tarefas]);
  const porDia = useMemo(() => {
    const m = new Map<string, TarefaPainel[]>();
    for (const t of pendentes) {
      const d = diaDoPrazo(t.date_deadline);
      if (d) m.set(d, [...(m.get(d) ?? []), t]);
    }
    return m;
  }, [pendentes]);

  const semana = useMemo(() => agendaDaSemana(pendentes, segundaDaSemana(ref)), [pendentes, ref]);
  const mes = useMemo(() => {
    const ini = `${ref.slice(0, 7)}-01`;
    const primeira = segundaDaSemana(ini);
    return Array.from({ length: 42 }, (_, i) => somarDias(primeira, i));
  }, [ref]);

  const mover = (n: number) => {
    if (modo === "semana") return setRef(somarDias(ref, 7 * n));
    const d = new Date(`${ref.slice(0, 7)}-15T12:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() + n);
    setRef(d.toISOString().slice(0, 10));
  };
  const titulo = modo === "semana"
    ? `${fmtDia(semana[0].dia).slice(0, 5)} a ${fmtDia(semana[6].dia)}`
    : `${MESES[Number(ref.slice(5, 7)) - 1]} de ${ref.slice(0, 4)}`;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-md border border-border p-0.5">
          {(["semana", "mes"] as const).map((m) => (
            <button key={m} type="button" onClick={() => setModo(m)}
              className={`rounded px-3 py-1 text-xs font-medium ${modo === m ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>
              {m === "semana" ? "Semana" : "Mês"}
            </button>
          ))}
        </div>
        <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => mover(-1)} aria-label="Anterior"><ChevronLeft className="h-4 w-4" /></Button>
        <span className="text-sm font-medium capitalize min-w-[170px] text-center">{titulo}</span>
        <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => mover(1)} aria-label="Próximo"><ChevronRight className="h-4 w-4" /></Button>
        <Button variant="ghost" size="sm" className="h-8 text-xs" onClick={() => { setRef(hoje); setDiaSel(hoje); }}>Hoje</Button>
      </div>

      {modo === "semana" ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3">
          {semana.filter((d, i) => i < 5 || d.tarefas.length > 0).map((d) => (
            <div key={d.dia} className={`rounded-lg border p-2 min-h-[120px] ${d.dia === hoje ? "border-primary bg-primary/5" : "border-border bg-muted/30"}`}>
              <div className="mb-2 flex items-center justify-between text-xs font-semibold capitalize">
                <span>{nomeDoDia(d.dia)} {fmtDia(d.dia).slice(0, 5)}{d.dia === hoje ? " · hoje" : ""}</span>
                <span className="rounded-full bg-background px-1.5 text-muted-foreground">{d.tarefas.length}</span>
              </div>
              <div className="space-y-2">
                {d.tarefas.length === 0 && <p className="text-[11px] text-muted-foreground">Sem tarefas.</p>}
                {d.tarefas.map((t) => <TarefaCartao key={t.id} tarefa={t} hoje={hoje} compacto />)}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-muted-foreground">
            {["seg", "ter", "qua", "qui", "sex", "sáb", "dom"].map((d) => <div key={d}>{d}</div>)}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {mes.map((d) => {
              const n = porDia.get(d)?.length ?? 0;
              const fora = d.slice(0, 7) !== ref.slice(0, 7);
              return (
                <button key={d} type="button" onClick={() => setDiaSel(d)}
                  className={`min-h-[64px] rounded-md border p-1.5 text-left text-xs transition-colors ${d === diaSel ? "border-primary ring-1 ring-primary" : "border-border"} ${d === hoje ? "bg-primary/10" : fora ? "bg-muted/20 text-muted-foreground/60" : "bg-card"} hover:bg-muted`}>
                  <div className="font-medium">{Number(d.slice(8))}</div>
                  {n > 0 && (
                    <span className={`mt-1 inline-block rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${d < hoje ? "bg-destructive text-destructive-foreground" : d === hoje ? "bg-amber-500 text-white" : "bg-primary text-primary-foreground"}`}>
                      {n} {n === 1 ? "tarefa" : "tarefas"}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <div className="space-y-2">
            <p className="text-sm font-semibold capitalize">{nomeDoDia(diaSel)}, {fmtDia(diaSel)} · {(porDia.get(diaSel) ?? []).length} tarefa(s)</p>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
              {(porDia.get(diaSel) ?? []).map((t) => <TarefaCartao key={t.id} tarefa={t} hoje={hoje} />)}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
