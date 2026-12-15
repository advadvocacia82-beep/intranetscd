/**
 * Financeiro → Agenda. Calendário SOMENTE LEITURA do que vence em cada dia:
 * parcelas de acordos judiciais + contas a receber, boletos e contas a pagar em aberto
 * (mesma fonte única das demais telas). Não cria nem altera nada.
 */
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, ChevronLeft, ChevronRight, Loader2, CheckCircle2, AlertTriangle, ArrowUpRight } from "lucide-react";
import ModulePage from "@/components/layout/ModulePage";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useUnifiedTransacoes } from "@/hooks/useUnifiedTransacoes";
import { useAcordosJudiciais } from "@/hooks/useAcordosJudiciais";
import { eventosDeAcordos, eventosDeLancamentos, gradeDoMes, mesVizinho, TIPO_EVENTO, type EventoAgenda, type TipoEvento } from "@/lib/agendaFinanceira";
import { dataBR } from "@/lib/acordosJudiciais";
import { fmtBRL } from "@/lib/faturamentoCliente";
import { hojeFortaleza } from "@/lib/asaas-parcela";

const DIAS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const TIPOS = Object.keys(TIPO_EVENTO) as TipoEvento[];
const MAX_NO_DIA = 3;

export default function AgendaFinanceiro() {
  const hoje = hojeFortaleza();
  const [mes, setMes] = useState(hoje.slice(0, 7));
  const [dia, setDia] = useState<string | null>(hoje);
  const [ativos, setAtivos] = useState<Record<TipoEvento, boolean>>({ acordo: true, receber: true, boleto: true, pagar: true });

  const inicio = `${mes}-01`;
  const fim = `${mes}-31`;
  const { unified, isLoading: carregandoLanc } = useUnifiedTransacoes(inicio, fim, { groups: false });
  const acordosQ = useAcordosJudiciais();

  const eventos = useMemo<EventoAgenda[]>(
    () => [
      ...eventosDeAcordos(acordosQ.data?.acordos ?? [], acordosQ.data?.parcelas ?? [], hoje),
      ...eventosDeLancamentos(unified, hoje),
    ],
    [acordosQ.data, unified, hoje],
  );

  const doMes = useMemo(() => eventos.filter((e) => e.data.startsWith(mes)), [eventos, mes]);
  const visiveis = useMemo(() => doMes.filter((e) => ativos[e.tipo]), [doMes, ativos]);

  const porDia = useMemo(() => {
    const m = new Map<string, EventoAgenda[]>();
    for (const e of visiveis) {
      const l = m.get(e.data);
      if (l) l.push(e); else m.set(e.data, [e]);
    }
    for (const l of m.values()) l.sort((a, b) => TIPOS.indexOf(a.tipo) - TIPOS.indexOf(b.tipo) || b.valor - a.valor || a.id.localeCompare(b.id));
    return m;
  }, [visiveis]);

  // Totais do mês por tipo: só o que ainda está em aberto (parcela de acordo já paga não soma).
  const totais = useMemo(() => {
    const t: Record<TipoEvento, { valor: number; qtd: number }> = { acordo: { valor: 0, qtd: 0 }, receber: { valor: 0, qtd: 0 }, boleto: { valor: 0, qtd: 0 }, pagar: { valor: 0, qtd: 0 } };
    for (const e of doMes) {
      if (e.pago) continue;
      t[e.tipo].valor += e.valor;
      t[e.tipo].qtd++;
    }
    return t;
  }, [doMes]);

  const semanas = useMemo(() => gradeDoMes(mes), [mes]);
  const [ano, m] = mes.split("-").map(Number);
  const doDia = dia ? porDia.get(dia) ?? [] : [];
  const carregando = carregandoLanc || acordosQ.isLoading;

  function irPara(novo: string) {
    setMes(novo);
    setDia(novo === hoje.slice(0, 7) ? hoje : null);
  }

  return (
    <ModulePage title="Agenda do Financeiro" description="O que vence em cada dia: acordos judiciais, contas a receber, boletos e contas a pagar" icon={CalendarDays}>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {TIPOS.map((tipo) => (
          <button
            key={tipo}
            type="button"
            aria-pressed={ativos[tipo]}
            onClick={() => setAtivos((a) => ({ ...a, [tipo]: !a[tipo] }))}
            className={cn(
              "text-left rounded-2xl border p-4 transition-colors",
              ativos[tipo] ? "border-border/60 bg-card shadow-sm" : "border-dashed border-border bg-muted/40 opacity-60",
            )}
          >
            <span className="flex items-center gap-2 text-xs text-muted-foreground">
              <span className={cn("w-2.5 h-2.5 rounded-full", TIPO_EVENTO[tipo].ponto)} />
              {TIPO_EVENTO[tipo].label}
            </span>
            <span className="block text-xl font-bold tracking-tight mt-2">{fmtBRL(totais[tipo].valor)}</span>
            <span className="block text-[11px] text-muted-foreground">
              {totais[tipo].qtd} em aberto no mês{ativos[tipo] ? "" : " • oculto"}
            </span>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[1fr_360px] gap-4">
        <Card className="rounded-2xl border-border/60">
          <CardContent className="p-3">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-1">
                <Button variant="outline" size="icon" className="h-8 w-8" aria-label="Mês anterior" onClick={() => irPara(mesVizinho(mes, -1))}><ChevronLeft className="w-4 h-4" /></Button>
                <Button variant="outline" size="icon" className="h-8 w-8" aria-label="Próximo mês" onClick={() => irPara(mesVizinho(mes, 1))}><ChevronRight className="w-4 h-4" /></Button>
                <h2 className="text-base font-semibold ml-2">{MESES[m - 1]} de {ano}</h2>
                {carregando && <Loader2 className="w-4 h-4 animate-spin text-muted-foreground ml-2" />}
              </div>
              <Button variant="ghost" size="sm" onClick={() => irPara(hoje.slice(0, 7))} disabled={mes === hoje.slice(0, 7) && dia === hoje}>Hoje</Button>
            </div>

            <div className="grid grid-cols-7 gap-1">
              {DIAS.map((d) => <div key={d} className="text-[11px] font-medium text-muted-foreground text-center py-1">{d}</div>)}
              {semanas.flat().map((d, i) => {
                if (!d) return <div key={`v${i}`} className="min-h-[92px] rounded-lg bg-muted/20" />;
                const evs = porDia.get(d) ?? [];
                const temAtraso = evs.some((e) => e.atrasado);
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDia(d)}
                    aria-label={`${dataBR(d)}: ${evs.length} vencimento(s)`}
                    className={cn(
                      "min-h-[92px] rounded-lg border p-1.5 text-left transition-colors hover:bg-muted/60 flex flex-col justify-start",
                      dia === d ? "border-primary ring-1 ring-primary" : "border-border/50",
                      d === hoje && "bg-primary/5",
                    )}
                  >
                    <span className="flex items-center justify-between">
                      <span className={cn("text-xs font-semibold", d === hoje && "text-primary")}>{Number(d.slice(8))}</span>
                      {temAtraso && <AlertTriangle className="w-3 h-3 text-destructive" aria-label="Há vencimento em atraso" />}
                    </span>
                    <span className="mt-1 space-y-0.5 block">
                      {evs.slice(0, MAX_NO_DIA).map((e) => (
                        <span key={e.id} className={cn("block truncate rounded px-1 py-0.5 text-[10px] leading-tight", TIPO_EVENTO[e.tipo].cor, e.pago && "opacity-50 line-through")}>
                          {e.titulo}
                        </span>
                      ))}
                      {evs.length > MAX_NO_DIA && <span className="block text-[10px] text-muted-foreground px-1">+{evs.length - MAX_NO_DIA} mais</span>}
                    </span>
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-border/60">
          <CardContent className="p-4">
            <h2 className="text-sm font-semibold">{dia ? dataBR(dia) : "Escolha um dia"}</h2>
            <p className="text-xs text-muted-foreground mb-3">
              {dia ? (doDia.length ? `${doDia.length} vencimento(s) • ${fmtBRL(doDia.filter((e) => !e.pago).reduce((s, e) => s + e.valor, 0))} em aberto` : "Nenhum vencimento neste dia.") : "Clique em um dia do calendário para ver os vencimentos."}
            </p>
            <ul className="space-y-2 max-h-[560px] overflow-y-auto pr-1">
              {doDia.map((e) => (
                <li key={e.id}>
                  <Link to={e.link} className="block rounded-xl border border-border/60 p-2.5 hover:bg-muted/60 transition-colors">
                    <span className="flex items-center justify-between gap-2">
                      <span className={cn("text-[10px] font-medium rounded-full px-2 py-0.5", TIPO_EVENTO[e.tipo].cor)}>{TIPO_EVENTO[e.tipo].label}</span>
                      <span className="text-sm font-semibold whitespace-nowrap">{fmtBRL(e.valor)}</span>
                    </span>
                    <span className="flex items-center gap-1 text-sm font-medium mt-1.5">
                      <span className="truncate">{e.titulo}</span>
                      <ArrowUpRight className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                    </span>
                    {e.detalhe && <span className="block text-xs text-muted-foreground truncate">{e.detalhe}</span>}
                    {e.pago && <span className="flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-400 mt-1"><CheckCircle2 className="w-3 h-3" /> Paga</span>}
                    {e.atrasado && <span className="flex items-center gap-1 text-[11px] text-destructive mt-1"><AlertTriangle className="w-3 h-3" /> Em atraso</span>}
                  </Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </ModulePage>
  );
}
