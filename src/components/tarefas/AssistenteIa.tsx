import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bot, ChevronDown, ExternalLink, Eye, Loader2, MessageCircleQuestion, RefreshCw, Send, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { toast } from "sonner";
import { diaFortaleza, fmtDia, linkAdvbox, somarDias } from "../../../supabase/functions/_shared/tarefas-painel-core";
import type { ConteudoIa, ItemCitado } from "../../../supabase/functions/_shared/tarefas-assistente-core";

export async function chamarAssistente(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke("tarefas-assistente", { body });
  const msg = (data as any)?.error;
  if (error || msg) {
    let texto = msg as string | undefined;
    if (!texto && (error as any)?.context?.json) texto = (await (error as any).context.json().catch(() => null))?.error;
    throw new Error(texto || (error as any)?.message || "Falha ao falar com o assistente");
  }
  return data as any;
}

const ROTULO: Record<string, string> = {
  plano_dia: "Plano do dia", atualizacao: "Atualização", fechamento: "Fechamento", semanal: "Relatório da semana", analise: "Análise manual",
};
const COR: Record<string, string> = {
  vermelho: "text-destructive", amarelo: "text-amber-600 dark:text-amber-400", verde: "text-emerald-600 dark:text-emerald-400",
};
const PONTO: Record<string, string> = { vermelho: "bg-destructive", amarelo: "bg-amber-500", verde: "bg-emerald-500" };

interface Linha { id: string; tipo: string; data: string; conteudo: ConteudoIa; texto: string | null; criado_em: string; origem: string }

function Item({ i }: { i: ItemCitado }) {
  return (
    <li className="break-words">
      <b className="font-medium">{i.tarefa}</b>{i.cliente ? ` – ${i.cliente}` : ""}
      {i.responsavel ? <span className="text-muted-foreground"> [{i.responsavel}]</span> : null}
      <span className="text-muted-foreground"> ({i.nota})</span>
      {i.advbox_task_id && (
        <a href={linkAdvbox(i)} target="_blank" rel="noopener noreferrer" className="ml-1 inline-flex items-center text-primary hover:underline" title="Abrir no ADVBox">
          <ExternalLink className="h-3 w-3" />
        </a>
      )}
    </li>
  );
}

interface Props {
  escopo: "colaborador" | "equipe";
  colaboradorId: string | null;
  nome: string;
  isAdmin: boolean;
}

/**
 * Card fixo do Assistente de Tarefas: mostra o que a IA gerou sozinha (plano do dia, atualizações,
 * fechamento, relatório da semana) e permite gerar na hora. Nada aqui envia WhatsApp sem um clique explícito.
 */
