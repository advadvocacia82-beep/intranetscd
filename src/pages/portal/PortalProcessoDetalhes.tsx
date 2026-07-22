import { useState, useEffect, useRef, useMemo } from "react";
import { useParams, Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Loader2, ArrowLeft, Sparkles, Volume2, AlertTriangle,
  CheckCircle2, HelpCircle, Send, Info, Clock, ChevronDown,
} from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";
import { usePortalCliente } from "@/hooks/usePortalCliente";

const TRANSLATION_TIMEOUT_MS = 8000;

export default function PortalProcessoDetalhes() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const { cliente } = usePortalCliente();
  const [duvida, setDuvida] = useState("");
  const [mostrarTudo, setMostrarTudo] = useState(false);

  const { data: processo, isLoading: loadingProc } = useQuery({
    queryKey: ["portal-processo", id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("portal_processos_vinculados" as any)
        .select("*")
        .eq("id", id!)
        .single();
      if (error) throw error;
      return data as any;
    },
  });

  const { data: movimentacoes = [], isLoading: loadingMov } = useQuery({
    queryKey: ["portal-movimentacoes", id],
    enabled: !!id,
    refetchInterval: (query) => {
      const rows = (query.state.data as any[] | undefined) || [];
      const latest = rows[0];
      if (!latest || !latest.texto_original) return false;
      if (latest.o_que_aconteceu) return false;
      if (latest.status_traducao === "erro" || latest.status_traducao === "fallback") return false;
      return 4000;
    },
    queryFn: async () => {
      const { data, error } = await supabase
        .from("portal_movimentacoes" as any)
        .select("*")
        .eq("processo_id", id!)
        .order("data_movimentacao", { ascending: false });
      if (error) throw error;
      return (data || []) as any[];
    },
  });


  const emAndamento = useRef<Set<string>>(new Set());
  const jaTraduzidos = useRef<Set<string>>(new Set());
  const [translationErrors, setTranslationErrors] = useState<Record<string, string>>({});
  const [_, setTick] = useState(0);

  const traduzirOne = async (movId: string) => {
    if (emAndamento.current.has(movId)) return;
    emAndamento.current.add(movId);
    setTranslationErrors((prev) => {
      const next = { ...prev };
      delete next[movId];
      return next;
    });
    setTick((t) => t + 1);
    try {
      const invokePromise = supabase.functions.invoke("portal-traduzir-movimentacao", {
        body: { movimentacao_id: movId },
      });
      const timeoutPromise = new Promise<never>((_, reject) => {
        window.setTimeout(() => reject(new Error("tempo_esgotado_8s")), TRANSLATION_TIMEOUT_MS);
      });
      const { data, error } = await Promise.race([invokePromise, timeoutPromise]);
      if (error) throw error;
      if ((data as any)?.ok === false) throw new Error((data as any)?.error || "falha_traducao");
    } catch (e: any) {
      const message = e?.message || "Não foi possível preparar a explicação agora.";
      console.error("[portal] tradução da movimentação falhou", { movId, message });
      setTranslationErrors((prev) => ({ ...prev, [movId]: message }));
    } finally {
      emAndamento.current.delete(movId);
      qc.invalidateQueries({ queryKey: ["portal-movimentacoes", id] });
      qc.invalidateQueries({ queryKey: ["portal-processo", id] });
      setTick((t) => t + 1);
    }
  };

  // Traduz automaticamente APENAS a movimentação mais recente.
  // Anteriores permanecem apenas com data + título + origem.
  useEffect(() => {
    if (!movimentacoes.length) return;
    const latest = movimentacoes[0]; // query DESC, [0] = mais recente
    if (!latest?.texto_original) return;
    if (latest.o_que_aconteceu) return;
    if (latest.status_traducao === "erro" || latest.status_traducao === "fallback") return;
    if (jaTraduzidos.current.has(latest.id)) return;
    if (emAndamento.current.has(latest.id)) return;
    jaTraduzidos.current.add(latest.id);
    traduzirOne(latest.id);
  }, [movimentacoes]);

  const tentarNovamente = (movId: string) => {
    jaTraduzidos.current.delete(movId);
    traduzirOne(movId);
  };

  const traduzir = { isPending: emAndamento.current.size > 0 };



  const falar = (texto: string) => {
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(texto);
      u.lang = "pt-BR";
      u.rate = 0.95;
      window.speechSynthesis.speak(u);
    } catch {
      toast.error("Seu navegador não suporta leitura em voz alta.");
    }
  };

  const enviarDuvida = useMutation({
    mutationFn: async () => {
      if (!duvida.trim() || !cliente?.id) throw new Error("Digite sua dúvida");
      const { error } = await supabase.from("portal_duvidas" as any).insert({
        portal_cliente_id: cliente.id,
        processo_id: id,
        texto: duvida.trim(),
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Dúvida enviada ao escritório!");
      setDuvida("");
    },
    onError: (e: any) => toast.error(e.message),
  });

  if (loadingProc) {
    return <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;
  }
  if (!processo) return <p className="p-8 text-center">Processo não encontrado.</p>;

  return (
    <div className="space-y-6">
      <Link to="/portal-cliente" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft size={16} /> Voltar
      </Link>

      <Card>
        <CardContent className="p-6 space-y-3">
          <h1 className="text-2xl font-display font-bold">{processo.nome_simples || processo.tipo_acao || processo.numero_processo || "Processo"}</h1>
          <p className="text-base text-muted-foreground">Nº {processo.numero_processo || "—"}</p>
          <div className="flex flex-wrap gap-2">
            {processo.tipo_acao && <Badge variant="outline">{processo.tipo_acao}</Badge>}
            {processo.tribunal && <Badge variant="outline">{processo.tribunal}</Badge>}
            {processo.vara && <Badge variant="outline">{processo.vara}</Badge>}
            {processo.comarca && <Badge variant="outline">{processo.comarca}</Badge>}
          </div>
          {(processo.status_amigavel || processo.status) && (
            <div className="mt-2 p-4 rounded-lg bg-primary/5 border border-primary/20 flex items-start gap-2">
              <Clock className="w-5 h-5 text-primary shrink-0 mt-0.5" aria-hidden />
              <div>
                <p className="text-xs uppercase tracking-wide text-muted-foreground">Situação atual</p>
                <p className="text-base font-medium">
                  {processo.status_amigavel || processo.status}
                </p>
              </div>
            </div>
          )}
          {processo.resumo_simples && (
            <div className="mt-3 p-4 bg-primary/5 rounded-lg">
              <p className="text-base leading-relaxed">{processo.resumo_simples}</p>
            </div>
          )}
        </CardContent>
      </Card>

      <TimelineSection
        loadingMov={loadingMov}
        movimentacoes={movimentacoes}
        mostrarTudo={mostrarTudo}
        setMostrarTudo={setMostrarTudo}
        falar={falar}
        tentarNovamente={tentarNovamente}
        traduzindo={traduzir.isPending}
        translationErrors={translationErrors}
      />



      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-primary" aria-hidden />
            Tenho uma dúvida sobre este processo
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <Textarea
            value={duvida}
            onChange={(e) => setDuvida(e.target.value)}
            placeholder="Escreva sua pergunta em linguagem comum. O escritório responderá em breve."
            className="min-h-24 text-base"
          />
          <Button onClick={() => enviarDuvida.mutate()} disabled={enviarDuvida.isPending || !duvida.trim()}>
            {enviarDuvida.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Send className="w-4 h-4 mr-2" />}
            Enviar dúvida
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

function TimelineSection({
  loadingMov, movimentacoes, mostrarTudo, setMostrarTudo, falar, tentarNovamente, traduzindo, translationErrors,
}: {
  loadingMov: boolean;
  movimentacoes: any[];
  mostrarTudo: boolean;
  setMostrarTudo: (v: boolean) => void;
  falar: (texto: string) => void;
  tentarNovamente: (movId: string) => void;
  traduzindo: boolean;
  translationErrors: Record<string, string>;
}) {
  // movimentacoes vem DESC (mais recente primeiro). Timeline usa ASC (mais antigo -> mais recente).
  const asc = useMemo(() => [...movimentacoes].reverse(), [movimentacoes]);
  const total = asc.length;
  const latest = total > 0 ? asc[total - 1] : null;
  const previous = total > 1 ? asc.slice(0, -1) : [];
  // Por padrão histórico anterior fica oculto; abrir com "Ver histórico completo".
  const previousVisible = mostrarTudo ? previous : [];
  const hasHidden = previous.length > 0 && !mostrarTudo;

  return (
    <div>
      <h2 className="text-xl font-display font-bold mb-4 flex items-center gap-2">
        <Sparkles className="w-5 h-5 text-primary" aria-hidden />
        Linha do tempo do seu processo
      </h2>

      {loadingMov ? (
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      ) : total === 0 ? (
        <p className="text-muted-foreground py-8 text-center">Ainda não há movimentações registradas.</p>
      ) : (
        <div className="space-y-4">
          {hasHidden && (
            <div className="flex justify-center">
              <Button variant="outline" size="sm" onClick={() => setMostrarTudo(true)}>
                <ChevronDown className="w-4 h-4 mr-2" /> Ver histórico completo ({previous.length} anteriores)
              </Button>
            </div>
          )}

          {/* Movimentações anteriores — apenas data + título + origem, sem IA */}
          {previousVisible.length > 0 && (
            <ol className="relative border-l-2 border-muted pl-6 space-y-3">
              {previousVisible.map((m: any) => (
                <li key={m.id} className="relative">
                  <span className="absolute -left-[31px] top-1.5 w-3 h-3 rounded-full bg-muted-foreground/40 border-2 border-background" />
                  <div className="flex flex-col gap-1">
                    <p className="text-sm font-medium text-muted-foreground">
                      {m.data_movimentacao && format(new Date(m.data_movimentacao), "dd 'de' MMMM 'de' yyyy", { locale: ptBR })}
                      <span className="ml-2 text-xs font-normal italic">· Origem: Tribunal</span>
                    </p>
                    {m.tipo_movimentacao && (
                      <p className="text-base leading-snug">{m.tipo_movimentacao}</p>
                    )}
                    {m.texto_original && (
                      <details className="text-xs mt-1">
                        <summary className="cursor-pointer text-muted-foreground hover:text-foreground">
                          Ver texto original do tribunal
                        </summary>
                        <p className="mt-2 p-3 bg-muted/40 rounded text-sm text-muted-foreground italic whitespace-pre-line">
                          {m.texto_original}
                        </p>
                      </details>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          )}


          {/* Movimentação mais recente — cartão detalhado */}
          {latest && (() => {
            const hasTranslationError = latest.status_traducao === "erro" || latest.status_traducao === "fallback" || Boolean(translationErrors[latest.id]);
            return (
            <Card className="border-primary border-2 shadow-md">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex flex-col gap-1">
                    <Badge className="bg-primary w-fit"><Sparkles size={12} className="mr-1" /> Última atualização</Badge>
                    <CardTitle className="text-base font-medium text-muted-foreground">
                      {latest.data_movimentacao && format(new Date(latest.data_movimentacao), "dd 'de' MMMM 'de' yyyy", { locale: ptBR })}
                      <span className="ml-2 text-xs font-normal italic">· Origem: Tribunal</span>
                    </CardTitle>
                    {latest.tipo_movimentacao && (
                      <Badge variant="secondary" className="w-fit">{latest.tipo_movimentacao}</Badge>
                    )}
                  </div>
                  <div className="flex gap-2">
                    {latest.importante && <Badge className="bg-primary"><AlertTriangle size={12} className="mr-1" /> Importante</Badge>}
                    {latest.precisa_acao && <Badge variant="destructive">Ação necessária</Badge>}
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                {latest.o_que_aconteceu ? (
                  <>
                    <div>
                      <p className="text-xs uppercase tracking-wide text-muted-foreground mb-1">O que aconteceu</p>
                      <p className="text-base leading-relaxed whitespace-pre-line">{latest.o_que_aconteceu}</p>
                    </div>
                    {latest.o_que_significa && (
                      <div>
                        <p className="text-xs uppercase tracking-wide text-muted-foreground mb-1">O que isso significa</p>
                        <p className="text-base leading-relaxed whitespace-pre-line">{latest.o_que_significa}</p>
                      </div>
                    )}
                    {latest.o_que_acontece_agora && (
                      <div>
                        <p className="text-xs uppercase tracking-wide text-muted-foreground mb-1">Qual pode ser a próxima etapa</p>
                        <p className="text-base leading-relaxed whitespace-pre-line">{latest.o_que_acontece_agora}</p>
                      </div>
                    )}
                    <div className={`p-3 rounded-lg flex gap-2 ${latest.precisa_acao ? "bg-destructive/10 border border-destructive/30" : "bg-accent/10"}`}>
                      <CheckCircle2 className={`w-5 h-5 shrink-0 mt-0.5 ${latest.precisa_acao ? "text-destructive" : "text-accent"}`} aria-hidden />
                      <p className="text-base">
                        <strong>{latest.precisa_acao ? "Você precisa agir:" : "Você precisa fazer alguma coisa? Não."}</strong>{" "}
                        {latest.proximo_passo || "Basta aguardar enquanto o escritório continua acompanhando."}
                      </p>
                    </div>
                    {latest.observacao_importante && (
                      <div className="p-3 rounded-lg bg-muted/50 flex gap-2">
                        <Info className="w-5 h-5 text-muted-foreground shrink-0 mt-0.5" aria-hidden />
                        <p className="text-sm text-muted-foreground leading-relaxed">{latest.observacao_importante}</p>
                      </div>
                    )}
                    <div className="flex flex-wrap gap-2 pt-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => falar(
                          [latest.o_que_aconteceu, latest.o_que_significa, latest.o_que_acontece_agora, latest.proximo_passo].filter(Boolean).join(". ")
                        )}
                      >
                        <Volume2 className="w-4 h-4 mr-2" /> Ouvir explicação
                      </Button>
                      <details className="text-sm">
                        <summary className="cursor-pointer text-muted-foreground hover:text-foreground py-1">
                          Ver texto original do tribunal
                        </summary>
                        <p className="mt-2 p-3 bg-muted/40 rounded text-sm text-muted-foreground italic whitespace-pre-line">
                          {latest.texto_original}
                        </p>
                      </details>
                    </div>
                  </>
                ) : (
                  <div className={`p-4 rounded-lg border ${hasTranslationError ? "bg-destructive/5 border-destructive/30" : "bg-muted/40 border-dashed"} flex items-start gap-3`}>
                    {hasTranslationError ? (
                      <AlertTriangle className="w-5 h-5 text-destructive shrink-0 mt-0.5" aria-hidden />
                    ) : (
                      <Loader2 className="w-5 h-5 text-primary shrink-0 mt-0.5 animate-spin" aria-hidden />
                    )}
                    <div className="space-y-2 flex-1">
                      <p className="text-base font-medium">
                        {hasTranslationError
                          ? "Não foi possível preparar esta explicação agora. Tente novamente em instantes."
                          : "Preparando explicação da última atualização..."}
                      </p>
                      {hasTranslationError && translationErrors[latest.id] && (
                        <p className="text-xs text-destructive/80">Erro registrado: {translationErrors[latest.id]}</p>
                      )}
                      {!hasTranslationError && (
                        <>
                          <p className="text-sm text-muted-foreground">
                            Estamos analisando o que o tribunal publicou. Isso leva apenas alguns segundos.
                          </p>
                          <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden" role="progressbar" aria-label="Preparando explicação">
                            <div className="h-full w-1/3 bg-primary rounded-full animate-[progress_1.4s_ease-in-out_infinite]" style={{ animation: "progress-slide 1.4s ease-in-out infinite" }} />
                          </div>
                          <style>{`@keyframes progress-slide { 0% { transform: translateX(-100%); } 100% { transform: translateX(300%); } }`}</style>
                        </>
                      )}
                      {hasTranslationError && (
                        <Button size="sm" variant="outline" onClick={() => tentarNovamente(latest.id)} disabled={traduzindo}>
                          Tentar novamente
                        </Button>
                      )}
                      {latest.texto_original && (
                        <details className="text-sm">
                          <summary className="cursor-pointer text-muted-foreground hover:text-foreground py-1">
                            Ver texto original do tribunal
                          </summary>
                          <p className="mt-2 p-3 bg-muted/40 rounded text-sm text-muted-foreground italic whitespace-pre-line">
                            {latest.texto_original}
                          </p>
                        </details>
                      )}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
            );
          })()}
        </div>
      )}
    </div>
  );
}