export function AssistenteIaCard({ escopo, colaboradorId, nome, isAdmin }: Props) {
  const qc = useQueryClient();
  const hoje = diaFortaleza();
  const [gerando, setGerando] = useState<string | null>(null);
  const [selecionada, setSelecionada] = useState<string | null>(null);
  const [previa, setPrevia] = useState<Linha | null>(null);
  const [abertas, setAbertas] = useState<Set<string>>(new Set());
  const [enviandoTeste, setEnviandoTeste] = useState(false);
  const chave = ["assistente-tarefas", escopo, colaboradorId];

  const { data: linhas = [], isLoading, error } = useQuery({
    queryKey: chave,
    enabled: escopo === "equipe" || !!colaboradorId,
    refetchInterval: 5 * 60_000,
    queryFn: async () => {
      let q = (supabase.from("analises_ia" as any) as any)
        .select("id, tipo, data, conteudo, texto, criado_em, origem")
        .eq("escopo", escopo).eq("status", "pronto").gte("data", somarDias(hoje, -6))
        .order("criado_em", { ascending: false }).limit(12);
      q = colaboradorId && escopo === "colaborador" ? q.eq("colaborador_id", colaboradorId) : q.is("colaborador_id", null);
      const { data, error } = await q;
      if (error) throw error;
      return (data || []) as Linha[];
    },
  });

  const atual = useMemo(() => linhas.find((l) => l.id === selecionada) ?? linhas[0] ?? null, [linhas, selecionada]);
  const c = atual?.conteudo;

  const gerar = async (tipo: string, forcar = false) => {
    setGerando(tipo);
    try {
      const r = await chamarAssistente({ acao: "gerar", tipo, escopo, colaborador_id: colaboradorId, forcar });
      if (r.vazio) toast.info(r.mensagem);
      else toast.success(r.nova ? "Análise gerada." : "Já havia uma análise de hoje — mostrando a que está guardada.");
      await qc.invalidateQueries({ queryKey: chave });
      if (r.id) setSelecionada(r.id);
    } catch (e: any) {
      toast.error(e?.message || String(e));
    } finally {
      setGerando(null);
    }
  };

  const enviarTeste = async () => {
    if (!previa) return;
    setEnviandoTeste(true);
    try {
      const r = await chamarAssistente({ acao: "testar_envio", id: previa.id });
      if (r.ok) toast.success("Enviado para o telefone de teste."); else toast.error(r.erro || "Não foi possível enviar.");
    } catch (e: any) { toast.error(e?.message || String(e)); }
    finally { setEnviandoTeste(false); }
  };

  const alternar = (t: string) => setAbertas((s) => { const n = new Set(s); n.has(t) ? n.delete(t) : n.add(t); return n; });
  const semTabela = !!error && /analises_ia|schema|column|does not exist/i.test(String((error as any)?.message || ""));

  return (
    <Card className="border-primary/40 bg-primary/[0.03]">
      <CardHeader className="pb-2 flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
        <CardTitle className="text-base flex items-center gap-2">
          <Bot className="h-4 w-4 text-primary" /> Assistente de Tarefas
          <span className="text-xs font-normal text-muted-foreground">· {nome}</span>
        </CardTitle>
        <div className="flex items-center gap-1.5">
          {atual?.texto && (
            <Button size="sm" variant="ghost" className="h-8 text-xs" onClick={() => setPrevia(atual)}>
              <Eye className="mr-1 h-3.5 w-3.5" />Pré-visualizar WhatsApp
            </Button>
          )}
          <Button size="sm" className="h-8 text-xs" disabled={!!gerando} onClick={() => gerar("analise", isAdmin)}>
            {gerando === "analise" ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <Sparkles className="mr-1 h-3.5 w-3.5" />}
            Gerar análise agora
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" variant="outline" className="h-8 px-2" disabled={!!gerando} aria-label="Gerar outro relatório">
                {gerando && gerando !== "analise" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ChevronDown className="h-3.5 w-3.5" />}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => gerar("plano_dia", isAdmin)}>Gerar Plano do dia</DropdownMenuItem>
              <DropdownMenuItem onClick={() => gerar("fechamento", isAdmin)}>Gerar Fechamento do dia</DropdownMenuItem>
              <DropdownMenuItem onClick={() => gerar("semanal", isAdmin)}>Gerar Relatório da semana</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </CardHeader>
      <CardContent className="text-sm space-y-3">
        {linhas.length > 1 && (
          <div className="flex flex-wrap gap-1.5">
            {linhas.map((l) => (
              <button
                key={l.id} type="button" onClick={() => setSelecionada(l.id)}
                className={`rounded-full border px-2.5 py-0.5 text-[11px] ${atual?.id === l.id ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background text-muted-foreground hover:text-foreground"}`}
              >
                {ROTULO[l.tipo] ?? l.tipo} · {l.data === hoje ? (l.conteudo?.hora || "hoje") : fmtDia(l.data).slice(0, 5)}
              </button>
            ))}
          </div>
        )}
        {isLoading && <p className="text-xs text-muted-foreground flex items-center gap-2"><Loader2 className="h-3.5 w-3.5 animate-spin" />Carregando…</p>}
        {semTabela && <p className="text-xs text-destructive">O assistente ainda não está disponível: falta aplicar a migration 20261212090000 no banco.</p>}
        {!isLoading && !semTabela && !c && (
          <p className="text-xs text-muted-foreground">
            Ainda não há nada gerado para {nome}. O assistente roda sozinho em dias úteis (plano às 07h30, atualizações a cada 2 h
            quando algo muda, fechamento às 18h e relatório da semana na sexta às 17h). Você também pode clicar em “Gerar análise agora”.
          </p>
        )}
        {c && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="border-primary/40 text-primary">{c.titulo}</Badge>
              <span className="text-[11px] text-muted-foreground">
                {fmtDia(c.data)} às {c.hora} · {atual?.origem === "agenda" ? "gerado automaticamente" : "gerado manualmente"}
              </span>
              {isAdmin && atual && (
                <Button size="sm" variant="ghost" className="h-6 px-1.5 text-[11px]" disabled={!!gerando} onClick={() => gerar(atual.tipo, true)}>
                  <RefreshCw className="mr-1 h-3 w-3" />Refazer
                </Button>
              )}
            </div>
            <p className="whitespace-pre-line break-words">{c.resumo}</p>
            {c.prioridades?.length > 0 && (
              <div>
                <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-1">Prioridades</div>
                <ol className="list-decimal pl-5 space-y-0.5">
                  {c.prioridades.map((p) => (
                    <li key={p.id} className="break-words">
                      <b className="font-medium">{p.tarefa}</b>{p.cliente ? ` – ${p.cliente}` : ""}
                      <span className="text-muted-foreground"> ({p.nota})</span>{p.motivo ? ` — ${p.motivo}` : ""}
                      {p.advbox_task_id && (
                        <a href={linkAdvbox(p)} target="_blank" rel="noopener noreferrer" className="ml-1 inline-flex items-center text-primary" title="Abrir no ADVBox"><ExternalLink className="h-3 w-3" /></a>
                      )}
                    </li>
                  ))}
                </ol>
              </div>
            )}
            {c.ranking && c.ranking.length > 0 && (
              <div>
                <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-1">Equipe</div>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-0.5">
                  {c.ranking.map((r, i) => (
                    <li key={r.nome + i} className="flex items-center gap-2">
                      <span className={`h-2 w-2 rounded-full shrink-0 ${PONTO[r.semaforo] ?? "bg-muted"}`} />
                      <span className="flex-1 min-w-0 break-words">{i + 1}. {r.nome}</span>
                      <span className="text-xs text-muted-foreground whitespace-nowrap">{r.concluidas} concl. · {r.pendentes} pend. · {r.atrasadas} atras.</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {c.secoes?.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {c.secoes.map((s) => (
                  <button
                    key={s.titulo} type="button" onClick={() => alternar(s.titulo)}
                    className={`rounded-md border px-2 py-1 text-xs hover:bg-muted ${abertas.has(s.titulo) ? "bg-muted border-foreground/20" : "border-border"} ${s.cor ? COR[s.cor] : ""}`}
                  >
                    {s.titulo} <b>{s.itens.length + s.mais}</b>
                  </button>
                ))}
              </div>
            )}
            {c.secoes?.filter((s) => abertas.has(s.titulo)).map((s) => (
              <div key={s.titulo}>
                <div className={`text-xs font-semibold uppercase tracking-wide mb-1 ${s.cor ? COR[s.cor] : "text-muted-foreground"}`}>{s.titulo}</div>
                <ul className="list-disc pl-5 space-y-0.5">{s.itens.map((i) => <Item key={i.id} i={i} />)}</ul>
                {s.mais > 0 && <p className="text-xs text-muted-foreground pl-5">…e mais {s.mais}</p>}
              </div>
            ))}
            {c.alertas?.length > 0 && (
              <div>
                <div className="text-xs font-semibold uppercase tracking-wide text-destructive mb-1">Alertas</div>
                <ul className="list-disc pl-5 space-y-0.5">{c.alertas.map((a, i) => <li key={i} className="break-words">{a}</li>)}</ul>
              </div>
            )}
            {c.sugestoes?.length > 0 && (
              <div>
                <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-1">Sugestões</div>
                <ul className="list-disc pl-5 space-y-0.5">{c.sugestoes.map((a, i) => <li key={i} className="break-words">{a}</li>)}</ul>
              </div>
            )}
            <p className="text-[11px] text-muted-foreground">A IA só lê e organiza os dados do ADVBox: ela não altera nem conclui tarefas.</p>
          </>
        )}
      </CardContent>

      <Dialog open={!!previa} onOpenChange={(o) => !o && setPrevia(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Pré-visualização da mensagem de WhatsApp</DialogTitle>
            <DialogDescription>
              É exatamente este texto que seria enviado. Nada é enviado por aqui, a não ser o teste abaixo (só para o telefone de teste).
            </DialogDescription>
          </DialogHeader>
          <pre className="max-h-[55vh] overflow-auto whitespace-pre-wrap rounded-lg bg-muted p-3 text-xs">{previa?.texto}</pre>
          {isAdmin && (
            <div className="flex justify-end">
              <Button size="sm" variant="outline" onClick={enviarTeste} disabled={enviandoTeste}>
                {enviandoTeste ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Send className="mr-1.5 h-3.5 w-3.5" />}
                Enviar só para o telefone de teste
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}

interface Mensagem { role: "user" | "assistant"; content: string; tarefas?: ItemCitado[]; linhas?: number }

const EXEMPLOS = [
  "O que falta para fechar a semana?",
  "Quais tarefas estão atrasadas há mais tempo?",
  "O que vence amanhã e de quem é?",
];

/** Chat "Pergunte à IA": responde só com os dados do banco e cita as tarefas. */
export function ChatTarefasIa({ isAdmin }: { isAdmin: boolean }) {
  const [msgs, setMsgs] = useState<Mensagem[]>([]);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);

  const perguntar = async (pergunta: string) => {
    const p = pergunta.trim();
    if (p.length < 3 || enviando) return;
    const historico = msgs.map((m) => ({ role: m.role, content: m.content }));
    setMsgs((m) => [...m, { role: "user", content: p }]);
    setTexto("");
    setEnviando(true);
    try {
      const r = await chamarAssistente({ acao: "chat", pergunta: p, historico });
      setMsgs((m) => [...m, { role: "assistant", content: r.resposta, tarefas: r.tarefas, linhas: r.linhas_consultadas }]);
    } catch (e: any) {
      setMsgs((m) => [...m, { role: "assistant", content: `Não consegui responder: ${e?.message || e}` }]);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base flex items-center gap-2"><MessageCircleQuestion className="h-4 w-4 text-primary" /> Pergunte à IA</CardTitle>
        <p className="text-xs text-muted-foreground">
          Responde só com as tarefas que estão no banco ({isAdmin ? "de toda a equipe" : "as suas"}) e cita cada uma. Não altera nada no ADVBox.
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        {msgs.length === 0 && (
          <div className="flex flex-wrap gap-1.5">
            {(isAdmin ? ["O que a Cleciana tem para quarta?", ...EXEMPLOS] : EXEMPLOS).map((e) => (
              <button key={e} type="button" onClick={() => perguntar(e)} className="rounded-full border border-border px-2.5 py-1 text-xs text-muted-foreground hover:text-foreground hover:bg-muted">
                {e}
              </button>
            ))}
          </div>
        )}
        {msgs.length > 0 && (
          <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
            {msgs.map((m, i) => (
              <div key={i} className={m.role === "user" ? "flex justify-end" : ""}>
                <div className={`rounded-lg px-3 py-2 text-sm max-w-[92%] ${m.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
                  <p className="whitespace-pre-line break-words">{m.content}</p>
                  {m.tarefas && m.tarefas.length > 0 && (
                    <div className="mt-2 border-t border-border/60 pt-2">
                      <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground mb-1">Tarefas citadas</div>
                      <ul className="space-y-0.5 text-xs">{m.tarefas.map((t) => <Item key={t.id} i={t} />)}</ul>
                    </div>
                  )}
                  {m.role === "assistant" && m.linhas !== undefined && (
                    <p className="mt-1 text-[10px] text-muted-foreground">Baseado em {m.linhas} tarefa(s) do banco.</p>
                  )}
                </div>
              </div>
            ))}
            {enviando && <p className="text-xs text-muted-foreground flex items-center gap-2"><Loader2 className="h-3.5 w-3.5 animate-spin" />Consultando as tarefas…</p>}
          </div>
        )}
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); perguntar(texto); }}>
          <Input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Ex.: quais tarefas estão paradas no processo 0801234-56…?" maxLength={600} aria-label="Pergunta para a IA" />
          <Button type="submit" disabled={enviando || texto.trim().length < 3}>
            {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
